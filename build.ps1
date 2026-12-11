#Requires -Version 7
<#
.SYNOPSIS
  tab-kensaku をテスト・ビルドし、artifacts\ に zip を作る。-Sign で AMO 署名まで行う。
.PARAMETER Sign
  ビルド後に web-ext sign で AMO へ提出する。認証情報はリポジトリ直下の .env
  (AMO_JWT_ISSUER / AMO_JWT_SECRET、.env.example 参照) から読む。
.PARAMETER Channel
  署名チャンネル。既定は unlisted。listed は AMO に公開される提出なので、
  誤爆を避けるため明示指定したときだけ使う。
.PARAMETER Clean
  node_modules があっても npm ci からやり直す。
#>
param(
    [switch]$Sign,
    [ValidateSet('listed', 'unlisted')]
    [string]$Channel = 'unlisted',
    [switch]$Clean
)
$ErrorActionPreference = 'Stop'

function Invoke-Step {
    param([string]$Name, [scriptblock]$Command)
    Write-Host "==> $Name"
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "$Name failed (exit $LASTEXITCODE)" }
}

Push-Location $PSScriptRoot
try {
    # npm ci は node_modules を丸ごと入れ直すので、無いときと -Clean のときだけ。
    # ロックファイル通りに入る ci のほうを使い、install で lock を動かさない。
    if ($Clean -or -not (Test-Path 'node_modules')) {
        Invoke-Step 'npm ci' { npm ci }
    }
    Invoke-Step 'npm test' { npm test }
    Invoke-Step 'npm run typecheck' { npm run typecheck }
    # lint は dist\ を見るので、先にビルドしておく
    Invoke-Step 'npm run build' { npm run build }
    Invoke-Step 'npm run lint' { npm run lint }
    Invoke-Step 'npm run package' { npm run package }

    $version = (Get-Content -Raw 'package.json' | ConvertFrom-Json).version
    Write-Host "built: artifacts\tab-kensaku-$version.zip"

    if (-not $Sign) { return }

    $envPath = Join-Path $PSScriptRoot '.env'
    if (-not (Test-Path $envPath)) {
        throw ".env がありません。.env.example をコピーして AMO_JWT_ISSUER / AMO_JWT_SECRET を入れてください (取得先: https://addons.mozilla.org/developers/addon/api/key/)"
    }
    $values = @{}
    foreach ($line in Get-Content $envPath) {
        if ($line -match '^\s*(#|$)') { continue }
        if ($line -match '^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
            $value = $Matches[2].Trim()
            if ($value.Length -ge 2 -and
                (($value.StartsWith('"') -and $value.EndsWith('"')) -or
                 ($value.StartsWith("'") -and $value.EndsWith("'")))) {
                $value = $value.Substring(1, $value.Length - 2)
            }
            $values[$Matches[1]] = $value
        }
    }
    $missing = @('AMO_JWT_ISSUER', 'AMO_JWT_SECRET') |
        Where-Object { -not $values.ContainsKey($_) -or [string]::IsNullOrWhiteSpace($values[$_]) }
    if ($missing) {
        throw ".env に $($missing -join ' / ') がありません (.env.example 参照)"
    }

    # AMO はバンドル済みコードの提出に可読ソースの添付を求めるので、毎回作って渡す
    Invoke-Step 'npm run source-zip' { npm run source-zip }

    # 認証情報はコマンドライン引数にするとプロセス一覧に見えるため、
    # web-ext が読む環境変数で渡し、終わったら元の値に戻す。値は出力しない。
    $previousKey    = $env:WEB_EXT_API_KEY
    $previousSecret = $env:WEB_EXT_API_SECRET
    try {
        $env:WEB_EXT_API_KEY    = $values['AMO_JWT_ISSUER']
        $env:WEB_EXT_API_SECRET = $values['AMO_JWT_SECRET']
        Invoke-Step "web-ext sign --channel $Channel" {
            node node_modules/web-ext/bin/web-ext.js sign `
                --source-dir dist `
                --artifacts-dir artifacts `
                --channel $Channel `
                --upload-source-code "artifacts/tab-kensaku-$version-source.zip"
        }
    } finally {
        $env:WEB_EXT_API_KEY    = $previousKey
        $env:WEB_EXT_API_SECRET = $previousSecret
    }
    Write-Host "signed ($Channel): artifacts\"
} finally { Pop-Location }
