import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { signJwt, versionExists, readGuid } from "../scripts/amo-version-exists.mjs";

// 実 AMO には接続しない。認証情報が無いのと、テストが外の状態で
// 揺れるべきではないため。応答の形は AMO API v5 の版一覧に合わせた。

const ok = (data) => ({ ok: true, status: 200, json: async () => data });
const page = (versions, next = null) =>
  ok({ count: versions.length, next, previous: null, results: versions.map((version) => ({ version })) });

test("JWT は HS256 で、exp が発行から5分以内、署名が検証できる", () => {
  const token = signJwt("user:123:456", "test-secret", 1_700_000_000);
  const [header, payload, signature] = token.split(".");
  assert.deepEqual(JSON.parse(Buffer.from(header, "base64url")), { alg: "HS256", typ: "JWT" });
  const claims = JSON.parse(Buffer.from(payload, "base64url"));
  assert.equal(claims.iss, "user:123:456");
  assert.equal(claims.iat, 1_700_000_000);
  assert.ok(claims.exp > claims.iat && claims.exp - claims.iat <= 300);
  assert.match(claims.jti, /^[0-9a-f-]{36}$/);
  const expected = createHmac("sha256", "test-secret")
    .update(`${header}.${payload}`)
    .digest("base64url");
  assert.equal(signature, expected);
  // jti が毎回変わること (AMO は使い回しの JWT を弾く)
  assert.notEqual(signJwt("user:123:456", "test-secret", 1_700_000_000), token);
});

test("版があれば true、無ければ false。GUID は URL エンコードされる", async () => {
  const seen = [];
  const fetchFn = async (url, opts) => {
    seen.push([url, opts.headers.Authorization]);
    return page(["0.1.0", "1.0.0"]);
  };
  const base = { guid: "tab-kensaku@raa0121.info", token: "tok", fetchFn };
  assert.equal(await versionExists({ ...base, version: "1.0.0" }), true);
  assert.equal(await versionExists({ ...base, version: "1.0.1" }), false);
  assert.match(seen[0][0], /addon\/tab-kensaku%40raa0121\.info\/versions\/\?filter=all_with_unlisted$/);
  assert.equal(seen[0][1], "JWT tok");
});

test("ページングの先にある版も見つける", async () => {
  const fetchFn = async (url) =>
    url.includes("page=2")
      ? page(["0.1.0"])
      : page(["1.0.1"], "https://addons.mozilla.org/api/v5/addons/addon/x/versions/?filter=all_with_unlisted&page=2");
  const base = { guid: "x", token: "tok", fetchFn };
  assert.equal(await versionExists({ ...base, version: "0.1.0" }), true);
  assert.equal(await versionExists({ ...base, version: "9.9.9" }), false);
});

test("確認できないときは「無い」に倒さず落ちる", async () => {
  const base = { guid: "x", version: "1.0.0", token: "tok" };
  const cases = [
    ["認証失敗", async () => ({ ok: false, status: 401 }), /HTTP 401.*AMO_JWT_ISSUER/s],
    ["アドオン未登録", async () => ({ ok: false, status: 404 }), /HTTP 404.*見つかりません/s],
    ["レート制限", async () => ({ ok: false, status: 429 }), /HTTP 429/],
    ["AMO 障害", async () => ({ ok: false, status: 503 }), /HTTP 503/],
    ["ネットワーク", async () => { throw new Error("fetch failed"); }, /接続できませんでした/],
    ["JSON でない", async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("x"); } }), /JSON/],
    ["形が違う", async () => ok({ results: "nope", next: null }), /想定と違います/],
    ["next が変", async () => ok({ results: [], next: 42 }), /想定と違います/],
  ];
  for (const [name, fetchFn, pattern] of cases) {
    await assert.rejects(versionExists({ ...base, fetchFn }), pattern, name);
  }
});

test("GUID は manifest から読む", () => {
  assert.equal(readGuid(), "tab-kensaku@raa0121.info");
});
