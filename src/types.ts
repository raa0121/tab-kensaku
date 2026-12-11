import type { SearchItem } from "./matcher";

export interface TabInfo extends SearchItem {
  windowId: number;
  favIconUrl: string;
  pinned: boolean;
  audible: boolean;
  muted: boolean;
  discarded: boolean;
  otherWindow: boolean;
  current: boolean;
  aliasPattern: string | null;
  suggestedPattern: string;
}

export interface TabResult {
  tab: TabInfo;
  titleRanges: Array<[number, number]>;
}

export type Request =
  | { type: "open"; ctxToken?: string }
  | { type: "search"; sessionId: string; query: string }
  | { type: "activate"; tabId: number; windowId: number }
  | { type: "closeTab"; sessionId: string; tabId: number }
  | { type: "saveAlias"; sessionId: string; pattern: string; words: string[]; previousPattern: string | null };

export interface OpenResponse {
  sessionId: string;
  dictReady: boolean;
  results: TabResult[];
}

export interface SearchResponse {
  dictReady: boolean;
  results: TabResult[];
}
