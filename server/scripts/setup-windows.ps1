# Relilearn：在 Windows 上安装 PostgreSQL（可选）、安装依赖并初始化数据库。
# 请在「以管理员身份运行」的 PowerShell 中执行（安装 PostgreSQL 可能需要）：
#   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
#   cd 到本脚本所在目录的上一级（server），然后： .\scripts\setup-windows.ps1

$ErrorActionPreference = "Stop"
$ServerRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ServerRoot

Write-Host "== Relilearn 环境脚本 ==" -ForegroundColor Cyan

if (-not (Get-Command psql -ErrorAction SilentlyContinue)) {
    Write-Host "未检测到 psql。尝试用 winget 安装 PostgreSQL 16（需联网，可能弹出 UAC / 安装向导）..." -ForegroundColor Yellow
    winget install -e --id PostgreSQL.PostgreSQL.16 --source winget --accept-package-agreements --accept-source-agreements
    Write-Host "若安装程序打开：请设置 postgres 用户密码并记住，端口保持 5432。" -ForegroundColor Yellow
} else {
    Write-Host "已检测到 psql，跳过 winget 安装。" -ForegroundColor Green
}

Write-Host "安装 Node 依赖 (npm install)..." -ForegroundColor Cyan
npm install

$envExample = Join-Path $ServerRoot ".env.example"
$envFile = Join-Path $ServerRoot ".env"
if (-not (Test-Path $envFile)) {
    Copy-Item $envExample $envFile
    Write-Host "已复制 .env.example -> .env。请编辑 .env，把「你的密码」改成安装 PostgreSQL 时为 postgres 设置的密码。" -ForegroundColor Yellow
    Write-Host "保存 .env 后，在同一目录执行: npm run db:init" -ForegroundColor Yellow
} else {
    Write-Host "已存在 .env，执行数据库初始化..." -ForegroundColor Cyan
    npm run db:init
    Write-Host "启动 API: npm start  然后浏览器打开 http://localhost:3000/relilearn_c_teaching_system.html" -ForegroundColor Green
}
