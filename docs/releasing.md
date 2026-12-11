# リリース（署名と AMO 提出）

メンテナ向けの手順です。署名に使う認証情報はリポジトリに置きません。

まず [.env.example](../.env.example) を `.env` にコピーして、
[AMO の API キー管理画面](https://addons.mozilla.org/developers/addon/api/key/)
で発行した JWT issuer と secret を入れてください。`.env` は gitignore
済みです。

```powershell
.\build.ps1 -Sign                     # unlisted 署名（既定）
.\build.ps1 -Sign -Channel listed     # AMO へ公開提出
```

いくつか補足があります。

- 既定のチャンネルが unlisted なのは、listed が「公開される提出」だからです。
  公開側に倒すときは、明示的に指定した場合だけにしてあります
- 認証情報はコマンドライン引数ではなく、web-ext が読む環境変数
  `WEB_EXT_API_KEY` / `WEB_EXT_API_SECRET` で渡します。こうしておくと、
  プロセス一覧にキーが出てきません
- バンドル済みコードの提出では AMO が可読ソースを求めるので、
  `npm run source-zip` のアーカイブを毎回添付します
- AMO では同じバージョンを再提出できません。提出済みの版を直すときは、
  先に `static/manifest.json` と `package.json` の version を上げて
  ください
- 初回の listed 提出では、説明文やカテゴリなどのメタデータが必要です。
  下書きは [amo-listing.md](amo-listing.md) にありますので、Web UI から
  入力するか、`web-ext sign --amo-metadata` 用の JSON に起こしてください

PowerShell が無い環境では、同じことを次のように実行できます。

```sh
npm run package && npm run source-zip
WEB_EXT_API_KEY=... WEB_EXT_API_SECRET=... \
  node node_modules/web-ext/bin/web-ext.js sign \
    --source-dir dist --artifacts-dir artifacts \
    --channel unlisted \
    --upload-source-code artifacts/tab-kensaku-0.1.0-source.zip
```
