# serve.py - Chạy THẬT cho người dùng (thay cho `python run.py` + `npm run dev`).
#   * waitress: server WSGI cho production, nhiều luồng, chạy được trên Windows (run.py dùng server dev của Flask).
#   * Phục vụ luôn frontend đã build (frontend/dist) trên cùng cổng -> tunnel/tên miền chỉ cần trỏ vào 1 cổng.
#   * Mặc định APP_ENV=production: app từ chối khởi động nếu cấu hình bảo mật yếu (xem validate_config).
# Dùng: build frontend rồi chạy  python serve.py   (hoặc scripts/start-prod.ps1 làm cả hai).
import os
import sys

# Console Windows mặc định cp1252 -> in tiếng Việt (log, print) sẽ làm sập tiến trình. Ép UTF-8, ký tự lạ thì thay thế.
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='replace')
    except (AttributeError, ValueError):
        pass

os.environ.setdefault('APP_ENV', 'production')
os.environ.setdefault('TRUSTED_PROXIES', '1')        # đứng sau Cloudflare Tunnel -> lấy đúng IP người dùng

from waitress import serve  # noqa: E402

from app import create_app  # noqa: E402
from app.frontend_static import register_frontend  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.environ.get('FRONTEND_DIST') or os.path.join(ROOT, 'frontend', 'dist')

app = register_frontend(create_app(), DIST)

if __name__ == '__main__':
    host = os.environ.get('HOST', '127.0.0.1')       # chỉ nhận kết nối trên máy này; tunnel chạy cùng máy
    port = int(os.environ.get('PORT', 8080))
    threads = int(os.environ.get('WAITRESS_THREADS', 6))
    print(f'LearnToday đang chạy: http://{host}:{port}  (production, {threads} luồng)')
    serve(app, host=host, port=port, threads=threads, ident='LearnToday')
