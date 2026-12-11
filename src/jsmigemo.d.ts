// jsmigemo 0.5.2 points its "types" at dist/jsmigemo.d.ts, which is not in
// the published package (only .d.mts/.d.cts are), so declare the surface
// we use, copied from dist/jsmigemo.d.mts.
declare module "jsmigemo" {
  export class CompactDictionary {
    constructor(buffer: ArrayBuffer);
    search(key: string): IterableIterator<string>;
    predictiveSearch(key: string): IterableIterator<string>;
  }
  export class Migemo {
    constructor();
    query(word: string): string;
    queryAWord(word: string): string;
    setDict(dict: CompactDictionary | null): void;
  }
}
