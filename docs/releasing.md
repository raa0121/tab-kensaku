# リリース（署名と AMO 提出）

メンテナ向けの手順です。署名に使う認証情報はリポジトリに置きません。

運用の全体像は次の通りです。

- **初回の listed 提出（v1.0.0）は Web UI** で行います。説明文・
  カテゴリ・ライセンス・スクリーンショットが要るので、画面で入れて
  バリデーション結果もその場で見るほうが確実だからです。下書きは
  [amo-listing.md](amo-listing.md) にあります。提出したあとに同じ
  コミットへ `v1.0.0` タグを切ると、ワークフローは AMO にその版が
  既にあるのを見て提出を飛ばし、GitHub Release だけを作ります
- **2 回目以降の更新はタグ**で出します。`v*` タグを Push すると
  GitHub Actions（`.github/workflows/release.yml`）が、テストから
  AMO への提出と GitHub Release の作成までを行います。AMO に既に
  ある版では提出を飛ばすので、ジョブの再実行も安全です
- 手元での署名（unlisted を含む）は、これまで通り `build.ps1` で
  できます。手順は末尾にあります

AMO では同じバージョンを再提出できません。提出した版は、審査に
落ちても消費されます。直すときは版番号を上げてください。

## v1.0.0（初回 listed）の流れ

1. 版番号を 1.0.0 に上げてコミットし、そのコミットで
   手元ビルドした zip とソース zip を、Web UI から既存アドオンの
   listed 版として提出します。説明文などは
   [amo-listing.md](amo-listing.md) の下書きから入れます
2. 提出が済んだら、同じコミットに `v1.0.0` タグを切って Push
   します。ワークフローは AMO に 1.0.0 が既にあるのを見て提出を
   飛ばし、GitHub Release だけを作ります。審査の完了を待つ必要は
   ありませんが、審査に落ちると Release だけが先に残るので、
   承認を見てからタグを切るほうが座りは良くなります

Release の zip はタグのコードからの作り直しなので、タグが提出した
コミットとずれていると、AMO の版と中身の違う zip が並んで
しまいます。

## タグで出す（2 回目以降）

### 事前準備: Secrets の登録

[AMO の API キー管理画面](https://addons.mozilla.org/developers/addon/api/key/)
で発行した JWT issuer と secret を、GitHub リポジトリの
Settings → Secrets and variables → Actions → New repository secret
から、次の名前で登録してください。手元の `.env` と同じ値で構いません。

- `AMO_JWT_ISSUER`
- `AMO_JWT_SECRET`

未登録のままタグを切ると、ワークフローはビルド前の確認で止まります。

### 版番号を上げてタグを切る

版番号は `static/manifest.json`、`package.json`、
`package-lock.json` にあります。後ろの 2 つは
`npm version <版> --no-git-tag-version` で一緒に上がるので、
manifest だけ手で揃えてください。lock が古いままだと
`npm ci` が同期ずれで止まることがあります。上げたらコミットし、
同じ版のタグを Push してください。

```sh
# npm version 0.1.1 --no-git-tag-version と static/manifest.json の手修正で版を上げてから
git commit -am "Release v0.1.1"
git tag v0.1.1
git push origin master v0.1.1
```

タグと manifest / package.json の版番号がずれていると、ワークフローは提出前に
失敗します。ずれたまま出すと、タグと違う版が AMO に焼き付いて
しまうためです。

ワークフローの中身は、版番号と Secrets の確認 → AMO にその版が
既にあるかの確認 → `npm ci` → テスト → 型チェック → ビルド → lint →
package → ソース zip → `web-ext sign --channel listed` で AMO へ提出 →
GitHub Release の作成、という順です。補足が 4 つあります。

- 既存版の確認は `scripts/amo-version-exists.mjs` が AMO API の
  版一覧（unlisted 込み。版番号はチャンネルをまたいで一意なため）を
  見て行います。既にあれば提出だけを飛ばして Release 作成に進みます。
  API に触れない・認証が通らないなど、確認できなかったときは
  「無い」とみなさずジョブを落とします。二重提出より止まるほうが
  安いためです。アドオンは unlisted 提出で登録済みのはずなので、
  404 も異常として扱います

- 審査の完了は待ちません（`--approval-timeout 0`）。審査は数時間から
  数日かかることがあり、ジョブの上限にも当たるためです。
  バリデーションの完了とソース添付までは web-ext が待ちますので、
  ジョブが緑なら提出自体は通っています。審査の結果は AMO からの
  メールと、開発者ダッシュボードで確認してください
- Release に置くのは、タグのコードから作った未署名 zip とソース
  zip です。提出を飛ばした版（v1.0.0 など）では、Web UI に上げた
  ものとタグが同じコミットであることが前提になります。タグは
  提出したコミットそのものに切ってください。listed の署名済み
  xpi は、審査通過後に AMO が配るものなので、タグの時点では手元に
  ありません。インストールの入口は AMO です
- バンドル済みコードの提出では AMO が可読ソースを求めるので、
  `npm run source-zip` のアーカイブを毎回添付します。認証情報は
  コマンドライン引数ではなく、web-ext が読む環境変数
  `WEB_EXT_API_KEY` / `WEB_EXT_API_SECRET` で渡します

### 失敗したときの復旧

- **版番号のずれ・テスト失敗など、提出前の失敗**: AMO には何も
  届いていません。直してから、タグを切り直してください
  （`git tag -d v0.1.1` と `git push origin :refs/tags/v0.1.1` で
  消してから、改めてタグを切ります）
- **既存版の確認で落ちた場合**: AMO API に触れなかったか、認証が
  通らなかったかです。ログの HTTP ステータスと対処を見て、
  Secrets を直すか時間を置くかしてから、ジョブを再実行して
  ください。AMO には何も届いていません
- **提出の途中で落ちた場合・提出は通って Release 作成で落ちた
  場合**: どちらもジョブをそのまま再実行してください。版が AMO に
  出来ていれば提出は飛ばされて Release だけが作られ、出来て
  いなければ提出からやり直します。Release が既にあるときは、
  添付ファイルだけを入れ替えます
- **Secrets が無い状態で Release だけ作りたい場合**: Actions
  タブから Release ワークフローを手動実行（Run workflow）し、
  タグ名を入れて「AMO 提出を飛ばして Release だけ作る」を有効に
  してください。AMO には一切触りません
- **審査に落ちた場合**: その版は消費されています。再実行しても
  既存版として提出が飛ばされるだけなので、指摘を直し、パッチ版を
  上げて新しいタグで出してください

## 手元で署名する

まず [.env.example](../.env.example) を `.env` にコピーして、
[AMO の API キー管理画面](https://addons.mozilla.org/developers/addon/api/key/)
で発行した JWT issuer と secret を入れてください。`.env` は gitignore
済みです。

```powershell
.\build.ps1 -Sign                     # unlisted 署名（既定）
.\build.ps1 -Sign -Channel listed     # AMO へ公開提出
```

既定のチャンネルが unlisted なのは、listed が「公開される提出」
だからです。公開側に倒すときは、明示的に指定した場合だけに
してあります。認証情報の渡し方とソース添付は、タグのときと
同じです。

PowerShell が無い環境では、同じことを次のように実行できます。

```sh
npm run package && npm run source-zip
WEB_EXT_API_KEY=... WEB_EXT_API_SECRET=... \
  node node_modules/web-ext/bin/web-ext.js sign \
    --source-dir dist --artifacts-dir artifacts \
    --channel unlisted \
    --upload-source-code artifacts/tab-kensaku-0.1.0-source.zip
```
