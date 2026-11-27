# Chạy LearnToday cho người dùng thật

## Chạy hằng ngày

```powershell
.\start-prod.ps1                          # build + backend production + tunnel tạm (link trycloudflare đổi mỗi lần)
.\start-prod.ps1 -TunnelName learntoday   # dùng tunnel cố định (sau khi làm mục 1 bên dưới)
.\start-prod.ps1 -NoTunnel                # chỉ thử trên máy: http://127.0.0.1:8080
```

Khác với cách cũ (`python run.py` + `npm run dev` + tunnel vào Vite):

| | Cách cũ | `start-prod.ps1` |
|---|---|---|
| Web | Vite dev server (biên dịch khi người dùng mở trang) | bản build tĩnh, file JS cache 1 năm |
| Backend | server dev của Flask | waitress (production, nhiều luồng) |
| Cổng/tiến trình | 2 | 1 (`backend/serve.py` phục vụ cả web và `/api`) |
| Kết nối DB | 1 (từ `.env`) -> request xếp hàng | 3 + 2 dự phòng (20 request cùng lúc: 7,8s -> 2,1s) |
| Cấu hình | development | `APP_ENV=production`: từ chối khởi động nếu khóa bí mật yếu, cookie Secure |

`.env` không bị sửa: lúc dev vẫn chạy như cũ.

## 1. Tunnel cố định (link không đổi) — cần làm 1 lần

Tunnel tạm (`trycloudflare.com`) đổi link mỗi lần chạy và không có cam kết hoạt động. Cần một tên miền đã thêm vào Cloudflare (miễn phí, chỉ trả tiền tên miền).

```powershell
cloudflared tunnel login                                   # mở trình duyệt, chọn tên miền
cloudflared tunnel create learntoday
cloudflared tunnel route dns learntoday hoc.ten-mien-cua-ban.com
.\start-prod.ps1 -TunnelName learntoday
```

Sau đó đặt trong `backend/.env`: `FRONTEND_URL=https://hoc.ten-mien-cua-ban.com` (link trong email đặt lại mật khẩu).

Muốn chạy kể cả khi chưa đăng nhập Windows: `cloudflared service install` (xem tài liệu Cloudflare Tunnel).

## 2. Database đang ở Mumbai (ap-south-1)

Mỗi truy vấn mất khoảng 250–350 ms đi về. Supabase không đổi được vùng của project có sẵn:
tạo project mới ở **Singapore (ap-southeast-1)**, chuyển dữ liệu (`pg_dump` -> `psql`), rồi đổi `DB_HOST`/`DB_USER`/`DB_PASSWORD` trong `.env`.

## 3. Tách JWT_SECRET

`JWT_SECRET` hiện trông giống một khóa của Supabase. Nên dùng chuỗi ngẫu nhiên riêng:

```powershell
venv\Scripts\python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Đổi khóa này sẽ đăng xuất mọi người dùng một lần.

## Giới hạn còn lại

- Máy chạy server phải luôn bật và có mạng. Muốn không phụ thuộc máy cá nhân thì cần thuê host (VPS, Render, Railway…).
- Session pooler gói Free cho khoảng 15 kết nối: nếu chạy cùng lúc nhiều tiến trình (dev + production + script), hạ `-DbPool`.
