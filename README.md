# tab-kensaku

> A command-launcher-style tab switcher for Firefox. Press `Alt+K`, type a
> few letters, hit Enter. Matching combines fzf-style fuzzy search with
> [migemo](https://github.com/oguna/jsmigemo), so romaji queries reach
> Japanese tab titles without switching the IME: `niko manga` finds
> ニコニコ漫画, `sapporo` finds 札幌. Three permissions, no telemetry, no
> history or bookmarks access. Firefox only; the rest of this README is in
> Japanese.

Firefox のタブ移動をコマンドランチャ式に行う拡張。`Alt+K` で画面中央に
ピッカーを出し、fuzzy + migemo で絞り込んで Enter で移動する。

既存の fuzzy タブスイッチャとの違いは、**ローマ字のまま日本語タイトルに
当たる**こと。IME を切り替えずに、こう打てる。

| クエリ | 当たるタブ |
|---|---|
| `niko manga` | ニコニコ漫画 |
| `sapporo` | 札幌市中央区の天気 |
| `shigure haishin` | しぐれうい配信中 |
| `zatsudan` / `kaigi` / `kensaku` | 雑談 / 会議メモ / 検索結果 |
| `ghpr` | GitHub Pull Requests（英語は飛び文字 fuzzy） |

![niko manga で検索中](docs/screenshots/search.png)

空クエリでは最近使った順（MRU）で並び、先頭が直前のタブなので、
開いて即 Enter で往復できる。

![空クエリの MRU 一覧](docs/screenshots/mru.png)

XUL 時代の XUL/Migemo がロケーションバーでやっていた「ローマ字で日本語の
タブや履歴を引く」体験は、WebExtensions 移行で API ごと失われた。
tab-kensaku はそれを、履歴には触らず開いているタブだけに絞って、
コマンドランチャの形で作り直したもの。

## 特徴

- 全ウィンドウのタブが対象。ただし通常ウィンドウとプライベートウィンドウの
  タブは混ぜない。現在のタブは一覧から除く
- クエリはスペース区切りで AND。各語はタイトルの fuzzy / migemo 連続一致 /
  エイリアス / ホスト名・URL のうち最良スコアを採用し、一致箇所を
  ハイライトする。ひらがな・カタカナ・全角半角の違いは畳む
- 行表示は favicon、タイトル、ホスト名、バッジ
  （ピン留め・音声再生中・ミュート・破棄済み・別ウィンドウ）
- `Ctrl+D` で選択タブを閉じてピッカーは継続するので、
  「検索して見えた不要タブをその場で消す」タブ掃除にも使える
- 辞書にない固有名詞は `F2` でエイリアス（URL パターン → 読み・タグ）を
  その場で付けられる。保存先は `storage.local` のみ
- IME 変換中の Enter / Esc はピッカー操作にしない
- OS のライト / ダークに追随

`about:*`、addons.mozilla.org、PDF ビューアなど、Firefox が拡張の注入を
禁止しているページでは中央オーバーレイの代わりにツールバー右上の
ポップアップで同じ UI が開く。

## キー操作

| キー | 動作 |
|---|---|
| Alt+K | ピッカーを開く / 閉じる（`about:addons` の「拡張機能のショートカットキーの管理」で変更可） |
| Ctrl+N / Ctrl+J / ↓ | 次へ |
| Ctrl+P / Ctrl+K / ↑ | 前へ |
| PageDown / PageUp | 10件移動 |
| Enter | 選択タブへ移動（別ウィンドウならそのウィンドウを前面化） |
| Esc | 閉じる（背景クリックでも閉じる） |
| Ctrl+U | クエリ消去 |
| Ctrl+D | 選択タブを閉じてピッカーは継続 |
| F2 | 選択タブへのエイリアス追加・編集 |

ページ側のショートカットが `Alt+K` を先に取るサイトでは開かないことがある。
その場合は上記の設定で別キーに変える。

## migemo の限界

migemo は「読み」の辞書なので、当たらない打ち方もある。

- `nikomanga` のようなスペースなし・途中飛ばしは不可。`niko manga` と区切る
- 英語綴りの外来語や略称は不可（`esperanto` は当たらず `esuperanto` は当たる。
  `precure` ではなく `purikyua`）
- 地名や固有名詞で辞書の読みとずれるもの（大通に `odori` など）は、
  `F2` のエイリアスで補うのが早い
- 短いクエリはノイズ対策が入っている: 1文字は migemo を使わず、2文字は
  かな・ASCII の一致だけ採用する（`ka` で会・画・談・結が並ぶのを防ぎつつ
  `ui` → うい は通す）。3文字の漢字一致は減点

## 権限とプライバシー

権限は3つだけ。

| 権限 | 理由 |
|---|---|
| `tabs` | タブのタイトル・URL・favicon・最終アクセス時刻を読んで一覧と検索を作るため |
| `storage` | エイリアスを `storage.local` に保存するため |
| `activeTab` | ショートカットを押したそのタブにだけ、オーバーレイをその場で注入するため |

履歴・ブックマーク・`<all_urls>` は要求しない。テレメトリなし、
外部送信なし。ネットワークに触れるのは、タブの favicon を
`img` として表示するときだけ（CSP の厳しいページでは文字タイルに落ちる）。
検索は background 側で完結し、ページ側へ渡すのは上位50件の結果だけ。

## 動作環境

Firefox 140 以降（Manifest V2、常駐 background に migemo 辞書を置いて
即時起動するため）。プライベートウィンドウで使う場合は `about:addons` の
tab-kensaku の設定でプライベートウィンドウでの実行を許可する。

### Chrome について

今は Firefox 専用。検索コア（`src/matcher.ts`）とピッカー UI は
ブラウザ API にほぼ触れていないので移植は難しくなく、差分はおおむね
次の通り。PR 歓迎。

- Manifest V3 化: `action`、service worker、`scripting` 権限、PNG アイコン
- 注入は `scripting.executeScript`、ポップアップは `action.openPopup`
- service worker がアイドルで寝るので、background のメモリに置いた
  辞書とタブのスナップショットは「無ければその場で作り直す」か
  `storage.session` へ移す必要がある
- 保護ページの判定が `chrome://` と Chrome Web Store に変わる

## 開発

Node.js 24 と npm。TypeScript + esbuild、UI フレームワークなし。
バンドルは minify しない。仕様の全体は [SPEC.md](SPEC.md)。

Windows（PowerShell 7）なら、テストから zip まで一括で:

```powershell
.\build.ps1            # 必要なら npm ci → test → typecheck → build → lint → package
.\build.ps1 -Clean     # node_modules を入れ直してから
```

Linux / macOS や、個別に回したいときは npm 直接で同じことができる:

```sh
npm ci
npm test           # matcher（実辞書）+ ピッカー UI（jsdom）の単体テスト
npm run typecheck
npm run build      # dist/ に拡張一式
npm run lint       # web-ext lint（dist/ が要るので build の後）
npm run package    # artifacts/ に zip
npm run source-zip # AMO 提出用の可読ソースアーカイブ
```

スクリーンショットは実タブを写さず、ダミータブで実際のピッカーと実辞書を
描画して作る（Chromium 系バイナリが要る。`CHROMIUM=/path/to/chrome` で指定可）:

```sh
npm run screenshots
```

### 一時読み込み（署名なしで試す）

1. `npm run build`（または `.\build.ps1`）
2. Firefox で `about:debugging#/runtime/this-firefox` を開く
3. 「一時的なアドオンを読み込む…」から `dist/manifest.json` を選ぶ
   （`artifacts/` の zip でも同じものが入っている）
4. Firefox を再起動すると消えるので、常用は署名版で

実機での確認項目は [docs/manual-testing.md](docs/manual-testing.md)。

## リリース（署名）

認証情報はリポジトリに置かない。[.env.example](.env.example) を `.env` に
コピーし、[AMO の API キー管理画面](https://addons.mozilla.org/developers/addon/api/key/)
で発行した JWT issuer / secret を入れる（`.env` は gitignore 済み）。

```powershell
.\build.ps1 -Sign                     # unlisted 署名（既定）
.\build.ps1 -Sign -Channel listed     # AMO へ公開提出
```

- 既定が unlisted なのは、listed が「公開される提出」だからで、
  明示指定したときだけ公開側に倒すため
- 認証情報はコマンドライン引数ではなく、web-ext が読む環境変数
  `WEB_EXT_API_KEY` / `WEB_EXT_API_SECRET` で渡す（プロセス一覧に出ない）
- バンドル済みコードの提出に AMO が求める可読ソースは、
  `npm run source-zip` のアーカイブを毎回添付する
- AMO は同一バージョンの再提出ができない。提出済みの版を直すときは
  `static/manifest.json` と `package.json` の version を上げてから
- 初回の listed 提出は、説明文やカテゴリなどのメタデータが要る。
  下書きは [docs/amo-listing.md](docs/amo-listing.md) にあるので、
  Web UI から入れるか `web-ext sign --amo-metadata` 用 JSON に起こす

PowerShell が無い環境では、同じことを手でやる:

```sh
npm run package && npm run source-zip
WEB_EXT_API_KEY=... WEB_EXT_API_SECRET=... \
  node node_modules/web-ext/bin/web-ext.js sign \
    --source-dir dist --artifacts-dir artifacts \
    --channel unlisted \
    --upload-source-code artifacts/tab-kensaku-0.1.0-source.zip
```

## ライセンス

本体は [MIT](LICENSE)。同梱物は [THIRD_PARTY.md](THIRD_PARTY.md) の通り、
[jsmigemo](https://github.com/oguna/jsmigemo) 0.5.2（MIT）と
[yet-another-migemo-dict](https://github.com/oguna/yet-another-migemo-dict)
v0.6 のコンパクト辞書（BSD-3-Clause、Mozc / UniDic 由来、ライセンス文同梱）。
