// Magic 多源字幕模块（Rex / Forward 明文版）
// 数据来源：射手网(伪) assrt.net（主力，需自备 Token）+ OpenSubtitles（并行）
// + 迅雷字幕库（兜底）。按片名 / 文件名 / 季集匹配，中文与特效字幕优先。
// 本文件为明文源码，可自行修改后重新导入 Rex 维护。

var WidgetMetadata = {
  id: "magic.subtitle",
  title: "多源字幕（Magic）",
  version: "1.6.0",
  requiredVersion: "0.0.1",
  description:
    "多源匹配字幕：射手网(伪)为主力（需填 Token），OpenSubtitles 并行搜索，迅雷兜底；简中与双语、特效 ASS 字幕优先。可通过样式代理调整字幕颜色、背景、粗细与字号。作者自维护明文版。",
  author: "magic101203",
  site: "https://assrt.net",
  globalParams: [
    {
      name: "langPref",
      title: "语言偏好",
      type: "enumeration",
      description: "字幕排序时优先的语言",
      value: "zh-Hans",
      enumOptions: [
        { title: "简体中文优先", value: "zh-Hans" },
        { title: "双语优先", value: "bilingual" },
        { title: "繁体中文优先", value: "zh-Hant" },
        { title: "不区分语言", value: "all" },
      ],
    },
    {
      name: "subtitleStyle",
      title: "字幕风格",
      type: "enumeration",
      description: "特效字幕指带字体/特效样式的 ASS 字幕，多为字幕组制作；默认特效优先",
      value: "effects",
      enumOptions: [
        { title: "不限", value: "any" },
        { title: "特效优先", value: "effects" },
        { title: "只看特效", value: "effectsOnly" },
        { title: "简洁优先（SRT）", value: "plain" },
      ],
    },
    {
      name: "assrtToken",
      title: "射手网 Token",
      type: "input",
      description:
        "去 assrt.net 注册账号，在用户面板复制 32 位 API Token 填到这里；留空则跳过射手源，只用 OpenSubtitles 与迅雷",
      value: "",
    },
    {
      name: "backupSource",
      title: "OpenSubtitles 并行搜索",
      type: "enumeration",
      description: "是否与射手网/迅雷同时搜索 OpenSubtitles 并一起排序",
      value: "on",
      enumOptions: [
        { title: "开启（推荐）", value: "on" },
        { title: "关闭，不查 OpenSubtitles", value: "off" },
      ],
    },
    {
      name: "styleProxy",
      title: "字幕样式代理",
      type: "enumeration",
      description: "开启后字幕经样式代理转发，可调整颜色/背景/粗细/字号；关闭则返回原字幕地址",
      value: "on",
      enumOptions: [
        { title: "开启（推荐）", value: "on" },
        { title: "关闭，用原字幕", value: "off" },
      ],
    },
    {
      name: "subColor",
      title: "字幕颜色",
      type: "enumeration",
      description: "样式代理生效时的字幕文字颜色",
      value: "white",
      enumOptions: [
        { title: "白色", value: "white" },
        { title: "黄色", value: "yellow" },
        { title: "青色", value: "cyan" },
        { title: "绿色", value: "green" },
        { title: "粉色", value: "pink" },
      ],
    },
    {
      name: "subBg",
      title: "字幕背景/描边",
      type: "enumeration",
      description: "黑色描边、半透明黑底，或无背景无描边",
      value: "outline",
      enumOptions: [
        { title: "黑色描边", value: "outline" },
        { title: "半透明黑底", value: "box" },
        { title: "无", value: "none" },
      ],
    },
    {
      name: "subBold",
      title: "字幕加粗",
      type: "enumeration",
      description: "样式代理生效时是否加粗字幕",
      value: "1",
      enumOptions: [
        { title: "加粗", value: "1" },
        { title: "正常", value: "0" },
      ],
    },
    {
      name: "subSize",
      title: "字幕字号",
      type: "enumeration",
      description: "样式代理生效时的字号档位（中为原字号）",
      value: "m",
      enumOptions: [
        { title: "小", value: "s" },
        { title: "中", value: "m" },
        { title: "大", value: "l" },
        { title: "特大", value: "xl" },
      ],
    },
    {
      name: "styleProxyBase",
      title: "样式代理地址",
      type: "input",
      description: "样式代理接口地址，可改成自己部署的地址；留空用默认",
      value: "https://rex-subtitle-style.vercel.app/api/style",
    },
    {
      name: "maxResults",
      title: "最多返回条数",
      type: "count",
      description: "字幕候选列表的最大条数",
      value: "20",
    },
  ],
  modules: [
    {
      id: "loadSubtitle",
      title: "多源字幕",
      description: "按当前影片信息从射手网、OpenSubtitles、迅雷匹配字幕",
      functionName: "loadSubtitle",
      type: "subtitle",
      cacheDuration: 3600,
      params: [],
    },
  ],
};

var XUNLEI_API = "https://api-shoulei-ssl.xunlei.com/oracle/subtitle";
var OPENSUBTITLES_API = "https://rest.opensubtitles.org/search";
var ASSRT_API = "https://api.assrt.net/v1/sub";
var CURRENT_STYLE = "effects"; // loadSubtitle 入口设置，供 scoreItem 读取
var SUPPORTED_EXTS = { srt: 1, ass: 1, ssa: 1, vtt: 1 };

function textOf(value) {
  if (value == null) return "";
  if (Array.isArray(value)) {
    return value.map(textOf).filter(Boolean).join(" ");
  }
  return String(value).trim();
}

function firstText() {
  for (var i = 0; i < arguments.length; i++) {
    var t = textOf(arguments[i]);
    if (t) return t;
  }
  return "";
}

function pad2(n) {
  var s = String(n);
  return s.length < 2 ? "0" + s : s;
}

// 去掉文件名里的扩展名与常见片源标签，保留片名与季集信息用于匹配。
function cleanFileName(name) {
  return textOf(name)
    .replace(
      /\.(mkv|mp4|avi|mov|wmv|flv|webm|m4v|ts|m2ts|rmvb|srt|ass|ssa|vtt)$/i,
      "",
    )
    .replace(/[._]+/g, " ")
    .replace(
      /\b(2160p|1080p|720p|480p|4k|uhd|hdr10\+?|hdr|dv|dolby\s*vision|bluray|blu-ray|bdrip|brrip|web-?dl|webrip|hdtv|dvdrip|x264|x265|h\.?264|h\.?265|hevc|avc|aac|ac3|dts|truehd|atmos|remux|proper|repack|extended|uncut)\b/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

function stripEpisodeMarks(name) {
  return textOf(name)
    .replace(/第\s*[\d一二三四五六七八九十]+\s*[季集话話期]/g, " ")
    .replace(/\bS\d{1,2}E\d{1,3}\b/gi, " ")
    .replace(/\bEP?\s*\d{1,3}\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function fileNameFromUrl(url) {
  var s = textOf(url);
  if (!/^https?:\/\//i.test(s)) return "";
  try {
    var path = s.split("?")[0].split("#")[0];
    var last = path.substring(path.lastIndexOf("/") + 1);
    var decoded = decodeURIComponent(last);
    return /\.(mkv|mp4|avi|mov|wmv|flv|webm|m4v|ts|m2ts|rmvb)$/i.test(decoded)
      ? decoded
      : "";
  } catch (e) {
    return "";
  }
}

function contextOf(params) {
  var p = params || {};
  var fileName = firstText(
    p.fileName,
    p.filename,
    p.file_name,
    fileNameFromUrl(p.videoUrl),
    fileNameFromUrl(p.link),
    fileNameFromUrl(p.url),
  );
  var title = firstText(
    p.seriesName,
    p.title,
    p.mediaTitle,
    p.name,
    p.episodeName,
    p.searchKey,
    p.keyword,
    p.query,
  );
  if (!title && fileName) title = stripEpisodeMarks(cleanFileName(fileName));
  var originalTitle = firstText(
    p.originalTitle,
    p.originalName,
    p.englishTitle,
  );
  var season = parseInt(p.season, 10) || 0;
  var episode = parseInt(p.episode, 10) || 0;
  if (!season || !episode) {
    var m = (fileName + " " + title).match(/\bS(\d{1,2})E(\d{1,3})\b/i);
    if (m) {
      season = season || parseInt(m[1], 10);
      episode = episode || parseInt(m[2], 10);
    }
  }
  // Rex 没给季集时，从片名（如「庆余年第二季」）和文件名（如动漫「- 01」）里兜底识别。
  if (!season) season = seasonOfName(fileName + " " + title);
  if (
    !episode &&
    fileName &&
    textOf(p.type || p.mediaType).toLowerCase() !== "movie"
  )
    episode = episodeOfName(fileName);
  var yearText = firstText(
    p.year,
    p.premiereDate,
    p.airDate,
    p.releaseDate,
    p.firstAirDate,
  );
  var yearMatch = yearText.match(/(19|20)\d{2}/);
  return {
    title: stripEpisodeMarks(title),
    originalTitle: stripEpisodeMarks(originalTitle),
    fileName: fileName,
    season: season,
    episode: episode,
    year: yearMatch ? yearMatch[0] : "",
    imdbId: firstText(p.imdbId, p.imdb_id, p.imdb).replace(/^tt/i, ""),
    durationSec: (function () {
      var d = parseFloat(firstText(p.duration, p.runtime, p.videoDuration));
      if (!d || isNaN(d)) return 0;
      if (d > 100000) return d / 1000; // 毫秒
      if (d < 600) return d * 60; // 分钟（如 TMDB runtime）
      return d;
    })(),
    isTv:
      textOf(p.type || p.mediaType).toLowerCase() === "tv" ||
      season > 0 ||
      episode > 0,
  };
}

// 生成一组由精确到宽泛的查询词：文件名最准，其次片名+季集、片名+年份、纯片名。
function buildSearchKeys(ctx) {
  var keys = [];
  function add(v) {
    var t = textOf(v).replace(/\s+/g, " ").trim();
    if (t.length >= 2 && keys.indexOf(t) === -1) keys.push(t);
  }
  if (ctx.fileName) add(cleanFileName(ctx.fileName));
  var titles = [ctx.title, ctx.originalTitle].filter(Boolean);
  for (var i = 0; i < titles.length; i++) {
    var t = titles[i];
    if (ctx.isTv && ctx.episode) {
      if (ctx.season)
        add(t + " S" + pad2(ctx.season) + "E" + pad2(ctx.episode));
      add(t + " 第" + ctx.episode + "集");
    }
    if (ctx.year) add(t + " " + ctx.year);
    add(t);
  }
  return keys.slice(0, 4);
}

function detectLanguage(item) {
  var hay = (
    textOf(item.languages) +
    " " +
    textOf(item.name) +
    " " +
    textOf(item.simple_name)
  ).toLowerCase();
  if (
    /双语|三语|中英|英中|简英|繁英|中日|日中|简日|繁日|bilingual|chs[&+](eng|jpn)|(eng|jpn)[&+]chs|cht[&+](eng|jpn)/.test(
      hay,
    )
  )
    return { code: "zh-Hans", label: "双语", kind: "bilingual" };
  if (/繁|cht|zh[-_]?hant|big5|traditional/.test(hay))
    return { code: "zh-Hant", label: "繁中", kind: "zh-Hant" };
  if (/简|chs|zh[-_]?hans|simplified|中文|chinese|\bzh\b|\bsc\b/.test(hay))
    return { code: "zh-Hans", label: "简中", kind: "zh-Hans" };
  if (/英文|english|\beng\b|\ben\b/.test(hay))
    return { code: "en", label: "英文", kind: "en" };
  if (/日文|japanese|\bjpn\b|\bja\b/.test(hay))
    return { code: "ja", label: "日文", kind: "ja" };
  if (/韩文|korean|\bkor\b|\bko\b/.test(hay))
    return { code: "ko", label: "韩文", kind: "ko" };
  if (/[\u4e00-\u9fff]/.test(hay))
    return { code: "zh-Hans", label: "中文", kind: "zh-Hans" };
  return { code: "und", label: "字幕", kind: "und" };
}

function normalizeForMatch(s) {
  return textOf(s)
    .toLowerCase()
    .replace(/[\s._\-·:：,，'"“”‘’()（）[\]]/g, "");
}

// 从字幕名里识别它对应的集数，识别不到返回 0。
// 覆盖常见命名：S01E02、第2集、EP02，以及动漫字幕组的「- 01」「[01]」「【01】」「#01」。
function episodeOfName(name) {
  var s = textOf(name);
  var m =
    s.match(/\bS\d{1,2}E(\d{1,3})\b/i) ||
    s.match(/第\s*(\d{1,3})\s*[集话話期]/) ||
    s.match(/\bEP?\s*(\d{1,3})\b/i) ||
    s.match(/(?:^|[^\d])(\d{1,3})\s*[集话話期](?!\d)/) ||
    s.match(/[\[【(（]\s*(\d{1,3})(?:v\d)?\s*[\]】)）]/i) ||
    s.match(/\s-\s*(\d{1,3})(?:v\d)?(?=$|[\s\[【(（._])/i) ||
    s.match(/#\s*(\d{1,3})(?!\d)/);
  return m ? parseInt(m[1], 10) : 0;
}

var CN_NUMBERS = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
};

// 从名称里识别季数：S02、Season 2、第二季、第2季。识别不到返回 0。
function seasonOfName(name) {
  var s = textOf(name);
  var m =
    s.match(/\bS(\d{1,2})E\d{1,3}\b/i) ||
    s.match(/\bSeason\s*(\d{1,2})\b/i) ||
    s.match(/第\s*(\d{1,2})\s*季/);
  if (m) return parseInt(m[1], 10);
  var cn = s.match(/第\s*([一二三四五六七八九十])\s*季/);
  return cn ? CN_NUMBERS[cn[1]] || 0 : 0;
}

function scoreItem(item, ctx, lang, langPref) {
  var score = 0;
  var apiScore = parseFloat(item.score);
  if (!isNaN(apiScore)) score += Math.min(Math.max(apiScore, 0), 20); // 迅雷评分只作参考，不能压过语言与集数匹配

  var prefOrder = {
    "zh-Hans": { "zh-Hans": 80, bilingual: 70, "zh-Hant": 40, en: 10, und: 5 },
    bilingual: { bilingual: 80, "zh-Hans": 65, "zh-Hant": 35, en: 10, und: 5 },
    "zh-Hant": { "zh-Hant": 80, bilingual: 55, "zh-Hans": 40, en: 10, und: 5 },
    all: { "zh-Hans": 25, bilingual: 25, "zh-Hant": 25, en: 20, und: 5 },
  };
  var table = prefOrder[langPref] || prefOrder["zh-Hans"];
  score += table[lang.kind] || 0;

  var nameNorm = normalizeForMatch(
    textOf(item.name) + " " + textOf(item.simple_name),
  );
  var titleNorm = normalizeForMatch(ctx.title);
  var originalNorm = normalizeForMatch(ctx.originalTitle);
  var titleHit = titleNorm && nameNorm.indexOf(titleNorm) !== -1;
  var originalHit = originalNorm && nameNorm.indexOf(originalNorm) !== -1;
  if (titleHit && originalHit) score += 50; // 中英名都命中不重复计满分
  else if (titleHit || originalHit) score += 40;
  // 迅雷按名称模糊查询会混入无关影片；片名和原名都不命中的大幅降权，
  // 避免只因语言/集数对上就排到前面（实测《生万物》曾混入无关动画字幕）。
  if ((titleNorm || originalNorm) && !titleHit && !originalHit) score -= 70;
  if (ctx.year && textOf(item.name).indexOf(ctx.year) !== -1) score += 8;
  if (ctx.fileName) {
    var stemNorm = normalizeForMatch(cleanFileName(ctx.fileName));
    if (stemNorm.length >= 8 && nameNorm.indexOf(stemNorm) !== -1) score += 50;
  }

  if (ctx.isTv && ctx.episode) {
    var ep = episodeOfName(item.name);
    if (ep === ctx.episode) score += 45;
    else if (ep > 0) score -= 60; // 明确是别的集数，大幅降权
    var itemSeason = seasonOfName(item.name);
    if (itemSeason && ctx.season) {
      if (itemSeason === ctx.season) score += 25;
      else score -= 60; // 明确是别的季，大幅降权
    } else if (ctx.season > 1 && ep === ctx.episode) {
      score -= 15; // 无季标记的“第N集”多半是第一季，第二季起先降一点
    }
  }

  // 片源标签：带 WEB/Netflix/BluRay 等来源的字幕时间轴通常与流媒体片源对齐，
  // 无来源标记的通用字幕常是电视播出版，差几十秒（如《信号》第1集差约38秒）。
  var nameText = textOf(item.name);
  if (/netflix|web-?dl|webrip|bluray|blu-ray|atvp|amzn|hmax|dsnp/i.test(nameText))
    score += 12;
  else if (/hdtv|hdrip|dvdrip|tvrip/i.test(nameText)) score += 2;
  // Rex 若传了视频时长，按字幕时长接近程度加分，版本对齐最可靠
  var itemDur = parseFloat(item.duration);
  if (ctx.durationSec && itemDur > 0) {
    var diff = Math.abs(itemDur / 1000 - ctx.durationSec);
    if (diff <= 5) score += 40;
    else if (diff <= 20) score += 25;
    else if (diff <= 60) score += 8;
    else if (diff > 180) score -= 30;
  }

  var ext = textOf(item.ext).toLowerCase().replace(/^\./, "");
  if (ext === "ass" || ext === "ssa") score += 4;
  else if (ext === "srt") score += 3;

  // 特效字幕：名称标明特效，或 ASS/SSA 样式字幕（字幕组特效多为此格式）
  var isEffects =
    /特效|effects?/i.test(textOf(item.name)) || ext === "ass" || ext === "ssa";
  if (CURRENT_STYLE === "effects" || CURRENT_STYLE === "effectsOnly") {
    if (/特效/.test(textOf(item.name))) score += 35;
    else if (isEffects) score += 25;
    else score -= 15;
  } else if (CURRENT_STYLE === "plain") {
    if (ext === "srt" || ext === "vtt") score += 20;
    else if (isEffects) score -= 10;
  }
  return score;
}

function parseResponseData(data) {
  var obj = data;
  if (typeof obj === "string") {
    try {
      obj = JSON.parse(obj);
    } catch (e) {
      return [];
    }
  }
  if (!obj || typeof obj !== "object") return [];
  if (obj.code != null && Number(obj.code) !== 0) return [];
  return Array.isArray(obj.data) ? obj.data : [];
}

async function fetchByKey(key) {
  var url = XUNLEI_API + "?gcid=&cid=&name=" + encodeURIComponent(key);
  try {
    var response = await Widget.http.get(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        Accept: "application/json, text/plain, */*",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.6",
        Referer: "https://sl-m-ssl.xunlei.com/",
      },
    });
    return parseResponseData(
      response && response.data != null ? response.data : response,
    );
  } catch (e) {
    console.warn("[magic.subtitle] 迅雷查询失败:", key, e && e.message);
    return [];
  }
}

// 并行源：OpenSubtitles。与射手网/迅雷同时查询、一起排序，
/// 主要补外语片与剧集的中文（chi）字幕。按 IMDb ID 或原名+季集查询。
async function fetchOpenSubtitles(ctx, langPref) {
  var segments = [];
  if (ctx.imdbId) segments.push("imdbid-" + ctx.imdbId);
  else {
    var q = ctx.originalTitle || ctx.title;
    if (!q) return [];
    segments.push("query-" + encodeURIComponent(q));
  }
  if (ctx.isTv && ctx.season) segments.push("season-" + ctx.season);
  if (ctx.isTv && ctx.episode) segments.push("episode-" + ctx.episode);
  segments.push("sublanguageid-chi");
  var url = OPENSUBTITLES_API + "/" + segments.join("/");
  try {
    var response = await Widget.http.get(url, {
      headers: {
        "User-Agent": "TemporaryUserAgent",
        "X-User-Agent": "TemporaryUserAgent",
        Accept: "application/json",
      },
    });
    var data = response && response.data != null ? response.data : response;
    if (typeof data === "string") data = JSON.parse(data);
    if (!Array.isArray(data)) return [];
    var out = [];
    for (var i = 0; i < data.length; i++) {
      var item = data[i] || {};
      var name = firstText(item.SubFileName, item.MovieReleaseName);
      var ext = textOf(item.SubFormat).toLowerCase();
      var dl = textOf(item.SubDownloadLink);
      if (!name || !dl || !SUPPORTED_EXTS[ext]) continue;
      // OpenSubtitles 的季集由接口按参数过滤，但仍校验文件名集数，防错集混入
      if (ctx.isTv && ctx.episode) {
        var ep = episodeOfName(name);
        if (ep > 0 && ep !== ctx.episode) continue;
      }
      var lang = detectLanguage({ name: name, languages: "简体中文" });
      var downloads = parseInt(item.SubDownloadsCnt, 10) || 0;
      out.push({
        _titleHit: true,
        id: "opensubtitles-" + (textOf(item.IDSubtitleFile) || dl),
        title:
          "\u3010OpenSubtitles\u00b7" +
          lang.label +
          (/特效/.test(name) || ext === "ass" || ext === "ssa"
            ? "\u00b7\u7279\u6548"
            : "") +
          "\u3011" +
          name,
        lang: lang.code,
        count: downloads,
        url: dl,
        // 并行源不加惩罚，与其他源同等竞争；迅雷另有兜底降权
        _rank: scoreItem(
          { name: name, ext: ext, score: 0 },
          ctx,
          lang,
          langPref,
        ),
      });
    }
    return out;
  } catch (e) {
    console.warn("[magic.subtitle] OpenSubtitles 查询失败:", e && e.message);
    return [];
  }
}

// 主力源：射手网(伪) assrt.net。中文字幕质量与特效 ASS 覆盖最好，
// 但需要用户自备免费 Token（模块设置里填，代码里不写死）。
// 实测普通账号配额只有 5 次/分钟：查询词最多 2 个、详情最多 3 条，
// 且详情顺序请求，避免一次搜索就把配额打满被限流。
function parseAssrtSubs(data) {
  var obj = data;
  if (typeof obj === "string") {
    try {
      obj = JSON.parse(obj);
    } catch (e) {
      return [];
    }
  }
  if (!obj || typeof obj !== "object") return [];
  // 实测真实响应是 {sub:{result:"succeed",subs:[...]}}，result 在 sub 里面
  if (obj.sub && Array.isArray(obj.sub.subs)) return obj.sub.subs;
  var sub = obj.result && obj.result.sub;
  if (sub && Array.isArray(sub.subs)) return sub.subs;
  if (Array.isArray(obj.result && obj.result.subs)) return obj.result.subs;
  return [];
}

function assrtDisplayName(sub) {
  return firstText(
    textOf(sub.native_name),
    textOf(sub.videoname),
    textOf(sub.subtype),
    "射手网字幕",
  );
}

function assrtLanguage(sub, fallbackName) {
  var langlist = (sub.lang && sub.lang.langlist) || {};
  var has = function (key) {
    return !!langlist[key];
  };
  if (has("langdou") || (has("langchs") && has("langeng")))
    return { code: "zh-Hans", label: "双语", kind: "bilingual" };
  if (has("langchs")) return { code: "zh-Hans", label: "简中", kind: "zh-Hans" };
  if (has("langcht")) return { code: "zh-Hant", label: "繁中", kind: "zh-Hant" };
  if (has("langeng")) return { code: "en", label: "英文", kind: "en" };
  if (has("langjpn")) return { code: "ja", label: "日文", kind: "ja" };
  if (has("langkor")) return { code: "ko", label: "韩文", kind: "ko" };
  return detectLanguage({
    name: fallbackName,
    languages: textOf(sub.lang && sub.lang.desc),
  });
}

async function assrtGet(path) {
  var response = await Widget.http.get(ASSRT_API + path, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      Accept: "application/json, text/plain, */*",
      "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.6",
    },
  });
  return parseAssrtSubs(
    response && response.data != null ? response.data : response,
  );
}

// 在详情的 filelist 里挑最合适的文件：集数对、语言对、特效(ass)优先。
function pickAssrtFile(filelist, ctx, subLang) {
  var best = null;
  var bestScore = -Infinity;
  for (var i = 0; i < filelist.length; i++) {
    var file = filelist[i] || {};
    var fileName = textOf(file.f);
    var url = textOf(file.url);
    if (!fileName || !url) continue;
    var extMatch = fileName.match(/\.([a-z0-9]+)$/i);
    var ext = extMatch ? extMatch[1].toLowerCase() : "";
    if (!SUPPORTED_EXTS[ext]) continue;
    var score = 0;
    if (ctx.isTv && ctx.episode) {
      var ep = episodeOfName(fileName);
      if (ep === ctx.episode) score += 60;
      else if (ep > 0) continue; // 包内明确是别集的文件直接跳过
      var fileSeason = seasonOfName(fileName);
      if (fileSeason && ctx.season) {
        if (fileSeason === ctx.season) score += 20;
        else continue;
      }
    }
    var fileLang = detectLanguage({ name: fileName, languages: "" });
    if (fileLang.kind === subLang.kind) score += 15;
    else if (fileLang.kind === "bilingual") score += 12;
    else if (fileLang.kind === "und") score += 5;
    if (/特效/.test(fileName)) score += 20;
    if (CURRENT_STYLE === "effects" || CURRENT_STYLE === "effectsOnly") {
      if (ext === "ass" || ext === "ssa") score += 25;
      else score -= 10;
    } else if (CURRENT_STYLE === "plain") {
      if (ext === "srt" || ext === "vtt") score += 15;
    } else if (ext === "ass" || ext === "ssa") score += 5;
    if (score > bestScore) {
      bestScore = score;
      best = { fileName: fileName, url: url, ext: ext };
    }
  }
  return best;
}

async function fetchAssrt(ctx, langPref, token) {
  if (!token) return []; // 没填 Token 静默跳过，不影响其他源
  var queries = [];
  function addQuery(v) {
    var t = textOf(v).replace(/\s+/g, " ").trim();
    if (t.length >= 2 && queries.indexOf(t) === -1) queries.push(t);
  }
  if (ctx.isTv && ctx.episode && ctx.season) {
    if (ctx.title)
      addQuery(ctx.title + " S" + pad2(ctx.season) + "E" + pad2(ctx.episode));
    if (ctx.originalTitle)
      addQuery(
        ctx.originalTitle + " S" + pad2(ctx.season) + "E" + pad2(ctx.episode),
      );
  }
  addQuery(ctx.title || ctx.originalTitle);
  queries = queries.slice(0, 2);

  try {
    var seenIds = {};
    var candidates = [];
    for (var q = 0; q < queries.length; q++) {
      var subs = await assrtGet(
        "/search?token=" +
          encodeURIComponent(token) +
          "&q=" +
          encodeURIComponent(queries[q]) +
          "&cnt=15&is_file=1",
      );
      for (var i = 0; i < subs.length; i++) {
        var sub = subs[i] || {};
        var id = textOf(sub.id);
        if (!id || seenIds[id]) continue;
        seenIds[id] = 1;
        var displayName = assrtDisplayName(sub);
        var lang = assrtLanguage(sub, displayName);
        var vote = parseFloat(sub.vote_score);
        var guessExt = /ass|ssa/i.test(textOf(sub.subtype)) ? "ass" : "srt";
        var nameNorm = normalizeForMatch(
          displayName + " " + textOf(sub.videoname),
        );
        var titleNorm = normalizeForMatch(ctx.title);
        var originalNorm = normalizeForMatch(ctx.originalTitle);
        candidates.push({
          sub: sub,
          titleHit: !!(
            (titleNorm && nameNorm.indexOf(titleNorm) !== -1) ||
            (originalNorm && nameNorm.indexOf(originalNorm) !== -1)
          ),
          id: id,
          displayName: displayName,
          lang: lang,
          vote: isNaN(vote) ? 0 : vote,
          // 初筛排名：现有评分 + 射手源加分，同等质量射手排前
          _rank:
            scoreItem(
              {
                name: displayName + " " + textOf(sub.videoname),
                ext: guessExt,
                score: isNaN(vote) ? 0 : vote,
              },
              ctx,
              lang,
              langPref,
            ) + 45,
        });
      }
    }
    // 射手搜索很模糊（搜《信号》能返回《王冠》），有片名命中的候选时
    // 直接丢掉未命中的，省详情配额也不污染结果
    var hitCandidates = candidates.filter(function (c) {
      return c.titleHit;
    });
    if (hitCandidates.length > 0) candidates = hitCandidates;
    candidates.sort(function (a, b) {
      return b._rank - a._rank;
    });
    candidates = candidates.slice(0, 3); // 详情请求上限，防限流（配额5次/分钟）

    var details = [];
    for (var di = 0; di < candidates.length; di++) {
      details.push(
        await assrtGet(
          "/detail?token=" +
            encodeURIComponent(token) +
            "&id=" +
            encodeURIComponent(candidates[di].id),
        ).catch(function () {
          return [];
        }),
      );
    }

    var out = [];
    for (var d = 0; d < candidates.length; d++) {
      var cand = candidates[d];
      var detail = (details[d] && details[d][0]) || {};
      var picked = null;
      if (Array.isArray(detail.filelist) && detail.filelist.length > 0) {
        picked = pickAssrtFile(detail.filelist, ctx, cand.lang);
      }
      if (!picked && textOf(detail.url)) {
        var singleUrl = textOf(detail.url);
        var urlExtMatch = singleUrl.split("?")[0].match(/\.([a-z0-9]+)$/i);
        var singleExt = urlExtMatch
          ? urlExtMatch[1].toLowerCase()
          : /ass|ssa/i.test(textOf(cand.sub.subtype))
            ? "ass"
            : "srt";
        if (SUPPORTED_EXTS[singleExt]) {
          picked = { fileName: "", url: singleUrl, ext: singleExt };
        }
      }
      if (!picked) continue;
      var fullName =
        cand.displayName +
        (picked.fileName ? " " + picked.fileName : "") +
        " " +
        textOf(cand.sub.videoname);
      var isEffects =
        /特效/.test(fullName) || picked.ext === "ass" || picked.ext === "ssa";
      out.push({
        _titleHit: cand.titleHit,
        id: "assrt-" + cand.id + (picked.fileName ? "-" + picked.fileName : ""),
        title:
          "\u3010\u5c04\u624b\u7f51\u00b7" +
          cand.lang.label +
          (isEffects ? "\u00b7\u7279\u6548" : "") +
          "\u3011" +
          cand.displayName +
          (picked.fileName ? " " + picked.fileName : ""),
        lang: cand.lang.code,
        count: Math.max(0, Math.round(cand.vote)),
        url: picked.url,
        _rank:
          scoreItem(
            { name: fullName, ext: picked.ext, score: cand.vote },
            ctx,
            cand.lang,
            langPref,
          ) + 45,
      });
    }
    return out;
  } catch (e) {
    console.warn("[magic.subtitle] 射手网查询失败:", e && e.message);
    return [];
  }
}

async function loadSubtitle(params) {
  var p = params || {};
  var ctx = contextOf(p);
  var keys = buildSearchKeys(ctx);
  if (keys.length === 0) return [];

  var langPref = firstText(p.langPref) || "zh-Hans";
  CURRENT_STYLE = firstText(p.subtitleStyle) || "effects";
  var maxResults = parseInt(p.maxResults, 10) || 20;
  if (maxResults < 1) maxResults = 20;
  if (maxResults > 50) maxResults = 50;

  // 三源并行：射手网（主力，需 Token）+ OpenSubtitles（并行）+ 迅雷（兜底）
  var allBatches = await Promise.all([
    Promise.all(keys.map(fetchByKey)),
    firstText(p.backupSource) !== "off"
      ? fetchOpenSubtitles(ctx, langPref)
      : Promise.resolve([]),
    fetchAssrt(ctx, langPref, firstText(p.assrtToken)),
  ]);
  var batches = allBatches[0];
  var openSubtitlesResults = allBatches[1] || [];
  var assrtResults = allBatches[2] || [];
  var seen = {};
  var results = [];

  for (var b = 0; b < batches.length; b++) {
    var items = batches[b] || [];
    for (var i = 0; i < items.length; i++) {
      var item = items[i] || {};
      var url = textOf(item.url);
      var ext = textOf(item.ext).toLowerCase().replace(/^\./, "");
      if (!ext && url) {
        var extMatch = url.split("?")[0].match(/\.([a-z0-9]+)$/i);
        ext = extMatch ? extMatch[1].toLowerCase() : "";
      }
      if (!url || !SUPPORTED_EXTS[ext]) continue;
      if (/^http:\/\/subtitle\.v\.geilijiasu\.com\//i.test(url)) {
        url = url.replace(/^http:/i, "https:");
      }
      var dedupeKey = textOf(item.cid) + "|" + textOf(item.gcid) + "|" + url;
      if (seen[dedupeKey]) continue;
      seen[dedupeKey] = 1;

      var lang = detectLanguage(item);
      var name = firstText(item.name, item.simple_name, "迅雷字幕");
      var apiScore = parseFloat(item.score);
      var nameNorm = normalizeForMatch(
        textOf(item.name) + " " + textOf(item.simple_name),
      );
      var titleNorm = normalizeForMatch(ctx.title);
      var originalNorm = normalizeForMatch(ctx.originalTitle);
      results.push({
        _titleHit:
          (titleNorm && nameNorm.indexOf(titleNorm) !== -1) ||
          (originalNorm && nameNorm.indexOf(originalNorm) !== -1),
        id: "xunlei-" + (textOf(item.cid) || textOf(item.gcid) || dedupeKey),
        title:
          "\u3010\u8fc5\u96f7\u00b7" +
          lang.label +
          (/特效/.test(name) || ext === "ass" || ext === "ssa"
            ? "\u00b7\u7279\u6548"
            : "") +
          "\u3011" +
          name,
        lang: lang.code,
        count: isNaN(apiScore) ? 0 : Math.max(0, Math.round(apiScore)),
        url: url,
        // 迅雷降为兜底源：同等质量排在射手/OpenSubtitles 之后
        _rank: scoreItem(item, ctx, lang, langPref) - 10,
      });
    }
  }

  // 合并三源结果（按 id 去重）
  var seenResultIds = {};
  results.forEach(function (r) {
    seenResultIds[r.id] = 1;
  });
  assrtResults.concat(openSubtitlesResults).forEach(function (r) {
    if (!seenResultIds[r.id]) {
      seenResultIds[r.id] = 1;
      results.push(r);
    }
  });

  // 有片名命中的结果时，只保留命中的，滤掉迅雷模糊查询混入的无关字幕；
  // 一条都没命中时保留全部（可能是英文名命名的正确字幕），靠排序兜底。
  if (
    results.some(function (r) {
      return r._titleHit;
    })
  ) {
    results = results.filter(function (r) {
      return r._titleHit;
    });
  }

  // 电视剧且一条正确集数都没有时，宁可返回空，也不要把别集字幕当匹配结果
  // （如《鹊刀门传奇》迅雷只有第3集，播第23集时不应给出第3集字幕）。
  if (ctx.isTv && ctx.episode) {
    var hasCorrectEp = results.some(function (r) {
      return episodeOfName(r.title) === ctx.episode;
    });
    if (!hasCorrectEp) {
      results = results.filter(function (r) {
        var ep = episodeOfName(r.title);
        return ep === 0 || ep === ctx.episode;
      });
    }
  }

  if (CURRENT_STYLE === "effectsOnly") {
    var effectsOnly = results.filter(function (r) {
      return /特效/.test(r.title) || /\.(ass|ssa)(\s|$)/i.test(r.title);
    });
    if (effectsOnly.length > 0) results = effectsOnly; // 没有特效时保留全部，避免空列表
  }

  results.sort(function (a, b2) {
    return b2._rank - a._rank;
  });
  var seenNames = {};
  results = results.filter(function (r) {
    var key = normalizeForMatch(r.title.replace(/^【[^】]*】/, ""));
    if (seenNames[key]) return false;
    seenNames[key] = 1;
    return true;
  });
  // 字幕样式代理：把下载地址包成代理 URL，代理改写颜色/背景/粗细/字号后
  // 返回 ASS。压缩包不包（代理处理不了，留给 Rex 自己选集）。
  var useStyleProxy = firstText(p.styleProxy) !== "off";
  var styleBase =
    firstText(p.styleProxyBase) ||
    "https://rex-subtitle-style.vercel.app/api/style";
  var styleQuery =
    "&color=" +
    encodeURIComponent(firstText(p.subColor) || "white") +
    "&bg=" +
    encodeURIComponent(firstText(p.subBg) || "outline") +
    "&bold=" +
    encodeURIComponent(firstText(p.subBold) || "1") +
    "&size=" +
    encodeURIComponent(firstText(p.subSize) || "m");
  return results.slice(0, maxResults).map(function (r) {
    var url = r.url;
    var title = r.title;
    if (
      useStyleProxy &&
      /^https?:\/\//i.test(url) &&
      !/\.(zip|rar|7z)(\?|$)/i.test(url)
    ) {
      url =
        styleBase +
        (styleBase.indexOf("?") === -1 ? "?" : "&") +
        "u=" +
        encodeURIComponent(url) +
        styleQuery;
      title = title.replace("】", "·样式】");
    }
    return {
      id: r.id,
      title: title,
      lang: r.lang,
      count: r.count,
      url: url,
    };
  });
}

// 若字幕为压缩包，按季/集与语言从包内挑最合适的文件。
async function resolveSubtitleArchive(params) {
  var p = params || {};
  var files = [];
  try {
    files = JSON.parse(p.subtitleFiles || p.files || "[]");
  } catch (e) {
    files = [];
  }
  if (!Array.isArray(files) || files.length === 0) return null;

  var ctx = contextOf(p);
  var best = null;
  var bestScore = -Infinity;
  for (var i = 0; i < files.length; i++) {
    var file = files[i] || {};
    var name = firstText(file.name, file.path);
    var lang = detectLanguage({ name: name, languages: "" });
    var score = scoreItem(
      { name: name, ext: file.extension || "", score: 0 },
      ctx,
      lang,
      firstText(p.langPref) || "zh-Hans",
    );
    if (score > bestScore) {
      bestScore = score;
      best = file;
    }
  }
  return best ? best.path : null;
}
