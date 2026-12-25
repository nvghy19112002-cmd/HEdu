// Ghép hình vào câu, danh sách Cần xác minh của cả dự án, và nội dung khi xuất. Hàm thuần.
import { chuanDapAn, dapAnTrongMa, ghepKhoa, sauLenh } from './khoa';
import { deCuaCau, demTheoPhan, laHinh, nhomTrang, soDe, tenDe, type Cau, type Khung, type Project } from './project';
import { soSanh, type Khac } from './sosanh';

export const MOC = /%%%HINH-(\d+)%%%/g;
export const cacMoc = (tex: string): number[] => [...tex.matchAll(MOC)].map((m) => Number(m[1]));

export interface MaHinh { ma: string; /** rộng: đặt giữa dòng, không đặt cạnh chữ */ rong: boolean }
/** Thay mốc bằng hình. Hình trong phương án để tại chỗ; một hình nhỏ đi với lời đề dùng \immini; còn lại đặt giữa dòng. Mốc chưa có hình giữ nguyên. */
export function chenHinh(tex: string, dang: Cau['dang'], tim: (n: number) => MaHinh | null): string {
  const lenh = ['choice', 'choiceTF', 'shortans', 'loigiai'].map((x) => { const i = sauLenh(tex, x); return i < 0 ? -1 : i - x.length - 1; }).filter((i) => i >= 0);
  const hetDe = lenh.length ? Math.min(...lenh) : tex.length;
  const moc = [...tex.matchAll(MOC)].map((m) => ({ i: m.index, h: tim(Number(m[1])) })).filter((x) => x.h);
  const trongDe = moc.filter((x) => x.i < hetDe);
  const cot = trongDe.length === 1 && !trongDe[0].h!.rong ? trongDe[0].h!.ma : null;
  let out = tex.replace(MOC, (m, n: string, i: number) => {
    const h = tim(Number(n));
    if (!h) return m;
    if (i >= hetDe) return `\n${h.ma}\n`;
    return cot ? '\u0002' : `\n\\begin{center}\n${h.ma}\n\\end{center}\n`;
  }).replace(/[ \t]*\u0002[ \t]*(\n|$)/g, '\n').replace(/\n[ \t]*\n(?:[ \t]*\n)*/g, '\n');
  if (!cot) return out;
  const dau = /^[ \t]*\\begin\{ex\}[^\n]*\n/m.exec(out);
  if (!dau) return out;
  // trắc nghiệm: phương án nằm cùng cột với lời đề; dạng khác: chỉ lời đề
  const cuoi = ['loigiai', ...(dang === 'tn' ? [] : ['choiceTF', 'shortans'])].map((x) => { const i = sauLenh(out, x); return i < 0 ? out.length : i - x.length - 1; });
  const a = dau.index + dau[0].length, b = Math.min(...cuoi);
  out = `${out.slice(0, a)}  \\immini{\n${out.slice(a, b).trimEnd()}\n  }{\n${cot}\n  }\n  ${out.slice(b)}`;
  return out;
}

export const tenAnh = (p: Project, k: Khung): string => `${p.id}-hinh-${k.so}.jpg`;
/** Mã cuối cùng của một câu: đã thay mốc bằng hình đã dựng (hình lỗi hoặc chưa dựng thì giữ mốc). */
export function texCuoi(p: Project, c: Cau): string {
  return chenHinh(c.tex, c.dang, (n) => {
    const k = p.boCuc.khung.find((x) => laHinh(x) && x.so === n), h = p.hinh.find((x) => x.id === k?.id);
    if (!k || !h) return null;
    const w = k.box[3] - k.box[1];
    if (h.trangThai === 'anh') return { ma: `\\includegraphics[width=${Math.max(2.5, Math.min(15, (w / 1000) * 19)).toFixed(1)}cm]{${tenAnh(p, k)}}`, rong: k.loai === 'bbt' || w > 500 };
    return h.tikz && h.trangThai !== 'loi' && h.trangThai !== 'cho' ? { ma: h.tikz, rong: k.loai === 'bbt' || w > 500 } : null;
  });
}

/** Dấu ngắn của một đoạn mã, để biết kết quả biên dịch thử còn đúng với mã hiện tại không. */
export const dauMa = (s: string): string => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return `${s.length}-${h.toString(36)}`; };

const nhoKhac = new WeakMap<Cau, Khac[]>();
/** Các chỗ hai lượt đọc khác nhau mà thầy cô chưa chọn. */
export function khacCua(c: Cau): Khac[] {
  let k = nhoKhac.get(c);
  if (!k) { k = c.hai ? soSanh(c.tex, c.hai.tex).filter((x) => !c.hai!.giu.includes(x.khoa)) : []; nhoKhac.set(c, k); }
  return k;
}
export const nhanCau = (c: Pick<Cau, 'phan' | 'soNguon'>): string => `Câu ${c.phan ? `${c.phan}.` : ''}${c.soNguon || '?'}`;

export interface Muc { id: string; /** bước cần mở: 1 Bố cục … 5 Soát */ buoc: number; de: number; nhan: string; loi: string; cau?: string; khung?: string; page?: number; /** cho qua được bằng "Đã xem" */ qua: boolean }
/** Mọi chỗ cần thầy cô xem trong dự án, theo thứ tự đề rồi thứ tự câu. */
export function canXem(p: Project): Muc[] {
  const out: Muc[] = [], nh = nhomTrang(p.pages), nhieu = soDe(p) > 1;
  const them = (m: Omit<Muc, 'qua'> & { qua?: boolean }) => out.push({ qua: true, ...m });
  for (let g = 0; g < soDe(p); g++) {
    const ks = p.boCuc.khung.filter((k) => nh.get(k.page) === g);
    for (const d of demTheoPhan(ks)) for (const n of d.thieu) {
      const sau = ks.find((k) => k.loai === 'cau' && k.phan === d.phan && Number(k.cau) > n);
      them({ id: `thieu:${g}:${d.phan}:${n}`, buoc: 1, de: g, nhan: nhanCau({ phan: d.phan, soNguon: String(n) }), loi: 'Không thấy câu này trên trang. Có thể khung bên cạnh đã trùm lên nó.', page: sau?.page });
    }
  }
  p.pages.filter((x) => x.trangThai === 'loi').forEach((x) => them({ id: `trang:${x.n}`, buoc: 1, de: nh.get(x.n)!, nhan: `Trang ${x.n}`, loi: 'Chưa khoanh được trang này.', page: x.n }));
  p.chep.lo.forEach((l, i) => { if (l.trangThai === 'loi') them({ id: `lo:${i}`, buoc: 2, de: nh.get(l.pages[0]) ?? 0, nhan: `Trang ${l.pages.join(', ')}`, loi: l.loi ?? 'Chưa chép được.', qua: false }); });
  const xong = new Set(p.chep.lo.filter((l) => l.trangThai === 'xong').flatMap((l) => l.pages));
  const khoaCau = (g: number, phan: string, so: string) => `${g}|${phan}|${so}`;
  const daChep = new Set(p.chep.cau.map((c) => khoaCau(deCuaCau(p, c), c.phan, c.soNguon)));
  const coMoc = new Set(p.chep.cau.flatMap((c) => cacMoc(c.tex)));
  const bao = new Set<string>();
  for (const k of p.boCuc.khung) {
    const g = nh.get(k.page) ?? 0, key = khoaCau(g, k.phan, k.cau);
    if (k.loai === 'cau' && k.cau && xong.has(k.page) && !daChep.has(key) && !bao.has(key)) { bao.add(key); them({ id: `sot:${key}`, buoc: 2, de: g, nhan: nhanCau({ phan: k.phan, soNguon: k.cau }), loi: 'Có trên trang nhưng chưa chép được.', page: k.page }); }
    if (laHinh(k) && k.so && xong.has(k.page) && !coMoc.has(k.so)) them({ id: `moc:${k.id}`, buoc: 2, de: g, nhan: `Hình ${k.so}`, loi: 'Chưa nằm trong câu nào. Thêm dòng %%%HINH-' + k.so + '%%% vào câu chứa hình.', page: k.page });
  }
  const { kq, thua } = ghepKhoa(p), so = new Set(p.boCuc.khung.filter(laHinh).map((k) => k.so));
  for (const c of p.chep.cau) {
    const g = deCuaCau(p, c), chung = { de: g, nhan: nhanCau(c), cau: c.id };
    c.loi.forEach((l) => them({ id: `khuon:${c.id}:${l}`, buoc: 2, ...chung, loi: `Mã chưa đúng khuôn: ${l}`, qua: false }));
    c.canXacMinh.forEach((m, i) => { if (!c.ok.includes(i)) them({ id: `cxm:${c.id}:${i}`, buoc: 2, ...chung, loi: m }); });
    cacMoc(c.tex).filter((n) => !so.has(n)).forEach((n) => them({ id: `mocla:${c.id}:${n}`, buoc: 2, ...chung, loi: `Mốc hình ${n} không ứng với khung hình nào.` }));
    if (p.khoa.gan && c.dang !== 'tl') {
      const k = kq.get(c.id), co = dapAnTrongMa(c.tex, c.dang);
      if (c.khoaCu) them({ id: `khoacu:${c.id}`, buoc: 3, ...chung, loi: `Trên đề đánh dấu ${c.khoaCu}, bảng đáp án ghi ${k?.muc?.dapAn ?? '?'}. Đang theo bảng đáp án.` });
      if (k?.tt === 'sai') them({ id: `khoa:${c.id}`, buoc: 3, ...chung, loi: `Đáp án in "${k.muc?.dapAn}" không hợp với dạng câu.` });
      else if (k?.tt === 'trung') them({ id: `khoa:${c.id}`, buoc: 3, ...chung, loi: 'Có nhiều câu hoặc nhiều đáp án cùng số này nên chưa gắn.' });
      else if (k?.tt === 'thieu') them({ id: `khoa:${c.id}`, buoc: 3, ...chung, loi: co ? `Đáp án ${co} lấy từ dấu trên đề, bảng đáp án không có câu này.` : 'Đề không in đáp án. Câu để trống, không tự giải.' });
      else if (k?.muc && co !== chuanDapAn(k.muc.dapAn)?.v) them({ id: `khoa:${c.id}`, buoc: 3, ...chung, loi: `Bảng đáp án ghi ${k.muc.dapAn}, trong câu đang là ${co || 'chưa có'}. Bấm Gắn đáp án lại.` });
    }
    khacCua(c).forEach((x) => them({ id: `hai:${c.id}:${x.khoa}`, buoc: 5, ...chung, loi: `Lượt một đọc "${x.mot || '(không có)'}", lượt hai đọc "${x.hai || '(không có)'}".`, qua: false }));
    if (c.bd?.loi && c.bd.dau === dauMa(texCuoi(p, c))) them({ id: `bd:${c.id}`, buoc: 5, ...chung, loi: `Biên dịch thử bị lỗi: ${c.bd.loi}`, qua: false });
  }
  if (p.khoa.gan) thua.forEach((m) => them({ id: `thua:${m.id}`, buoc: 3, de: nh.get(m.page) ?? 0, nhan: nhanCau({ phan: m.phan, soNguon: m.cau }), loi: `Bảng đáp án có câu này (${m.dapAn}) nhưng không ghép được với câu nào.`, page: m.page }));
  if (p.hinh.length || p.step >= 4) for (const k of p.boCuc.khung.filter(laHinh)) {
    const h = p.hinh.find((x) => x.id === k.id), tt = h?.trangThai ?? 'cho';
    if (tt === 'cho' || tt === 'loi' || tt === 'lech') them({ id: `hinh:${k.id}:${tt}`, buoc: 4, de: nh.get(k.page) ?? 0, nhan: `Hình ${k.so ?? '?'}`, khung: k.id, loi: tt === 'cho' ? 'Chưa dựng.' : tt === 'loi' ? `Không biên dịch được. ${h?.ghiChu ?? ''}` : `Khác ảnh gốc. ${h?.ghiChu ?? ''}`, qua: false });
    if (tt === 'anh') them({ id: `hinh:${k.id}:anh`, buoc: 4, de: nh.get(k.page) ?? 0, nhan: `Hình ${k.so ?? '?'}`, khung: k.id, loi: 'Đang dùng ảnh cắt, nên vẽ lại bằng TikZ sau.' });
  }
  return out.filter((m) => !p.boQua.includes(m.id)).map((m) => (nhieu ? { ...m, nhan: `${tenDe(p, m.de)}: ${m.nhan}` } : m));
}

const khongDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^\x20-\x7e]/g, ' ').replace(/\s+/g, ' ').trim();
const TEN_PHAN: Record<string, string> = { I: 'PHẦN I', II: 'PHẦN II', III: 'PHẦN III', IV: 'PHẦN IV' };
/** Các câu của đề g theo thứ tự chép, kèm ghi chú % CAN_XAC_MINH cho chỗ còn mở (chỗ đã xem thì bỏ ghi chú). */
export function cauXuat(p: Project, g: number): { c: Cau; tex: string }[] {
  const mo = canXem({ ...p, khoa: { ...p.khoa, gan: true } }); // chưa qua bước Gắn khoá thì câu không có đáp án vẫn phải mang ghi chú
  return p.chep.cau.filter((c) => deCuaCau(p, c) === g).map((c) => {
    const hinh = new Set(p.boCuc.khung.filter((k) => laHinh(k) && cacMoc(c.tex).includes(k.so ?? 0)).map((k) => k.id));
    const con = mo.filter((m) => m.cau === c.id || (m.khung && hinh.has(m.khung))).map((m) => (m.khung ? { ...m, loi: `${m.nhan}: ${m.loi}` } : m)).map((m) => `  % CAN_XAC_MINH: ${khongDau(m.loi).slice(0, 160)}`);
    const sach = texCuoi(p, c).trim().replace(/[ \t]*(?<!\\)%[ \t]*CAN_XAC_MINH:[^\n]*/g, '').replace(/\n[ \t]*(?=\n)/g, '');
    return { c, tex: sach.replace(/^(\\begin\{ex\}[^\n]*)/, (m) => [m, ...con].join('\n')) };
  });
}
/** Nội dung một đề; `phan` = thêm dòng tiêu đề phần (cho Thư viện đề, Soạn TeX, tệp .tex; nhập Ngân hàng thì không). */
export function noiDungDe(p: Project, g: number, phan: boolean): string {
  let cu = '';
  return cauXuat(p, g).map(({ c, tex }) => {
    const dau = phan && c.phan && c.phan !== cu ? `\\noindent\\textbf{${TEN_PHAN[c.phan]}.}\n\\setcounter{ex}{0}\n\n` : '';
    cu = c.phan || cu;
    return dau + tex;
  }).join('\n\n') + '\n';
}
