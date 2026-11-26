# 刻印術師をパソコンで起動する
#   「ゲームを始める.bat」 … このパソコンのブラウザで遊ぶ
#   「iPhoneで遊ぶ.bat」   … 家のWi-Fiにつないだ iPhone から遊ぶ（-Lan）
#   「問題チェック.bat」   … 親が問題を確認する画面を開く（-Check）
# ゲームのフォルダで小さなサーバーを動かします。この画面を閉じると止まります。

param([switch]$Lan, [switch]$Check)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$port = 8000
$url = "http://localhost:$port"

function Wait-Close {
  Write-Host ''
  Read-Host '  Enter キーで閉じます' | Out-Null
}

Write-Host ''
Write-Host '  刻印術師 を起動しています……' -ForegroundColor Red
Write-Host ''

if (-not (Get-Command py -ErrorAction SilentlyContinue)) {
  Write-Host '  Python が見つかりませんでした。Python を入れてから、もう一度試してください。' -ForegroundColor Yellow
  Wait-Close
  exit 1
}

# 準備ができたらブラウザを開く（最大2分ほど待つ）
function Open-WhenReady($u, $ping) {
  Start-Job -ScriptBlock {
    param($u, $ping)
    for ($i = 0; $i -lt 60; $i++) {
      try {
        Invoke-WebRequest -UseBasicParsing $ping -TimeoutSec 2 | Out-Null
        Start-Process $u
        return
      } catch { Start-Sleep -Milliseconds 500 }
    }
  } -ArgumentList $u, $ping | Out-Null
}

# ----- 問題チェック画面 -----
if ($Check) {
  $cport = 8001
  $curl = "http://localhost:$cport/tools/check.html"
  if (Get-NetTCPConnection -LocalPort $cport -State Listen -ErrorAction SilentlyContinue) {
    Write-Host '  問題チェック画面はすでに起動しています。ブラウザで開きます。'
    Start-Process $curl
    Start-Sleep -Seconds 3
    exit 0
  }
  Write-Host '  問題チェック画面を開きます（30秒ほどかかることがあります）。'
  Write-Host '  チェックしている間は、この画面を閉じないでください。'
  Write-Host '  終わったら、この画面を閉じれば終了です。'
  Write-Host ''
  Open-WhenReady $curl "http://127.0.0.1:$cport/api/ping"
  & py tools/check_server.py $cport
  exit 0
}

# すでに動いているか
$busy = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($busy) {
  $isLan = [bool]($busy | Where-Object { $_.LocalAddress -in @('0.0.0.0', '::') })
  if ($Lan -and -not $isLan) {
    Write-Host '  「ゲームを始める」の画面がまだ開いています。' -ForegroundColor Yellow
    Write-Host '  その画面を閉じてから、もう一度「iPhoneで遊ぶ」をダブルクリックしてください。'
    Wait-Close
    exit 1
  }
  if (-not $Lan) {
    Write-Host '  ゲームはすでに起動しています。ブラウザで開きます。'
    Start-Process $url
    Start-Sleep -Seconds 3
    exit 0
  }
}

if ($Lan) {
  # 家のWi-Fiでのこのパソコンのアドレスを探す
  $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -match '^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)' }
  $wifi = $ips | Where-Object { $_.InterfaceAlias -match 'Wi-?Fi|Wireless|WLAN' } | Select-Object -First 1
  $ip = if ($wifi) { $wifi.IPAddress } else { ($ips | Select-Object -First 1).IPAddress }
  if (-not $ip) {
    Write-Host '  家のWi-Fiにつながっていないようです。Wi-Fiを確認してください。' -ForegroundColor Yellow
    Wait-Close
    exit 1
  }
  $lanUrl = "http://${ip}:$port"
  Write-Host '  iPhone で遊ぶ手順' -ForegroundColor Cyan
  Write-Host '   1. iPhone をこのパソコンと同じ Wi-Fi につなぐ'
  Write-Host '   2. iPhone の Safari を開き、アドレス欄に次を入力する'
  Write-Host ''
  Write-Host "        $lanUrl" -ForegroundColor Green
  Write-Host ''
  Write-Host '   3. 「タップしてスタート」をタップ'
  Write-Host ''
  Write-Host '  ※ 遊んでいる間は、この画面を閉じないでください（閉じると止まります）。'
  Write-Host '  ※ 家の外のWi-Fi（お店など）では使わないでください。'
  Write-Host ''
  if (-not $busy) { & py -m http.server $port --bind 0.0.0.0 }
  else { Write-Host '  （ゲームはすでに起動しています）'; Wait-Close }
  exit 0
}

Write-Host '  準備ができるとブラウザが開きます（30秒ほどかかることがあります）。'
Write-Host '  遊んでいる間は、この画面を閉じないでください。'
Write-Host '  遊び終わったら、この画面を閉じれば終了です。'
Write-Host ''

Open-WhenReady $url $url

# サーバーを動かす（この画面を閉じると止まる）
& py -m http.server $port --bind 127.0.0.1
