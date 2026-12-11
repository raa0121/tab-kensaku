import { CompactDictionary, Migemo } from "jsmigemo";
import { Matcher } from "./matcher";
import type { OpenResponse, Request, SearchResponse, TabInfo, TabResult } from "./types";

const matcher = new Matcher(null);
let dictReady = false;

async function loadDict(): Promise<void> {
  const res = await fetch(browser.runtime.getURL("migemo-compact-dict"));
  const migemo = new Migemo();
  migemo.setDict(new CompactDictionary(await res.arrayBuffer()));
  matcher.setMigemo({ pattern: (token) => migemo.query(token) || null });
  dictReady = true;
}
loadDict().catch((e) => console.error("tab-kensaku: dictionary load failed", e));

interface Alias {
  pattern: string;
  words: string[];
}

let aliases: Alias[] = [];
const aliasesLoaded = browser.storage.local.get("aliases").then((data) => {
  if (Array.isArray(data.aliases)) aliases = data.aliases;
});

function hostPath(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname + u.pathname + u.search;
  } catch {
    return url;
  }
}

function suggestedPattern(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname + (u.pathname === "/" ? "" : u.pathname);
  } catch {
    return url;
  }
}

function applyAliases(tab: TabInfo): void {
  const target = hostPath(tab.url);
  // Longest matching prefix wins, so a channel alias beats a site alias.
  const hit = aliases
    .filter((a) => a.pattern && target.startsWith(a.pattern))
    .sort((a, b) => b.pattern.length - a.pattern.length)[0];
  tab.aliases = hit ? hit.words : [];
  tab.aliasPattern = hit ? hit.pattern : null;
}

interface Context {
  currentTabId: number | null;
  windowId: number | null;
  incognito: boolean;
}

interface Session {
  tabs: TabInfo[];
  createdAt: number;
}

const sessions = new Map<string, Session>();
const pendingContexts = new Map<string, Context>();
let lastCommandContext: { context: Context; at: number } | null = null;

async function snapshot(context: Context): Promise<TabInfo[]> {
  await aliasesLoaded;
  const tabs = await browser.tabs.query({});
  return tabs
    .filter((t) => t.id !== undefined && t.incognito === context.incognito)
    .map((t) => {
      const info: TabInfo = {
        id: t.id!,
        title: t.title || t.url || "(無題)",
        url: t.url || "",
        lastAccessed: t.lastAccessed ?? 0,
        aliases: [],
        windowId: t.windowId,
        favIconUrl: t.favIconUrl || "",
        pinned: t.pinned,
        audible: !!t.audible,
        muted: !!t.mutedInfo?.muted,
        discarded: !!t.discarded,
        otherWindow: context.windowId !== null && t.windowId !== context.windowId,
        current: t.id === context.currentTabId,
        aliasPattern: null,
        suggestedPattern: suggestedPattern(t.url || ""),
      };
      applyAliases(info);
      return info;
    });
}

function runSearch(session: Session, query: string): TabResult[] {
  // The current tab would head the MRU list and break Alt+K + Enter as a
  // bounce to the previous tab, so it only joins once a query is typed
  // (which is also what makes F2 aliases work on the page being viewed).
  const tabs = query.trim() ? session.tabs : session.tabs.filter((t) => !t.current);
  return matcher.search(tabs, query, 50).map((r) => ({ tab: r.item, titleRanges: r.titleRanges }));
}

async function contextFor(sender: MessageSender, ctxToken?: string): Promise<Context> {
  if (ctxToken && pendingContexts.has(ctxToken)) {
    const ctx = pendingContexts.get(ctxToken)!;
    pendingContexts.delete(ctxToken);
    return ctx;
  }
  if (sender.tab) {
    return { currentTabId: sender.tab.id ?? null, windowId: sender.tab.windowId, incognito: sender.tab.incognito };
  }
  // Toolbar popup: the command that opened it knows the tab; a plain
  // toolbar click does not go through us, so ask for the active tab.
  if (lastCommandContext && Date.now() - lastCommandContext.at < 5000) return lastCommandContext.context;
  const win = await browser.windows.getLastFocused();
  const [active] = await browser.tabs.query({ active: true, windowId: win.id });
  return { currentTabId: active?.id ?? null, windowId: win.id ?? null, incognito: win.incognito };
}

browser.runtime.onMessage.addListener(async (msg: Request, sender) => {
  switch (msg.type) {
    case "open": {
      const context = await contextFor(sender, msg.ctxToken);
      const sessionId = Math.random().toString(36).slice(2);
      const session: Session = { tabs: await snapshot(context), createdAt: Date.now() };
      sessions.set(sessionId, session);
      for (const [id, s] of sessions) {
        if (Date.now() - s.createdAt > 10 * 60 * 1000) sessions.delete(id);
      }
      const res: OpenResponse = { sessionId, dictReady, results: runSearch(session, "") };
      return res;
    }
    case "search": {
      const session = sessions.get(msg.sessionId);
      const res: SearchResponse = { dictReady, results: session ? runSearch(session, msg.query) : [] };
      return res;
    }
    case "activate": {
      await browser.tabs.update(msg.tabId, { active: true });
      await browser.windows.update(msg.windowId, { focused: true });
      return {};
    }
    case "closeTab": {
      const session = sessions.get(msg.sessionId);
      if (session) session.tabs = session.tabs.filter((t) => t.id !== msg.tabId);
      await browser.tabs.remove(msg.tabId).catch(() => {});
      return {};
    }
    case "saveAlias": {
      await aliasesLoaded;
      aliases = aliases.filter((a) => a.pattern !== msg.pattern && a.pattern !== msg.previousPattern);
      if (msg.pattern && msg.words.length > 0) aliases.push({ pattern: msg.pattern, words: msg.words });
      await browser.storage.local.set({ aliases });
      const session = sessions.get(msg.sessionId);
      session?.tabs.forEach(applyAliases);
      return {};
    }
  }
});

function injectable(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    // Mozilla-restricted domains reject content scripts even with activeTab.
    return !/(^|\.)addons\.mozilla\.org$/.test(u.hostname) && u.hostname !== "accounts.firefox.com";
  } catch {
    return false;
  }
}

function openFallback(tab: BrowserTab): void {
  lastCommandContext = {
    context: { currentTabId: tab.id ?? null, windowId: tab.windowId, incognito: tab.incognito },
    at: Date.now(),
  };
  // Called synchronously from the command handler where possible:
  // Firefox < 149 requires a user gesture for openPopup, and an await
  // in between can lose it. If it still rejects, a popup window always works.
  browser.browserAction.openPopup({ windowId: tab.windowId }).catch(async () => {
    const token = Math.random().toString(36).slice(2);
    pendingContexts.set(token, lastCommandContext!.context);
    await browser.windows.create({
      url: browser.runtime.getURL(`popup.html?ctx=${token}`),
      type: "popup",
      width: 700,
      height: 560,
      focused: true,
      incognito: tab.incognito,
    });
  });
}

browser.commands.onCommand.addListener((command, tab) => {
  if (command !== "toggle-picker") return;
  if (!tab || tab.id === undefined) {
    browser.tabs.query({ active: true, currentWindow: true }).then(([active]) => {
      if (active) invoke(active);
    });
    return;
  }
  invoke(tab);
});

function invoke(tab: BrowserTab): void {
  if (!injectable(tab.url)) {
    openFallback(tab);
    return;
  }
  browser.tabs
    .executeScript(tab.id!, { file: "overlay.js", runAt: "document_start" })
    .catch(() => openFallback(tab));
}
