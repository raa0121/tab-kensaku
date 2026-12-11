import type { OpenResponse, SearchResponse, TabResult } from "./types";

export const pickerCss = `
:host, .tk-root { all: initial; }
.tk-root {
  --bg: #ffffff; --fg: #1a1a1e; --muted: #6b6b76; --border: #d8d8de;
  --sel: #e3ebfd; --accent: #2563eb; --mark: #b45309; --badge: #ececf1;
  font-family: system-ui, "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif;
  color: var(--fg); font-size: 14px; line-height: 1.4;
}
@media (prefers-color-scheme: dark) {
  .tk-root {
    --bg: #232329; --fg: #ececf1; --muted: #9a9aa6; --border: #3d3d47;
    --sel: #2c3a5e; --accent: #7aa5f8; --mark: #fbbf24; --badge: #34343e;
  }
}
.tk-backdrop {
  position: fixed; inset: 0; z-index: 2147483647;
  background: rgba(10, 10, 14, 0.38);
  display: flex; justify-content: center; align-items: flex-start;
}
.tk-panel {
  background: var(--bg); border: 1px solid var(--border); border-radius: 12px;
  box-shadow: 0 18px 50px rgba(0,0,0,0.35);
  display: flex; flex-direction: column; overflow: hidden; box-sizing: border-box;
}
.tk-overlay .tk-panel { width: min(720px, 92vw); max-height: 70vh; margin-top: 12vh; }
.tk-popup .tk-panel { width: 680px; height: 520px; border: none; border-radius: 0; box-shadow: none; }
.tk-input {
  all: unset; box-sizing: border-box; width: 100%; padding: 14px 16px;
  font-size: 17px; color: var(--fg); border-bottom: 1px solid var(--border);
  font-family: inherit;
}
.tk-input::placeholder { color: var(--muted); }
.tk-list { overflow-y: auto; padding: 6px; flex: 1; min-height: 0; }
.tk-row {
  display: flex; align-items: center; gap: 10px; padding: 7px 10px;
  border-radius: 8px; cursor: pointer; box-sizing: border-box;
}
.tk-row.tk-selected { background: var(--sel); }
.tk-favicon { width: 16px; height: 16px; flex: none; }
.tk-favicon-fallback {
  width: 16px; height: 16px; flex: none; border-radius: 4px; background: var(--badge);
  color: var(--muted); font-size: 10px; display: flex; align-items: center; justify-content: center;
}
.tk-main { flex: 1; min-width: 0; }
.tk-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tk-title mark { background: none; color: var(--mark); font-weight: 700; }
.tk-host { color: var(--muted); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tk-badge {
  flex: none; font-size: 11px; color: var(--muted); background: var(--badge);
  border-radius: 999px; padding: 1px 7px;
}
.tk-empty { padding: 28px 16px; text-align: center; color: var(--muted); }
.tk-footer {
  border-top: 1px solid var(--border); color: var(--muted); font-size: 11px;
  padding: 6px 12px; display: flex; gap: 14px; flex-wrap: wrap;
}
.tk-editor { padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; }
.tk-editor label { font-size: 12px; color: var(--muted); display: flex; flex-direction: column; gap: 4px; }
.tk-editor input {
  box-sizing: border-box; width: 100%; padding: 8px 10px; font-size: 14px;
  color: var(--fg); background: var(--bg); border: 1px solid var(--border);
  border-radius: 8px; font-family: inherit;
}
.tk-editor input:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
`;

export interface PickerOptions {
  variant: "overlay" | "popup";
  ctxToken?: string;
  close: () => void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function hostOf(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname + (u.pathname === "/" ? "" : u.pathname);
  } catch {
    return url;
  }
}

export function createPicker(parent: HTMLElement | ShadowRoot, opts: PickerOptions): { destroy: () => void } {
  const root = el("div", `tk-root tk-${opts.variant}`);
  const style = el("style");
  style.textContent = pickerCss;
  root.append(style);

  const panel = el("div", "tk-panel");
  const input = el("input", "tk-input");
  input.type = "text";
  input.placeholder = "タブを検索（ローマ字可: niko manga）";
  input.setAttribute("autocomplete", "off");
  input.setAttribute("spellcheck", "false");
  const list = el("div", "tk-list");
  const footer = el("div", "tk-footer");
  panel.append(input, list, footer);

  if (opts.variant === "overlay") {
    const backdrop = el("div", "tk-backdrop");
    backdrop.append(panel);
    backdrop.addEventListener("mousedown", (e) => {
      if (e.target === backdrop) opts.close();
    });
    root.append(backdrop);
  } else {
    root.append(panel);
  }
  parent.append(root);

  let sessionId = "";
  let results: TabResult[] = [];
  let selected = 0;
  let dictReady = true;
  let editing: { result: TabResult } | null = null;
  let searchSeq = 0;
  let dictTimer: ReturnType<typeof setTimeout> | undefined;
  let destroyed = false;

  function renderFooter(): void {
    footer.replaceChildren(
      ...["↑↓ / Ctrl+N・P 選択", "Enter 移動", "Ctrl+D タブを閉じる", "F2 エイリアス", "Esc 閉じる",
        ...(dictReady ? [] : ["辞書読み込み中…"])].map((s) => el("span", undefined, s)),
    );
  }

  function titleNode(result: TabResult): HTMLElement {
    const node = el("div", "tk-title");
    const title = result.tab.title;
    let pos = 0;
    for (const [s, e] of result.titleRanges) {
      if (s > pos) node.append(document.createTextNode(title.slice(pos, s)));
      node.append(el("mark", undefined, title.slice(s, e)));
      pos = e;
    }
    if (pos < title.length) node.append(document.createTextNode(title.slice(pos)));
    return node;
  }

  function render(): void {
    renderFooter();
    if (editing) return;
    list.replaceChildren();
    if (results.length === 0) {
      list.append(el("div", "tk-empty", "一致するタブがありません"));
      return;
    }
    results.forEach((result, i) => {
      const tab = result.tab;
      const row = el("div", "tk-row" + (i === selected ? " tk-selected" : ""));
      if (tab.favIconUrl) {
        const img = el("img", "tk-favicon");
        img.src = tab.favIconUrl;
        img.alt = "";
        // Page CSP blocks remote favicons in some overlays; a letter tile
        // is the honest fallback rather than fetching icons ourselves.
        img.addEventListener("error", () => img.replaceWith(el("span", "tk-favicon-fallback", (tab.title[0] || "?").toUpperCase())));
        row.append(img);
      } else {
        row.append(el("span", "tk-favicon-fallback", (tab.title[0] || "?").toUpperCase()));
      }
      const main = el("div", "tk-main");
      main.append(titleNode(result), el("div", "tk-host", hostOf(tab.url)));
      row.append(main);
      const badges: string[] = [];
      if (tab.current) badges.push("現在");
      if (tab.pinned) badges.push("ピン");
      if (tab.audible) badges.push(tab.muted ? "ミュート" : "音声");
      else if (tab.muted) badges.push("ミュート");
      if (tab.discarded) badges.push("破棄済み");
      if (tab.otherWindow) badges.push("別ウィンドウ");
      for (const b of badges) row.append(el("span", "tk-badge", b));
      row.addEventListener("mousemove", () => {
        if (selected !== i) { selected = i; render(); }
      });
      row.addEventListener("click", () => void activate(i));
      list.append(row);
    });
    list.children[selected]?.scrollIntoView({ block: "nearest" });
  }

  async function search(keepSelection = false): Promise<void> {
    if (!sessionId) return;
    const seq = ++searchSeq;
    const res: SearchResponse = await browser.runtime.sendMessage({
      type: "search", sessionId, query: input.value,
    });
    if (destroyed || seq !== searchSeq) return;
    dictReady = res.dictReady;
    results = res.results;
    selected = keepSelection ? Math.min(selected, Math.max(0, results.length - 1)) : 0;
    render();
    if (!dictReady) {
      clearTimeout(dictTimer);
      dictTimer = setTimeout(() => void search(true), 200);
    }
  }

  async function activate(index = selected): Promise<void> {
    const result = results[index];
    if (!result) return;
    if (!result.tab.current) {
      await browser.runtime.sendMessage({ type: "activate", tabId: result.tab.id, windowId: result.tab.windowId });
    }
    opts.close();
  }

  function move(delta: number): void {
    if (results.length === 0) return;
    selected = Math.max(0, Math.min(results.length - 1, selected + delta));
    render();
  }

  function openEditor(): void {
    const result = results[selected];
    if (!result) return;
    editing = { result };
    const editor = el("div", "tk-editor");
    const patternLabel = el("label", undefined, "URLパターン（ホスト+パスの前方一致）");
    const pattern = el("input");
    pattern.value = result.tab.aliasPattern ?? result.tab.suggestedPattern;
    patternLabel.append(pattern);
    const wordsLabel = el("label", undefined, "エイリアス（スペース区切り。空で削除）");
    const words = el("input");
    words.value = result.tab.aliases.join(" ");
    words.placeholder = "tsumugi 橘紬希";
    wordsLabel.append(words);
    editor.append(
      el("div", "tk-title", result.tab.title),
      patternLabel, wordsLabel,
      el("div", "tk-host", "Enter 保存 / Esc 戻る"),
    );
    list.replaceChildren(editor);
    words.focus();
    editor.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.isComposing) return;
      if (e.key === "Escape") {
        e.preventDefault();
        editing = null;
        render();
        input.focus();
      } else if (e.key === "Enter") {
        e.preventDefault();
        void (async () => {
          await browser.runtime.sendMessage({
            type: "saveAlias",
            sessionId,
            pattern: pattern.value.trim(),
            words: words.value.trim().split(/[\s,、]+/).filter(Boolean),
            previousPattern: result.tab.aliasPattern,
          });
          editing = null;
          input.focus();
          await search(true);
        })();
      }
    });
  }

  root.addEventListener("keydown", (e) => {
    // The overlay lives in the page DOM; keep picker keystrokes from
    // reaching page shortcut handlers.
    e.stopPropagation();
    if (editing || e.isComposing) return;
    const key = e.key;
    const ctrl = e.ctrlKey && !e.altKey && !e.metaKey;
    const handle = (fn: () => void) => { e.preventDefault(); fn(); };
    if (key === "Escape") handle(opts.close);
    else if (key === "Enter") handle(() => void activate());
    else if (key === "ArrowDown" || (ctrl && (key === "n" || key === "j"))) handle(() => move(1));
    else if (key === "ArrowUp" || (ctrl && (key === "p" || key === "k"))) handle(() => move(-1));
    else if (key === "PageDown") handle(() => move(10));
    else if (key === "PageUp") handle(() => move(-10));
    else if (ctrl && key === "u") handle(() => { input.value = ""; void search(); });
    else if (ctrl && key === "d") handle(() => {
      const result = results[selected];
      if (!result) return;
      void browser.runtime
        .sendMessage({ type: "closeTab", sessionId, tabId: result.tab.id })
        .then(() => search(true));
    });
    else if (key === "F2") handle(openEditor);
  });
  root.addEventListener("keyup", (e) => e.stopPropagation());
  root.addEventListener("keypress", (e) => e.stopPropagation());

  input.addEventListener("input", (e) => {
    if (!(e as InputEvent).isComposing) void search();
  });
  input.addEventListener("compositionend", () => void search());

  void (async () => {
    const res: OpenResponse = await browser.runtime.sendMessage({ type: "open", ctxToken: opts.ctxToken });
    if (destroyed) return;
    sessionId = res.sessionId;
    dictReady = res.dictReady;
    results = res.results;
    render();
    if (!dictReady) dictTimer = setTimeout(() => void search(true), 200);
  })();

  input.focus();
  renderFooter();

  return {
    destroy() {
      destroyed = true;
      clearTimeout(dictTimer);
      root.remove();
    },
  };
}
