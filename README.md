# ONE MORE — web giác sơ đồ cắt vải

**Đây là code sản phẩm đang chạy.** Giao diện viết bằng React + TypeScript; backend và solver viết bằng Python. Khi chọn **Tối ưu**, web gửi JSON rập qua API, backend xếp rập, kiểm nghiệm và trả sơ đồ để hiển thị/tải xuống.

| Muốn tìm | Mở file/thư mục |
| --- | --- |
| Màn hình web | [`frontend/src/pages/workspace/`](frontend/src/pages/workspace/) |
| Nút “Chạy solver” | [`frontend/src/features/solver-job/components/SolverPanel.tsx`](frontend/src/features/solver-job/components/SolverPanel.tsx) |
| Code khởi động React | [`frontend/src/main.tsx`](frontend/src/main.tsx), [`frontend/src/app/App.tsx`](frontend/src/app/App.tsx) |
| API và hàng đợi job | [`backend/app/main.py`](backend/app/main.py), [`backend/app/jobs.py`](backend/app/jobs.py) |
| **Solver Python đang dùng** | [`backend/solver/one_more/`](backend/solver/one_more/) — `dynamic.py` xếp rập, `engine.py` tính hình học, `adapter.py` nối vào web |
| Solver đối chứng đơn giản | [`backend/solver/baseline.py`](backend/solver/baseline.py) — chỉ dùng khi chọn **Cơ sở** |
| Quy tắc API | [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) |

```
frontend/   web React + TypeScript + Vite
backend/    FastAPI, solver và kho mảnh vải dư SQLite
desktop/    ứng dụng Windows đóng gói (ONE-MORE.exe: WebView2 + FastAPI + solver)
mobile/     ứng dụng Android (React Native / Expo) dùng chung backend
docs/       tài liệu dùng chung, gồm hợp đồng API giữa các nền tảng
.github/    CI
```

## Chạy trên Windows

Cần Python và Node.js 22 trở lên. Mở **hai terminal** tại thư mục repo này.

Terminal 1 — backend Python:

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Terminal 2 — giao diện React:

```powershell
cd frontend
npm.cmd ci
Copy-Item .env.example .env.local
npm.cmd run dev
```

Mở <http://127.0.0.1:5173/>. File `.env.example` đã chọn API Python thật (`VITE_API_MODE=http`). Trên máy hiện tại đã có `.env.local` cục bộ. Chọn một file JSON BTC, chọn **Tối ưu**, rồi bấm **Chạy solver**.

## Đã kiểm

- Backend: `python -m pytest -q` → **26 bài test qua**, gồm job thật với đa giác và hình tròn.
- Frontend: `npm.cmd test`, `npm.cmd run lint`, `npm.cmd run format:check`, `npm.cmd run build` → đều qua; bản build nằm trong `frontend/dist/`.
- HTTP qua proxy web với file BTC `set_000292.json`: **13 bộ, 286 mảnh, 76,74% dùng vải**, checker nội bộ báo hợp lệ. Đây là kiểm tra tích hợp; checker chính thức BTC chưa xác nhận lượt này.

## Lưu ý về điểm số

Solver hiện dùng bốn góc xoay và chưa được chứng minh là tối ưu trên hidden test. Mốc 82,64% do Lattice cũ đạt trên **một đề riêng**, không phải điểm chung của bản web. Chế độ **Cơ sở** là thuật toán đơn giản để so sánh, không dùng làm kết quả thi.

Trước khi push:

```bash
npm.cmd run format:check
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

- **Backend**: xem [backend/README.md](backend/README.md).
- **Windows Desktop (`.exe`)**: xem [desktop/README.md](desktop/README.md). Chạy `desktop\dist\ONE-MORE\ONE-MORE.exe` hoặc tự đóng gói lại bằng `.\desktop\build_desktop.ps1`.
- **Android / Mobile (Expo)**: xem [mobile/README.md](mobile/README.md). Chạy `cd mobile && npx expo start` (kết nối chung backend cổng `8000` qua LAN hoặc Android Emulator `10.0.2.2:8000`).

## Làm việc chung

- Mỗi việc một nhánh (`feat/...`, `fix/...`), vào `main` qua pull request.
- Commit theo dạng `feat(frontend): ...`, `fix(backend): ...`, `docs: ...`.
- Đổi API thì sửa [docs/API_CONTRACT.md](docs/API_CONTRACT.md) trước, rồi mới sửa code hai bên.
- Frontend chỉ sửa trong `frontend/`, backend chỉ sửa trong `backend/`.

## Tính năng sản xuất bổ sung

- Impact: mô phỏng cùng lượng vải hoặc cùng nhu cầu từ hai sơ đồ hợp lệ.
- X-Ray: thanh trượt so sánh, bản đồ vùng trống rời rạc và mã bộ mới.
- LIFE Pro: thử sáu thứ tự phối hợp ba mẫu phụ kiện, hỗ trợ mục tiêu giá trị ước tính; xuất JSON riêng.
- Fabric Passport: đăng ký vùng chữ nhật đã đo, QR tra cứu, giữ chỗ, xác nhận sử dụng và thử cắt phụ kiện. Kho lưu SQLite, cần cấu hình URL máy chủ truy cập được khi quét QR trên điện thoại.
