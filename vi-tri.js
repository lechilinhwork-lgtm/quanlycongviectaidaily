// ===== VỊ TRÍ CỬA HÀNG ĐẠI LÝ (DMS) =====
// Gắn địa chỉ + toạ độ cửa hàng vào "Việc cần làm theo đại lý" và trang từng đại lý:
//   - thẻ vị trí ở trang đại lý: địa chỉ, khoảng cách, Chỉ đường, Gọi;
//   - Dashboard: địa chỉ + Chỉ đường ở từng đại lý.
//
// Nguồn vị trí: dai-ly.js của website (địa chỉ ở config.js, APP_DAI_LY_URL) — sửa địa chỉ/toạ độ ở đó là
// website và app cùng đổi. Khớp đại lý bằng "mau" (đúng tên cột tồn kho), không có thì bằng mã khách hàng.
// Vị trí của Sale chỉ dùng trên máy để tính khoảng cách; riêng check-in (ghe-dai-ly.js) có lưu toạ độ lên hệ thống.
//
// File này tách riêng khỏi index.html vì index.html được tạo tự động từ Code_app.html. Chỗ gọi trong
// index.html đều kiểm tra window.viTri trước, nên thiếu file này thì app vẫn chạy như cũ.
(function() {
  let theoTen = null, theoMa = null;      // null = chưa tải được danh sách cửa hàng
  let toaDo = null;                       // { lat, lng } của Sale, chỉ có sau khi bấm nút định vị
  let toaDoGhi = null;                    // { ten, noiDung, saiSo } toạ độ vừa lấy tại cửa hàng, chờ bấm Copy

  const chuanTen = s => normalizeVN(s).replace(/\s+/g, ' ').trim();

  function napScript(src) {
    return new Promise(function(ok, loi) {
      const s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = function() { s.remove(); loi(new Error('Không tải được ' + src)); };
      document.head.appendChild(s);
    });
  }

  function lapChiMuc(ds) {
    theoTen = new Map(); theoMa = new Map();
    ds.forEach(function(d) {
      const cuaHang = d.cuaHang || [];
      theoMa.set(String(d.ma).trim(), cuaHang);
      (d.mau || []).forEach(function(m) {
        theoTen.set(chuanTen(m.ten), m.ch ? m.ch.map(i => cuaHang[i]).filter(Boolean) : cuaHang);
      });
    });
  }

  function maCua(ten) {
    const n = chuanTen(ten), a = allAgencies.find(x => chuanTen(x.tenDaiLy) === n);
    return a && a.ma ? String(a.ma).trim() : '';
  }
  // Một đại lý (1 mã khách hàng) có thể có nhiều cột tồn kho, mỗi cột là một dòng trong allAgencies
  const cungDaiLy = (a, b) => chuanTen(a) === chuanTen(b) || (!!maCua(a) && maCua(a) === maCua(b));
  const cotCua = ten => { const ds = allAgencies.map(a => a.tenDaiLy).filter(t => cungDaiLy(t, ten)); return ds.length ? ds : [ten]; };
  function cuaHangCua(ten) {
    if (!theoTen) return [];
    return theoTen.get(chuanTen(ten)) || theoMa.get(maCua(ten)) || [];
  }

  function kmGiua(a, b) {                 // đường chim bay
    const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
    const h = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.pow(Math.sin(dLng / 2), 2);
    return 12742 * Math.asin(Math.sqrt(h));
  }
  const kmChu = km => km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1).replace('.', ',') + ' km';
  function ganNhat(ten, goc) {
    let tot = null;
    cuaHangCua(ten).forEach(function(c) {
      const km = goc ? kmGiua(goc, c) : null;
      if (!tot || (km !== null && km < tot.km)) tot = { ch: c, km: km };
    });
    return tot;
  }
  const linkDen = c => 'https://www.google.com/maps/dir/?api=1&destination=' + c.lat + ',' + c.lng;

  function dinhVi() {
    return new Promise(function(ok, loi) {
      if (!navigator.geolocation) { loi(new Error('Máy này không hỗ trợ định vị')); return; }
      navigator.geolocation.getCurrentPosition(function(p) {
        toaDo = { lat: p.coords.latitude, lng: p.coords.longitude };
        ok({ lat: toaDo.lat, lng: toaDo.lng, saiSo: Math.round(p.coords.accuracy) });
      }, function(e) {
        loi(new Error(e.code === 1 ? 'Bạn chưa cho phép định vị. Bật quyền Vị trí cho trang này rồi bấm lại' : 'Chưa lấy được vị trí, thử lại ở chỗ thoáng hơn'));
      }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    });
  }

  const NUT = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-semibold ';

  // ----- Trang đại lý -----
  function theHtml(ten) {
    if (!theoTen) return '';
    const ds = cuaHangCua(ten);
    const nutGps = '<button type="button" onclick="viTri.ghiToaDo()" class="' + NUT + 'bg-white text-gray-700"><i class="fas fa-crosshairs"></i> Lấy toạ độ tại đây</button>';
    const ghi = toaDoGhi && toaDoGhi.ten === ten ? '<div class="mt-2 p-2 rounded-lg bg-teal-50 border border-teal-200 text-sm"><p class="mb-2 whitespace-pre-line break-words">' + escHtml_(toaDoGhi.noiDung) + '</p>' +
      (toaDoGhi.saiSo > 50 ? '<p class="text-xs text-orange-700 mb-2">Sai số còn lớn, nên ra chỗ thoáng rồi lấy lại.</p>' : '') +
      '<button type="button" onclick="viTri.copyToaDo()" class="' + NUT + 'bg-teal-600 text-white border-teal-600"><i class="fas fa-copy"></i> Copy toạ độ</button></div>' : '';
    let html = '<div id="viTriThe" class="bg-white rounded-lg shadow border-l-4 border-teal-500 p-3 mb-3">' +
      '<div class="flex items-center justify-between gap-2 mb-1"><p class="font-bold text-sm">📍 Vị trí cửa hàng' + (ds.length > 1 ? ' (' + ds.length + ')' : '') + '</p>' +
      (ds.length && !toaDo ? '<button type="button" onclick="viTri.xemKhoangCach()" class="text-xs text-teal-700 font-semibold underline py-1">Cách tôi bao xa?</button>' : '') + '</div>';
    if (!ds.length) {
      return html + '<p class="text-sm text-gray-600 mb-2">Đại lý này chưa có vị trí. Đứng tại cửa hàng bấm "Lấy toạ độ tại đây" rồi gửi cho người quản lý danh sách để bổ sung.</p>' +
        '<div class="flex flex-wrap gap-2">' + nutGps + '<a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(ten) + '" class="' + NUT + 'bg-white text-gray-700"><i class="fas fa-search"></i> Tìm trên bản đồ</a></div>' + ghi + '</div>';
    }
    html += ds.map(function(c) {
      const sdt = String(c.sdt || '').replace(/\D/g, '');
      return '<div class="py-2 border-t"><p class="text-sm">' + escHtml_(c.diaChi) + (toaDo ? ' <b class="text-teal-700 whitespace-nowrap">· ' + kmChu(kmGiua(toaDo, c)) + '</b>' : '') + '</p>' +
        (c.ganDung ? '<p class="text-xs text-orange-700 mt-0.5">Toạ độ này là ước lượng, có thể lệch vài trăm mét.</p>' : '') +
        '<div class="flex flex-wrap gap-2 mt-2"><a target="_blank" rel="noopener" href="' + linkDen(c) + '" class="' + NUT + 'bg-teal-600 text-white border-teal-600"><i class="fas fa-directions"></i> Chỉ đường</a>' +
        (sdt ? '<a href="tel:' + sdt + '" class="' + NUT + 'bg-white text-gray-700"><i class="fas fa-phone"></i> Gọi</a>' : '') +
        (c.ganDung ? nutGps : '') + '</div></div>';
    }).join('');
    return html + ghi + '</div>';
  }
  // Chỉ thay đúng thẻ vị trí, không vẽ lại cả trang đại lý (tránh mất chữ đang gõ dở)
  function veLaiThe() {
    const el = document.getElementById('viTriThe');
    if (el && currentAgencyForView) el.outerHTML = theHtml(currentAgencyForView);
  }
  function xemKhoangCach() {
    dinhVi().then(function() { veLaiThe(); renderPendingTasks_(); }).catch(e => toast(e.message));
  }
  // Hiện toạ độ kèm nút Copy riêng: iPhone chỉ cho copy ngay trong lúc bấm, không cho copy sau khi chờ định vị
  function ghiToaDo() {
    const ten = currentAgencyForView;
    toast('Đang lấy vị trí...');
    dinhVi().then(function(p) {
      const noiDung = 'Vị trí cửa hàng: ' + ten + (maCua(ten) ? ' (mã KH ' + maCua(ten) + ')' : '') +
        '\nToạ độ: ' + p.lat.toFixed(7) + ', ' + p.lng.toFixed(7) + ' (sai số khoảng ' + p.saiSo + ' m)' +
        '\nhttps://www.google.com/maps?q=' + p.lat.toFixed(7) + ',' + p.lng.toFixed(7);
      toaDoGhi = { ten: ten, noiDung: noiDung, saiSo: p.saiSo };
      veLaiThe(); renderPendingTasks_();
      toast('Đã lấy toạ độ, bấm Copy để gửi');
    }).catch(e => toast(e.message));
  }

  function copyToaDo() { if (toaDoGhi) copyText_(toaDoGhi.noiDung, 'Đã copy, dán vào Zalo để gửi'); }

  // ----- Dashboard: Việc cần làm theo đại lý -----
  function dongHtml(ten) {
    if (!theoTen) return '';
    const g = ganNhat(ten, toaDo);
    if (!g) return '<p class="text-xs text-gray-400 mt-1">Chưa có vị trí cửa hàng</p>';
    const n = cuaHangCua(ten).length;
    return '<div class="flex items-center justify-between gap-2 mt-1"><p class="text-xs text-gray-600 min-w-0">📍 ' + (g.km !== null ? '<b class="text-teal-700">' + kmChu(g.km) + '</b> · ' : '') + escHtml_(g.ch.diaChi) + (n > 1 ? ' (+' + (n - 1) + ' cửa hàng)' : '') + '</p>' +
      '<a target="_blank" rel="noopener" href="' + linkDen(g.ch) + '" class="flex-shrink-0 px-2 py-1 text-xs font-semibold text-teal-700 underline">Chỉ đường</a></div>';
  }
  window.viTri = { dinhVi, ganNhat, kmChu, maCua, cungDaiLy, cotCua, cuaHangCua, theHtml, xemKhoangCach, ghiToaDo, copyToaDo, dongHtml };

  document.addEventListener('DOMContentLoaded', function() {
    if (!window.APP_DAI_LY_URL) return;
    napScript(window.APP_DAI_LY_URL).then(function() {
      lapChiMuc(window.DAI_LY || []);
      renderPendingTasks_();
      refreshAgencyViewIfOpen_();
    }).catch(e => console.error('vi-tri.js:', e.message));   // không có vị trí thì app vẫn chạy như cũ
  });
})();
