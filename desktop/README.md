# ONE MORE — Windows Desktop App

Ứng dụng desktop đóng gói **giao diện web React + FastAPI backend + bộ giải tích hợp + kho vải dư SQLite** thành một ứng dụng Windows chạy trực tiếp (`ONE-MORE.exe`), không cần cài Python hay Node.

## Chạy ứng dụng

Mở file:

```powershell
desktop\dist\ONE-MORE\ONE-MORE.exe
```

- Ứng dụng tự mở cửa sổ WebView2 và khởi động máy chủ nội bộ ở `http://0.0.0.0:8000` (nếu cổng 8000 đang bận sẽ tự chọn cổng trống).
- Ứng dụng di động Android (`mobile/`) cùng mạng LAN có thể kết nối trực tiếp vào địa chỉ IP của máy Windows ở cổng `8000`.
- Dữ liệu jobs và kho mảnh vải dư SQLite (`remnants.db`) được lưu tại `%LOCALAPPDATA%\ONE MORE\data`. Có thể ghi đè bằng biến môi trường `DATA_DIR`.

### Chế độ không giao diện (server / kiểm thử)

```powershell
.\desktop\dist\ONE-MORE\ONE-MORE.exe --headless
```

In ra `READY http://127.0.0.1:<port>` và chạy API + web server cho đến khi nhấn `Ctrl+C`.

## Tự đóng gói lại

Yêu cầu: Python 3.11 đã tạo `backend\.venv` và Node.js (đã cài `frontend/node_modules`).

```powershell
.\desktop\build_desktop.ps1
```
