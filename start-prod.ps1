# start-prod.ps1 - Chạy LearnToday cho người dùng thật bằng MỘT lệnh:
#   1. build frontend (bỏ qua bằng -SkipBuild)
#   2. chạy backend production (waitress) phục vụ cả web lẫn API trên cổng 8080
#   3. mở Cloudflare Tunnel trỏ vào cổng đó
#
#   .\start-prod.ps1                          # tunnel tạm (link trycloudflare đổi mỗi lần chạy)
#   .\start-prod.ps1 -TunnelName learntoday   # tunnel cố định đã tạo bằng `cloudflared tunnel create` (link không đổi)
#   .\start-prod.ps1 -NoTunnel                # chỉ chạy trên máy: http://127.0.0.1:8080
param(
    [string]$TunnelName = "",
    [switch]$NoTunnel,
    [switch]$SkipBuild,
    [int]$Port = 8080,
    # Số kết nối DB cho chế độ chạy thật (ghi đè DB_POOL_SIZE/DB_MAX_OVERFLOW trong .env, .env giữ nguyên cho lúc dev).
    # .env đang để 1+0 -> mọi request xếp hàng chờ 1 kết nối (đo: 20 request cùng lúc 7,8s; với 3+2 còn 2,1s).
    # Session pooler gói Free cho ~15 kết nối: đừng để tổng các tiến trình đang chạy vượt quá.
    [int]$DbPool = 3,
    [int]$DbOverflow = 2
)
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$python = Join-Path $root "venv\Scripts\python.exe"

if (-not $SkipBuild) {
    Write-Host "==> Build frontend..." -ForegroundColor Cyan
    npm --prefix (Join-Path $root "frontend") run build
    if ($LASTEXITCODE -ne 0) { throw "Build frontend thất bại." }
}

Write-Host "==> Chạy backend production trên cổng $Port..." -ForegroundColor Cyan
$env:PORT = "$Port"
$env:PYTHONUTF8 = "1"                 # log tiếng Việt không làm sập backend trên console Windows
$env:PYTHONIOENCODING = "utf-8"
$env:DB_POOL_SIZE = "$DbPool"           # biến môi trường thắng giá trị trong .env (load_dotenv không ghi đè)
$env:DB_MAX_OVERFLOW = "$DbOverflow"
$env:WAITRESS_THREADS = "$([Math]::Max(6, $DbPool + $DbOverflow))"
$server = Start-Process -FilePath $python -ArgumentList "serve.py" -WorkingDirectory (Join-Path $root "backend") -NoNewWindow -PassThru

# Đợi server sẵn sàng (tối đa 60 giây) trước khi mở tunnel
$ready = $false
for ($i = 0; $i -lt 60; $i++) {
    if ($server.HasExited) { throw "Backend dừng ngay khi khởi động (xem lỗi phía trên, thường do cấu hình .env)." }
    try { Invoke-WebRequest "http://127.0.0.1:$Port/api/health" -UseBasicParsing -TimeoutSec 3 | Out-Null; $ready = $true; break } catch { Start-Sleep -Seconds 1 }
}
if (-not $ready) { Stop-Process -Id $server.Id -Force; throw "Backend không phản hồi sau 60 giây." }
Write-Host "Backend sẵn sàng: http://127.0.0.1:$Port" -ForegroundColor Green

try {
    if ($NoTunnel) {
        Write-Host "Không mở tunnel. Nhấn Ctrl+C để dừng." -ForegroundColor Yellow
        Wait-Process -Id $server.Id
    } elseif ($TunnelName) {
        Write-Host "==> Mở tunnel cố định '$TunnelName'..." -ForegroundColor Cyan
        cloudflared tunnel run --url "http://127.0.0.1:$Port" $TunnelName
    } else {
        Write-Host "==> Mở tunnel tạm (link sẽ in ra bên dưới, đổi mỗi lần chạy)..." -ForegroundColor Cyan
        cloudflared tunnel --url "http://127.0.0.1:$Port"
    }
} finally {
    if (-not $server.HasExited) { Stop-Process -Id $server.Id -Force }
    Write-Host "Đã dừng backend." -ForegroundColor Yellow
}
