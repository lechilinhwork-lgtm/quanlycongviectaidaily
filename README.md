# Quản lý mẫu & công việc tại đại lý

Bản web (GitHub Pages) của app quản lý mẫu gạch / công việc tại đại lý.

- `index.html` — giao diện (tạo tự động từ `Code_app.html`).
- `vi-tri.js` — vị trí cửa hàng: thẻ vị trí ở trang đại lý, xếp việc theo khoảng cách, lộ trình, bản đồ. Lấy địa chỉ/toạ độ từ `dai-ly.js` của website (repo `lechilinhwork-lgtm.github.io`); muốn sửa hoặc thêm vị trí thì sửa ở đó. Khi tạo lại `index.html` từ `Code_app.html` phải giữ các chỗ gọi `viTri` (tìm `viTri` trong `index.html`).
- `ghe-dai-ly.js` — check-in, checklist và check-out mỗi lần ghé đại lý, nhật ký ghé. Lưu thành các dòng `[DMS ...]` trong sheet `CongViecDaiLy` (đừng sửa tay phần đầu dòng). Khi tạo lại `index.html` giữ các chỗ gọi `gheDaiLy` và bộ lọc `[DMS ` trong `viecRiengOf_`.
- `config.js` — địa chỉ API Apps Script (`window.APP_API_URL`).
- Dữ liệu (giá, tồn kho, đại lý) **không nằm trong repo này**: app lấy qua API Apps Script sau khi đăng nhập bằng tài khoản riêng.
