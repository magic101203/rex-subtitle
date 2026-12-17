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

const requestedUrls = [];
const sandbox = {
  console,
  Widget: {
    http: {
      get: async (url) => {
        requestedUrls.push(url);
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

  const results = await sandbox.loadSubtitle({
    seriesName: "生万物",
    type: "tv",
    season: 1,
    episode: 2,
    langPref: "zh-Hans",
    maxResults: "20",
  });

  console.log("请求次数:", requestedUrls.length);
  console.log(
    "查询词:",
    requestedUrls.map((u) => decodeURIComponent(u.split("name=")[1])),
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

  console.log("全部测试通过");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
