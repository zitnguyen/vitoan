# Deploy ViToan len https://zchess.edu.vn/vitoan
# Chay (PowerShell, o thu muc E:\vitoan):
#   powershell -ExecutionPolicy Bypass -File deploy\deploy-vitoan.ps1 -WithUploads   (lan dau: chep ca anh tai len)
#   powershell -ExecutionPolicy Bypass -File deploy\deploy-vitoan.ps1                 (cap nhat code)
#   them -DryRun de chi dong goi, khong len VPS
# Dang nhap VPS bang khoa SSH. Database: MongoDB Atlas (MONGO_URI lay tu vitoan-be\.env).
param(
  [switch]$WithUploads,
  [switch]$DryRun,
  [string]$Server = "root@103.153.254.123",
  [string]$KeyFile = "$env:USERPROFILE\.ssh\zchess_vps"
)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Out = Join-Path $env:TEMP "vitoan-deploy"
if (Test-Path $Out) { Remove-Item -Recurse -Force $Out }
New-Item -ItemType Directory -Force $Out | Out-Null

Write-Host "== 1. Build giao dien voi base /vitoan/ ==" -ForegroundColor Cyan
Push-Location (Join-Path $Root "vitoan-fe")
npx vite build --base=/vitoan/ --outDir dist-vitoan --emptyOutDir
if ($LASTEXITCODE -ne 0) { throw "Build giao dien loi" }
tar -czf (Join-Path $Out "fe.tgz") -C dist-vitoan .
Remove-Item -Recurse -Force dist-vitoan
Pop-Location

Write-Host "== 2. Dong goi backend (khong kem node_modules, .env, uploads) ==" -ForegroundColor Cyan
tar -czf (Join-Path $Out "be.tgz") --exclude=node_modules --exclude=.env --exclude=.env.bak --exclude=uploads --exclude=scripts/archive -C (Join-Path $Root "vitoan-be") .
if ($WithUploads) {
  Write-Host "   + anh tai len (uploads)" -ForegroundColor Cyan
  tar -czf (Join-Path $Out "uploads.tgz") -C (Join-Path $Root "vitoan-be") uploads
}

Write-Host "== 3. Tao .env cho VPS (chi dung neu VPS chua co .env) ==" -ForegroundColor Cyan
$envLocal = Get-Content (Join-Path $Root "vitoan-be\.env") -Encoding UTF8
function RandHex([int]$n) { -join ((1..$n) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) }) }
$override = [ordered]@{
  NODE_ENV = "production"; PORT = "9006"
  CLIENT_URL = "https://zchess.edu.vn"; CORS_ALLOWED_ORIGINS = "https://zchess.edu.vn"
  PUBLIC_BASE_PATH = "/vitoan"; TRUST_PROXY = "1"; REFRESH_COOKIE_NAME = "zcv_rt"
  JWT_SECRET = (RandHex 48); JWT_REFRESH_SECRET = (RandHex 48)
}
$lines = @()
foreach ($l in $envLocal) {
  $l = $l.TrimStart([char]0xFEFF)
  if ($l -match '^\s*([A-Z0-9_]+)=') { if ($override.Contains($Matches[1])) { continue } }
  $lines += $l
}
foreach ($k in $override.Keys) { $lines += "$k=$($override[$k])" }
[IO.File]::WriteAllText((Join-Path $Out "env.production"), (($lines -join "`n") + "`n"), (New-Object Text.UTF8Encoding $false))
if (-not ($lines | Where-Object { $_ -match '^MONGO_URI=mongodb\+srv://' })) { Write-Host "!! MONGO_URI trong vitoan-be\.env khong phai Atlas - kiem tra lai" -ForegroundColor Yellow }

Copy-Item (Join-Path $PSScriptRoot "nginx-vitoan.conf"), (Join-Path $PSScriptRoot "add_include.py"), (Join-Path $PSScriptRoot "remote.sh") $Out
$sh = Join-Path $Out "remote.sh"
[IO.File]::WriteAllText($sh, ((Get-Content $sh -Raw) -replace "`r`n", "`n"), (New-Object Text.UTF8Encoding $false))

if ($DryRun) {
  Write-Host "== DryRun: da chuan bi xong, khong ket noi VPS ==" -ForegroundColor Yellow
  Get-ChildItem $Out | Format-Table Name, Length
  return
}
$files = Get-ChildItem $Out | ForEach-Object { $_.FullName }
$sshOpt = @("-i", $KeyFile, "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=accept-new")
Write-Host "== 4. Tai len VPS ==" -ForegroundColor Cyan
ssh @sshOpt $Server 'rm -rf /tmp/vitoan-deploy; mkdir -p /tmp/vitoan-deploy'
if ($LASTEXITCODE -ne 0) { throw "Khong ket noi duoc VPS bang khoa SSH" }
scp @sshOpt $files "${Server}:/tmp/vitoan-deploy/"
if ($LASTEXITCODE -ne 0) { throw "Tai file len VPS loi" }
Write-Host "== 5. Cai dat tren VPS ==" -ForegroundColor Cyan
ssh @sshOpt $Server "bash /tmp/vitoan-deploy/remote.sh"
$code = $LASTEXITCODE
Remove-Item -Recurse -Force $Out
if ($code -ne 0) { throw "Cai dat tren VPS loi (xem thong bao o tren)" }
Write-Host "Xong! Mo https://zchess.edu.vn/vitoan" -ForegroundColor Green
