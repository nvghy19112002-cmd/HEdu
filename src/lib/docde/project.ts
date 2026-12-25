// Dự án "Đọc đề": dữ liệu thuần (lưu thành state.json qua lệnh ocr_proj_save) + các phép tính không cần giao diện.
export type Loai = 'cau' | 'hinh' | 'bbt' | 'dapan';
export type Phan = 'I' | 'II' | 'III' | 'IV' | '';
export type Box = [number, number, number, number]; // [ymin, xmin, ymax, xmax], thang 0–1000 (box_2d của Gemini)

export interface Khung { id: string; page: number; loai: Loai; box: Box; phan: Phan; cau: string; vatTrang?: boolean; /** số của hình trong mốc %%%HINH-n%%%; đã cấp thì không đổi */ so?: number }
export type KieuTrang = 'de' | 'dapan' | 'loigiai' | 'bo';
export interface Trang { n: number; file: string; no: number; kieu: KieuTrang; trangThai: 'cho' | 'xong' | 'loi'; /** thầy cô đánh dấu: một đề khác bắt đầu từ trang này */ moi?: boolean }
export interface Lo { pages: number[]; trangThai: 'cho' | 'doc' | 'xong' | 'loi'; loi?: string }
export interface Cau { id: string; lo: number; soNguon: string; phan: Phan; dang: 'tn' | 'ds' | 'tln' | 'tl'; tex: string; orig: string; canXacMinh: string[]; ok: number[]; loi: string[];
  /** đáp án đánh dấu ngay trên đề (gạch chân, khoanh) khác với bảng đáp án */ khoaCu?: string;
  /** đáp án đang có là do bảng đáp án gắn vào */ datKhoa?: boolean;
  /** lượt đọc thứ hai (model khác); giu = các chỗ khác nhau đã chọn giữ bản một */ hai?: { tex: string; giu: string[] };
  /** lần biên dịch thử gần nhất: dau = dấu của mã đã thử, loi rỗng = được */ bd?: { dau: string; loi: string } }
/** Một dòng của bảng đáp án in trên đề. dapAn viết theo nguồn (vd "B", "Đ S Đ S", "-1,5"). */
export interface KhoaMuc { id: string; page: number; maDe: string; phan: Phan; cau: string; dapAn: string }
/** cho: chưa dựng · loi: không biên dịch được · lech: khác ảnh gốc · giong: AI thấy giống · duyet: thầy cô chốt · anh: dùng ảnh cắt */
export type TtHinh = 'cho' | 'loi' | 'lech' | 'giong' | 'duyet' | 'anh';
export interface Hinh { id: string; tikz: string; trangThai: TtHinh; ghiChu: string; model?: string }

export interface Project {
  v: 1;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  files: { name: string; pages: number }[];
  pages: Trang[];
  /** 0 Nguồn · 1 Bố cục · 2 Chép chữ · 3 Gắn khoá · 4 Dựng hình · 5 Soát · 6 Xuất */
  step: number;
  /** bước xa nhất đã tới (quay lại xem bước trước không mất) */ xa: number;
  boCuc: { chot: boolean; khung: Khung[] };
  chep: { lo: Lo[]; cau: Cau[] };
  khoa: { muc: KhoaMuc[]; /** mã đề thầy cô chọn cho từng đề (khi bảng có nhiều mã) */ maDe: Record<number, string>; gan: boolean };
  hinh: Hinh[];
  /** việc Cần xác minh đã xem và cho qua */
  boQua: string[];
  token: number;
  /** đã xuất đi đâu, vd "Thư viện đề" */
  xuat: string[];
  model: string;
}

export const STEPS = ['Nguồn', 'Bố cục', 'Chép chữ', 'Gắn khoá', 'Dựng hình', 'Soát', 'Xuất'] as const;

export function newProject(name: string, model: string, now = Date.now()): Project {
  const id = `p${new Date(now).toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 8)}`;
  return { v: 1, id, name: name.trim() || 'Dự án đọc đề', createdAt: now, updatedAt: now, files: [], pages: [], step: 0, xa: 0, boCuc: { chot: false, khung: [] }, chep: { lo: [], cau: [] }, khoa: { muc: [], maDe: {}, gan: false }, hinh: [], boQua: [], token: 0, xuat: [], model };
}

/** Đọc state.json; hỏng/khác phiên bản ⇒ null (không làm sập màn). */
export function parseProject(json: string): Project | null {
  try {
    const p = JSON.parse(json) as Project;
    return p && p.v === 1 && typeof p.id === 'string' && Array.isArray(p.pages) && p.boCuc && p.chep ? { ...newProject('', ''), ...p, xa: Math.max(p.xa ?? 0, p.step) } : null;
  } catch { return null; }
}

const clamp = (n: number) => Math.max(0, Math.min(1000, Math.round(n)));
/** Dịch khung (mũi tên) hoặc đổi cỡ (Shift+mũi tên); luôn giữ trong trang và cao/rộng ≥ 10. */
export function nudge(b: Box, dx: number, dy: number, resize = false): Box {
  if (resize) return [b[0], b[1], clamp(Math.max(b[0] + 10, b[2] + dy)), clamp(Math.max(b[1] + 10, b[3] + dx))];
  const h = b[2] - b[0], w = b[3] - b[1];
  const y = Math.max(0, Math.min(1000 - h, b[0] + dy)), x = Math.max(0, Math.min(1000 - w, b[1] + dx));
  return [y, x, y + h, x + w];
}
/** Kéo bằng chuột: `canh` gồm các chữ n, s, w, e (cạnh hoặc góc đang kéo) hoặc 'm' (dời cả khung). Kéo quá thì dừng ở cỡ nhỏ nhất, không lật khung. */
export function keoKhung(b: Box, canh: string, dy: number, dx: number): Box {
  if (canh === 'm') return nudge(b, dx, dy);
  const [y0, x0, y1, x1] = b;
  return [canh.includes('n') ? Math.min(y1 - 10, clamp(y0 + dy)) : y0, canh.includes('w') ? Math.min(x1 - 10, clamp(x0 + dx)) : x0, canh.includes('s') ? Math.max(y0 + 10, clamp(y1 + dy)) : y1, canh.includes('e') ? Math.max(x0 + 10, clamp(x1 + dx)) : x1];
}
/** Gộp các khung thành một khung bao (giữ loại/phần/câu của khung đầu). */
export function gop(ks: Khung[]): Khung | null {
  if (ks.length < 2 || ks.some((k) => k.page !== ks[0].page)) return null;
  const b: Box = [Math.min(...ks.map((k) => k.box[0])), Math.min(...ks.map((k) => k.box[1])), Math.max(...ks.map((k) => k.box[2])), Math.max(...ks.map((k) => k.box[3]))];
  return { ...ks[0], box: b };
}
/** Tách khung theo chiều ngang thành hai nửa. */
export function tach(k: Khung, newId: string): [Khung, Khung] {
  const mid = Math.round((k.box[0] + k.box[2]) / 2);
  return [{ ...k, box: [k.box[0], k.box[1], mid, k.box[3]] }, { ...k, id: newId, cau: '', box: [mid, k.box[1], k.box[2], k.box[3]] }];
}

/** Đếm câu theo phần (một câu vắt trang có thể có 2 khung cùng số ⇒ đếm một). Thiếu số liên tiếp ⇒ báo. */
export function demTheoPhan(khung: Khung[]): { phan: Phan; so: number; thieu: number[] }[] {
  const out: { phan: Phan; so: number; thieu: number[] }[] = [];
  for (const ph of ['I', 'II', 'III', 'IV', ''] as Phan[]) {
    const nums = [...new Set(khung.filter((k) => k.loai === 'cau' && k.phan === ph).map((k) => Number.parseInt(k.cau, 10)).filter((n) => n > 0))].sort((a, b) => a - b);
    const all = khung.filter((k) => k.loai === 'cau' && k.phan === ph);
    if (!all.length) continue;
    const thieu: number[] = [];
    for (let i = 1; nums.length && i < nums[nums.length - 1]; i++) if (!nums.includes(i)) thieu.push(i);
    out.push({ phan: ph, so: new Set(all.map((k) => k.cau || k.id)).size, thieu });
  }
  return out;
}

const laAnh = (f: string) => !/\.pdf$/i.test(f);
/**
 * Trang nào thuộc đề nào (đánh số từ 0). Sang tệp PDF khác là đề khác; ảnh chụp liền nhau là một đề; tệp chỉ có bảng đáp án thì đi với đề trước nó.
 * Một tệp nhiều đề: thầy cô đánh dấu "đề mới từ trang này". Hai đề chung một trang thì không tách được: số câu trùng nhau và sẽ vào Cần xác minh.
 */
export function nhomTrang(pages: readonly Trang[]): Map<number, number> {
  const coDe = new Set(pages.filter((x) => x.kieu === 'de').map((x) => x.file));
  const out = new Map<number, number>();
  let g = 0;
  pages.forEach((x, i) => {
    const t = pages[i - 1];
    if (t && (x.moi || (x.file !== t.file && coDe.has(x.file) && !(laAnh(x.file) && laAnh(t.file))))) g++;
    out.set(x.n, g);
  });
  return out;
}
export const soDe = (p: Project): number => Math.max(0, ...nhomTrang(p.pages).values()) + 1;
/** Đề của một câu: theo trang đầu của lô đã chép ra nó (một lô không bao giờ gồm hai đề). */
export const deCuaCau = (p: Project, c: Cau): number => nhomTrang(p.pages).get(p.chep.lo[c.lo]?.pages[0] ?? -1) ?? 0;
export function tenDe(p: Project, g: number): string {
  if (soDe(p) === 1) return p.name;
  const nh = nhomTrang(p.pages);
  const ten = (k: number) => p.pages.find((x) => nh.get(x.n) === k)?.file.replace(/\.[^.]+$/, '') ?? '';
  const cung = [...new Set(nh.values())].filter((k) => ten(k) === ten(g));
  return cung.length > 1 ? `${ten(g)}, đề ${cung.indexOf(g) + 1}` : ten(g);
}

/** Chia các trang có câu hỏi thành lô `size` trang; lô không gồm trang của hai đề. Trang chỉ có bảng đáp án để bước Gắn khoá đọc riêng. */
export function chiaLo(pages: Trang[], size = 3): number[][] {
  const nh = nhomTrang(pages);
  const out: number[][] = [];
  for (const { n } of pages.filter((p) => p.kieu === 'de')) {
    const cuoi = out[out.length - 1];
    if (cuoi && cuoi.length < size && nh.get(cuoi[0]) === nh.get(n)) cuoi.push(n); else out.push([n]);
  }
  return out;
}

/** Cấp số cho hình chưa có số, theo thứ tự đọc. Số đã cấp giữ nguyên để mốc trong câu đã chép không trỏ nhầm hình. */
export function danhSoHinh(khung: Khung[]): Khung[] {
  let n = Math.max(0, ...khung.map((k) => k.so ?? 0));
  const moi = new Map([...khung].filter((k) => laHinh(k) && !k.so).sort((a, b) => a.page - b.page || a.box[0] - b.box[0] || a.box[1] - b.box[1]).map((k) => [k.id, ++n]));
  return khung.map((k) => (moi.has(k.id) ? { ...k, so: moi.get(k.id) } : k));
}
/** Trang không in lại tiêu đề phần thì AI để trống: lấy theo phần đang dở của trang trước (cùng đề, số câu không lùi). */
export function noiPhan(p: Project): Khung[] {
  const nh = nhomTrang(p.pages), moi = new Map<string, Phan>();
  let g = -1, phan: Phan = '', so = 0;
  for (const k of p.boCuc.khung.filter((x) => x.loai === 'cau').sort((a, b) => a.page - b.page || a.box[0] - b.box[0] || a.box[1] - b.box[1])) {
    const d = nh.get(k.page) ?? 0, n = Number(k.cau);
    if (d !== g) { g = d; phan = ''; so = 0; }
    if (k.phan) phan = k.phan;
    else if (phan && n && n >= so) moi.set(k.id, phan);
    else phan = '';
    if (n) so = n;
  }
  const cau = p.boCuc.khung.filter((x) => x.loai === 'cau').map((x) => ({ ...x, phan: moi.get(x.id) ?? x.phan }));
  return p.boCuc.khung.map((k) => (k.phan ? k : { ...k, phan: moi.get(k.id) ?? (laHinh(k) && k.cau ? cau.find((c) => c.page === k.page && c.cau === k.cau)?.phan : undefined) ?? '' }));
}
export const laHinh = (k: Khung): boolean => k.loai === 'hinh' || k.loai === 'bbt';

const LOAI_TEN: Record<Loai, string> = { cau: 'cau', hinh: 'hinh', bbt: 'bang bien thien', dapan: 'bang dap an' };
/** Lời nhắn cho một lô: bố cục đã duyệt (số thứ tự hình để đặt mốc %%%HINH-n%%%) + 15 dòng cuối lô trước. */
export function loiNhanLo(p: Project, lo: number[], duoiLoTruoc: string): string {
  const lines = lo.map((n, i) => {
    const ks = p.boCuc.khung.filter((k) => k.page === n).sort((a, b) => a.box[0] - b.box[0] || a.box[1] - b.box[1]);
    const ds = ks.map((k) => `  - ${LOAI_TEN[k.loai]}${k.phan ? ` phan ${k.phan}` : ''}${k.cau ? ` cau ${k.cau}` : ''}${k.so ? ` => moc %%%HINH-${k.so}%%%` : ''} box_2d=[${k.box.join(',')}]${k.vatTrang ? ' (vat sang trang sau)' : ''}`);
    return `Anh ${i + 1} = trang ${n}:\n${ds.join('\n') || '  (khong co khung)'}`;
  });
  const truoc = duoiLoTruoc.trim() ? `\nCuoi lo truoc (de noi cau vat trang, KHONG chep lai):\n${duoiLoTruoc.trim().split('\n').slice(-15).join('\n')}\n` : '';
  return `Chep cac anh trang theo bo cuc da duyet duoi day (dung dung so cau, dat moc hinh dung cho).\n${lines.join('\n')}\n${truoc}Tra JSON dung khuon.`;
}

/** Như chiaLo nhưng không cắt ngang câu vắt trang: trang cuối lô còn câu vắt ⇒ kéo trang kế vào lô (tối đa 4 trang). */
export function chiaLoNoi(pages: Trang[], khung: Khung[], size = 3): number[][] {
  const cauTrang = (n: number) => khung.filter((k) => k.page === n && k.loai === 'cau').sort((a, b) => a.box[0] - b.box[0]);
  // AI quên đánh dấu vắt trang: khung đầu trang sau không có số, hoặc trùng số với câu cuối trang này
  const noi = (a: number, b: number) => { const x = cauTrang(a).pop(), y = cauTrang(b)[0]; return !!x && !!y && (!y.cau || (y.cau === x.cau && y.phan === x.phan)); };
  const los = chiaLo(pages, size), nh = nhomTrang(pages);
  for (let i = 0; i < los.length - 1; i++) {
    const last = los[i][los[i].length - 1];
    if (los[i].length < 4 && los[i + 1].length && nh.get(last) === nh.get(los[i + 1][0]) && (noi(last, los[i + 1][0]) || cauTrang(last).some((k) => k.vatTrang))) los[i].push(los[i + 1].shift()!);
  }
  return los.filter((l) => l.length);
}
