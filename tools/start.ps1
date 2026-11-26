# 刻印術師をパソコンで起動する（「ゲームを始める.bat」から呼ばれます）
# ゲームのフォルダで小さなサーバーを動かし、ブラウザで開きます。

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$port = 8000
$url = "http://localhost:$port"

Write-Host ''
Write-Host '  刻印術師 を起動しています……' -ForegroundColor Red
Write-Host ''

# すでに動いているときは、ブラウザを開くだけ
$busy = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($busy) {
  Write-Host '  ゲームはすでに起動しています。ブラウザで開きます。'
  Start-Process $url
  Start-Sleep -Seconds 3
  exit 0
}

if (-not (Get-Command py -ErrorAction SilentlyContinue)) {
  Write-Host '  Python が見つかりませんでした。Python を入れてから、もう一度試してください。' -ForegroundColor Yellow
  Read-Host '  Enter キーで閉じます'
  exit 1
}

Write-Host '  準備ができるとブラウザが開きます（30秒ほどかかることがあります）。'
Write-Host '  遊んでいる間は、この画面を閉じないでください。'
Write-Host '  遊び終わったら、この画面を閉じれば終了です。'
Write-Host ''

# サーバーの準備ができたらブラウザを開く（最大2分ほど待つ）
Start-Job -ScriptBlock {
  param($u)
  for ($i = 0; $i -lt 60; $i++) {
    try {
      Invoke-WebRequest -UseBasicParsing $u -TimeoutSec 2 | Out-Null
      Start-Process $u
      return
    } catch { Start-Sleep -Milliseconds 500 }
  }
} -ArgumentList $url | Out-Null

# サーバーを動かす（この画面を閉じると止まる）
& py -m http.server $port --bind 127.0.0.1
