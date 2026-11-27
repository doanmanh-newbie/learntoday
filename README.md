# LearnToday

Ứng dụng học từ vựng tiếng Anh cho người Việt: học theo chủ đề, ôn tập ngắt quãng (SRS 6 cấp), từ điển Anh–Việt tích hợp,
5 trò luyện tập (trắc nghiệm, thẻ nhanh, ghép cặp, nghe & chép, từ hay sai), game Flappy, đặt câu được AI chấm, bảng xếp hạng.

| Phần | Công nghệ |
|---|---|
| `frontend/` | React 19 + Vite, Tailwind 4 |
| `backend/` | Flask, SQLAlchemy, Alembic (Flask-Migrate), waitress khi chạy thật |
| Database | PostgreSQL trên Supabase (test chạy trên SQLite, không đụng DB thật) |
| AI (tùy chọn) | Gemini hoặc Claude để ra đề / chấm câu; không có khóa thì app vẫn chạy với đề mẫu |

## Cài đặt lần đầu

Cần: Python 3.11+ (đang dùng 3.13), Node 20+ (đang dùng 24), một project Supabase.

```powershell
# Backend
python -m venv venv
venv\Scripts\pip install -r backend\requirements.txt
copy backend\.env.example backend\.env      # rồi điền DB_*, SECRET_KEY, JWT_SECRET (xem chú thích trong file)

# Frontend
npm --prefix frontend install
copy frontend\.env.example frontend\.env
```

Tạo bảng và dữ liệu (chạy trong `backend/`, đã kích hoạt venv: `..\venv\Scripts\activate`):

```powershell
python scripts/diagnose_db.py        # kiểm tra kết nối DB từng bước, gợi ý sửa lỗi bằng tiếng Việt
flask db upgrade                     # tạo toàn bộ bảng
python seed.py                       # folder hệ thống + từ mẫu
```

Từ điển Anh–Việt (`lexicon_entries`) nạp từ file dữ liệu riêng nằm trong `backend/data/` (thư mục này **không** đưa lên git):
`python scripts/import_tsv_lexicon.py --dry-run` để kiểm tra, bỏ `--dry-run` để nạp. Chi tiết: [backend/docs/AI_VA_TU_DIEN.md](backend/docs/AI_VA_TU_DIEN.md).

## Chạy khi phát triển

Hai cửa sổ terminal:

```powershell
venv\Scripts\python backend\run.py          # API: http://127.0.0.1:5000/api/health
npm --prefix frontend run dev               # Web: http://localhost:5173 (tự chuyển /api sang cổng 5000)
```

## Chạy cho người dùng thật

```powershell
.\start-prod.ps1                            # build web + backend production (waitress) + Cloudflare Tunnel
```

Một cổng (8080) phục vụ cả web lẫn API. Tunnel cố định, chọn vùng database, tách `JWT_SECRET`: xem [docs/chay-that.md](docs/chay-that.md).

## Kiểm tra

```powershell
cd backend; ..\venv\Scripts\python -m unittest discover -s tests     # backend
npm --prefix frontend test                                            # frontend (node:test)
npm --prefix frontend run build
```

## Tài liệu

| File | Nội dung |
|---|---|
| [backend/docs/DATABASE_SETUP.md](backend/docs/DATABASE_SETUP.md) | Kết nối Supabase, bảng lỗi thường gặp |
| [backend/docs/SRS.md](backend/docs/SRS.md) | Luật lên/xuống cấp ôn tập |
| [backend/docs/AI_VA_TU_DIEN.md](backend/docs/AI_VA_TU_DIEN.md) | Từ điển tích hợp, AI ra đề/chấm câu |
| [backend/docs/BAO_MAT.md](backend/docs/BAO_MAT.md) | Đăng nhập, cookie, giới hạn tần suất, chống gian lận điểm |
| [backend/docs/NOI_DUNG.md](backend/docs/NOI_DUNG.md) | Nạp từ điển, tạo folder chủ đề |
| [docs/chay-that.md](docs/chay-that.md) | Đưa app cho người dùng thật |
