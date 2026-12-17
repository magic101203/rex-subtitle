// 本地测试：用桩数据模拟 Rex 的 Widget.http，验证匹配与排序逻辑。
// 运行：node test.js
const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

const sample = {
  code: 0,
  result: "ok",
  data: [
    {
      gcid: "G1",
      cid: "C1",
      name: "生万物.S01E02.简体中文.srt",
      simple_name: "生万物",
      url: "https://subtitle.v.geilijiasu.com/a.srt",
      ext: "srt",
      languages: ["zh"],
      score: 8,
    },
    {
      gcid: "G2",
      cid: "C2",
      name: "生万物.S01E03.简体中文.srt",
      simple_name: "生万物",
      url: "https://subtitle.v.geilijiasu.com/b.srt",
      ext: "srt",
      languages: ["zh"],
      score: 99,
    },
    {
      gcid: "G3",
      cid: "C3",
      name: "生万物 第2集 中英双语.ass",
      simple_name: "生万物",
      url: "https://subtitle.v.geilijiasu.com/c.ass",
      ext: "ass",
      languages: ["zh", "en"],
      score: 5,
    },
    {
      gcid: "G4",
      cid: "C4",
      name: "生万物.S01E02.繁體中文.srt",
      simple_name: "生万物",
      url: "http://subtitle.v.geilijiasu.com/d.srt",
      ext: "srt",
      languages: ["zh-Hant"],
      score: 50,
    },
    {
      gcid: "G5",
      cid: "C5",
      name: "生万物.S01E02.english.srt",
      simple_name: "生万物",
      url: "https://subtitle.v.geilijiasu.com/e.srt",
      ext: "srt",
      languages: ["en"],
      score: 90,
    },
    {
      gcid: "G1",
      cid: "C1",
      name: "生万物.S01E02.简体中文.srt",
      simple_name: "生万物",
      url: "https://subtitle.v.geilijiasu.com/a.srt",
      ext: "srt",
      languages: ["zh"],
      score: 8,
    },
    {
      gcid: "G6",
      cid: "C6",
      name: "不支持的格式.zip",
      simple_name: "生万物",
      url: "https://subtitle.v.geilijiasu.com/f.zip",
      ext: "zip",
      languages: ["zh"],
      score: 100,
    },
  ],
};

// OpenSubtitles 桩数据（默认空，个别用例临时填充）
let openSubtitlesSample = [];

// 射手网桩数据：搜索返回一条简中特效字幕，详情 filelist 含多集多语言
const assrtSearchSample = {
  status: 0,
  sub: {
    result: "succeed",
    subs: [
        {
          id: 101,
          native_name: "生万物",
          videoname: "Sheng.Wan.Wu.S01E02.WEB-DL",
          subtype: "ass",
          lang: { desc: "简体中文", langlist: { langchs: true } },
          vote_score: 9,
        },
        {
          id: 101,
          native_name: "生万物",
          videoname: "Sheng.Wan.Wu.S01E02.WEB-DL",
          subtype: "ass",
          lang: { desc: "简体中文", langlist: { langchs: true } },
          vote_score: 9,
        },
    ],
  },
};
const assrtDetailSample = {
  status: 0,
  sub: {
    result: "succeed",
    subs: [
        {
          id: 101,
          filelist: [
            {
              f: "生万物.S01E01.简体中文.特效.ass",
              url: "https://assrt.example/e01.ass",
              s: 100,
            },
            {
              f: "生万物.S01E02.english.srt",
              url: "https://assrt.example/e02.eng.srt",
              s: 90,
            },
            {
              f: "生万物.S01E02.简体中文.特效.ass",
              url: "https://assrt.example/e02.chs.ass",
              s: 110,
            },
          ],
        },
    ],
  },
};

const requestedUrls = [];
const sandbox = {
  console,
  Widget: {
    http: {
      get: async (url) => {
        requestedUrls.push(url);
        if (url.includes("api.assrt.net/v1/sub/search")) {
          return { data: JSON.stringify(assrtSearchSample) };
        }
        if (url.includes("api.assrt.net/v1/sub/detail")) {
          return { data: JSON.stringify(assrtDetailSample) };
        }
        if (url.includes("rest.opensubtitles.org")) {
          return { data: JSON.stringify(openSubtitlesSample) };
        }
        return { data: JSON.stringify(sample) };
      },
    },
  },
};
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(__dirname + "/magic-subtitle.js", "utf8"),
  sandbox,
);

(async () => {
  assert.strictEqual(sandbox.WidgetMetadata.id, "magic.subtitle");
  assert.strictEqual(sandbox.WidgetMetadata.modules[0].type, "subtitle");
  assert.strictEqual(
    sandbox.WidgetMetadata.modules[0].functionName,
    "loadSubtitle",
  );
  // v1.6.0：版本、默认特效优先、射手 Token 与样式代理参数
  assert.strictEqual(sandbox.WidgetMetadata.version, "1.6.0");
  const gp = Object.fromEntries(
    sandbox.WidgetMetadata.globalParams.map((x) => [x.name, x]),
  );
  assert.strictEqual(gp.styleProxy.value, "on");
  assert.strictEqual(gp.subColor.value, "white");
  assert.strictEqual(gp.subBg.value, "outline");
  assert.strictEqual(gp.subBold.value, "1");
  assert.strictEqual(gp.subSize.value, "m");
  assert.ok(gp.styleProxyBase.value.includes("/api/style"));
  const styleParam = sandbox.WidgetMetadata.globalParams.find(
    (p) => p.name === "subtitleStyle",
  );
  assert.strictEqual(styleParam.value, "effects");
  const tokenParam = sandbox.WidgetMetadata.globalParams.find(
    (p) => p.name === "assrtToken",
  );
  assert.ok(tokenParam && tokenParam.type === "input", "应有 assrtToken 参数");

  const results = await sandbox.loadSubtitle({
    seriesName: "生万物",
    type: "tv",
    season: 1,
    episode: 2,
    langPref: "zh-Hans",
    subtitleStyle: "any", // 旧排序逻辑回归测试固定为不限风格
    styleProxy: "off", // 旧断言查原 url 后缀，关闭样式代理
    maxResults: "20",
  });

  console.log("请求次数:", requestedUrls.length);
  console.log(
    "迅雷查询词:",
    requestedUrls
      .filter((u) => u.includes("xunlei"))
      .map((u) => decodeURIComponent(u.split("name=")[1])),
  );
  results.forEach((r, i) => console.log(i + 1, r.lang, r.title, r.url));

  // 去重 + 过滤 zip 后剩 5 条
  assert.strictEqual(results.length, 5);
  // 简中且集数正确应排第一
  assert.ok(results[0].title.includes("简中"), "第一条应为简中");
  assert.ok(results[0].url.endsWith("a.srt"));
  // 集数不匹配的应排最后
  assert.ok(
    results[results.length - 1].url.endsWith("b.srt"),
    "错集字幕应排最后",
  );
  // http 直链升级为 https
  assert.ok(results.every((r) => r.url.startsWith("https://")));

  const picked = await sandbox.resolveSubtitleArchive({
    season: 1,
    episode: 2,
    seriesName: "生万物",
    subtitleFiles: JSON.stringify([
      { path: "Season 1/E01.chs.srt", name: "E01.chs.srt", extension: "srt" },
      { path: "Season 1/E02.chs.srt", name: "E02.chs.srt", extension: "srt" },
      { path: "Season 1/E02.eng.srt", name: "E02.eng.srt", extension: "srt" },
    ]),
  });
  console.log("压缩包选集:", picked);
  assert.strictEqual(picked, "Season 1/E02.chs.srt");

  // v1.4.0：动漫集数命名与中文季数识别
  assert.strictEqual(
    sandbox.episodeOfName("[字幕组] 葬送的芙莉莲 - 01 [1080p].ass"),
    1,
  );
  assert.strictEqual(sandbox.episodeOfName("某番 [12v2].ass"), 12);
  assert.strictEqual(sandbox.episodeOfName("某番【03】简中.ass"), 3);
  assert.strictEqual(sandbox.episodeOfName("电影 [2024] [1080p].srt"), 0);
  assert.strictEqual(sandbox.episodeOfName("某番 - 01-12 合集.ass"), 0);
  assert.strictEqual(sandbox.seasonOfName("庆余年第二季 第1集.srt"), 2);
  assert.strictEqual(sandbox.seasonOfName("Show Season 3 E01.srt"), 3);
  assert.strictEqual(
    sandbox.detectLanguage({ name: "某番 简日.ass", languages: [] }).kind,
    "bilingual",
  );

  // v1.6.0：无 Token 时跳过射手源（不发请求、结果无射手网）
  const assrtCallsBefore = requestedUrls.filter((u) =>
    u.includes("api.assrt.net"),
  ).length;
  assert.strictEqual(assrtCallsBefore, 0, "无 Token 不应请求射手网");
  assert.ok(
    results.every((r) => !r.title.includes("射手网")),
    "无 Token 结果不应含射手网",
  );

  // v1.6.0：有 Token 时射手特效字幕排前，且从 filelist 挑中正确集数简中 ass
  const assrtResults = await sandbox.loadSubtitle({
    seriesName: "生万物",
    type: "tv",
    season: 1,
    episode: 2,
    langPref: "zh-Hans",
    assrtToken: "testtoken1234567890testtoken1234",
    styleProxy: "off",
    maxResults: "20",
  });
  console.log("射手源第一条:", assrtResults[0].title, assrtResults[0].url);
  assert.ok(assrtResults[0].title.includes("射手网"), "射手字幕应排第一");
  assert.ok(assrtResults[0].title.includes("特效"), "射手字幕应标特效");
  assert.ok(
    assrtResults[0].url.endsWith("e02.chs.ass"),
    "应从 filelist 挑中 S01E02 简中 ass",
  );
  // 搜索去重：同一 id 只取一次详情
  assert.strictEqual(
    requestedUrls.filter((u) => u.includes("api.assrt.net/v1/sub/detail"))
      .length,
    1,
    "同一射手 id 只应取一次详情",
  );

  // v1.6.0：OpenSubtitles 并行搜索——迅雷已有好结果时 OS 结果仍参与排序
  openSubtitlesSample = [
    {
      IDSubtitleFile: "999",
      SubFileName: "生万物.S01E02.简体中文.srt",
      MovieReleaseName: "生万物 S01E02",
      SubFormat: "srt",
      SubDownloadLink: "https://opensubtitles.example/os.srt",
      SubDownloadsCnt: "1234",
    },
  ];
  const parallelResults = await sandbox.loadSubtitle({
    seriesName: "生万物",
    type: "tv",
    season: 1,
    episode: 2,
    langPref: "zh-Hans",
    subtitleStyle: "any",
    styleProxy: "off",
    maxResults: "20",
  });
  openSubtitlesSample = [];
  console.log("并行源第一条:", parallelResults[0].title);
  assert.ok(
    parallelResults.some((r) => r.title.includes("OpenSubtitles")),
    "OpenSubtitles 应并行参与结果",
  );
  assert.ok(
    parallelResults[0].title.includes("OpenSubtitles"),
    "同等质量 OpenSubtitles 应排在迅雷兜底结果之前",
  );

  // v1.6.0：样式代理包装 URL（默认开启，含样式参数与标题标记）
  const styledResults = await sandbox.loadSubtitle({
    seriesName: "生万物",
    type: "tv",
    season: 1,
    episode: 2,
    langPref: "zh-Hans",
    subtitleStyle: "any",
    subColor: "yellow",
    subBg: "box",
    subBold: "0",
    subSize: "l",
    maxResults: "20",
  });
  assert.ok(
    styledResults[0].url.startsWith(
      "https://rex-subtitle-style.vercel.app/api/style?u=",
    ),
    "默认应包样式代理 URL",
  );
  assert.ok(styledResults[0].url.includes("color=yellow"));
  assert.ok(styledResults[0].url.includes("bg=box"));
  assert.ok(styledResults[0].url.includes("bold=0"));
  assert.ok(styledResults[0].url.includes("size=l"));
  assert.ok(
    decodeURIComponent(styledResults[0].url).includes("a.srt"),
    "代理 u 参数应为原字幕地址",
  );
  assert.ok(styledResults[0].title.includes("·样式】"), "标题应标样式");

  // v1.6.0：压缩包 URL 不包代理，普通字幕照常包
  openSubtitlesSample = [
    {
      IDSubtitleFile: "1000",
      SubFileName: "生万物.S01E02.简体中文.srt",
      MovieReleaseName: "生万物 S01E02",
      SubFormat: "srt", // 下载链接是 zip 包（OpenSubtitles 常见）
      SubDownloadLink: "https://opensubtitles.example/pack.zip",
      SubDownloadsCnt: "10",
    },
  ];
  const zipResults = await sandbox.loadSubtitle({
    seriesName: "生万物",
    type: "tv",
    season: 1,
    episode: 2,
    langPref: "zh-Hans",
    subtitleStyle: "any",
    maxResults: "20",
  });
  openSubtitlesSample = [];
  const zipItem = zipResults.find((r) => r.url.includes("pack.zip"));
  assert.ok(zipItem, "zip 下载链接结果应存在");
  assert.strictEqual(
    zipItem.url,
    "https://opensubtitles.example/pack.zip",
    "zip 不应包样式代理",
  );
  assert.ok(
    zipResults.some((r) => r.url.includes("/api/style?u=")),
    "非压缩包结果应包样式代理",
  );

  // v1.6.0：样式代理纯函数
  const { transformSubtitle, isPrivateHost } = require("./api/style.js");
  const assSample = [
    "[Script Info]",
    "Title: test",
    "PlayResX: 1920",
    "PlayResY: 1080",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,0,2,20,20,40,1",
    "Style: Sign,Arial,36,&H0000FF00,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,0,8,20,20,40,1",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    "Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,{\\pos(960,900)}你好，世界",
  ].join("\n");
  const styledAss = transformSubtitle(assSample, {
    color: "yellow",
    bg: "box",
    bold: "1",
    size: "l",
  });
  assert.ok(styledAss.includes("&H0000FFFF"), "ASS 应改黄色");
  assert.ok(styledAss.includes(",3,1,0,2,20,20,40,1"), "box 应 BorderStyle=3");
  assert.ok(styledAss.includes("&H80000000"), "box 背景应半透明黑");
  assert.ok(/Style: Default,Arial,57\.6,/.test(styledAss), "字号应按 1.2 缩放");
  assert.ok(styledAss.includes("\\pos(960,900)"), "特效定位应保留");
  const plainAss = transformSubtitle(assSample, {
    color: "cyan",
    bg: "none",
    bold: "0",
    size: "m",
  });
  assert.ok(plainAss.includes("&H00FFFF00"), "ASS 应改青色");
  assert.ok(/,0,0,0,0,100,100,0,0,1,0,0,2,/.test(plainAss), "none 应无描边不加粗");

  const srtSample = [
    "1",
    "00:00:01,000 --> 00:00:03,500",
    "<b>你好</b>",
    "第二行",
    "",
    "2",
    "00:01:02,250 --> 00:01:04,000",
    "再见",
    "",
  ].join("\n");
  const srtAss = transformSubtitle(srtSample, {
    color: "pink",
    bg: "outline",
    bold: "1",
    size: "xl",
  });
  assert.ok(srtAss.includes("[V4+ Styles]"), "SRT 应转 ASS 样式段");
  assert.ok(srtAss.includes("&H00B469FF"), "SRT 转 ASS 应含粉色");
  assert.ok(srtAss.includes(",78,"), "xl 字号应为 78");
  assert.ok(
    srtAss.includes("Dialogue: 0,0:00:01.00,0:00:03.50,Default,,0,0,0,,{\\c&HB469FF&\\b1}你好\\N第二行"),
    "SRT 时间轴/多行/去标签应正确",
  );
  assert.ok(srtAss.includes("0:01:02.25"), "SRT 分钟时间轴应正确");

  const vttAss = transformSubtitle(
    "WEBVTT\n\n00:01.000 --> 00:02.000\nhello\n",
    { color: "green", bg: "outline", bold: "1", size: "s" },
  );
  assert.ok(vttAss.includes("&H0000FF00") && vttAss.includes("hello"));

  assert.ok(isPrivateHost("localhost") && isPrivateHost("192.168.1.1"));
  assert.ok(isPrivateHost("172.20.0.1") && isPrivateHost("::1"));
  assert.ok(!isPrivateHost("assrt.net") && !isPrivateHost("8.8.8.8"));

  console.log("全部测试通过");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
