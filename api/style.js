// 字幕样式代理（Vercel Serverless Function）
// GET /api/style?u=<原字幕URL>&color=white|yellow|cyan|green|pink
//               &bg=none|outline|box&bold=0|1&size=s|m|l|xl
// 抓取原字幕，改写样式后统一返回 ASS：ASS 改 [V4+ Styles]，SRT/VTT 转 ASS。
// Rex 模块只返回下载地址、样式由播放器渲染，这个代理让颜色/背景/粗细/字号可调。

"use strict";

// ASS 颜色格式 &HAABBGGRR（AA=透明度，00 为不透明）
var COLORS = {
  white: "&H00FFFFFF",
  yellow: "&H0000FFFF",
  cyan: "&H00FFFF00",
  green: "&H0000FF00",
  pink: "&H00B469FF",
};
var SIZE_SCALE = { s: 0.85, m: 1, l: 1.2, xl: 1.45 }; // ASS 原字号缩放
var SRT_FONT_SIZE = { s: 42, m: 52, l: 64, xl: 78 }; // 1920x1080 画布
var DEFAULT_STYLE_FORMAT =
  "Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, " +
  "BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, " +
  "Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding";

function normalizeOpts(opts) {
  var o = opts || {};
  return {
    color: COLORS[o.color] ? o.color : "white",
    bg: o.bg === "none" || o.bg === "box" ? o.bg : "outline",
    bold: String(o.bold) === "0" ? 0 : 1,
    size: SIZE_SCALE[o.size] ? o.size : "m",
  };
}

function styleValues(opts) {
  return {
    PrimaryColour: COLORS[opts.color],
    Bold: opts.bold ? "-1" : "0",
    BorderStyle: opts.bg === "box" ? "3" : "1",
    BackColour: opts.bg === "box" ? "&H80000000" : "&H00000000",
    OutlineColour: "&H00000000",
    Outline: opts.bg === "outline" ? "2" : opts.bg === "box" ? "1" : "0",
  };
}

function defaultStyleLine(opts, fontSize) {
  var v = styleValues(opts);
  return (
    "Style: Default,Microsoft YaHei," +
    fontSize +
    "," +
    v.PrimaryColour +
    ",&H000000FF," +
    v.OutlineColour +
    "," +
    v.BackColour +
    "," +
    v.Bold +
    ",0,0,0,100,100,0,0," +
    v.BorderStyle +
    "," +
    v.Outline +
    ",0,2,20,20,40,1"
  );
}

// 去掉对白行里的内联样式覆盖标签（颜色/透明度/加粗/字号/字体），
// 否则它们会盖过 Styles 段里改好的颜色等设置；定位/移动/淡入淡出等特效保留。
function stripInlineStyleOverrides(line) {
  return line.replace(/\{([^}]*)\}/g, function (whole, inner) {
    var kept = inner
      .replace(/\\[1-4]c&H[0-9A-Fa-f]+&?/g, "")
      .replace(/\\c&H[0-9A-Fa-f]+&?/g, "")
      .replace(/\\[1-4]a&H[0-9A-Fa-f]+&?/g, "")
      .replace(/\\alpha&H[0-9A-Fa-f]+&?/g, "")
      .replace(/\\b[01](?![0-9])/g, "")
      .replace(/\\fs[0-9.]+/g, "")
      .replace(/\\fn[^\\}]+/g, "");
    return kept.trim() ? "{" + kept + "}" : "";
  });
}

function transformAss(text, opts) {
  var values = styleValues(opts);
  var scale = SIZE_SCALE[opts.size];
  var lines = text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/);
  var section = "";
  var formatFields = null;
  var sawStyles = false;
  var sawStyleLine = false;
  var out = [];

  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    var sec = line.match(/^\s*\[([^\]]+)\]\s*$/);
    if (sec) {
      section = sec[1].trim().toLowerCase();
      if (section === "v4+ styles" || section === "v4 styles") {
        sawStyles = true;
        formatFields = null;
      }
      out.push(line);
      continue;
    }
    var inStyles = section === "v4+ styles" || section === "v4 styles";
    if (inStyles && /^\s*Format\s*:/i.test(line)) {
      formatFields = line
        .replace(/^\s*Format\s*:/i, "")
        .split(",")
        .map(function (f) {
          return f.trim();
        });
      out.push(line);
      continue;
    }
    if (inStyles && /^\s*Style\s*:/i.test(line)) {
      sawStyleLine = true;
      var fields = formatFields || DEFAULT_STYLE_FORMAT.split(",").map(function (f) {
        return f.trim();
      });
      var parts = line.replace(/^\s*Style\s*:/i, "").split(",");
      // 字段数不足时补空，避免错位；多出的部分（名字含逗号等）原样保留在尾部
      while (parts.length < fields.length) parts.push("");
      for (var j = 0; j < fields.length; j++) {
        var name = fields[j];
        if (Object.prototype.hasOwnProperty.call(values, name)) {
          parts[j] = values[name];
        } else if (name === "Fontsize" && scale !== 1) {
          var fs = parseFloat(parts[j]);
          if (!isNaN(fs) && fs > 0) {
            parts[j] = String(Math.round(fs * scale * 10) / 10);
          }
        }
      }
      out.push("Style: " + parts.map(function (p) { return p.trim(); }).join(","));
      continue;
    }
    if (/^\s*Dialogue\s*:/i.test(line)) {
      // 除改 Styles 外，再在每行对白开头注入内联颜色/加粗标签：
      // 有些播放器忽略 Styles 段颜色但认内联标签，双保险。
      var cleaned = stripInlineStyleOverrides(line);
      var parts = cleaned.split(",");
      if (parts.length >= 10) {
        var head = parts.slice(0, 9).join(",");
        var body = parts.slice(9).join(",");
        cleaned =
          head +
          ",{\\c" +
          COLORS[opts.color].replace("&H00", "&H") +
          "&\\b" +
          (opts.bold ? "1" : "0") +
          "}" +
          body;
      }
      out.push(cleaned);
      continue;
    }
    out.push(line);
  }

  if (!sawStyles || !sawStyleLine) {
    var inject = [
      "[V4+ Styles]",
      "Format: " + DEFAULT_STYLE_FORMAT,
      defaultStyleLine(opts, SRT_FONT_SIZE[opts.size]),
      "",
    ];
    if (!sawStyles) {
      // 插到 [Events] 之前；没有 Events 就追加到末尾
      var idx = out.findIndex(function (l) {
        return /^\s*\[Events\]\s*$/i.test(l);
      });
      if (idx === -1) out = out.concat(inject);
      else out = out.slice(0, idx).concat(inject, out.slice(idx));
    } else {
      // 有 Styles 段但没有 Style 行：在段标题后补 Format（若缺）与默认样式
      var sIdx = out.findIndex(function (l) {
        return /^\s*\[V4\+? Styles\]\s*$/i.test(l);
      });
      var insertAt = sIdx + 1;
      var extra = [];
      if (!formatFields) extra.push("Format: " + DEFAULT_STYLE_FORMAT);
      extra.push(defaultStyleLine(opts, SRT_FONT_SIZE[opts.size]));
      out = out.slice(0, insertAt).concat(extra, out.slice(insertAt));
    }
  }
  return out.join("\n");
}

function assTime(h, m, s, ms) {
  function p2(n) {
    return (n < 10 ? "0" : "") + n;
  }
  var cs = Math.round(ms / 10);
  if (cs === 100) {
    cs = 99;
  }
  return h + ":" + p2(m) + ":" + p2(s) + "." + p2(cs);
}

function parseTimestamp(ts) {
  var m = ts
    .trim()
    .match(/^(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})$/);
  if (!m) return null;
  return assTime(
    parseInt(m[1] || "0", 10),
    parseInt(m[2], 10),
    parseInt(m[3], 10),
    parseInt((m[4] + "00").slice(0, 3), 10),
  );
}

function cleanCueText(lines) {
  return lines
    .join("\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\{[^}]*\}/g, "")
    .split("\n")
    .map(function (l) {
      return l.trim();
    })
    .filter(Boolean)
    .join("\\N");
}

function srtToAss(text, opts) {
  var body = text.replace(/^\uFEFF/, "").replace(/\r\n|\r/g, "\n");
  var blocks = body.split(/\n\s*\n/);
  var events = [];
  blocks.forEach(function (block) {
    var lines = block.split("\n").filter(function (l) {
      return l.trim() !== "";
    });
    if (!lines.length) return;
    if (/^(WEBVTT|NOTE|STYLE|REGION)\b/.test(lines[0].trim())) return;
    var timeIdx = lines.findIndex(function (l) {
      return l.indexOf("-->") !== -1;
    });
    if (timeIdx === -1) return;
    var times = lines[timeIdx].split("-->");
    var start = parseTimestamp(times[0]);
    var end = parseTimestamp((times[1] || "").trim().split(/\s+/)[0]);
    if (!start || !end) return;
    var cue = cleanCueText(lines.slice(timeIdx + 1));
    if (!cue) return;
    events.push(
      "Dialogue: 0," +
        start +
        "," +
        end +
        ",Default,,0,0,0,,{\\c" +
        COLORS[opts.color].replace("&H00", "&H") +
        "&\\b" +
        (opts.bold ? "1" : "0") +
        "}" +
        cue,
    );
  });

  return [
    "[Script Info]",
    "Title: Styled Subtitle",
    "ScriptType: v4.00+",
    "PlayResX: 1920",
    "PlayResY: 1080",
    "WrapStyle: 0",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: " + DEFAULT_STYLE_FORMAT,
    defaultStyleLine(opts, SRT_FONT_SIZE[opts.size]),
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ]
    .concat(events)
    .join("\n");
}

function transformSubtitle(text, opts) {
  var o = normalizeOpts(opts);
  var t = String(text == null ? "" : text);
  if (/\[Script Info\]|\[V4\+? Styles\]|^\s*Dialogue\s*:/im.test(t)) {
    return transformAss(t, o);
  }
  return srtToAss(t, o);
}

function decodeSubtitle(buffer, contentType) {
  var bytes = new Uint8Array(buffer);
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes);
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes);
  }
  var charset = "";
  var m = /charset=([\w-]+)/i.exec(contentType || "");
  if (m) charset = m[1].toLowerCase();
  if (/gb|big5/.test(charset)) {
    try {
      return new TextDecoder(charset === "big5" ? "big5" : "gb18030").decode(bytes);
    } catch (e) {
      /* fallthrough */
    }
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch (e) {
    // 中文字幕常见 GBK 编码，UTF-8 解码失败时兜底
    return new TextDecoder("gb18030").decode(bytes);
  }
}

function isPrivateHost(hostname) {
  var h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!h || h === "localhost" || h.endsWith(".local") || h === "::1") return true;
  if (/^f[cd][0-9a-f]{2}:/.test(h) || /^fe[89ab][0-9a-f]:/.test(h)) return true;
  var ip = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ip) return false;
  var a = +ip[1];
  var b = +ip[2];
  return (
    a === 127 ||
    a === 10 ||
    a === 0 ||
    (a === 192 && b === 168) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 169 && b === 254)
  );
}

async function handler(req, res) {
  try {
    var url = new URL(req.url, "http://localhost");
    var target = url.searchParams.get("u") || "";
    var parsed;
    try {
      parsed = new URL(target);
    } catch (e) {
      res.statusCode = 400;
      return res.end("missing or invalid u");
    }
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      isPrivateHost(parsed.hostname)
    ) {
      res.statusCode = 400;
      return res.end("u not allowed");
    }
    var opts = normalizeOpts({
      color: url.searchParams.get("color"),
      bg: url.searchParams.get("bg"),
      bold: url.searchParams.get("bold"),
      size: url.searchParams.get("size"),
    });
    var upstream = await fetch(parsed.toString(), {
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        Accept: "text/plain, */*",
      },
    });
    if (!upstream.ok) {
      res.statusCode = 502;
      return res.end("upstream " + upstream.status);
    }
    // 重定向到内网地址同样拒绝
    try {
      if (isPrivateHost(new URL(upstream.url).hostname)) {
        res.statusCode = 502;
        return res.end("upstream redirect not allowed");
      }
    } catch (e) {
      /* upstream.url 异常时忽略 */
    }
    var buffer = await upstream.arrayBuffer();
    if (buffer.byteLength > 5 * 1024 * 1024) {
      res.statusCode = 502;
      return res.end("subtitle too large");
    }
    var text = decodeSubtitle(buffer, upstream.headers.get("content-type"));
    var ass = transformSubtitle(text, opts);
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="subtitle.ass"',
    );
    return res.end(ass);
  } catch (e) {
    res.statusCode = 502;
    return res.end("proxy error: " + (e && e.message ? e.message : e));
  }
}

module.exports = handler;
module.exports.transformSubtitle = transformSubtitle;
module.exports.decodeSubtitle = decodeSubtitle;
module.exports.isPrivateHost = isPrivateHost;
module.exports.normalizeOpts = normalizeOpts;
