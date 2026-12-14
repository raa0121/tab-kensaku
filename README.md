# tab-kensaku

[![AMO version](https://img.shields.io/amo/v/tab-kensaku)](https://addons.mozilla.org/firefox/addon/tab-kensaku/)

> A command-launcher-style tab switcher for Firefox. Press `Alt+K`, type a
> few letters, hit Enter. Matching combines fzf-style fuzzy search with
> [migemo](https://github.com/oguna/jsmigemo), so romaji queries reach
> Japanese tab titles without switching the IME: `niko manga` finds
> ニコニコ漫画, `sapporo` finds 札幌. Three permissions, no telemetry, no
> history or bookmarks access. Firefox only; the rest of this README is in
> Japanese.

tab-kensaku は、Firefox のタブ移動をコマンドランチャ式にする拡張機能です。
`Alt+K` を押すと画面中央にピッカーが開くので、行きたいタブのタイトルを
数文字打って、Enter を押してください。

既存の fuzzy タブスイッチャとの違いは、**日本語のタイトルにローマ字のまま
当たる**ことです。IME を切り替える必要はありません。たとえば、こんなふうに
打てます。

| クエリ | 当たるタブ |
|---|---|
| `niko manga` | ニコニコ漫画 |
| `sapporo` | 札幌市中央区の天気 |
| `shigure haishin` | しぐれうい配信中 |
| `zatsudan` / `kaigi` / `kensaku` | 雑談 / 会議メモ / 検索結果 |
| `ghpr` | GitHub Pull Requests（英語は飛び文字 fuzzy） |

![niko manga で検索中](docs/screenshots/search.png)

何も入力していない状態では、最近使った順（MRU）にタブが並びます。
先頭に来るのは直前まで見ていたタブなので、ピッカーを開いてそのまま
Enter を押せば、2つのタブを行き来できます。

![空クエリの MRU 一覧](docs/screenshots/mru.png)

ローマ字で日本語のタブや履歴を引くという体験は、もともと XUL 時代の
XUL/Migemo がロケーションバーで提供していたものでした。WebExtensions への
移行で必要な API がなくなってしまいましたが、tab-kensaku はその体験を、
履歴には触れず開いているタブだけに絞って、コマンドランチャの形で
作り直したものです。

## インストール

Firefox Add-ons（AMO）で公開しています。
[tab-kensaku - migemo tab picker](https://addons.mozilla.org/firefox/addon/tab-kensaku/)
からインストールできます。ソースから試したい場合は、
[開発](#開発)の手順でビルドして一時読み込みもできます。

動作環境は Firefox 142 以降です。Manifest V2 の常駐 background に
migemo 辞書を置くことで、ショートカットを押してから開くまでの待ち時間を
なくしています。プライベートウィンドウで使いたい場合は、`about:addons` の
tab-kensaku の設定で、プライベートウィンドウでの実行を許可してください。

## 特徴

- 全ウィンドウのタブが検索対象です。ただし、通常ウィンドウと
  プライベートウィンドウのタブを混ぜることはしません。いま見ている
  タブは、何も入力していない一覧からは除きますが、検索すると「現在」
  バッジ付きで候補に入ります。その場でエイリアスを付けたいときに
  便利です
- クエリはスペース区切りで AND 検索になります。各語については、
  タイトルの fuzzy 一致、migemo の連続一致、エイリアス、ホスト名・URL の
  うち一番よく当たったものを採用し、一致した箇所をハイライトします。
  ひらがなとカタカナ、全角と半角の違いも吸収します
- 各行には favicon、タイトル、ホスト名のほか、現在・ピン留め・
  音声再生中・ミュート・破棄済み・別ウィンドウといった状態のバッジを
  表示します
- `Ctrl+D` を押すと、選択中のタブを閉じたうえでピッカーが開いたまま
  残ります。検索して目についた不要なタブを、その場で次々と消していく
  タブ掃除にも便利です（いま見ているタブ自体を閉じた場合は、
  オーバーレイもページと一緒に消えます）
- 辞書に載っていない固有名詞には、`F2` でエイリアス（URL パターンに
  対する読みやタグ）をその場で付けられます。保存先は `storage.local`
  だけです
- IME で変換している最中の Enter や Esc は、ピッカーの操作として
  扱いません。変換を確定したつもりでタブが切り替わってしまう、といった
  ことはありません
- 見た目は OS のライト / ダークテーマに追随します

なお、`about:*` や addons.mozilla.org、PDF ビューアなど、Firefox が拡張機能の
注入を禁止しているページでは、中央のオーバーレイの代わりにツールバー右上の
ポップアップで同じ UI が開きます。操作はどちらでも同じです。

## キー操作

| キー | 動作 |
|---|---|
| Alt+K | ピッカーを開く / 閉じる（`about:addons` の「拡張機能のショートカットキーの管理」で変更できます） |
| Ctrl+N / Ctrl+J / ↓ | 次のタブへ |
| Ctrl+P / Ctrl+K / ↑ | 前のタブへ |
| PageDown / PageUp | 10件ずつ移動 |
| Enter | 選択中のタブへ移動（別ウィンドウのタブなら、そのウィンドウを前面に出します） |
| Esc | 閉じる（背景をクリックしても閉じます） |
| Ctrl+U | クエリを消去 |
| Ctrl+D | 選択中のタブを閉じて、ピッカーはそのまま |
| F2 | 選択中のタブへのエイリアス追加・編集 |

サイトによっては、ページ側のショートカットが `Alt+K` を先に受け取って
しまい、ピッカーが開かないことがあります。そのようなサイトをよく使う
場合は、上記の設定から別のキーに変えてみてください。

## migemo で当てるコツ

migemo は「読み」の辞書を引く仕組みなので、打ち方によっては当たらない
こともあります。次の点を押さえておくと、だいたい思い通りに当たります。

- 語の切れ目にはスペースを入れてください。`nikomanga` のように
  つなげて途中の文字を飛ばす打ち方には対応していないので、
  `niko manga` と区切るのが確実です
- 外来語は英語の綴りではなく、カタカナの読みで打ってください。
  たとえばエスペラントは `esperanto` では当たらず `esuperanto` で
  当たりますし、プリキュアは `precure` ではなく `purikyua` です
- 地名や固有名詞の中には、辞書の読みと実際の読みがずれているものも
  あります（大通に `odori` など）。よく開くページでしたら、`F2` で
  エイリアスを付けてしまうのが早道です
- 短いクエリでは、関係のないタブが大量に並ばないよう調整しています。
  1文字では migemo を使わず、2文字ではかなと ASCII の一致だけを
  採用します。これにより、`ka` と打って会・画・談・結が並ぶような
  ことは防ぎつつ、`ui` で「うい」に当たるようにはしてあります。
  3文字の漢字一致は、少しだけ順位を下げています

## 権限とプライバシー

要求する権限は、次の3つだけです。

| 権限 | 理由 |
|---|---|
| `tabs` | タブのタイトル・URL・favicon・最終アクセス時刻を読んで、一覧と検索を作るためです |
| `storage` | エイリアスを `storage.local` に保存するためです |
| `activeTab` | ショートカットを押したそのタブにだけ、オーバーレイをその場で注入するためです |

履歴やブックマークへのアクセスも、`<all_urls>` のような広い権限も
要求しません。テレメトリはなく、外部への送信もありません。
ネットワークに触れるのは、タブの favicon を画像として表示するときだけです
（CSP の厳しいページでは、代わりに文字のタイルを表示します）。
検索そのものは background 側で完結していて、ページ側へ渡すのは
上位50件の結果だけです。

## Chrome について

いまのところ Firefox 専用です。とはいえ、検索コア（`src/matcher.ts`）と
ピッカー UI はブラウザ API にほとんど触れていないので、移植そのものは
難しくないはずです。差分はおおむね次の通りで、PR は歓迎します。

- Manifest V3 への移行（`action`、service worker、`scripting` 権限、
  PNG アイコン）
- 注入は `scripting.executeScript`、ポップアップは `action.openPopup` に
  置き換えます
- service worker はアイドル状態で停止してしまうため、background の
  メモリに置いている辞書とタブのスナップショットについては、
  「無ければその場で作り直す」か `storage.session` へ移す必要があります
- 保護ページの判定先が `chrome://` と Chrome Web Store に変わります

## 開発

必要なのは Node.js 24 と npm です。TypeScript + esbuild で書かれていて、
UI フレームワークは使っていません。バンドルは minify しません。
仕様の全体については [SPEC.md](SPEC.md) をご覧ください。

Windows（PowerShell 7）でしたら、テストから zip の作成まで一括で
実行できます。

```powershell
.\build.ps1            # 必要なら npm ci → test → typecheck → build → lint → package
.\build.ps1 -Clean     # node_modules を入れ直してから
```

Linux / macOS の場合や、個別に実行したい場合は、npm から直接同じことが
できます。

```sh
npm ci
npm test           # matcher（実辞書）+ ピッカー UI（jsdom）の単体テスト
npm run typecheck
npm run build      # dist/ に拡張一式
npm run lint       # web-ext lint（dist/ が要るので build の後）
npm run package    # artifacts/ に zip
npm run source-zip # AMO 提出用の可読ソースアーカイブ
```

README のスクリーンショットは、実在のタブを写したものではありません。
ダミーのタブに対して実際のピッカーと実辞書で描画して作っています
（Chromium 系バイナリが必要です。`CHROMIUM=/path/to/chrome` で
指定できます）。

```sh
npm run screenshots
```

### 一時読み込み（署名なしで試す）

1. `npm run build`（または `.\build.ps1`）でビルドします
2. Firefox で `about:debugging#/runtime/this-firefox` を開きます
3. 「一時的なアドオンを読み込む…」から `dist/manifest.json` を選びます
   （`artifacts/` の zip にも同じものが入っています）
4. 一時読み込みした拡張機能は Firefox を再起動すると消えてしまうので、
   常用する場合は署名版をお使いください

実機での確認項目は [docs/manual-testing.md](docs/manual-testing.md) に、
署名と AMO 提出の手順は [docs/releasing.md](docs/releasing.md) に
まとめてあります。

## ライセンス

本体は [MIT](LICENSE) です。同梱物については
[THIRD_PARTY.md](THIRD_PARTY.md) の通りで、
[jsmigemo](https://github.com/oguna/jsmigemo) 0.5.2（MIT）と、
[yet-another-migemo-dict](https://github.com/oguna/yet-another-migemo-dict)
v0.6 のコンパクト辞書（BSD-3-Clause、Mozc / UniDic 由来。ライセンス文を
同梱しています）を使わせてもらっています。
