// Renders the real picker (src/picker.ts) with results from the real
// matcher and dictionary, over entirely fictional tabs, so the README and
// store screenshots never contain anyone's actual browsing session.
// Needs a Chromium-family binary: set CHROMIUM=/path/to/chrome if it is
// not on PATH under a usual name.
import { build} from "esbuild";
import { execFileSync} from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile} from "node:fs/promises";
import { existsSync} from "node:fs";
import { tmpdir} from "node:os";
import { join} from "node:path";
import { pathToFileURL} from "node:url";

const tmp = await mkdtemp(join(tmpdir(), "tab-kensaku-shots-"));
const root = process.cwd();

await build({
stdin: {
contents:
'export { Matcher} from "./src/matcher.ts";\n' +
'export { CompactDictionary, Migemo} from "jsmigemo";\n',
resolveDir: root,
loader: "ts",
},
bundle: true, format: "esm", platform: "node", outfile: join(tmp, "core.mjs"),
});
await build({
stdin: {
contents:
'import { createPicker} from "./src/picker.ts";\n' +
"window.__createPicker = createPicker;\n",
resolveDir: root,
loader: "ts",
},
bundle: true, format: "iife", target: "firefox140", outfile: join(tmp, "picker.js"),
});

const { Matcher, CompactDictionary, Migemo} = await import(pathToFileURL(join(tmp, "core.mjs")));
const buf = await readFile("vendor/migemo-dict/migemo-compact-dict");
const migemo = new Migemo();
migemo.setDict(new CompactDictionary(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
const matcher = new Matcher({ pattern: (t) => migemo.query(t) || null});

// Fictional tabs on example domains; earlier in the list = more recent.
const fixtures = [
["週末の作業配信 - 動画サイト", "https://video.example.jp/watch/weekly", { audible: true}],
["ニコニコ漫画 - 今週の人気作品ランキング", "https://manga.example.jp/ranking", {}],
["札幌市中央区の天気 - 週間予報", "https://weather.example.jp/sapporo/chuo", {}],
["会議メモ（12月） - 共有ドキュメント", "https://docs.example.jp/meeting/december", { pinned: true}],
["Pull Requests - プロジェクト管理", "https://code.example.com/project/pulls", {}],
["ニコニコ漫画 - 新着エピソード一覧", "https://manga.example.jp/new", {}],
["薬屋のひとりごと 感想まとめ", "https://blog.example.jp/kusuriya", { otherWindow: true}],
["Kubernetes Documentation", "https://docs.example.com/kubernetes", {}],
["エスペラント入門 第3課 - 対格と前置詞", "https://learn.example.jp/esperanto/3", {}],
["ニコニコ静画 - 漫画特集ページ", "https://seiga.example.jp/manga-feature", { discarded: true}],
["カレンダー", "https://calendar.example.jp/", { pinned: true}],
["超かぐや姫！公式サイト", "https://movie.example.jp/kaguya", {}],
["角煮の作り方 - 料理レシピ", "https://recipe.example.jp/kakuni", { otherWindow: true}],
["Rust Programming Language", "https://www.example.com/rust", {}],
];
const tabs = fixtures.map(([title, url, flags], i) => ({
id: i + 1, title, url, aliases: [],
lastAccessed: 1_000_000 - i * 1000,
windowId: flags.otherWindow? 2: 1,
favIconUrl: "", pinned: false, audible: false, muted: false,
discarded: false, otherWindow: false, current: false,
aliasPattern: null, suggestedPattern: new URL(url).hostname,
...flags,
}));
const resultsFor = (q) =>
matcher.search(tabs, q, 50).map((r) => ({ tab: r.item, titleRanges: r.titleRanges}));

const pickerJs = await readFile(join(tmp, "picker.js"), "utf8");

function page(query) {
const data = { open: resultsFor(""), search: resultsFor(query)};
return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><title>記事ページ</title>
<style>
body { margin: 0; font-family: "Noto Sans CJK JP", sans-serif; color: #24242a; background: #f6f6f4;}
header { background: #fff; border-bottom: 1px solid #ddd; padding: 18px 48px; font-weight: 700; font-size: 20px;}
main { max-width: 760px; margin: 44px auto; background: #fff; padding: 40px 52px; border-radius: 8px;}
h1 { font-size: 28px; line-height: 1.5;}
p { line-height: 2; color: #444;}
.meta { color: #888; font-size: 13px;}
</style></head><body>
<header>サンプルニュース</header>
<main>
<div class="meta">テクノロジー / ブラウザ</div>
<h1>タブをたくさん開く人のための、キーボード中心のブラウジング入門</h1>
<p>調べものをしていると、タブはあっという間に増えていきます。あとで読むつもりの記事、比較中の商品ページ、開きっぱなしのドキュメント。必要なタブがどこにあるのか分からなくなるのは、よくあることです。</p>
<p>コマンドランチャ式のタブピッカーは、タイトルの一部を打つだけで目的のタブへ飛べる仕組みです。日本語のタイトルにローマ字のまま当たれば、IME を切り替える手間もなくなります。</p>
<p>この記事では、日常のブラウジングを少しだけ速くする小さな工夫をいくつか紹介します。</p>
</main>
<script>
const DATA = ${JSON.stringify(data)};
window.browser = { runtime: { sendMessage: async (msg) =>
msg.type === "open"
? { sessionId: "screenshot", dictReady: true, results: DATA.open}
: { dictReady: true, results: DATA.search}}};
</script>
<script>${pickerJs}</script>
<script>
window.__createPicker(document.body, { variant: "overlay", close: () => {}});
const query = ${JSON.stringify(query)};
if (query) setTimeout(() => {
const input = document.querySelector(".tk-input");
input.value = query;
input.dispatchEvent(new Event("input", { bubbles: true}));
}, 60);
</script>
</body></html>`;
}

const chromium =
process.env.CHROMIUM ||
["chromium", "chromium-browser", "google-chrome", "google-chrome-stable"].find((name) => {
try { execFileSync("which", [name], { stdio: "ignore"}); return true;} catch { return false;}
});
if (!chromium || (chromium.includes("/") &&!existsSync(chromium))) {
console.error("No Chromium found. Set CHROMIUM=/path/to/chrome and retry.");
process.exit(1);
}

await mkdir("docs/screenshots", { recursive: true});
for (const [name, query] of [["search", "niko manga"], ["mru", ""]]) {
const html = join(tmp, `${name}.html`);
await writeFile(html, page(query));
execFileSync(chromium, [
"--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
`--user-data-dir=${join(tmp, "profile-" + name)}`,
"--window-size=1280,800", "--virtual-time-budget=3000",
`--screenshot=${join(root, "docs/screenshots", name + ".png")}`,
pathToFileURL(html).href,
], { stdio: "inherit"});
console.log(`docs/screenshots/${name}.png`);
}
