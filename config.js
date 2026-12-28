// Địa chỉ API Apps Script (bản triển khai "Thực thi bằng: Tôi" + "Bất kỳ ai"). Không phải bí mật: dữ liệu vẫn cần đăng nhập.
window.APP_API_URL = "https://script.google.com/macros/s/AKfycbxeqnYKywzQqPH8dnpbQbmnvNBRndNNjkrtQNSKuVkYbVjsI107nIqsFIDnbc6QR5fWdQ/exec";

// Danh sách cửa hàng đại lý (địa chỉ, toạ độ) của website, dùng cho vi-tri.js.
window.APP_DAI_LY_URL = "../dai-ly.js";

// Tuyến ghé đại lý (mã khách hàng), dùng khi bấm "Lên lịch tháng" (lich-ghe.js). Mỗi tuyến đi trong 1 ngày.
// Đại lý bạn phụ trách mà không nằm trong tuyến nào thì app tự gom theo khoảng cách.
window.APP_TUYEN = [
  { ten: "Hiệp Bình", ma: ["111490", "114306", "110205"] },               // Khang Trang, Saigon Success, Sao Việt SVC
  { ten: "Liên Phường", ma: ["108318", "101293", "102487"] },             // Thanh Nhàn, Tiến Phát, Hưng Lộc
  { ten: "Phước Long", ma: ["101842", "109640"] },                        // Hoàng Lam, Nhật Nam
  { ten: "Long Trường", ma: ["104897", "106439", "108332", "106438"] },   // Việt Mỹ, Khang Anh, Long Trường Phát, Gia Phát
  { ten: "Tăng Nhơn Phú", ma: ["101290", "110198", "109168"] },           // Thiên Lộc, Đặng Ngọc Anh, Đức Truyền
  { ten: "Long Bình", ma: ["101291", "108364", "101292"] }                // Tân Hùng Anh, Hoàng Tiến Phong, Thép Bình Nguyên
];

// Số lần ghé mỗi tháng của riêng từng đại lý, theo mã khách hàng. Không ghi thì theo số lần chọn lúc lên lịch.
// Ví dụ: "101290": 4, "101842": 1
window.APP_SO_LAN = {
};
