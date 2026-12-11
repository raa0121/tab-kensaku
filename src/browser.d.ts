// Minimal slice of the Firefox WebExtensions API this extension uses;
// @types/firefox-webext-browser would be a large dependency for a dozen calls.

interface BrowserTab {
  id?: number;
  windowId: number;
  title?: string;
  url?: string;
  favIconUrl?: string;
  pinned: boolean;
  audible?: boolean;
  mutedInfo?: { muted: boolean };
  discarded?: boolean;
  incognito: boolean;
  lastAccessed?: number;
  active: boolean;
}

interface BrowserWindow {
  id?: number;
  incognito: boolean;
  focused: boolean;
}

interface MessageSender {
  tab?: BrowserTab;
}

declare const browser: {
  tabs: {
    query(query: Record<string, unknown>): Promise<BrowserTab[]>;
    update(tabId: number, props: Record<string, unknown>): Promise<BrowserTab>;
    remove(tabId: number): Promise<void>;
    executeScript(tabId: number, details: { file: string; runAt?: string }): Promise<unknown[]>;
  };
  windows: {
    update(windowId: number, props: Record<string, unknown>): Promise<BrowserWindow>;
    getLastFocused(): Promise<BrowserWindow>;
    create(props: Record<string, unknown>): Promise<BrowserWindow>;
  };
  commands: {
    onCommand: { addListener(fn: (command: string, tab?: BrowserTab) => void): void };
  };
  browserAction: {
    openPopup(options?: { windowId?: number }): Promise<void>;
  };
  runtime: {
    getURL(path: string): string;
    sendMessage(message: unknown): Promise<any>;
    onMessage: {
      addListener(
        fn: (message: any, sender: MessageSender) => Promise<unknown> | undefined,
      ): void;
    };
  };
  storage: {
    local: {
      get(keys: string | string[] | null): Promise<Record<string, any>>;
      set(items: Record<string, unknown>): Promise<void>;
    };
  };
};
