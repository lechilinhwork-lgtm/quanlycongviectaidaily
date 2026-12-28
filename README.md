# Quản lý mẫu & công việc tại đại lý

Bản web (GitHub Pages) của app quản lý mẫu gạch / công việc tại đại lý.

- `index.html` — giao diện (tạo tự động từ `Code_app.html`).
- `vi-tri.js` — vị trí cửa hàng: thẻ vị trí ở trang đại lý, Chỉ đường. Lấy địa chỉ/toạ độ từ `dai-ly.js` của website (repo `lechilinhwork-lgtm.github.io`); muốn sửa hoặc thêm vị trí thì sửa ở đó. Khi tạo lại `index.html` từ `Code_app.html` phải giữ các chỗ gọi `viTri` (tìm `viTri` trong `index.html`).
- `ghe-dai-ly.js` — check-in, checklist và check-out mỗi lần ghé đại lý. Lưu thành các dòng `[DMS ...]` trong sheet `CongViecDaiLy` (đừng sửa tay phần đầu dòng). Khi tạo lại `index.html` giữ các chỗ gọi `gheDaiLy` và bộ lọc `[DMS ` trong `viecRiengOf_`.
- `lich-ghe.js` — lịch ghé đại lý theo tháng: Dashboard hiện việc hôm nay và lượt trễ, tab Cài đặt để lên lịch và sửa; cũng lưu thành dòng `[DMS lịch ...]` với hạn là ngày ghé. Mỗi mã khách hàng 1 lượt ghé, dù có nhiều cột tồn kho. Tuyến ghé sửa ở `APP_TUYEN`, số lần ghé riêng từng đại lý ở `APP_SO_LAN` trong `config.js`. Giữ chỗ gọi `lichGhe` khi tạo lại `index.html`.
- `config.js` — địa chỉ API Apps Script (`window.APP_API_URL`).
- Dữ liệu (giá, tồn kho, đại lý) **không nằm trong repo này**: app lấy qua API Apps Script sau khi đăng nhập bằng tài khoản riêng.
