// ===== LỊCH GHÉ ĐẠI LÝ THEO THÁNG =====
// Lên lịch theo tuyến (APP_TUYEN trong config.js), mỗi tuyến 1 ngày, lặp lại trong tháng; hoặc tự chọn đại lý theo thứ tự muốn đi.
// Lượt còn cách quá SUA_TRUOC_NGAY ngày thì sửa, xoá tự do; gần hơn thì chỉ dời có lý do.
// Lượt ghé chỉ được tính xong khi check-in đúng vị trí và làm xong ít nhất 1 việc (ghe-dai-ly.js), không tick tay được.
// Trễ thì nằm đỏ trên cùng; dời phải ghi lý do, tối đa DOI_TOI_DA lần, mỗi lần không quá DOI_TRONG_NGAY ngày.
//
// Dashboard chỉ hiện việc hôm nay và lượt trễ; lên lịch, sửa, dời nằm ở tab Cài đặt.
//
// Lưu trong sheet CongViecDaiLy, cột hạn = ngày ghé, tên việc: "[DMS lịch <số lần dời>] <việc cần làm>".
// Cần vi-tri.js và ghe-dai-ly.js.
(function() {
  const RE_LICH = /^\[DMS lịch (\d+)\] ?(.*)$/;
  const SUA_TRUOC_NGAY = 3;
  const DOI_TOI_DA = 2, DOI_TRONG_NGAY = 7;
  const BO_QUEN_NGAY = 14;         // quá số ngày này chưa ghé thì nhắc
  const VIEC_CHINH = 3;            // số việc chính hiện ở mỗi lượt ghé
  const GOM_TUYEN = 3;             // số đại lý mỗi ngày khi app tự gom (đại lý chưa có tuyến)
  const NGHI_LE = ['01-01', '04-30', '05-01', '09-02'];
  const NGAY_DI = { '1,3,5': 'Thứ 2, 4, 6', '1,2,3,4,5': 'Thứ 2 đến 6', '1,2,3,4,5,6': 'Thứ 2 đến 7' };
  let nhap = null;                 // bản lịch đang xem trước, chưa lưu: { kieu: 'tuyen' | 'chon', chon: [ten...], moiNgay, thang, ngayDi, soLan, dong: [{ ten, tuyen, ngay, viec }] }
  let dangLuu = '';                // chữ tiến độ khi đang gửi
  let dangDoi = '';                // id lượt ghé đang mở ô dời ngày
  let moThem = false;

  const hai = n => ('0' + n).slice(-2);
  const ngayChu = d => d.getFullYear() + '-' + hai(d.getMonth() + 1) + '-' + hai(d.getDate());
  const thangChu = d => ngayChu(d).slice(0, 7);
  const THU = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const ngayXem = s => { const p = s.split('-'); return THU[new Date(+p[0], p[1] - 1, +p[2]).getDay()] + ' ' + p[2] + '/' + p[1]; };
  const cungTen = (a, b) => normalizeVN(a).trim() === normalizeVN(b).trim();
  // Mỗi mã khách hàng 1 lượt ghé, dù có nhiều cột tồn kho: lấy tên cột đầu tiên làm đại diện
  const daiLyCuaToi = () => myAgencies.map(a => a.tenDaiLy).filter((t, i, ds) => ds.findIndex(x => viTri.cungDaiLy(x, t)) === i);

  function lichTatCa() {
    const cuaToi = new Set(myAgencies.map(a => normalizeVN(a.tenDaiLy).trim()));
    return allCongViecDL.map(function(v) {
      const k = RE_LICH.exec(String(v.ten || ''));
      return k && v.han && cuaToi.has(normalizeVN(v.daiLy).trim()) ? { id: v.id, ten: v.daiLy, ngay: String(v.han).slice(0, 10), doi: +k[1], viec: k[2], xong: v.trangThai === 'Đã xong' } : null;
    }).filter(Boolean).sort((a, b) => a.ngay.localeCompare(b.ngay));
  }

  // ----- Tự lên lịch -----
  function ngayDiDuoc(thang, ngayDi) {
    const p = thang.split('-'), ds = [], homNay = todayStr_(), thu = ngayDi.split(',').map(Number);
    for (let d = new Date(+p[0], p[1] - 1, 1); thangChu(d) === thang; d.setDate(d.getDate() + 1)) {
      const n = ngayChu(d);
      if (n >= homNay && thu.indexOf(d.getDay()) >= 0 && NGHI_LE.indexOf(n.slice(5)) < 0) ds.push(n);
    }
    return ds;
  }
  // Tuyến khai trong config.js đi trước; đại lý còn lại gom theo khoảng cách
  function chiaTuyen(dsTen) {
    const tuyen = (window.APP_TUYEN || []).map(t => ({ ten: t.ten, dl: dsTen.filter(x => t.ma.indexOf(viTri.maCua(x)) >= 0) })).filter(t => t.dl.length);
    let con = dsTen.filter(x => !tuyen.some(t => t.dl.indexOf(x) >= 0));
    while (con.length) {
      const dau = con.shift(), goc = viTri.ganNhat(dau, null);
      const xa = t => { const g = goc && viTri.ganNhat(t, goc.ch); return g ? g.km : Infinity; };
      const cung = con.map(t => ({ t: t, km: xa(t) })).sort((a, b) => (a.km === b.km ? 0 : a.km - b.km)).slice(0, GOM_TUYEN - 1).map(x => x.t);
      tuyen.push({ ten: 'chưa xếp tuyến', dl: [dau].concat(cung) });
      con = con.filter(t => cung.indexOf(t) < 0);
    }
    return tuyen;
  }
  const cachNgay = (a, b) => Math.abs(new Date(a) - new Date(b)) / 86400000;
  // Đại lý tự chọn: giữ đúng thứ tự bấm, cứ đủ số đại lý mỗi ngày thì sang chuyến mới
  function chiaChuyen(chon, moiNgay) {
    const ds = [];
    for (let i = 0; i < chon.length; i += moiNgay) ds.push({ ten: 'Chuyến ' + (ds.length + 1), dl: chon.slice(i, i + moiNgay) });
    return ds;
  }
  function tuXep(n) {
    const tuChon = n.kieu === 'chon', soLan = n.soLan, thang = n.thang;
    const ngay = ngayDiDuoc(thang, n.ngayDi), dong = [], dl = tuChon ? n.chon : daiLyCuaToi(), lich = lichTatCa();
    const tuyenGoc = tuChon ? chiaChuyen(dl, n.moiNgay) : chiaTuyen(dl);
    if (!ngay.length) return dong;
    const daCo = new Map(dl.map(t => [t, lich.filter(l => viTri.cungDaiLy(l.ten, t) && l.ngay.slice(0, 7) === thang).map(l => l.ngay)]));
    const canGhe = t => +(window.APP_SO_LAN || {})[viTri.maCua(t)] || soLan;    // số lần riêng của đại lý, không có thì theo lựa chọn chung
    const them = function(t, tuyen, n) { dong.push({ ten: t, tuyen: tuyen, ngay: n, viec: '' }); daCo.get(t).push(n); };
    const tuyenCua = new Map(tuyenGoc.flatMap(t => t.dl.map(x => [x, t.ten])));
    for (let lan = 1; lan <= soLan; lan++) {
      const phan = ngay.slice(Math.floor(ngay.length * (lan - 1) / soLan), Math.floor(ngay.length * lan / soLan));
      const tuyen = tuyenGoc.map(t => ({ ten: t.ten, dl: t.dl.filter(x => daCo.get(x).length < Math.min(lan, canGhe(x))) })).filter(t => t.dl.length);
      const lienTiep = tuChon && tuyen.length <= phan.length;      // tự chọn thì đi liền các ngày đầu, theo tuyến thì rải đều
      // Nhiều tuyến hơn số ngày thì có ngày đi 2 tuyến
      if (phan.length) tuyen.forEach((t, i) => t.dl.forEach(x => them(x, t.ten, phan[lienTiep ? i : Math.floor(i * phan.length / tuyen.length)])));
    }
    // Đại lý cần ghé nhiều hơn mức chung: thêm vào ngày cách xa các lượt đã có nhất, bằng nhau thì chọn ngày ít đại lý hơn
    dl.forEach(function(t) {
      while (daCo.get(t).length < Math.min(canGhe(t), ngay.length)) {
        const co = daCo.get(t), xa = n => Math.min.apply(null, co.map(x => cachNgay(x, n)).concat(99)), dong1 = n => dong.filter(d => d.ngay === n).length;
        them(t, tuyenCua.get(t), ngay.slice().sort((a, b) => xa(b) - xa(a) || dong1(a) - dong1(b) || a.localeCompare(b))[0]);
      }
    });
    return dong.sort((a, b) => a.ngay.localeCompare(b.ngay) || a.tuyen.localeCompare(b.tuyen, 'vi', { numeric: true }));
  }
  function thangChon() { const d = new Date(), sau = new Date(d.getFullYear(), d.getMonth() + 1, 1); return [thangChu(d), thangChu(sau)]; }
  function lenLich() {
    const t = thangChon();
    nhap = { kieu: 'tuyen', chon: [], moiNgay: 3, thang: ngayDiDuoc(t[0], '1,3,5').length > 4 ? t[0] : t[1], ngayDi: '1,3,5', soLan: 2 };   // cuối tháng thì lên lịch tháng sau
    xepLai();
  }
  // Xếp lại từ đầu nhưng giữ phần việc đã gõ
  function xepLai() {
    const viec = new Map((nhap.dong || []).filter(d => d.viec).map(d => [d.ten + '|' + d.ngay, d.viec]));
    nhap.dong = tuXep(nhap);
    nhap.dong.forEach(d => { d.viec = viec.get(d.ten + '|' + d.ngay) || ''; });
    ve(true);
  }
  function doiCach(khoa, v) { nhap[khoa] = khoa === 'soLan' || khoa === 'moiNgay' ? +v : v; xepLai(); }
  function chonDL(ten) { const i = nhap.chon.indexOf(ten); if (i >= 0) nhap.chon.splice(i, 1); else nhap.chon.push(ten); xepLai(); }
  function suaDong(i, khoa, v) { if (khoa === 'ngay' && !v) return; nhap.dong[i][khoa] = v; }
  function boDong(i) { nhap.dong.splice(i, 1); ve(true); }
  function huyNhap() { nhap = null; ve(true); }

  function luuLich() {
    if (dangLuu || !nhap.dong.length) return;
    const tong = nhap.dong.length;
    const tiep = function() {
      if (!nhap.dong.length) { dangLuu = ''; nhap = null; ve(true); toast('Đã lưu lịch ' + tong + ' lượt ghé'); return; }
      dangLuu = 'Đang lưu ' + (tong - nhap.dong.length + 1) + '/' + tong + '...'; ve(true);
      const d = nhap.dong[0];
      them(d.ten, 0, d.viec, d.ngay, function(ok) {
        if (!ok) { dangLuu = ''; ve(true); toast('Mới lưu ' + (tong - nhap.dong.length) + '/' + tong + '. Bấm Lưu lịch lại để lưu tiếp'); return; }
        nhap.dong.shift(); tiep();
      });
    };
    tiep();
  }
  function them(ten, doi, viec, ngay, xong) {
    const ag = allAgencies.find(a => cungTen(a.tenDaiLy, ten));
    callServer('addCongViecDaiLy', [ag && ag.ma ? String(ag.ma).trim() : '', ten, ('[DMS lịch ' + doi + '] ' + (viec || '').trim()).slice(0, 200), ngay, ''], function(r) {
      const ok = !!(r && r.success && r.item);
      if (ok) allCongViecDL.push(r.item);
      xong(ok);
    });
  }

  // ----- Sửa sau khi đã lưu -----
  const cachHomNay = n => { const d = new Date(); d.setDate(d.getDate() + n); return ngayChu(d); };
  const hanDoi = () => cachHomNay(DOI_TRONG_NGAY);
  const suaTuDo = l => l.ngay > cachHomNay(SUA_TRUOC_NGAY);
  const RE_LY_DO = / ?\(Dời: .*\)$/;
  function moDoi(id) { dangDoi = dangDoi === id ? '' : id; moThem = false; ve(true); }
  function moThemLuot() { moThem = !moThem; dangDoi = ''; ve(true); }
  const oNhap = id => document.getElementById(id).value.trim();

  // Thêm lượt mới trước rồi mới xoá lượt cũ: lỡ mất mạng giữa chừng thì không mất lịch
  function thayLuot(l, doi, viec, ngay, baoXong) {
    dangLuu = 'Đang lưu...'; ve(true);
    them(l.ten, doi, viec, ngay, function(ok) {
      if (!ok) { dangLuu = ''; ve(true); toast('Chưa lưu được, thử lại khi có mạng'); return; }
      xoaDong(l, baoXong, 'Đã thêm ngày mới nhưng chưa xoá được lượt cũ');
    });
  }
  function xoaDong(l, baoXong, baoHong) {
    callServer('xoaCongViecDaiLy', [l.id], function(r) {
      dangLuu = '';
      if (r && r.success) { dangDoi = ''; allCongViecDL = allCongViecDL.filter(x => x.id !== l.id); toast(baoXong); }
      else toast(baoHong);
      ve(true);
    });
  }
  function doiNgay() {
    const l = lichTatCa().find(x => x.id === dangDoi), ngay = oNhap('lichNgayMoi'), lyDo = oNhap('lichLyDo');
    if (!l || dangLuu || l.doi >= DOI_TOI_DA) return;
    if (!ngay || ngay < todayStr_() || ngay > hanDoi() || ngay === l.ngay) { toast('Chọn ngày mới trong ' + DOI_TRONG_NGAY + ' ngày tới'); return; }
    if (lyDo.length < 5) { toast('Ghi lý do dời ngày'); return; }
    thayLuot(l, l.doi + 1, l.viec.replace(RE_LY_DO, '') + ' (Dời: ' + lyDo + ')', ngay, 'Đã dời sang ' + ngayXem(ngay));
  }
  function luuSua() {
    const l = lichTatCa().find(x => x.id === dangDoi), ngay = oNhap('lichNgayMoi'), viec = oNhap('lichViec');
    if (!l || dangLuu || !suaTuDo(l)) return;
    if (!ngay || ngay < todayStr_()) { toast('Chọn ngày từ hôm nay trở đi'); return; }
    const lyDoCu = (RE_LY_DO.exec(l.viec) || [''])[0];
    if (ngay === l.ngay && viec === l.viec.replace(RE_LY_DO, '')) { moDoi(l.id); return; }
    thayLuot(l, l.doi, viec + lyDoCu, ngay, 'Đã sửa, ' + ngayXem(ngay));
  }
  function xoaLuot() {
    const l = lichTatCa().find(x => x.id === dangDoi);
    if (!l || dangLuu || !suaTuDo(l) || !confirm('Xoá lượt ghé ' + l.ten + ' ngày ' + ngayXem(l.ngay) + '?')) return;
    dangLuu = 'Đang xoá...'; ve(true);
    xoaDong(l, 'Đã xoá lượt ghé', 'Chưa xoá được, thử lại khi có mạng');
  }
  function luuThem() {
    const ten = oNhap('themDL'), ngay = oNhap('themNgay'), viec = oNhap('themViec');
    if (dangLuu) return;
    if (!ten || !ngay || ngay < todayStr_()) { toast('Chọn đại lý và ngày từ hôm nay trở đi'); return; }
    if (lichTatCa().some(l => l.ngay === ngay && viTri.cungDaiLy(l.ten, ten))) { toast('Đại lý này đã có lượt ghé ngày đó'); return; }
    dangLuu = 'Đang lưu...'; ve(true);
    them(ten, 0, viec, ngay, function(ok) {
      dangLuu = ''; if (ok) moThem = false; ve(true);
      toast(ok ? 'Đã thêm lượt ghé ' + ngayXem(ngay) : 'Chưa lưu được, thử lại khi có mạng');
    });
  }

  // Gọi từ ghe-dai-ly.js khi lần ghé đủ điều kiện tính: đóng lượt sớm nhất còn mở của đại lý, trả về câu báo cho Sale.
  // Mỗi ngày chỉ tính 1 lượt cho 1 đại lý, và không ghé trước lượt còn cách quá DOI_TRONG_NGAY ngày.
  function daGhe(ten) {
    const homNay = todayStr_(), conMo = lichTatCa().filter(x => !x.xong && viTri.cungDaiLy(x.ten, ten));
    const lanHomNay = gheDaiLy.nhatKy().filter(x => (x.ra || '').slice(0, 10) === homNay && viTri.cungDaiLy(x.daiLy, ten) && !/^NGOÀI/.test(x.viTri || '') && !/^xong 0\/[1-9]/.test(x.viec || '')).length;
    const toi = l => l ? '. Lần tới: ' + ngayXem(l.ngay) : '';
    if (lanHomNay > 1) return '. Hôm nay đã tính 1 lượt cho đại lý này rồi';
    const l = conMo[0];
    if (!l || l.ngay > hanDoi()) return toi(l);
    callServer('setCongViecDaiLyTrangThai', [l.id, 'Đã xong'], function(r) {
      const v = allCongViecDL.find(x => x.id === l.id);
      if (r && r.success && v) { v.trangThai = 'Đã xong'; ve(); }
      else toast('Chưa đánh dấu được lượt ghé trong lịch, kiểm tra mạng');
    });
    return toi(conMo[1]);
  }
  function viecDaHen(ten) { const l = lichTatCa().find(x => !x.xong && viTri.cungDaiLy(x.ten, ten)); return l ? l.viec : ''; }

  // ----- Nhắc trên điện thoại: file .ics, mỗi ngày có lịch là 1 sự kiện 8:00 kèm chuông -----
  function taiNhac() {
    const theoNgay = new Map();
    lichTatCa().filter(l => !l.xong && l.ngay >= todayStr_()).forEach(l => theoNgay.set(l.ngay, (theoNgay.get(l.ngay) || []).concat(l.ten)));
    if (!theoNgay.size) { toast('Chưa có lượt ghé nào sắp tới'); return; }
    const thoat = t => t.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
    const may = new TextEncoder();
    // Chuẩn .ics: mỗi dòng tối đa 75 byte, phần dư xuống dòng và thụt 1 dấu cách
    const gap = function(d) { let ra = '', n = 0; for (const c of d) { const b = may.encode(c).length; if (n + b > 74) { ra += '\r\n '; n = 1; } ra += c; n += b; } return ra; };
    const utc = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const dong = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lich ghe dai ly//VI', 'CALSCALE:GREGORIAN'];
    theoNgay.forEach(function(ten, ngay) {
      const luc = new Date(ngay + 'T08:00:00+07:00');
      dong.push('BEGIN:VEVENT', 'UID:ghe-dai-ly-' + ngay + '@gachngoikeodongtam.com', 'DTSTAMP:' + utc(new Date()), 'DTSTART:' + utc(luc), 'DTEND:' + utc(new Date(+luc + 1800000)),
        'SUMMARY:' + thoat('Ghé ' + ten.length + ' đại lý hôm nay'), 'DESCRIPTION:' + thoat(ten.join('\n')), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + thoat('Đi ghé đại lý'), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
    });
    dong.push('END:VCALENDAR');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([dong.map(gap).join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }));
    a.download = 'lich-ghe-dai-ly.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  // ----- Hiển thị -----
  // Tối đa VIEC_CHINH việc: công ty yêu cầu gỡ, việc quá hạn, đơn hỏi treo, dán tem, rồi việc còn lại
  function viecChinh(ten) {
    const nhom = viTri.cotCua(ten).map(computeAgencyGroups), dem = k => nhom.reduce((n, g) => n + g[k].length, 0), khoa = new Set();
    const viec = [].concat.apply([], nhom.map(g => g.viecRieng.concat(g.trienKhai))).filter(function(t) { const k = t.id || t.ma; if (t.done || khoa.has(k)) return false; khoa.add(k); return true; });
    const don = nhom.reduce((n, g) => n + g.donHoi.filter(d => d.trangThai !== 'Đã chốt' && d.trangThai !== 'Không chốt').length, 0), go = dem('thuHoiCty'), tem = dem('temCanThay');
    return [].concat(go ? 'Gỡ ' + go + ' mã CTY yêu cầu' : [], viec.filter(isQuaHan_).map(t => t.ten + ' (quá hạn)'), don ? 'Xử lý ' + don + ' đơn hỏi' : [],
      tem ? 'Dán ' + tem + ' tem' : [], viec.filter(t => !isQuaHan_(t)).map(t => t.ten)).slice(0, VIEC_CHINH);
  }
  const NUT = 'px-3 py-2 rounded-lg border text-sm font-semibold ';
  function dongLich(l, homNay, duocSua) {
    const tre = !l.xong && l.ngay < homNay;
    const soNgay = tre ? Math.round((new Date(homNay) - new Date(l.ngay)) / 86400000) : 0;
    return '<div class="py-2.5 border-t"><div class="flex items-start justify-between gap-2"><div class="min-w-0"><p class="text-sm font-semibold ' + (l.xong ? 'text-green-700' : '') + '">' + (l.xong ? '✓ ' : '') + escHtml_(l.ten) + '</p>' +
      '<p class="text-xs ' + (tre ? 'text-red-600 font-semibold' : 'text-gray-600') + '">' + ngayXem(l.ngay) + (tre ? ' · trễ ' + soNgay + ' ngày' : '') + (l.doi ? ' · đã dời ' + l.doi + ' lần' + (l.doi >= DOI_TOI_DA ? ', không dời được nữa' : '') : '') + '</p>' +
      (l.xong || duocSua ? '' : viecChinh(l.ten).map(v => '<p class="text-xs text-gray-600">○ ' + escHtml_(v) + '</p>').join('')) + (l.viec ? '<p class="text-xs text-gray-800">' + escHtml_(l.viec) + '</p>' : '') + '</div>' +
      (l.xong ? '' : '<div class="flex gap-1.5 flex-shrink-0">' + (duocSua && (l.doi < DOI_TOI_DA || suaTuDo(l)) ? '<button type="button" data-id="' + escHtml_(l.id) + '" onclick="lichGhe.moDoi(this.dataset.id)" class="' + NUT + 'bg-white text-gray-700">' + (suaTuDo(l) ? 'Sửa' : 'Dời') + '</button>' : '') + (duocSua ? '' : '<button type="button" data-ten="' + escHtml_(l.ten) + '" onclick="openAgencyPanel_(this.dataset.ten, \'trienkhai\')" class="' + NUT + 'bg-blue-600 text-white border-blue-600">Mở</button>') + '</div>') + '</div>' +
      (!duocSua || dangDoi !== l.id ? '' : suaTuDo(l) ? formSua(l, homNay) : formDoi(homNay)) + '</div>';
  }
  const KHUNG = '<div class="mt-2 p-2 rounded-lg bg-gray-50 border space-y-2">', O_NHAP = 'w-full px-3 py-2 border rounded-lg text-sm bg-white';
  const nutLuu = (goi, chu) => '<button type="button" onclick="lichGhe.' + goi + '()" ' + (dangLuu ? 'disabled' : '') + ' class="' + NUT + 'w-full bg-gray-900 text-white disabled:opacity-50">' + (dangLuu || chu) + '</button>';
  function formDoi(homNay) {
    return KHUNG + '<label class="block text-xs text-gray-600">Ngày mới<input type="date" id="lichNgayMoi" min="' + homNay + '" max="' + hanDoi() + '" class="' + O_NHAP + '"></label><input type="text" id="lichLyDo" maxlength="60" placeholder="Lý do dời (bắt buộc)" class="' + O_NHAP + '">' + nutLuu('doiNgay', 'Dời ngày') + '</div>';
  }
  function formSua(l, homNay) {
    return KHUNG + '<label class="block text-xs text-gray-600">Ngày ghé<input type="date" id="lichNgayMoi" value="' + l.ngay + '" min="' + homNay + '" class="' + O_NHAP + '"></label><input type="text" id="lichViec" maxlength="100" value="' + escHtml_(l.viec.replace(RE_LY_DO, '')) + '" placeholder="Việc thêm (nếu có)" class="' + O_NHAP + '">' + nutLuu('luuSua', 'Lưu') +
      '<button type="button" onclick="lichGhe.xoaLuot()" ' + (dangLuu ? 'disabled' : '') + ' class="w-full py-2 text-sm text-red-600 underline">Xoá lượt này</button></div>';
  }
  function formThem(homNay) {
    return KHUNG + '<select id="themDL" class="' + O_NHAP + '"><option value="">Chọn đại lý</option>' + daiLyCuaToi().map(t => '<option value="' + escHtml_(t) + '">' + escHtml_(t) + '</option>').join('') + '</select><label class="block text-xs text-gray-600">Ngày ghé<input type="date" id="themNgay" min="' + homNay + '" class="' + O_NHAP + '"></label><input type="text" id="themViec" maxlength="100" placeholder="Việc thêm (nếu có)" class="' + O_NHAP + '">' + nutLuu('luuThem', 'Lưu lượt ghé') + '</div>';
  }
  function nhapHtml() {
    const chon = (khoa, ds) => '<select onchange="lichGhe.doiCach(\'' + khoa + '\', this.value)" ' + (dangLuu ? 'disabled' : '') + ' class="w-full mt-0.5 px-2 py-2 border rounded-lg text-sm bg-white">' + ds.map(x => '<option value="' + x[0] + '"' + (String(nhap[khoa]) === String(x[0]) ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select>';
    const kieu = (k, lb) => '<button type="button" aria-pressed="' + (nhap.kieu === k) + '" onclick="lichGhe.doiCach(\'kieu\', \'' + k + '\')" ' + (dangLuu ? 'disabled' : '') + ' class="flex-1 px-3 py-2 text-sm font-semibold ' + (nhap.kieu === k ? 'bg-blue-600 text-white' : 'bg-white text-gray-700') + '">' + lb + '</button>';
    const tuChon = nhap.kieu === 'chon';
    let html = '<div class="flex rounded-lg border overflow-hidden mt-3">' + kieu('tuyen', 'Theo tuyến') + kieu('chon', 'Tự chọn thứ tự') + '</div><div class="grid ' + (tuChon ? 'grid-cols-2' : 'grid-cols-3') + ' gap-2 my-3 text-xs text-gray-600"><label>Tháng' + chon('thang', thangChon().map(t => [t, t.slice(5) + '/' + t.slice(0, 4)])) + '</label><label>Ngày đi' + chon('ngayDi', Object.entries(NGAY_DI)) + '</label><label>Mỗi đại lý' + chon('soLan', [[1, '1 lần'], [2, '2 lần'], [4, '4 lần']]) + '</label>' + (tuChon ? '<label>Mỗi ngày' + chon('moiNgay', [1, 2, 3, 4, 5].map(n => [n, n + ' đại lý'])) + '</label>' : '') + '</div>';
    if (tuChon) html += '<p class="text-sm text-gray-700 mb-1">Bấm đại lý theo thứ tự muốn đi. Bấm lại để bỏ.</p><div class="border rounded-lg divide-y">' + daiLyCuaToi().map(function(t) {
      const i = nhap.chon.indexOf(t);
      return '<button type="button" aria-pressed="' + (i >= 0) + '" data-ten="' + escHtml_(t) + '" onclick="lichGhe.chonDL(this.dataset.ten)" ' + (dangLuu ? 'disabled' : '') + ' class="w-full flex items-center gap-2 px-3 py-2.5 text-left text-sm ' + (i >= 0 ? 'bg-blue-50 font-semibold' : '') + '"><span class="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs ' + (i >= 0 ? 'bg-blue-600 text-white' : 'border border-gray-300') + '">' + (i >= 0 ? i + 1 : '') + '</span>' + escHtml_(t) + '</button>';
    }).join('') + '</div>';
    if (!nhap.dong.length && (!tuChon || nhap.chon.length)) html += '<p class="text-sm text-gray-600 py-2">' + (ngayDiDuoc(nhap.thang, nhap.ngayDi).length ? (tuChon ? 'Các đại lý đã chọn' : 'Các đại lý') + ' đã có đủ lịch trong tháng này.' : 'Tháng này không còn ngày đi nào.') + '</p>';
    let truoc = '';
    nhap.dong.forEach(function(d, i) {
      if (d.ngay + d.tuyen !== truoc) { html += '<p class="text-sm font-bold mt-3">' + ngayXem(d.ngay) + ' · ' + escHtml_(d.tuyen) + '</p>'; truoc = d.ngay + d.tuyen; }
      html += '<div class="py-2 border-t"><div class="flex items-start justify-between gap-2"><p class="text-sm font-semibold min-w-0">' + escHtml_(d.ten) + '</p><button type="button" onclick="lichGhe.boDong(' + i + ')" ' + (dangLuu ? 'disabled' : '') + ' class="text-xs text-gray-500 underline px-2 py-1">Bỏ</button></div>' +
        '<div class="flex gap-2 mt-1"><input type="date" aria-label="Ngày ghé" value="' + d.ngay + '" min="' + todayStr_() + '" onchange="lichGhe.suaDong(' + i + ', \'ngay\', this.value)" class="px-2 py-1.5 border rounded-lg text-sm"><input type="text" maxlength="100" value="' + escHtml_(d.viec) + '" oninput="lichGhe.suaDong(' + i + ', \'viec\', this.value)" placeholder="Việc thêm (nếu có)" class="flex-1 min-w-0 px-2 py-1.5 border rounded-lg text-sm"></div></div>';
    });
    return html + '<div class="flex gap-2 mt-3"><button type="button" onclick="lichGhe.huyNhap()" ' + (dangLuu ? 'disabled' : '') + ' class="' + NUT + 'bg-white text-gray-700">Huỷ</button>' + (nhap.dong.length ? '<button type="button" onclick="lichGhe.luuLich()" ' + (dangLuu ? 'disabled' : '') + ' class="' + NUT + 'flex-1 bg-blue-600 text-white border-blue-600 disabled:opacity-50">' + (dangLuu || 'Lưu lịch ' + nhap.dong.length + ' lượt ghé') + '</button>' : '') + '</div>';
  }

  function ve(batBuoc) {
    veDashboard(); veCaiDat(batBuoc);
  }
  function veDashboard() {
    const box = document.getElementById('gheDashboard');
    if (!box) return;
    if (!myAgencies.length) { box.innerHTML = ''; return; }
    const homNay = todayStr_(), thang = homNay.slice(0, 7), lich = lichTatCa(), ghe = gheDaiLy.nhatKy().filter(x => myAgencies.some(a => cungTen(a.tenDaiLy, x.daiLy)));
    const tinh = ghe.filter(x => !/^NGOÀI/.test(x.viTri || ''));
    const denHan = lich.filter(l => l.ngay.slice(0, 7) === thang && (l.ngay <= homNay || l.xong)), daXong = denHan.filter(l => l.xong).length;
    const boQuen = daiLyCuaToi().filter(function(t) { const x = tinh.find(y => viTri.cungDaiLy(y.daiLy, t)); return !x || cachNgay(homNay, x.vao.slice(0, 10)) > BO_QUEN_NGAY; }).length;
    const tre = lich.filter(l => !l.xong && l.ngay < homNay), nay = lich.filter(l => l.ngay === homNay), dangGhe = gheDaiLy.dangGhe();
    let html = '<div class="bg-white rounded-lg shadow p-4 mb-6 border-2 border-blue-200"><div class="flex items-center justify-between gap-2"><h2 class="text-lg font-bold">Ghé đại lý hôm nay</h2><button type="button" onclick="lichGhe.moCaiDat()" class="text-sm text-blue-700 font-semibold underline py-1">Sửa lịch</button></div>' +
      '<p class="text-sm text-gray-700">Tháng ' + (+thang.slice(5)) + ': đã ghé <b>' + daXong + '/' + denHan.length + '</b> lượt đến hạn. ' + (boQuen ? '<b class="text-red-600">' + boQuen + ' đại lý quá ' + BO_QUEN_NGAY + ' ngày chưa ghé.</b>' : 'Đại lý nào cũng được ghé trong ' + BO_QUEN_NGAY + ' ngày qua.') + '</p>' +
      '<div class="h-2 bg-gray-200 rounded-full my-2 overflow-hidden"><div class="h-2 bg-blue-600" style="width:' + (denHan.length ? Math.round(daXong / denHan.length * 100) : 0) + '%"></div></div>';
    if (dangGhe) html += '<button type="button" data-ten="' + escHtml_(dangGhe.ten) + '" onclick="openAgencyPanel_(this.dataset.ten, \'trienkhai\')" class="w-full my-2 px-4 py-3 rounded-lg bg-blue-600 text-white font-semibold text-left">Đang ghé ' + escHtml_(dangGhe.ten) + '. Mở checklist</button>';
    if (tre.length) html += '<p class="text-sm font-bold text-red-600 mt-3">Trễ, đi trước (' + tre.length + ')</p>' + tre.map(l => dongLich(l, homNay, false)).join('') + (nay.length ? '<p class="text-sm font-bold mt-3">Hôm nay</p>' : '');
    html += nay.map(l => dongLich(l, homNay, false)).join('');
    if (!nay.length) {
      const toi = lich.find(l => !l.xong && l.ngay > homNay);
      html += '<p class="text-sm text-gray-600 py-1">' + (toi ? 'Hôm nay không có lượt ghé. Lượt tới: ' + ngayXem(toi.ngay) + ', ' + escHtml_(toi.ten) + '.' : 'Chưa có lịch sắp tới. Bấm "Sửa lịch" để lên lịch tháng.') + '</p>';
    }
    box.innerHTML = html + '</div>';
  }

  // Khối "Lịch ghé đại lý" ở tab Cài đặt.
  // batBuoc = false: dữ liệu mới về trong lúc đang gõ thì không vẽ lại, khỏi mất chữ
  function veCaiDat(batBuoc) {
    const box = document.getElementById('lichCaiDat');
    if (!box) return;
    if (!batBuoc && box.contains(document.activeElement) && /^(INPUT|SELECT)$/.test(document.activeElement.tagName)) return;
    if (!myAgencies.length) { box.innerHTML = ''; return; }
    const homNay = todayStr_(), lich = lichTatCa(), mo = lich.filter(l => !l.xong), xong = lich.filter(l => l.xong && l.ngay.slice(0, 7) === homNay.slice(0, 7));
    let html = '<div class="bg-white rounded-lg shadow p-4 md:p-6 mb-6"><h2 class="text-xl font-bold flex items-center gap-2"><i class="fas fa-calendar-alt text-blue-600"></i> Lịch ghé đại lý</h2><p class="text-sm"><a href="huong-dan/sale.html#dms" target="_blank" rel="noopener" class="text-blue-700 underline">Xem hướng dẫn từng bước</a></p>';
    if (nhap) { box.innerHTML = html + nhapHtml() + '</div>'; return; }
    html += '<button type="button" onclick="lichGhe.lenLich()" class="' + NUT + 'w-full mt-3 bg-blue-600 text-white border-blue-600">Lên lịch tháng</button><button type="button" onclick="lichGhe.moThemLuot()" class="' + NUT + 'w-full mt-2 bg-white text-gray-700">Thêm 1 lượt ghé</button>' + (moThem ? formThem(homNay) : '') +
      (mo.some(l => l.ngay >= homNay) ? '<button type="button" onclick="lichGhe.taiNhac()" class="' + NUT + 'w-full mt-2 bg-white text-gray-700">Tải nhắc 8:00 vào lịch điện thoại</button>' : '');
    html += mo.length ? '<p class="text-sm font-bold mt-4">Lịch đã lưu (' + mo.length + ')</p><p class="text-xs text-gray-600 mb-1">Lượt còn trong ' + SUA_TRUOC_NGAY + ' ngày tới hoặc đã trễ thì chỉ dời được, có ghi lý do.</p>' + mo.map(l => dongLich(l, homNay, true)).join('') : '<p class="text-sm text-gray-600 mt-3">Chưa có lịch nào.</p>';
    if (xong.length) html += '<details class="mt-3"><summary class="text-sm font-semibold text-blue-700 py-1">Đã ghé tháng này (' + xong.length + ')</summary>' + xong.map(l => dongLich(l, homNay, true)).join('') + '</details>';
    box.innerHTML = html + '</div>';
  }
  function moCaiDat() { switchTab('caidat'); window.scrollTo(0, 0); }

  window.lichGhe = { ve, moCaiDat, lenLich, doiCach, suaDong, boDong, huyNhap, luuLich, chonDL, moDoi, doiNgay, luuSua, xoaLuot, moThemLuot, luuThem, daGhe, viecDaHen, taiNhac };
})();
