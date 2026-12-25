// Bước Gắn khoá: đọc bảng đáp án IN trên đề ⇒ app tự đặt \True / \shortans theo số câu. Không có khoá in thì không đặt gì.
import type { Cau, KhoaMuc, Project } from './project';
import { deCuaCau, nhomTrang } from './project';

/** Đưa đáp án in về một dạng: "B" · "ĐSĐS" · "-1,5". Không đọc chắc được ⇒ null. */
export function chuanDapAn(raw: string): { dang: 'tn' | 'ds' | 'tln'; v: string } | null {
  const s = raw.normalize('NFC').trim().replace(/−|–/g, '-');
  if (/^[A-Da-d]$/.test(s)) return { dang: 'tn', v: s.toUpperCase() };
  const so = s.replace(/^\$|\$$/g, '').replace(/\{,\}|\./g, ',').replace(/\s/g, '');
  if (/^-?\d+(,\d+)?$/.test(so)) return so.length <= 4 ? { dang: 'tln', v: so } : null;
  const ds = s.replace(/[a-d]\s*[).:]/gi, ' ').toUpperCase();
  if (!/^(?:(?:ĐÚNG|SAI|Đ|D|S)[\s,;/|-]*){4}$/.test(ds.trim())) return null;
  return { dang: 'ds', v: (ds.match(/ĐÚNG|SAI|Đ|D|S/g) ?? []).map((x) => (x[0] === 'S' ? 'S' : 'Đ')).join('') };
}

/** Vị trí ngay sau `\name`, bỏ qua chỗ nằm trong chú thích %. Không có ⇒ -1. */
export function sauLenh(tex: string, name: string): number {
  for (const m of tex.matchAll(new RegExp(`\\\\${name}(?![A-Za-z])`, 'g'))) {
    if (!/(^|[^\\])%/.test(tex.slice(tex.lastIndexOf('\n', m.index - 1) + 1, m.index))) return m.index + m[0].length;
  }
  return -1;
}
/** Tối đa `max` nhóm {…} liền sau vị trí i (bỏ qua khoảng trắng, chú thích, một [tuỳ chọn]). a = sau "{", b = tại "}". */
export function cacNhom(tex: string, i: number, max: number): { a: number; b: number }[] {
  const out: { a: number; b: number }[] = [];
  const hetDong = (k: number) => { const e = tex.indexOf('\n', k); return e < 0 ? tex.length : e; };
  let tuyChon = false;
  while (i < tex.length && out.length < max) {
    if (/\s/.test(tex[i])) { i++; continue; }
    if (tex[i] === '%') { i = hetDong(i); continue; }
    if (tex[i] === '[' && !out.length && !tuyChon) { tuyChon = true; const e = tex.indexOf(']', i); if (e < 0) break; i = e + 1; continue; }
    if (tex[i] !== '{') break;
    let d = 0, k = i;
    for (; k < tex.length; k++) {
      if (tex[k] === '\\') { k++; continue; }
      if (tex[k] === '%') { k = hetDong(k); continue; }
      if (tex[k] === '{') d++;
      else if (tex[k] === '}' && --d === 0) break;
    }
    if (k >= tex.length) break;
    out.push({ a: i + 1, b: k }); i = k + 1;
  }
  return out;
}

const nhomCua = (tex: string, dang: Cau['dang']) => {
  const i = dang === 'tl' ? -1 : sauLenh(tex, dang === 'tn' ? 'choice' : dang === 'ds' ? 'choiceTF' : 'shortans');
  return i < 0 ? [] : cacNhom(tex, i, dang === 'tln' ? 1 : 4);
};
const TRUE = /\\True(?![A-Za-z])[ \t]*/;

/** Đáp án đang có trong mã ('' = chưa đánh dấu gì). */
export function dapAnTrongMa(tex: string, dang: Cau['dang']): string {
  const g = nhomCua(tex, dang).map((x) => tex.slice(x.a, x.b));
  if (dang === 'tln') return chuanDapAn(g[0] ?? '')?.v ?? (g[0] ?? '').trim();
  const t = g.map((x) => TRUE.test(x));
  if (!t.includes(true)) return '';
  return dang === 'tn' ? t.map((x, i) => (x ? 'ABCD'[i] : '')).join('') : t.map((x) => (x ? 'Đ' : 'S')).join('');
}

/** Đặt đáp án vào mã; không đặt được ⇒ null (mã giữ nguyên). */
export function datDapAn(tex: string, dang: Cau['dang'], raw: string): string | null {
  const d = chuanDapAn(raw), g = nhomCua(tex, dang);
  if (!d || d.dang !== dang || g.length !== (dang === 'tln' ? 1 : 4)) return null;
  let out = tex;
  for (let i = g.length - 1; i >= 0; i--) {
    const cu = tex.slice(g[i].a, g[i].b).replace(TRUE, '');
    const dung = dang === 'tn' ? 'ABCD'[i] === d.v : d.v[i] === 'Đ';
    out = out.slice(0, g[i].a) + (dang === 'tln' ? d.v : dung ? `\\True ${cu}` : cu) + out.slice(g[i].b);
  }
  return out.replace(/[ \t]*(?<!\\)%[ \t]*CAN_XAC_MINH:[^\n]*khong co khoa[^\n]*/g, '');
}

/** Bỏ đáp án đã gắn (hoặc trả về `cu`, đáp án đánh dấu sẵn trên đề). */
function boDapAn(tex: string, dang: Cau['dang'], cu?: string): string {
  if (cu) return datDapAn(tex, dang, cu) ?? tex;
  let out = tex;
  for (const g of nhomCua(tex, dang).reverse()) out = out.slice(0, g.a) + (dang === 'tln' ? '' : out.slice(g.a, g.b).replace(TRUE, '')) + out.slice(g.b);
  return out;
}

export type KqKhoa = 'khop' | 'thieu' | 'trung' | 'sai';
/** Mã đề có trong bảng đáp án của đề g (rỗng/một mã ⇒ không phải chọn). */
export function maDeCua(p: Project, g: number): string[] {
  const nh = nhomTrang(p.pages);
  return [...new Set(p.khoa.muc.filter((m) => nh.get(m.page) === g && m.maDe).map((m) => m.maDe))];
}
/** Ghép từng câu với dòng đáp án của nó. Trùng số hoặc chưa chọn mã đề thì không đoán. */
export function ghepKhoa(p: Project): { kq: Map<string, { tt: KqKhoa; muc?: KhoaMuc }>; thua: KhoaMuc[] } {
  const nh = nhomTrang(p.pages), kq = new Map<string, { tt: KqKhoa; muc?: KhoaMuc }>(), dung = new Set<string>();
  const cauDe = p.chep.cau.map((c) => ({ c, g: deCuaCau(p, c) }));
  for (const { c, g } of cauDe) {
    if (c.dang === 'tl') continue;
    const ma = maDeCua(p, g), chon = p.khoa.maDe[g];
    const muc = p.khoa.muc.filter((m) => nh.get(m.page) === g && m.cau === c.soNguon && (ma.length < 2 || !m.maDe || m.maDe === chon));
    const cung = cauDe.filter((x) => x.g === g && x.c.soNguon === c.soNguon);
    let ms = muc.filter((m) => m.phan === c.phan), cs = cung.filter((x) => x.c.phan === c.phan);
    if (!ms.length) { ms = muc.filter((m) => !m.phan || !c.phan); cs = cung; } // đề hoặc bảng không ghi phần: chỉ ghép khi số câu là duy nhất
    if (!ms.length) kq.set(c.id, { tt: 'thieu' });
    else if (ms.length > 1 || cs.length > 1) { ms.forEach((m) => dung.add(m.id)); kq.set(c.id, { tt: 'trung' }); }
    else { dung.add(ms[0].id); kq.set(c.id, { tt: datDapAn(c.tex, c.dang, ms[0].dapAn) === null ? 'sai' : 'khop', muc: ms[0] }); }
  }
  return { kq, thua: p.khoa.muc.filter((m) => !dung.has(m.id) && (!m.maDe || maDeCua(p, nh.get(m.page) ?? 0).length < 2 || m.maDe === p.khoa.maDe[nh.get(m.page) ?? 0])) };
}
/** Gắn mọi đáp án ghép được vào câu. Chạy lại bao nhiêu lần cũng ra một kết quả. */
export function ganKhoa(p: Project): Project {
  const { kq } = ghepKhoa(p);
  return { ...p, khoa: { ...p.khoa, gan: true }, chep: { ...p.chep, cau: p.chep.cau.map((c) => {
    const k = kq.get(c.id);
    // khoá vừa bị sửa hay bỏ: trả câu về như lúc chép (không đáp án, hoặc dấu có sẵn trên đề)
    const goc = c.datKhoa ? { ...c, tex: boDapAn(c.tex, c.dang, c.khoaCu), khoaCu: undefined, datKhoa: undefined } : c;
    if (k?.tt !== 'khop' || !k.muc) return goc;
    const cu = dapAnTrongMa(goc.tex, c.dang), moi = chuanDapAn(k.muc.dapAn)!.v;
    return { ...goc, tex: datDapAn(goc.tex, c.dang, k.muc.dapAn)!, datKhoa: cu !== moi || undefined, khoaCu: cu && cu !== moi ? cu : undefined };
  }) } };
}
