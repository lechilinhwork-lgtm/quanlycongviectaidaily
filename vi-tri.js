// ===== VỊ TRÍ CỬA HÀNG ĐẠI LÝ (DMS) =====
// Gắn địa chỉ + toạ độ cửa hàng vào "Việc cần làm theo đại lý" và trang từng đại lý:
//   - thẻ vị trí ở trang đại lý: địa chỉ, khoảng cách, Chỉ đường, Gọi;
//   - Dashboard: xếp việc theo "Gần tôi", mở lộ trình các đại lý nên ghé trước, bản đồ.
//
// Nguồn vị trí: dai-ly.js của website (địa chỉ ở config.js, APP_DAI_LY_URL) — sửa địa chỉ/toạ độ ở đó là
// website và app cùng đổi. Khớp đại lý bằng "mau" (đúng tên cột tồn kho), không có thì bằng mã khách hàng.
// Vị trí của Sale chỉ dùng ngay trên máy để tính khoảng cách, không gửi đi đâu.
//
// File này tách riêng khỏi index.html vì index.html được tạo tự động từ Code_app.html. Chỗ gọi trong
// index.html đều kiểm tra window.viTri trước, nên thiếu file này thì app vẫn chạy như cũ.
(function() {
  const LEAFLET = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet';
  const LEAFLET_JS_SRI = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
  const LEAFLET_CSS_SRI = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';

  let theoTen = null, theoMa = null;      // null = chưa tải được danh sách cửa hàng
  let toaDo = null;                       // { lat, lng } của Sale, chỉ có sau khi bấm nút định vị
  let toaDoGhi = null;                    // { ten, noiDung, saiSo } toạ độ vừa lấy tại cửa hàng, chờ bấm Copy
  let sapXep = 'gap';                     // 'gap' = gấp nhất, 'gan' = gần tôi nhất
  let moBanDo = false, banDo = null, lopDiem = null, khungCu = '';
  let dsDangCo = [], tenTrongPhamVi = [];

  const chuanTen = s => normalizeVN(s).replace(/\s+/g, ' ').trim();

  function napScript(src, sri) {
    return new Promise(function(ok, loi) {
      const s = document.createElement('script');
      s.src = src;
      if (sri) { s.integrity = sri; s.crossOrigin = ''; }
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
    const a = allAgencies.find(x => x.tenDaiLy === ten);
    return a && a.ma ? String(a.ma).trim() : '';
  }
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

  // Đi qua các đại lý theo thứ tự gần nhất kế tiếp (tính từ chỗ đang đứng; chưa định vị thì từ đại lý gấp nhất)
  function linkLoTrinh(tenDs) {
    let con = tenDs.filter(t => cuaHangCua(t).length), goc = toaDo;
    const diem = [];
    while (con.length) {
      const ke = goc ? con.slice().sort((a, b) => ganNhat(a, goc).km - ganNhat(b, goc).km)[0] : con[0];
      goc = ganNhat(ke, goc).ch;
      diem.push(goc.lat + ',' + goc.lng);
      con = con.filter(t => t !== ke);
    }
    if (diem.length < 2) return '';
    const cuoi = diem.pop();
    return 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + cuoi + '&waypoints=' + encodeURIComponent(diem.join('|'));
  }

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
  function thanhHtml() {
    if (!theoTen) return '';
    const nut = (k, lb) => '<button type="button" aria-pressed="' + (sapXep === k) + '" onclick="viTri.datSapXep(\'' + k + '\')" class="flex-1 px-3 py-2 text-sm font-semibold ' + (sapXep === k ? 'bg-teal-600 text-white' : 'bg-white text-gray-700') + '">' + lb + '</button>';
    return '<div class="flex gap-2 mb-3"><div class="flex flex-1 rounded-lg border overflow-hidden">' + nut('gap', 'Gấp nhất') + nut('gan', '📍 Gần tôi') + '</div>' +
      '<button type="button" aria-pressed="' + moBanDo + '" onclick="viTri.batTatBanDo()" class="px-3 py-2 rounded-lg border text-sm font-semibold ' + (moBanDo ? 'bg-teal-50 text-teal-700 border-teal-600' : 'bg-white text-gray-700') + '">🗺️ Bản đồ</button></div>';
  }
  function datSapXep(k) {
    if (k !== 'gan') { sapXep = 'gap'; renderPendingTasksNow_(); return; }
    toast('Đang lấy vị trí...');
    dinhVi().then(function() { sapXep = 'gan'; toast('Đã xếp theo khoảng cách (đường chim bay)'); renderPendingTasksNow_(); veLaiThe(); }).catch(e => toast(e.message));
  }
  function xep(rows) {
    if (sapXep !== 'gan' || !toaDo) return rows;
    const km = new Map(rows.map(function(r) { const g = ganNhat(r.ten, toaDo); return [r.ten, g ? g.km : Infinity]; }));
    return rows.slice().sort((a, b) => (km.get(a.ten) === km.get(b.ten) ? 0 : km.get(a.ten) - km.get(b.ten)));   // chưa có vị trí -> xuống cuối, giữ thứ tự gấp
  }
  function dongHtml(ten) {
    if (!theoTen) return '';
    const g = ganNhat(ten, toaDo);
    if (!g) return '<p class="text-xs text-gray-400 mt-1">Chưa có vị trí cửa hàng</p>';
    const n = cuaHangCua(ten).length;
    return '<div class="flex items-center justify-between gap-2 mt-1"><p class="text-xs text-gray-600 min-w-0">📍 ' + (g.km !== null ? '<b class="text-teal-700">' + kmChu(g.km) + '</b> · ' : '') + escHtml_(g.ch.diaChi) + (n > 1 ? ' (+' + (n - 1) + ' cửa hàng)' : '') + '</p>' +
      '<a target="_blank" rel="noopener" href="' + linkDen(g.ch) + '" class="flex-shrink-0 px-2 py-1 text-xs font-semibold text-teal-700 underline">Chỉ đường</a></div>';
  }
  function loTrinhHtml(tenDs) {
    const link = theoTen ? linkLoTrinh(tenDs) : '';
    const n = tenDs.filter(t => cuaHangCua(t).length).length;
    return link ? '<a target="_blank" rel="noopener" href="' + escHtml_(link) + '" class="mt-2 flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-amber-500 text-gray-900 font-semibold"><i class="fas fa-route"></i> Mở lộ trình ' + n + ' đại lý này</a>' : '';
  }

  // ----- Bản đồ -----
  function batTatBanDo() {
    moBanDo = !moBanDo;
    renderPendingTasksNow_();
    if (!moBanDo || window.L) return;
    if (!document.getElementById('leafletCss')) {
      const css = document.createElement('link');
      css.id = 'leafletCss'; css.rel = 'stylesheet'; css.href = LEAFLET + '.css'; css.integrity = LEAFLET_CSS_SRI; css.crossOrigin = '';
      document.head.appendChild(css);
    }
    napScript(LEAFLET + '.js', LEAFLET_JS_SRI).then(veBanDo).catch(function() {
      moBanDo = false; renderPendingTasksNow_(); toast('Không tải được bản đồ, kiểm tra mạng rồi thử lại');
    });
  }
  function capNhatBanDo(ds, tenPhamVi) { dsDangCo = ds; tenTrongPhamVi = tenPhamVi; veBanDo(); }
  function veBanDo() {
    const khung = document.getElementById('viTriBanDo');
    if (!khung) return;
    khung.classList.toggle('hidden', !moBanDo);
    if (!moBanDo || !window.L) return;
    if (!banDo) {
      banDo = L.map('viTriBanDoKhung');
      banDo.attributionControl.setPrefix('Leaflet');
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(banDo);
      lopDiem = L.layerGroup().addTo(banDo);
    }
    banDo.invalidateSize();
    lopDiem.clearLayers();
    const viec = new Map(dsDangCo.map(r => [r.ten, r])), bien = [];
    let thieu = 0;
    tenTrongPhamVi.forEach(function(ten) {
      const r = viec.get(ten), ds = cuaHangCua(ten);
      if (!ds.length) { thieu++; return; }
      const so = r ? r.thuHoi + r.goMau + r.tem + r.viec + r.donHoi : 0;
      const mau = !r ? '#16a34a' : (r.thuHoi || r.quaHan ? '#dc2626' : '#f59e0b');
      ds.forEach(function(c) {
        bien.push([c.lat, c.lng]);
        L.circleMarker([c.lat, c.lng], { radius: 10, color: '#fff', weight: 2, fillColor: mau, fillOpacity: 1 }).addTo(lopDiem)
          .bindPopup('<b>' + escHtml_(ten) + '</b><br>' + escHtml_(c.diaChi) + '<br>' + (so ? so + ' việc cần làm' : 'Không còn việc') +
            '<br><button type="button" data-ten="' + escHtml_(ten) + '" onclick="openAgencyPanel_(this.dataset.ten, \'\')" style="color:#0f766e;font-weight:600;padding:8px 12px 8px 0">Mở đại lý</button>' +
            '<a target="_blank" rel="noopener" href="' + linkDen(c) + '" style="font-weight:600;padding:8px 0">Chỉ đường</a>');
      });
    });
    if (toaDo) {
      bien.push([toaDo.lat, toaDo.lng]);
      L.circleMarker([toaDo.lat, toaDo.lng], { radius: 7, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }).addTo(lopDiem).bindPopup('Bạn đang ở đây');
    }
    // Chỉ căn lại khung nhìn khi tập điểm đổi, để không giật bản đồ lúc Sale đang kéo
    const khungMoi = JSON.stringify(bien);
    if (bien.length && khungMoi !== khungCu) { banDo.fitBounds(bien, { padding: [30, 30], maxZoom: 15 }); khungCu = khungMoi; }
    else if (!bien.length) banDo.setView([10.83, 106.80], 12);
    document.getElementById('viTriBanDoGhiChu').textContent = 'Đỏ: gấp hoặc quá hạn. Vàng: còn việc. Xanh lá: hết việc.' + (toaDo ? ' Xanh dương: bạn.' : '') + (thieu ? ' ' + thieu + ' đại lý chưa có vị trí nên không hiện.' : '');
  }

  window.viTri = { dinhVi, ganNhat, kmChu, theHtml, xemKhoangCach, ghiToaDo, copyToaDo, thanhHtml, datSapXep, xep, dongHtml, loTrinhHtml, batTatBanDo, capNhatBanDo };

  document.addEventListener('DOMContentLoaded', function() {
    if (!window.APP_DAI_LY_URL) return;
    napScript(window.APP_DAI_LY_URL).then(function() {
      lapChiMuc(window.DAI_LY || []);
      renderPendingTasks_();
      refreshAgencyViewIfOpen_();
    }).catch(e => console.error('vi-tri.js:', e.message));   // không có vị trí thì app vẫn chạy như cũ
  });
})();
