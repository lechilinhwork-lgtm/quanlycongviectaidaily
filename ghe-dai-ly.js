// ===== GHÉ ĐẠI LÝ: CHECK-IN, CHECKLIST, CHECK-OUT (DMS) =====
// Sale đến đại lý bấm Check-in (định vị, so với toạ độ cửa hàng), app chốt danh sách việc đang mở tại đại lý đó.
// Việc tự tick khi dữ liệu thật thay đổi (sửa số mẫu, dán tem, xong việc, chốt đơn), không tick tay được ở đây.
// Check-out ghi số phút, số việc xong; chưa xong việc nào thì phải ghi lý do.
//
// Lưu ở sheet CongViecDaiLy bằng lệnh addCongViecDaiLy sẵn có (không phải sửa Apps Script). Mỗi lần ghé 2 dòng:
//   [DMS vào k3f9] 2026-12-27 16:40 · đúng vị trí, cách 35 m · 10.80780,106.78500
//   [DMS ra k3f9] 2026-12-27 17:22 · 42 phút · xong 3/5 việc · cách 40 m · Ghi chú: ...
// index.html (viecRiengOf_) bỏ qua các dòng bắt đầu bằng "[DMS " để không lẫn vào việc cần làm.
// Cần vi-tri.js (định vị, toạ độ cửa hàng). Lần ghé đang mở lưu trên máy, tắt trang vào lại vẫn còn.
(function() {
  const KHOA = 'dt_ghe_dai_ly';
  const BAN_KINH = 0.2, BAN_KINH_UOC_LUONG = 0.5;   // km; toạ độ cửa hàng ước lượng thì nới ra
  const QUEN_RA_PHUT = 600;                         // quá 10 giờ coi như quên check-out
  const TEN_TOI_DA = 200;                           // giới hạn tên việc của app
  let dangGui = false;

  const hai = n => ('0' + n).slice(-2);
  const gioGhi = ms => { const d = new Date(ms); return d.getFullYear() + '-' + hai(d.getMonth() + 1) + '-' + hai(d.getDate()) + ' ' + hai(d.getHours()) + ':' + hai(d.getMinutes()); };
  const gioXem = s => s.slice(11, 16) + ' ' + s.slice(8, 10) + '/' + s.slice(5, 7);

  function doc() {
    try { const g = JSON.parse(localStorage.getItem(KHOA) || 'null'); return g && g.nguoi === currentUserHoTen ? g : null; } catch (e) { return null; }
  }
  function ghi(g) { try { if (g) localStorage.setItem(KHOA, JSON.stringify(g)); else localStorage.removeItem(KHOA); } catch (e) {} }

  // Việc đang mở, mỗi việc 1 khoá riêng để biết việc nào đã xong kể từ lúc check-in
  // cot = các cột tồn kho của cửa hàng đang ghé; việc chung theo mã khách hàng chỉ tính 1 lần
  function viecDangMo(cot) {
    const ds = [], daCo = new Set();
    cot.forEach(function(ten) {
      const g = computeAgencyGroups(ten);
      const them = function(nhom, panel, khoa, lb) { khoa = nhom + ':' + khoa; if (!daCo.has(khoa)) { daCo.add(khoa); ds.push({ nhom: nhom, panel: panel, khoa: khoa, ten: lb, cot: ten }); } };
      g.thuHoiCty.forEach(i => them('CTY yêu cầu gỡ', 'thuhoi', ten + ':' + i.sapCode, i.tenApp || i.sapCode));
      g.temCanThay.forEach(t => them('Dán/thay tem', 'tem', t._row, t.tenApp || t.sapCode));
      g.viecRieng.concat(g.trienKhai).filter(t => !t.done).forEach(t => them('Việc cần làm', 'trienkhai', t.id || t.ma, t.ten));
      g.donHoi.filter(d => d.trangThai !== 'Đã chốt' && d.trangThai !== 'Không chốt').forEach(d => them('Đơn hỏi', '__donhoi', d._row, d.tenApp || d.sapCode));
    });
    return ds;
  }
  function tienDo(g) {
    const con = new Set(viecDangMo(g.cot).map(v => v.khoa));
    const viec = g.viec.map(v => Object.assign({}, v, { xong: !con.has(v.khoa) }));
    return { viec: viec, xong: viec.filter(v => v.xong).length, tong: viec.length };
  }

  // So với mọi cửa hàng của đại lý: đứng ở cửa hàng nào cũng tính. cot = các cột có mẫu trưng ở cửa hàng đó.
  function viTriSoVoi(ten, p) {
    const cac = viTri.cotCua(ten), coChung = ds => cac.filter(t => t === ten || viTri.cuaHangCua(t).some(c => ds.indexOf(c) >= 0));
    const gan = cac.map(t => viTri.ganNhat(t, p)).filter(Boolean).sort((a, b) => a.km - b.km)[0];
    if (!gan) return { ok: null, chu: 'cửa hàng chưa có toạ độ', cot: cac };
    const nguong = (gan.ch.ganDung ? BAN_KINH_UOC_LUONG : BAN_KINH) + Math.min(p.saiSo, 100) / 1000, ok = gan.km <= nguong;
    return { ok: ok, km: gan.km, chu: (ok ? 'đúng vị trí' : 'NGOÀI VỊ TRÍ') + ', cách ' + viTri.kmChu(gan.km),
      cot: ok ? cac.filter(t => viTri.cuaHangCua(t).indexOf(gan.ch) >= 0) : coChung(viTri.cuaHangCua(ten)) };
  }

  function luuDong(ten, noiDung, xong) {
    const ag = allAgencies.find(a => a.tenDaiLy === ten);
    callServer('addCongViecDaiLy', [ag && ag.ma ? String(ag.ma).trim() : '', ten, noiDung.slice(0, TEN_TOI_DA), '', ''], function(r) {
      const ok = !!(r && r.success && r.item);
      if (ok) {
        allCongViecDL.push(r.item);
        // Đánh dấu xong ngay để nơi khác đọc sheet không thấy đây là việc còn treo
        callServer('setCongViecDaiLyTrangThai', [r.item.id, 'Đã xong'], function(k) { if (k && k.success) r.item.trangThai = 'Đã xong'; });
      }
      xong(ok);
    });
  }

  function veLai() { renderAgencyViewFromCache(); renderPendingTasks_(); }

  function vao() {
    const ten = currentAgencyForView, cu = doc();
    if (!ten || dangGui) return;
    if (cu) { toast('Bạn chưa check-out ở ' + cu.ten); return; }
    dangGui = true; toast('Đang lấy vị trí...');
    viTri.dinhVi().then(function(p) {
      dangGui = false;
      const v = viTriSoVoi(ten, p);
      if (v.ok === false && !confirm('Bạn đang cách cửa hàng gần nhất của đại lý này ' + viTri.kmChu(v.km) + '.\n\nVẫn check-in? Lần ghé sẽ được ghi là NGOÀI VỊ TRÍ.')) return;
      const luc = Date.now(), g = { id: luc.toString(36).slice(-5), nguoi: currentUserHoTen, ten: ten, cot: v.cot, luc: luc, viTri: v.chu, dungViTri: v.ok, viec: viecDangMo(v.cot), ghiChu: '', daLuu: false };
      g.dong = '[DMS vào ' + g.id + '] ' + gioGhi(luc) + ' · ' + v.chu + ' · ' + p.lat.toFixed(5) + ',' + p.lng.toFixed(5);
      ghi(g); veLai();
      luuVao(g, function(ok) { toast(ok ? 'Đã check-in' : 'Đã check-in trên máy, chưa lưu lên hệ thống'); veLai(); });
    }).catch(function(e) { dangGui = false; toast(e.message); });
  }
  function luuVao(g, xong) {
    if (g.daLuu) { xong(true); return; }
    luuDong(g.ten, g.dong, function(ok) {
      const h = doc();
      if (ok) { g.daLuu = true; if (h && h.id === g.id) { h.daLuu = true; ghi(h); } }
      xong(ok);
    });
  }

  function ra() {
    const g = doc();
    if (!g || dangGui) return;
    const td = tienDo(g), ghiChu = (g.ghiChu || '').trim();
    if (td.tong && !td.xong && ghiChu.length < 5) {
      toast('Chưa xong việc nào, ghi lý do trước khi check-out');
      const el = document.getElementById('gheGhiChu'); if (el) el.focus();
      return;
    }
    dangGui = true; veLai();
    const gui = function(p) {
      const luc = Date.now(), phut = Math.round((luc - g.luc) / 60000);
      const dong = '[DMS ra ' + g.id + '] ' + gioGhi(luc) + ' · ' + (phut > QUEN_RA_PHUT ? 'quên check-out' : phut + ' phút') + ' · xong ' + td.xong + '/' + td.tong + ' việc · ' +
        (p ? viTriSoVoi(g.ten, p).chu : 'không định vị được') + (ghiChu ? ' · Ghi chú: ' + ghiChu : '');
      const hong = function() { dangGui = false; veLai(); toast('Chưa lưu được, lần ghé vẫn còn trên máy. Bấm Check-out lại khi có mạng'); };
      luuVao(g, function(ok) {
        if (!ok) { hong(); return; }
        luuDong(g.ten, dong, function(ok2) {
          if (!ok2) { hong(); return; }
          dangGui = false; ghi(null);
          // Đứng ngoài vị trí hoặc chưa xong việc nào thì lượt ghé trong lịch vẫn còn nợ
          const tinh = g.dungViTri !== false && (!td.tong || td.xong > 0);
          const lich = tinh && window.lichGhe ? lichGhe.daGhe(g.ten) : '';
          veLai(); toast(tinh ? 'Đã check-out, xong ' + td.xong + '/' + td.tong + ' việc' + lich : 'Đã check-out nhưng chưa tính vào lịch: ' + (g.dungViTri === false ? 'ngoài vị trí' : 'chưa xong việc nào'));
        });
      });
    };
    viTri.dinhVi().then(gui).catch(() => gui(null));
  }
  function datGhiChu(v) { const g = doc(); if (g) { g.ghiChu = v; ghi(g); } }
  function moViec(panel, cot) {
    if (panel === '__donhoi' || cot !== currentAgencyForView) openAgencyPanel_(cot, panel);
    else if (agencyOpenPanel_ !== panel) showAgencyPanel(panel);
  }

  // ----- Nhật ký: đọc lại từ các dòng [DMS ...] -----
  function nhatKy() {
    const m = new Map();
    allCongViecDL.forEach(function(v) {
      const k = /^\[DMS (vào|ra) (\w+)\] (\d{4}-\d\d-\d\d \d\d:\d\d) · (.*)$/.exec(String(v.ten || ''));
      if (!k) return;
      const x = m.get(k[2]) || { id: k[2], daiLy: v.daiLy, nguoi: v.nguoiTao || '' };
      if (k[1] === 'vào') { x.vao = k[3]; x.viTri = k[4].split(' · ')[0]; }
      else {
        const p = k[4].split(' · ');
        x.ra = k[3]; x.phut = p[0]; x.viec = p[1]; x.viTriRa = p[2]; x.ghiChu = p.slice(3).join(' · ').replace(/^Ghi chú: /, '');
      }
      m.set(k[2], x);
    });
    return [...m.values()].filter(x => x.vao).sort((a, b) => b.vao.localeCompare(a.vao));
  }
  const ngoaiViTri = x => /^NGOÀI/.test(x.viTri || '') || /^NGOÀI/.test(x.viTriRa || '');
  function dongNhatKy(x) {
    return '<div class="py-2 border-t text-sm"><p class="font-semibold">' + gioXem(x.vao) + '</p><p class="text-xs text-gray-600">' + (x.ra ? escHtml_(x.phut) + ' · ' + escHtml_(x.viec) : '<span class="text-orange-700 font-semibold">chưa check-out</span>') + '</p>' +
      '<p class="text-xs ' + (ngoaiViTri(x) ? 'text-red-600 font-semibold' : 'text-gray-500') + '">Vào: ' + escHtml_(x.viTri) + (x.ra ? '. Ra: ' + escHtml_(x.viTriRa) : '') + '</p>' +
      (x.ghiChu ? '<p class="text-xs text-gray-700">Ghi chú: ' + escHtml_(x.ghiChu) + '</p>' : '') + '</div>';
  }

  // ----- Thẻ ở trang đại lý -----
  function theHtml(ten) {
    const g = doc(), dau = '<div id="gheThe" class="bg-white rounded-lg shadow border-l-4 border-blue-600 p-3 mb-3">';
    if (!g || !viTri.cungDaiLy(g.ten, ten)) {
      const truoc = nhatKy().filter(x => viTri.cungDaiLy(x.daiLy, ten)).slice(0, 3);
      return dau + (g ? '<p class="text-sm mb-2">Bạn đang ghé <b>' + escHtml_(g.ten) + '</b> và chưa check-out.</p><button type="button" data-ten="' + escHtml_(g.ten) + '" onclick="openAgencyPanel_(this.dataset.ten, \'trienkhai\')" class="w-full px-4 py-3 rounded-lg border border-blue-600 text-blue-700 font-semibold">Về đại lý đang ghé</button>'
        : '<button type="button" onclick="gheDaiLy.vao()" class="w-full px-4 py-3 rounded-lg bg-blue-600 text-white font-semibold"><i class="fas fa-map-marker-alt"></i> Check-in tại đại lý này</button>') +
        (truoc.length ? '<details class="mt-2"><summary class="text-sm font-semibold text-gray-700 py-1">Lần ghé gần nhất: ' + gioXem(truoc[0].vao) + '</summary>' + truoc.map(x => dongNhatKy(x)).join('') + '</details>' : '<p class="text-xs text-gray-500 mt-2">Chưa có lần ghé nào được ghi.</p>') + '</div>';
    }
    const td = tienDo(g), nhom = [];
    td.viec.forEach(function(v) { let n = nhom.find(x => x.ten === v.nhom && x.cot === v.cot); if (!n) nhom.push(n = { ten: v.nhom, panel: v.panel, cot: v.cot, viec: [] }); n.viec.push(v); });
    const hen = window.lichGhe ? lichGhe.viecDaHen(ten) : '';
    return dau + '<div class="flex items-center justify-between gap-2"><p class="font-bold text-sm">Đang ghé từ ' + gioXem(gioGhi(g.luc)) + '</p><p class="text-sm font-bold ' + (td.xong === td.tong ? 'text-green-700' : 'text-blue-700') + '">' + td.xong + '/' + td.tong + ' việc xong</p></div>' +
      '<p class="text-xs mt-0.5 ' + (g.dungViTri === false ? 'text-red-600 font-semibold' : 'text-gray-500') + '">Vị trí lúc vào: ' + escHtml_(g.viTri) + (g.daLuu ? '' : ' · <span class="text-orange-700">chưa lưu lên hệ thống, sẽ lưu khi check-out</span>') + '</p>' +
      (hen ? '<p class="text-sm mt-2 p-2 rounded-lg bg-blue-50">Đã hẹn: ' + escHtml_(hen) + '</p>' : '') +
      (nhom.length ? nhom.map(n => '<button type="button" data-p="' + n.panel + '" data-cot="' + escHtml_(n.cot) + '" onclick="gheDaiLy.moViec(this.dataset.p, this.dataset.cot)" class="w-full text-left mt-2 p-2 rounded-lg border bg-white"><span class="flex justify-between gap-2 text-sm font-semibold"><span>' + n.ten + '</span><span class="text-teal-700 whitespace-nowrap">' + n.viec.filter(v => v.xong).length + '/' + n.viec.length + ' <i class="fas fa-chevron-right"></i></span></span>' + (n.cot !== ten ? '<span class="block text-xs text-gray-500">Ở cột: ' + escHtml_(n.cot) + '</span>' : '') +
        n.viec.slice(0, 12).map(v => '<span class="block text-sm ' + (v.xong ? 'text-green-700 line-through' : 'text-gray-700') + '">' + (v.xong ? '✓ ' : '○ ') + escHtml_(v.ten) + '</span>').join('') + (n.viec.length > 12 ? '<span class="block text-xs text-gray-500">và ' + (n.viec.length - 12) + ' việc nữa</span>' : '') + '</button>').join('') +
        '<p class="text-xs text-gray-500 mt-1">Việc tự tick khi bạn làm xong ở đúng mục bên dưới.</p>' : '<p class="text-sm text-gray-600 mt-2">Đại lý này không có việc nào đang mở.</p>') +
      '<textarea id="gheGhiChu" rows="2" maxlength="80" oninput="gheDaiLy.datGhiChu(this.value)" placeholder="Ghi chú: gặp ai, vì sao việc chưa xong..." class="w-full mt-2 px-3 py-2 border rounded-lg text-sm">' + escHtml_(g.ghiChu) + '</textarea>' +
      '<button type="button" onclick="gheDaiLy.ra()" ' + (dangGui ? 'disabled' : '') + ' class="w-full mt-1 px-4 py-3 rounded-lg bg-gray-900 text-white font-semibold disabled:opacity-50">' + (dangGui ? 'Đang lưu...' : 'Check-out') + '</button></div>';
  }

  window.gheDaiLy = { vao, ra, datGhiChu, moViec, theHtml, nhatKy, dangGhe: doc };
})();
