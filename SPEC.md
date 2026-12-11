# tab-kensaku 仕様 v0.1

Firefox のタブ移動をコマンドランチャ式に行う拡張。ショートカットで画面中央に
ピッカーを出し、fuzzy + migemo で絞り込んで Enter で移動する。
既存の fuzzy タブスイッチャとの違いは、ローマ字のまま日本語タイトル
（ニコニコ漫画、しぐれうい配信、札幌…）に当たることと、固有名詞エイリアス。

## 体験

- `Alt+K`（変更可）で現在のページ中央上部にオーバーレイを開く。
  同じキー・Esc・背景クリックで閉じ、フォーカスは元のページに戻す
- 空クエリでは MRU 順（`lastAccessed` 降順）。先頭は直前のタブで、
  開いて即 Enter で往復できる。現在のタブは空クエリの一覧からは除き、
  クエリを入力したときだけ「現在」バッジ付きで候補に入れる
  （いま見ているページへの F2 エイリアスのため）。現在のタブで Enter
  したら移動せずピッカーを閉じる
- 打つたびに即時絞り込み。一致箇所をハイライト
- 行表示: favicon / タイトル / ホスト名 / バッジ
  （現在・ピン留め・音声再生中・ミュート・破棄済み・別ウィンドウ）
- 対象は全ウィンドウのタブ。ただし通常ウィンドウとプライベートウィンドウの
  タブは混ぜない（開いた側の種別だけを出す）
- `about:*`、addons.mozilla.org、PDF ビューアなど注入できないページでは
  同じ UI をツールバーポップアップで開く（`browserAction.openPopup()`。
  Firefox 149 未満はユーザー操作が要るためコマンドハンドラから同期的に
  呼び、それでも拒否されたらポップアップウィンドウに落とす）

### キー操作

| キー | 動作 |
|---|---|
| Ctrl+N / Ctrl+J / ↓ | 次へ |
| Ctrl+P / Ctrl+K / ↑ | 前へ |
| PageDown / PageUp | ページ移動 |
| Enter | 選択タブへ移動（別ウィンドウならそのウィンドウを前面化） |
| Esc | 閉じる |
| Ctrl+U | クエリ消去 |
| Ctrl+D | 選択タブを閉じてピッカーは継続 |
| F2 | 選択タブへのエイリアス追加・編集 |

IME 変換中（`isComposing`）の Enter / Esc はピッカー操作にしない。

## 検索

- クエリはスペース区切りでトークン AND
- 各トークンは次のうち最良スコアを採用し、全トークン合計で順位付け
  1. タイトルの直接 fuzzy（飛び文字一致、fzf 式スコアリング）
  2. タイトルの migemo 連続一致（ASCII トークンのみ）
  3. エイリアスの fuzzy
  4. ホスト名 / URL の fuzzy（低ウェイト）
- スコア要素: 連続一致・単語境界ボーナス、先頭寄り優遇、完全な部分文字列ボーナス。
  MRU は同点のタイブレークのみ
- 短いクエリの暴発対策（実辞書で実測して決定）: 1 文字は migemo を使わない
  （数千漢字に展開され生成に数十 ms かかる）。2 文字はかな・ASCII の一致だけ
  採用し漢字一致を捨てる（`ka` の会・画・談・結を弾き、`ui`→うい は通す）。
  3 文字の漢字一致は減点する
- 正規化: NFKC、小文字化、ひらがな/カタカナの畳み込み。
  ハイライト位置を保つため正規化後→元のインデックス対応表を持つ
- migemo 正規表現はトークン単位でキャッシュする
- 辞書ロードが終わる前に開かれた場合は直接 fuzzy の結果を先に出し、
  ロード完了で再検索する

例: `niko manga` → ニコニコ漫画 / `ghpr` → GitHub Pull Requests /
`shigure haishin` / `sapporo` → 札幌 / 日本語直接入力も fuzzy が拾う。

### エイリアス

migemo 辞書にない固有名詞（紬希、猫魔など）用。URL パターン
（既定はホスト名 + パス、編集可。照合はホスト+パス+クエリへの前方一致で、
  最長一致が勝つ）→ 読み・タグの列を `storage.local` に保存。
F2 でその場で追加できる。外部送信は一切しない。

## 構成

- Firefox 専用、Manifest V2、persistent background。
  migemo 辞書（1.38MB、パースは実測 24〜49ms だが fetch 込みでは開く瞬間に
  間に合わない）を常駐させて即時起動するため。
  matcher は独立モジュールにして MV3 移行の余地を残す
- background: 辞書と jsmigemo を保持し、タブのスナップショット取得と検索を担う。
  UI からはクエリを送って上位50件を受け取るだけにする
  （辞書や全タブ情報をページ側に渡さない）
- オーバーレイ: `activeTab` でその場注入する content script +
  closed Shadow DOM。ページの CSS と干渉しない。注入済みならトグル
- ポップアップ: オーバーレイと共通のピッカー UI コンポーネントを使う
- 権限: `tabs` / `storage` / `activeTab` のみ。履歴・ブックマーク・
  `<all_urls>` は要求しない。コンテナ名表示（`contextualIdentities`）は後回し
- テレメトリなし、ネットワークアクセスなし（favicon の表示を除く）

### 部品

- jsmigemo（oguna、MIT）— クエリから migemo 正規表現を生成
- yet-another-migemo-dict v0.6 のコンパクト辞書（Mozc + UniDic ベース、
  BSD-3-Clause、1,384,379 バイト）を同梱。出典・SHA-256・ライセンスは
  THIRD_PARTY.md と licenses/ に記録
- manifest: ID `tab-kensaku@raa0121.info`、`strict_min_version: 140.0`
  （data_collection_permissions の宣言形式に合わせる）、
  `data_collection_permissions: { required: ["none"] }`
  （2025-11-03 以降の新規提出は MV2 でも必須）。バンドルは minify しない
- TypeScript + esbuild、UI フレームワークなし。web-ext で lint / パッケージ

## v0.1 に入れないもの

- 履歴・ブックマーク・ウェブ検索、コマンド実行（ピン留め操作など）
- 選択履歴による frecency 学習（v1.5 候補）
- gap migemo: `nikomanga` のようなスペースなし・途中飛ばしを、
  クエリ分割の DP 探索 + ギャップ罰則で通す方式（v2 研究）
- コンテナ名・色の表示、テーマ設定 UI（OS のライト/ダーク追随のみ）
- Chrome 対応

## 検証

- matcher の単体テスト（Node、実辞書）とピッカー UI の操作テスト（jsdom）:
  実タブ風フィクスチャ
  （ニコニコ漫画 / しぐれうい配信 / 橘紬希 / GitHub PR / 札幌の天気 / YouTube 等）で
  代表クエリの順位を固定する。IME・短クエリ暴発・エイリアスのケース含む
- `web-ext lint` 通過、配布 zip 生成
- 実機確認は Firefox で about:debugging の一時読み込みから行う。
  項目は [docs/manual-testing.md](docs/manual-testing.md)
