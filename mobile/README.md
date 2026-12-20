# ONE MORE — Android / Mobile App (Expo)

Ứng dụng di động React Native / Expo dùng chung API FastAPI với website và ứng dụng Windows `ONE-MORE.exe` (xem [`docs/API_CONTRACT.md`](../docs/API_CONTRACT.md)).

## Chức năng chính (theo hồ sơ S1 Nội dung 5)

- **Sơ đồ (`/jobs`)**: tra cứu theo `job_id`, xem danh sách job, chỉ số (`n`, `upper_bound`, `WA`, tỉ lệ sử dụng, thời gian, trạng thái kiểm tra nội bộ), trực quan hoá sơ đồ SVG đúng hệ toạ độ đề (trục `y` hướng lên), chuyển nhanh sang ghi nhận vải dư từ job.
- **Kho vải dư (SQLite — `/remnants`)**: thêm/sửa/xoá/lọc/tìm kiếm mảnh vải dư đã đo (`label`, `material`, `color`, `length_mm`, `width_mm`, trạng thái, xác nhận đo thực tế, xác nhận vùng hình chữ nhật khả dụng), nút điền nhanh dữ liệu fixture (`280×240 mm` đủ chỗ, `140×90 mm` không đủ chỗ).
- **ONE MORE LIFE — Thử rập phụ kiện**: gọi `/api/v1/remnants/{id}/fit` kiểm tra 3 mẫu phụ kiện dùng chung (`Bao thẻ vải`, `Ví xu dây rút`, `Túi tote nhỏ`). Hiển thị rõ `0 sản phẩm` kèm lý do khi chưa xác nhận vùng chữ nhật hoặc không đủ chỗ; vẽ sơ đồ cắt khi `products > 0`.
- **Kết nối & bền vững ngoại tuyến**: cấu hình URL backend (mặc định `http://10.0.2.2:8000` trên Android Emulator, `http://127.0.0.1:8000` trên Web/iOS), lưu cache cục bộ bằng `AsyncStorage`.

## Chạy cục bộ

```bash
cd mobile
npm install
npx expo start
```

- **Điện thoại Android thật (Expo Go cùng LAN)**: mở tab **Kết nối** trong app, đặt URL thành `http://<IP-máy-Windows>:8000`.
- **Android Emulator**: `npx expo start --android` (mặc định `http://10.0.2.2:8000`).
- **Web responsive (demo dự phòng)**: `npx expo start --web`.

## Đóng gói file APK (EAS)

```bash
cd mobile
npx eas-cli build -p android --profile preview
```

Cấu hình APK nằm trong `eas.json` (package Android: `com.onemore.iu`).
