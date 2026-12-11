import { test } from "node:test";
import assert from "node:assert/strict";

// background.ts registers its listeners on import, so the browser mock has
// to be in place first and the import has to be dynamic.
const g = globalThis as any;
let onMessage: (msg: any, sender: any) => Promise<any>;
const removed: number[] = [];
const browserTabs = [
  { id: 1, windowId: 1, title: "ニコニコ漫画", url: "https://example.jp/1", pinned: false, incognito: false, lastAccessed: 300, active: true },
  { id: 2, windowId: 1, title: "GitHub Pull Requests", url: "https://example.jp/2", pinned: false, incognito: false, lastAccessed: 200, active: false },
  { id: 3, windowId: 1, title: "ニコニコ静画", url: "https://example.jp/3", pinned: false, incognito: false, lastAccessed: 100, active: false },
];
g.browser = {
  runtime: {
    getURL: (p: string) => p,
    onMessage: { addListener: (fn: any) => { onMessage = fn; } },
  },
  storage: { local: { get: async () => ({}), set: async () => {} } },
  commands: { onCommand: { addListener: () => {} } },
  tabs: {
    query: async () => browserTabs,
    remove: async (id: number) => { removed.push(id); },
  },
};
// No dictionary in this test: direct fuzzy is enough, and the load failure
// is expected rather than a test error.
g.fetch = async () => { throw new Error("no dictionary in tests"); };
const consoleError = console.error;
console.error = () => {};
await import("../src/background");
await new Promise((r) => setTimeout(r, 10));
console.error = consoleError;

const sender = { tab: browserTabs[0] };

test("current tab is hidden from the empty query but searchable", async () => {
  const open = await onMessage({ type: "open" }, sender);
  assert.deepEqual(open.results.map((r: any) => r.tab.id), [2, 3]);

  const spaces = await onMessage({ type: "search", sessionId: open.sessionId, query: "   " }, sender);
  assert.deepEqual(spaces.results.map((r: any) => r.tab.id), [2, 3]);

  const hit = await onMessage({ type: "search", sessionId: open.sessionId, query: "ニコ" }, sender);
  const current = hit.results.find((r: any) => r.tab.id === 1);
  assert.ok(current, "current tab appears once a query is typed");
  assert.equal(current.tab.current, true);
  assert.ok(hit.results.every((r: any) => r.tab.id === 1 || r.tab.current === false));
});

test("closing the current tab drops it from the session", async () => {
  const open = await onMessage({ type: "open" }, sender);
  await onMessage({ type: "closeTab", sessionId: open.sessionId, tabId: 1 }, sender);
  assert.deepEqual(removed, [1]);
  const hit = await onMessage({ type: "search", sessionId: open.sessionId, query: "ニコ" }, sender);
  assert.deepEqual(hit.results.map((r: any) => r.tab.id), [3]);
});
