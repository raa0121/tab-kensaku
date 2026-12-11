// AMO にその版が既にあるかを確認し、$GITHUB_OUTPUT に exists=true/false を書く。
//
// AMO は同じ版を再提出できないので、Web UI で出した版に後からタグを
// 切ったり、提出だけ通ったジョブを再実行したりすると、提出で落ちて
// GitHub Release に辿り着けない。先にここで見て、既にあれば提出を飛ばす。
//
// 「確認できなかった」は「無い」とは別物として、必ず異常終了する。
// 確認できないまま提出に進むと、二重提出で落ちるか、もっと悪いことに
// 意図しない版を焼き付けるかする。止まるほうが安い。

import { createHmac, randomUUID } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const API = "https://addons.mozilla.org/api/v5";

// AMO は exp が発行から 5 分を超える JWT を拒否するので、余裕を見て 4 分。
export function signJwt(issuer, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  const part = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  const header = part({ alg: "HS256", typ: "JWT" });
  const payload = part({
    iss: issuer,
    jti: randomUUID(),
    iat: nowSeconds,
    exp: nowSeconds + 240,
  });
  const signature = createHmac("sha256", secret)
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${signature}`;
}

function hintFor(status) {
  if (status === 401 || status === 403) {
    return "Secrets の AMO_JWT_ISSUER / AMO_JWT_SECRET が正しいか、キーが再発行で無効になっていないか確認してください";
  }
  if (status === 404) {
    // アドオンは unlisted 提出で登録済みのはずなので、404 は「版が無い」
    // ではなく GUID のずれか登録の消失。提出に進まず止める。
    return "アドオンが AMO に見つかりません。manifest の ID が登録済みのものと合っているか確認してください";
  }
  if (status === 429) return "AMO のレート制限です。時間を置いて再実行してください";
  if (status >= 500) return "AMO 側の障害の可能性があります。時間を置いて再実行してください";
  return "AMO の開発者ダッシュボードで状態を確認してください";
}

// unlisted 込みで見るのは、版番号がチャンネルをまたいで一意だから。
// unlisted で消費した版を listed に出し直すこともできない。
export async function versionExists({ guid, version, token, fetchFn = fetch }) {
  let url =
    `${API}/addons/addon/${encodeURIComponent(guid)}/versions/` +
    `?filter=all_with_unlisted`;
  // next が循環するような応答で無限に回らないための上限。版が数千に
  // なることは想定していない。
  for (let page = 0; url !== null; page++) {
    if (page >= 100) throw new Error("AMO の版一覧のページングが終わりません");
    let res;
    try {
      res = await fetchFn(url, {
        headers: { Authorization: `JWT ${token}`, Accept: "application/json" },
        signal: AbortSignal.timeout(30_000),
      });
    } catch (e) {
      throw new Error(`AMO API に接続できませんでした (${e.message})。時間を置いて再実行してください`);
    }
    if (!res.ok) {
      // 応答本文は出さない。状態コードと対処だけで足りるし、
      // 何が混ざって返ってくるか分からないものをログに流さないため。
      throw new Error(`AMO API が HTTP ${res.status} を返しました。${hintFor(res.status)}`);
    }
    let data;
    try {
      data = await res.json();
    } catch {
      throw new Error("AMO API の応答が JSON として読めませんでした");
    }
    if (!Array.isArray(data?.results) || !(data.next === null || typeof data.next === "string")) {
      throw new Error("AMO API の応答の形が想定と違います (results / next)");
    }
    if (data.results.some((v) => v?.version === version)) return true;
    url = data.next;
  }
  return false;
}

// GUID は manifest が唯一の出所。ワークフロー側にも書くと、ID を
// 変えたときに片方だけ古いまま、別アドオンの版一覧を見てしまう。
export function readGuid(manifestPath = fileURLToPath(new URL("../static/manifest.json", import.meta.url))) {
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const guid = manifest?.browser_specific_settings?.gecko?.id;
  if (typeof guid !== "string" || guid === "") {
    throw new Error("static/manifest.json に browser_specific_settings.gecko.id がありません");
  }
  return guid;
}

async function main() {
  const version = process.argv[2] || process.env.VERSION;
  const issuer = process.env.AMO_JWT_ISSUER;
  const secret = process.env.AMO_JWT_SECRET;
  if (!version) throw new Error("版番号がありません (引数か VERSION 環境変数で渡してください)");
  if (!issuer || !secret) {
    throw new Error("AMO_JWT_ISSUER / AMO_JWT_SECRET が環境変数にありません");
  }
  const exists = await versionExists({
    guid: readGuid(),
    version,
    token: signJwt(issuer, secret),
  });
  console.log(
    exists
      ? `${version} は既に AMO にあります。提出を飛ばして Release だけ作ります`
      : `${version} はまだ AMO にありません。提出します`,
  );
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `exists=${exists}\n`);
  } else {
    console.log(`exists=${exists}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(`::error::AMO の既存版を確認できませんでした: ${e.message}`);
    process.exit(1);
  });
}
