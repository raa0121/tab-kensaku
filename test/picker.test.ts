import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createPicker } from "../src/picker";
import type { TabInfo, TabResult } from "../src/types";

const dom = new JSDOM("<!DOCTYPE html><body></body>");
const g = globalThis as any;
g.window = dom.window;
g.document = dom.window.document;
g.HTMLElement = dom.window.HTMLElement;
g.InputEvent = dom.window.InputEvent;
dom.window.HTMLElement.prototype.scrollIntoView = () => {};

function makeTab(id: number, title: string, extra: Partial<TabInfo> = {}): TabInfo {
  return {
    id, title, url: `https://example.jp/${id}`, lastAccessed: id, aliases: [],
    windowId: 1, favIconUrl: "", pinned: false, audible: false, muted: false,
    discarded: false, otherWindow: false, current: false, aliasPattern: null,
    suggestedPattern: `example.jp/${id}`, ...extra,
  };
}

const all: TabResult[] = [
  { tab: makeTab(1, "ニコニコ漫画", { pinned: true }), titleRanges: [[0, 2]] },
  { tab: makeTab(2, "しぐれうい配信中", { audible: true, otherWindow: true }), titleRanges: [] },
  { tab: makeTab(3, "GitHub Pull Requests", { discarded: true }), titleRanges: [] },
];

function setup(initial: TabResult[] = all) {
  document.body.replaceChildren();
  const sent: any[] = [];
  let tabs = [...initial];
  g.browser = {
    runtime: {
      sendMessage: async (msg: any) => {
        sent.push(msg);
        if (msg.type === "open") return { sessionId: "s1", dictReady: true, results: tabs };
        if (msg.type === "search") return { dictReady: true, results: msg.query ? tabs.slice(0, 1) : tabs };
        if (msg.type === "closeTab") tabs = tabs.filter((t) => t.tab.id !== msg.tabId);
        return {};
      },
    },
  };
  let closed = 0;
  const picker = createPicker(document.body, { variant: "overlay", close: () => closed++ });
  const key = (init: KeyboardEventInit & { key: string }) => {
    const input = document.querySelector(".tk-input") as HTMLInputElement;
    input.dispatchEvent(new dom.window.KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
  };
  return { sent, key, picker, closedCount: () => closed };
}

const tick = () => new Promise((r) => setTimeout(r, 10));

test("renders rows, badges and highlights", async () => {
  setup();
  await tick();
  const rows = document.querySelectorAll(".tk-row");
  assert.equal(rows.length, 3);
  assert.equal(document.querySelector(".tk-row mark")?.textContent, "ニコ");
  const text = document.body.textContent ?? "";
  for (const badge of ["ピン", "音声", "別ウィンドウ", "破棄済み"]) assert.ok(text.includes(badge), badge);
  assert.ok(document.querySelector(".tk-row.tk-selected")?.textContent?.includes("ニコニコ漫画"));
});

test("keyboard navigation and activation", async () => {
  const { sent, key, closedCount } = setup();
  await tick();
  key({ key: "n", ctrlKey: true });
  assert.ok(document.querySelector(".tk-selected")?.textContent?.includes("しぐれうい"));
  key({ key: "k", ctrlKey: true });
  assert.ok(document.querySelector(".tk-selected")?.textContent?.includes("ニコニコ"));
  key({ key: "PageDown" });
  assert.ok(document.querySelector(".tk-selected")?.textContent?.includes("GitHub"));
  key({ key: "Enter" });
  await tick();
  assert.deepEqual(sent.at(-1), { type: "activate", tabId: 3, windowId: 1 });
  assert.equal(closedCount(), 1);
});

test("IME composition does not trigger Enter or Esc", async () => {
  const { sent, key, closedCount } = setup();
  await tick();
  key({ key: "Enter", isComposing: true } as any);
  key({ key: "Escape", isComposing: true } as any);
  await tick();
  assert.equal(sent.filter((m) => m.type === "activate").length, 0);
  assert.equal(closedCount(), 0);
  key({ key: "Escape" });
  assert.equal(closedCount(), 1);
});

test("Ctrl+D closes the selected tab and keeps the picker open", async () => {
  const { sent, key, closedCount } = setup();
  await tick();
  key({ key: "d", ctrlKey: true });
  await tick();
  assert.ok(sent.some((m) => m.type === "closeTab" && m.tabId === 1));
  assert.equal(document.querySelectorAll(".tk-row").length, 2);
  assert.equal(closedCount(), 0);
});

test("F2 alias editor saves pattern and words", async () => {
  const { sent, key } = setup();
  await tick();
  key({ key: "F2" });
  const inputs = document.querySelectorAll(".tk-editor input");
  assert.equal(inputs.length, 2);
  assert.equal((inputs[0] as HTMLInputElement).value, "example.jp/1");
  (inputs[1] as HTMLInputElement).value = "nikomanga ニコ漫画";
  inputs[1].dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  await tick();
  const save = sent.find((m) => m.type === "saveAlias");
  assert.equal(save.pattern, "example.jp/1");
  assert.deepEqual(save.words, ["nikomanga", "ニコ漫画"]);
  assert.ok(document.querySelector(".tk-row"));
});

test("current tab gets a badge, Enter just closes, F2 still works", async () => {
  const current: TabResult[] = [
    { tab: makeTab(9, "いま見ているページ", { current: true }), titleRanges: [] },
    ...all,
  ];
  const { sent, key, closedCount } = setup(current);
  await tick();
  assert.ok(document.querySelector(".tk-selected")?.textContent?.includes("現在"));
  key({ key: "F2" });
  const inputs = document.querySelectorAll(".tk-editor input");
  assert.equal((inputs[0] as HTMLInputElement).value, "example.jp/9");
  (inputs[1] as HTMLInputElement).value = "ima";
  inputs[1].dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  await tick();
  assert.ok(sent.some((m) => m.type === "saveAlias" && m.pattern === "example.jp/9"));
  key({ key: "Enter" });
  await tick();
  assert.equal(sent.filter((m) => m.type === "activate").length, 0);
  assert.equal(closedCount(), 1);
});
