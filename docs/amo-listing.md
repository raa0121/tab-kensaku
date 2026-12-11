# AMO listed 提出用下書き

addons.mozilla.org の掲載欄と審査ノートにそのまま貼るための下書き。
概要（summary）は 250 文字制限。カテゴリは最大2つ。

## 名前

tab-kensaku — migemo タブピッカー

## 概要（日本語、250文字以内）

Alt+K で画面中央にコマンドランチャ式のタブピッカーを開き、fuzzy + migemo で絞り込んで Enter で移動。niko manga → ニコニコ漫画、sapporo → 札幌のように、IME を切り替えずローマ字のまま日本語タイトルに当たります。Ctrl+D のタブ掃除、固有名詞エイリアス付き。権限3つ、外部送信なし。

## Summary (English, 250 characters max)

Press Alt+K for a command-launcher tab picker: fzf-style fuzzy search plus migemo, so romaji queries reach Japanese titles (niko manga finds ニコニコ漫画) without switching the IME. MRU order, Ctrl+D tab cleanup, aliases. No telemetry.

## カテゴリ・タグ案

- カテゴリ: Tabs（タブ）、Search Tools（検索ツール）
- タグ候補: migemo, fuzzy search, tab switcher, japanese, keyboard, romaji
  （AMO 側のタグ候補に無いものは弾かれることがあるので、提出画面で選べる範囲で）

## 説明文（日本語）

タブが増えるほど、「あのタブどこだっけ」はマウスで探す作業になります。
tab-kensaku は `Alt+K` で画面中央にピッカーを出し、タイトルの一部を打つだけで
目的のタブへ飛べるようにする拡張です。

**ローマ字のまま日本語に当たる。** 検索は fzf 式 fuzzy と migemo の合わせ技で、
IME を切り替えなくてもこう打てます。

- `niko manga` → ニコニコ漫画
- `sapporo` → 札幌市中央区の天気
- `shigure haishin` → しぐれうい配信中
- `zatsudan` / `kaigi` → 雑談 / 会議メモ
- `ghpr` → GitHub Pull Requests（英語は飛び文字 fuzzy）

クエリはスペース区切りで AND、一致箇所はハイライトされます。
ひらがな・カタカナ・全角半角の違いは畳みます。空クエリでは最近使った順に並び、
先頭が直前のタブなので、開いて即 Enter で往復できます。

**キーボードで完結。** Ctrl+N/P・矢印で選択、Enter で移動（別ウィンドウなら
前面化）、Ctrl+U でクエリ消去、Esc で閉じる。IME 変換中の Enter / Esc は
誤爆しません。ショートカットは Firefox の設定で変更できます。

**タブ掃除にも。** `Ctrl+D` で選択タブを閉じてもピッカーは残るので、
検索で集めた不要タブをその場で続けて消せます。

**固有名詞はエイリアスで。** 辞書にない読みや略称は、`F2` で URL パターンに
読み・タグをその場で付けられます。保存先はブラウザ内の storage.local のみ。

**小さな権限。** 要求するのは tabs / storage / activeTab の3つだけ。
履歴・ブックマーク・全サイトへのアクセスは要求しません。テレメトリなし、
外部送信なし（タブの favicon 表示を除く）。通常ウィンドウと
プライベートウィンドウのタブは混ぜません。

なお、`about:*` など Firefox が拡張の注入を禁止しているページでは、
中央オーバーレイの代わりにツールバーのポップアップで同じ UI が開きます。
migemo は読みの辞書なので、`nikomanga` のようなスペースなしの途中飛ばしや
英語綴りの外来語（`esperanto`）には当たらず、`niko manga`、`esuperanto` と
打つ必要があります。

XUL 時代の XUL/Migemo がやっていた「ローマ字で日本語を引く」体験を、
開いているタブだけに絞ってコマンドランチャの形で作り直しました。
ソースコードは MIT ライセンスで公開しています。

## Description (English)

The more tabs you open, the more "where was that tab?" becomes mouse work.
tab-kensaku puts a command-launcher-style picker in the middle of the page
with `Alt+K`: type a few letters of the title, hit Enter, and you are there.

**Romaji reaches Japanese titles.** Matching combines fzf-style fuzzy search
with migemo, so there is no need to switch the IME first:

- `niko manga` finds ニコニコ漫画
- `sapporo` finds 札幌市中央区の天気
- `shigure haishin` finds しぐれうい配信中
- `ghpr` finds GitHub Pull Requests (plain fuzzy for ASCII)

Queries are space-separated AND tokens, matches are highlighted, and
hiragana/katakana and full-width/half-width differences are folded away.
An empty query lists tabs most-recently-used first, so Alt+K then Enter
bounces back to the previous tab.

**Keyboard throughout.** Ctrl+N/P or arrows to move, Enter to switch
(focusing the other window when needed), Ctrl+U to clear, Esc to close.
Enter/Esc during IME composition never trigger the picker. The shortcut
can be changed in Firefox settings.

**Tab cleanup included.** `Ctrl+D` closes the selected tab and keeps the
picker open, so a search can gather the tabs you no longer need and delete
them on the spot.

**Aliases for proper nouns.** Readings the dictionary does not know can be
attached to a URL pattern with `F2`, stored only in storage.local.

**Small permissions.** Just tabs, storage, and activeTab. No history, no
bookmarks, no access to all sites, no telemetry, and nothing leaves the
browser except favicon images. Normal and private windows never mix.

On pages where Firefox forbids extension injection (`about:*`, the PDF
viewer, addons.mozilla.org), the same UI opens as a toolbar popup instead
of a centered overlay. Migemo is a readings dictionary, so run-together
queries (`nikomanga`) and English spellings of loanwords (`esperanto`)
need to be typed as `niko manga` and `esuperanto`.

Open source under the MIT license.

## プライバシー

- データ収集: なし（manifest の `data_collection_permissions: { required: ["none"] }`）
- エイリアスは `storage.local` にだけ保存され、送信されない
- ネットワークアクセスは、タブの favicon を `img` として表示するときだけ
- プライバシーポリシー欄に貼る文面:

> tab-kensaku does not collect, store remotely, or transmit any user data.
> Tab titles and URLs are read locally to build the picker list and are
> never sent anywhere. User-defined aliases are kept in the browser's
> local extension storage. The only network requests are the tabs' own
> favicon images, loaded by the browser for display.

## 審査向けノート（Notes for Reviewers）

> tab-kensaku is a keyboard-driven tab switcher. Press Alt+K on any normal
> web page to open a centered overlay picker; on restricted pages
> (about:*, PDF viewer) the same UI opens as the toolbar popup. Type to
> filter (fuzzy + migemo; e.g. with a tab titled ニコニコ漫画 open, the
> query "niko manga" finds it), Enter switches tabs, Ctrl+D closes the
> selected tab, F2 edits a local alias, Esc closes. No account or server
> is involved.
>
> Permissions, one by one:
> - `tabs`: read tab titles, URLs, favicons and lastAccessed times to
>   build the list and search it.
> - `storage`: save user-defined aliases in storage.local.
> - `activeTab`: inject the overlay content script into the tab where the
>   user just pressed the shortcut. No host permissions are requested.
>
> Build: the submitted package is bundled with esbuild from TypeScript,
> unminified; the human-readable sources are attached as the source
> archive. To reproduce, with Node.js 24 and npm on any OS:
>
>     npm ci
>     npm test
>     npm run typecheck
>     npm run build     # writes dist/
>     npm run lint
>     npm run package   # writes artifacts/tab-kensaku-<version>.zip
>
> Dependencies come only from the npm registry via the included
> package-lock.json. The one runtime dependency is jsmigemo 0.5.2 (MIT,
> https://github.com/oguna/jsmigemo), bundled unmodified.
>
> The binary file `migemo-compact-dict` (1,384,379 bytes) is data, not
> code: a LOUDS-trie readings dictionary from yet-another-migemo-dict
> v0.6 (https://github.com/oguna/yet-another-migemo-dict/releases/tag/v0.6,
> asset migemo-compact-dict.zip, SHA-256
> 8c7e0dac0797d215ef4ff93370ab368bf347bb7a44b7f416614e9401cac84cc0),
> generated upstream from Mozc and UniDic, included unmodified under
> BSD-3-Clause. Licenses are in the package under licenses/ and the
> provenance is recorded in THIRD_PARTY.md.
>
> No remote code, no eval of remote input, no telemetry. The only network
> loads are tabs' favicon images in img elements.

## 提出前チェック

- [ ] version が未提出の番号か（AMO は同一バージョンの再提出不可）
- [ ] `npm run package` の zip と `npm run source-zip` のソースアーカイブ
- [ ] スクリーンショット: `docs/screenshots/search.png` と `mru.png`
      （どちらもダミータブで、実在の閲覧セッションは写っていない）
- [ ] ライセンス欄: MIT
- [ ] サポート用 URL / メール、ホームページ（リポジトリ）を入れるか決める
- [ ] 初回 listed はメタデータが要るので、Web UI で入れるか
      `--amo-metadata` 用 JSON に起こすか決める
