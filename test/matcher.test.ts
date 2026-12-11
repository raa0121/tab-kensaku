import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CompactDictionary, Migemo } from "jsmigemo";
import { Matcher, type SearchItem } from "../src/matcher";

const buf = readFileSync(new URL("../../vendor/migemo-dict/migemo-compact-dict", import.meta.url));
const migemo = new Migemo();
migemo.setDict(new CompactDictionary(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
const matcher = new Matcher({ pattern: (t) => migemo.query(t) || null });

let seq = 0;
function tab(title: string, url: string, aliases: string[] = []): SearchItem {
  // Later fixtures are more recent, so MRU expectations stay readable.
  seq += 1000;
  return { id: seq / 1000, title, url, lastAccessed: seq, aliases };
}

const tabs = [
  tab("ニコニコ漫画", "https://manga.nicovideo.jp/"),
  tab("しぐれうい - YouTube", "https://www.youtube.com/@ui_shig"),
  tab("【雑談】しぐれうい配信中 - YouTube", "https://www.youtube.com/watch?v=abc"),
  tab("橘紬希 - YouTube", "https://www.youtube.com/@tachibana", ["tsumugi", "tachimugi"]),
  tab("猫魔しろあ", "https://www.youtube.com/@nekoma"),
  tab("GitHub Pull Requests", "https://github.com/pulls"),
  tab("札幌市中央区の天気", "https://tenki.jp/forecast/1/2/"),
  tab("天気予報 - Yahoo!天気", "https://weather.yahoo.co.jp/"),
  tab("YouTube", "https://www.youtube.com/"),
  tab("Hacker News", "https://news.ycombinator.com/"),
  tab("commands - Mozilla | MDN", "https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons"),
  tab("カレンダー", "https://calendar.google.com/"),
  tab("会議メモ - Google ドキュメント", "https://docs.google.com/document/d/xyz"),
  tab("薬屋のひとりごと", "https://example.jp/kusuriya"),
  tab("エスペラント入門", "https://example.jp/esperanto"),
  tab("Kubernetes Documentation", "https://kubernetes.io/docs/"),
  tab("Rust Programming Language", "https://www.rust-lang.org/"),
  tab("検索結果 - Google", "https://www.google.com/search?q=x"),
  tab("超かぐや姫！公式サイト", "https://example.jp/kaguya"),
  tab("Ｆｉｒｅｆｏｘ まとめ", "https://example.jp/firefox"),
];

const titles = (q: string) => matcher.search(tabs, q).map((r) => r.item.title);
const top = (q: string) => titles(q)[0];

test("empty query is pure MRU", () => {
  assert.deepEqual(titles("").slice(0, 3), ["Ｆｉｒｅｆｏｘ まとめ", "超かぐや姫！公式サイト", "検索結果 - Google"]);
});

test("romaji tokens reach Japanese titles", () => {
  assert.equal(top("niko manga"), "ニコニコ漫画");
  assert.equal(top("nikoniko"), "ニコニコ漫画");
  assert.equal(top("sapporo"), "札幌市中央区の天気");
  assert.equal(top("shigure"), "しぐれうい - YouTube");
  assert.equal(top("shigure haishin"), "【雑談】しぐれうい配信中 - YouTube");
  assert.equal(top("zatsudan"), "【雑談】しぐれうい配信中 - YouTube");
  assert.equal(top("kusuriya"), "薬屋のひとりごと");
  assert.equal(top("kaguya"), "超かぐや姫！公式サイト");
  assert.equal(top("kensaku"), "検索結果 - Google");
  assert.equal(top("kaigi"), "会議メモ - Google ドキュメント");
  assert.equal(top("tenki"), "天気予報 - Yahoo!天気");
  assert.ok(titles("tenki").includes("札幌市中央区の天気"));
});

test("proper nouns the dictionary happens to cover", () => {
  assert.equal(top("tachibana"), "橘紬希 - YouTube");
  assert.equal(top("nekoma"), "猫魔しろあ");
  assert.equal(top("shiroa"), "猫魔しろあ");
});

test("aliases cover what migemo cannot know", () => {
  assert.equal(top("tsumugi"), "橘紬希 - YouTube");
  // tachimugi is not a reading of anything; only the alias can find it.
  assert.equal(top("tachimugi"), "橘紬希 - YouTube");
});

test("direct fuzzy", () => {
  assert.equal(top("ghpr"), "GitHub Pull Requests");
  assert.equal(top("kube"), "Kubernetes Documentation");
  assert.equal(top("mdn"), "commands - Mozilla | MDN");
  assert.equal(top("firefox"), "Ｆｉｒｅｆｏｘ まとめ"); // NFKC full-width
  assert.equal(top("nicovideo"), "ニコニコ漫画"); // URL
});

test("Japanese input", () => {
  assert.equal(top("漫画"), "ニコニコ漫画");
  assert.equal(top("ニコ漫画"), "ニコニコ漫画"); // subsequence, skipping ニコ
  assert.equal(top("にこにこ"), "ニコニコ漫画"); // hiragana/katakana folding
  assert.equal(top("札幌"), "札幌市中央区の天気");
  assert.equal(top("配信"), "【雑談】しぐれうい配信中 - YouTube");
});

test("short query does not explode into kanji", () => {
  const ka = titles("ka");
  assert.equal(ka[0], "カレンダー");
  // 会・画・談・結 all read "ka" in the dictionary; none may outrank kana.
  for (const noise of ["会議メモ - Google ドキュメント", "ニコニコ漫画", "検索結果 - Google"]) {
    const i = ka.indexOf(noise);
    assert.ok(i === -1 || i > ka.indexOf("超かぐや姫！公式サイト"), `${noise} at ${i} in ${ka}`);
  }
  assert.ok(titles("ui").slice(0, 2).includes("しぐれうい - YouTube"));
});

test("tokens are AND", () => {
  assert.deepEqual(titles("niko sapporo"), []);
  assert.equal(top("youtube shigure"), "しぐれうい - YouTube");
});

test("highlight ranges point into the original title", () => {
  const [r] = matcher.search(tabs, "sapporo");
  assert.deepEqual(r.titleRanges, [[0, 2]]);
  const [n] = matcher.search(tabs, "niko manga");
  assert.deepEqual(n.titleRanges, [[0, 2], [4, 6]]);
});

test("without a dictionary, direct fuzzy still works", () => {
  const bare = new Matcher(null);
  assert.equal(bare.search(tabs, "ghpr")[0].item.title, "GitHub Pull Requests");
  assert.equal(bare.search(tabs, "漫画")[0].item.title, "ニコニコ漫画");
});

test("limit and speed on a large tab set", () => {
  const many = Array.from({ length: 500 }, (_, i) => ({
    id: i, title: `記事 ${i} - 札幌のニュースと天気`, url: `https://example.jp/${i}`,
    lastAccessed: i, aliases: [],
  }));
  const t0 = performance.now();
  const res = matcher.search(many, "sapporo tenki");
  const ms = performance.now() - t0;
  assert.equal(res.length, 50);
  assert.ok(ms < 500, `500 tabs took ${ms}ms`);
});
