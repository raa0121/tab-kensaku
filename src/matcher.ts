// Browser-API-free search core: fzf-style fuzzy matching combined with
// migemo contiguous matches, so it can be unit-tested under Node and reused
// if the extension ever moves to Manifest V3.

export interface SearchItem {
  id: number;
  title: string;
  url: string;
  lastAccessed: number;
  aliases: string[];
}

export interface MigemoEngine {
  // Returns a regex source string for a romaji token, or null when the
  // dictionary is not loaded yet.
  pattern(token: string): string | null;
}

export interface MatchResult<T extends SearchItem> {
  item: T;
  score: number;
  // UTF-16 ranges into item.title, for highlighting.
  titleRanges: Array<[number, number]>;
}

interface Normalized {
  chars: string[];
  // For each normalized char: [start, end) UTF-16 offsets in the original.
  spans: Array<[number, number]>;
}

function foldChar(ch: string): string {
  const code = ch.codePointAt(0) ?? 0;
  // Katakana (ァ..ヶ) to hiragana, so かな/カナ spelling does not matter.
  if (code >= 0x30a1 && code <= 0x30f6) return String.fromCodePoint(code - 0x60);
  return ch;
}

export function normalize(text: string): Normalized {
  const chars: string[] = [];
  const spans: Array<[number, number]> = [];
  let offset = 0;
  for (const ch of text) {
    const start = offset;
    offset += ch.length;
    // NFKC per code point: full-string NFKC would lose the offset mapping
    // needed to highlight the original title.
    for (const out of ch.normalize("NFKC").toLowerCase()) {
      chars.push(foldChar(out));
      spans.push([start, offset]);
    }
  }
  return { chars, spans };
}

const WORD_CHAR = /[\p{L}\p{N}]/u;

function isBoundary(chars: string[], i: number): boolean {
  if (i === 0) return true;
  const prev = chars[i - 1];
  if (!WORD_CHAR.test(prev)) return true;
  // Script change (e.g. ニコニコ|漫画, abc|あ) reads as a word boundary.
  return scriptOf(prev) !== scriptOf(chars[i]);
}

function scriptOf(ch: string): number {
  const c = ch.codePointAt(0) ?? 0;
  if (c < 0x250) return 0; // latin etc.
  if (c >= 0x3040 && c <= 0x30ff) return 1; // kana
  if (c >= 0x4e00 && c <= 0x9fff) return 2; // kanji
  return 3;
}

interface FuzzyHit {
  score: number;
  indices: number[]; // into Normalized.chars
}

const SCORE_CHAR = 10;
const SCORE_CONSECUTIVE = 6;
const SCORE_BOUNDARY = 8;
const SCORE_SUBSTRING = 18;

// Optimal subsequence alignment by DP; titles are short, so O(n*m) per
// token is cheaper than the ranking surprises a greedy scan produces.
function fuzzyMatch(query: string[], target: Normalized): FuzzyHit | null {
  const n = query.length;
  const m = target.chars.length;
  if (n === 0 || n > m) return null;
  const NEG = -Infinity;
  // dp[i][j]: best score matching query[..i] with query[i] at target[j]
  const dp: number[][] = [];
  const from: number[][] = [];
  for (let i = 0; i < n; i++) {
    dp.push(new Array(m).fill(NEG));
    from.push(new Array(m).fill(-1));
    for (let j = 0; j < m; j++) {
      if (target.chars[j] !== query[i]) continue;
      let bonus = SCORE_CHAR + (isBoundary(target.chars, j) ? SCORE_BOUNDARY : 0);
      if (i === 0) {
        dp[i][j] = bonus - j * 0.6;
        continue;
      }
      let best = NEG;
      let bestK = -1;
      for (let k = i - 1; k < j; k++) {
        if (dp[i - 1][k] === NEG) continue;
        const gap = j - k - 1;
        const s = dp[i - 1][k] + (gap === 0 ? SCORE_CONSECUTIVE : -2 - gap * 0.8);
        if (s > best) { best = s; bestK = k; }
      }
      if (best !== NEG) { dp[i][j] = best + bonus; from[i][j] = bestK; }
    }
  }
  let endJ = -1;
  let endScore = NEG;
  for (let j = 0; j < m; j++) {
    if (dp[n - 1][j] > endScore) { endScore = dp[n - 1][j]; endJ = j; }
  }
  if (endJ < 0) return null;
  const indices = new Array(n);
  for (let i = n - 1, j = endJ; i >= 0; i--) {
    indices[i] = j;
    j = from[i][j];
  }
  const contiguous = indices[n - 1] - indices[0] === n - 1;
  return { score: endScore + (contiguous && n > 1 ? SCORE_SUBSTRING : 0), indices };
}

function rangesOf(norm: Normalized, indices: number[]): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  for (const i of indices) {
    const [s, e] = norm.spans[i];
    const last = ranges[ranges.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else ranges.push([s, e]);
  }
  return ranges;
}

const KANJI = /[㐀-鿿]/;

export class Matcher {
  private regexCache = new Map<string, RegExp | null>();

  constructor(private migemo: MigemoEngine | null) {}

  setMigemo(migemo: MigemoEngine | null): void {
    this.migemo = migemo;
    this.regexCache.clear();
  }

  private migemoRegex(token: string): RegExp | null {
    if (!this.migemo) return null;
    let re = this.regexCache.get(token);
    if (re === undefined) {
      const src = this.migemo.pattern(token);
      try {
        re = src ? new RegExp(src, "gi") : null;
      } catch {
        re = null;
      }
      this.regexCache.set(token, re);
    }
    return re;
  }

  // Contiguous migemo match against the raw title. Scored as if the romaji
  // token itself had matched contiguously, minus a small penalty so a
  // literal ASCII title still wins over its Japanese namesake.
  private migemoMatch(token: string, title: string, norm: Normalized): { score: number; ranges: Array<[number, number]> } | null {
    // One letter expands to thousands of kanji and takes tens of ms to
    // generate; it carries no signal a direct match does not.
    if (token.length < 2 || !/^[a-z]+$/.test(token)) return null;
    const re = this.migemoRegex(token);
    if (!re) return null;
    re.lastIndex = 0;
    let best: { score: number; ranges: Array<[number, number]> } | null = null;
    for (let m = re.exec(title); m; m = re.exec(title)) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      // "ka" as kanji matches 会・画・談・結…; at two letters only the
      // kana/ASCII reading is evidence. Longer tokens may use kanji.
      if (token.length <= 2 && KANJI.test(m[0])) continue;
      const charIndex = norm.spans.findIndex(([s]) => s >= m!.index);
      const boundary = charIndex >= 0 && isBoundary(norm.chars, charIndex) ? SCORE_BOUNDARY : 0;
      let score =
        token.length * SCORE_CHAR +
        (token.length - 1) * SCORE_CONSECUTIVE +
        SCORE_SUBSTRING + boundary - m.index * 0.6 - 8;
      if (token.length === 3 && KANJI.test(m[0])) score -= 10;
      if (!best || score > best.score) {
        best = { score, ranges: [[m.index, m.index + m[0].length]] };
      }
    }
    return best;
  }

  search<T extends SearchItem>(items: T[], query: string, limit = 50): Array<MatchResult<T>> {
    const tokens = query.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
      return [...items]
        .sort((a, b) => b.lastAccessed - a.lastAccessed)
        .slice(0, limit)
        .map((item) => ({ item, score: 0, titleRanges: [] }));
    }
    const results: Array<MatchResult<T>> = [];
    for (const item of items) {
      const title = normalize(item.title);
      let hostPath = item.url;
      try {
        const u = new URL(item.url);
        hostPath = u.hostname + u.pathname + u.search;
      } catch { /* about: and friends keep the raw string */ }
      const url = normalize(hostPath);
      const aliases = item.aliases.map(normalize);
      let total = 0;
      let ranges: Array<[number, number]> = [];
      let matched = true;
      for (const raw of tokens) {
        const token = raw.toLowerCase();
        const q = normalize(raw).chars;
        let best: { score: number; ranges: Array<[number, number]> } | null = null;
        const consider = (hit: { score: number; ranges: Array<[number, number]> } | null) => {
          if (hit && (!best || hit.score > best.score)) best = hit;
        };
        const direct = fuzzyMatch(q, title);
        if (direct) consider({ score: direct.score, ranges: rangesOf(title, direct.indices) });
        consider(this.migemoMatch(token, item.title, title));
        for (const alias of aliases) {
          const hit = fuzzyMatch(q, alias);
          if (hit) consider({ score: hit.score - 4, ranges: [] });
        }
        const urlHit = fuzzyMatch(q, url);
        if (urlHit) consider({ score: urlHit.score * 0.55 - 10, ranges: [] });
        if (!best) { matched = false; break; }
        total += (best as { score: number }).score;
        ranges = ranges.concat((best as { ranges: Array<[number, number]> }).ranges);
      }
      if (!matched) continue;
      ranges.sort((a, b) => a[0] - b[0]);
      const merged: Array<[number, number]> = [];
      for (const r of ranges) {
        const last = merged[merged.length - 1];
        if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
        else merged.push([...r]);
      }
      results.push({ item, score: total, titleRanges: merged });
    }
    results.sort((a, b) => b.score - a.score || b.item.lastAccessed - a.item.lastAccessed);
    return results.slice(0, limit);
  }
}
