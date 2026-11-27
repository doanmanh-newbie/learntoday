# app/frontend_static.py - Cho Flask phục vụ luôn bản build của frontend (frontend/dist) khi chạy thật.
# Một cổng, một tiến trình: trình duyệt gọi /api/* cùng tên miền -> không cần CORS, cookie đăng nhập SameSite=Lax chạy đúng.
import os

from flask import abort, send_from_directory

# File trong assets/ có mã băm trong tên (index-DjHSISux.js) -> cache lâu; index.html luôn kiểm tra bản mới
LONG_CACHE = 'public, max-age=31536000, immutable'
NO_CACHE = 'no-cache'


def register_frontend(app, dist_dir):
    """Phục vụ file tĩnh trong `dist_dir`; mọi đường dẫn không phải /api/* và không phải file -> index.html
    (để React Router xử lý /app/dictionary/abc khi tải lại trang)."""
    dist_dir = os.path.abspath(dist_dir)
    index = os.path.join(dist_dir, 'index.html')
    if not os.path.isfile(index):
        raise RuntimeError(f'Không thấy {index}. Hãy build frontend trước: npm --prefix frontend run build')

    def spa(path=''):
        if path == 'api' or path.startswith('api/'):
            abort(404)                                     # API không tồn tại -> 404 JSON như cũ, không trả index.html
        full = os.path.abspath(os.path.join(dist_dir, path))
        if path and full.startswith(dist_dir + os.sep) and os.path.isfile(full):
            res = send_from_directory(dist_dir, path)
            res.headers['Cache-Control'] = LONG_CACHE if path.startswith('assets/') else NO_CACHE
            return res
        res = send_from_directory(dist_dir, 'index.html')
        res.headers['Cache-Control'] = NO_CACHE
        return res

    app.view_functions['root'] = spa                      # '/' trước đây trả JSON "Backend đang chạy"
    app.add_url_rule('/<path:path>', 'frontend_spa', spa, methods=['GET', 'HEAD'])
    return app
