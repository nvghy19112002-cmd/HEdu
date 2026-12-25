// Mục lục của Kho hình: từ danh sách mục phẳng (Rust) thành cây để chọn bằng nút đổ xuống. Hàm thuần, không gọi máy.
// Kho nạp từ MathHub có ba cấp Lớp, Chương, Bài; kho tự lập có mấy cấp thì hiện bấy nhiêu.
import { fold } from './banksearch';
import type { KhoKetQua, KhoMuc, KhoNut } from './khohinh';

export interface Muc {
  id: string;
  name: string;
  /** "Chương 1" và phần tên còn lại; mục không đánh số thì `no` rỗng */
  no: string;
  ten: string;
  /** số hình trong cả nhánh, và số hình nằm thẳng ở mục này */
  dem: number;
  rieng: number;
  /** 0 = ngoài cùng */
  cap: number;
  cha: Muc | null;
  con: Muc[];
}
export interface KhoToc {
  goc: Muc[];
  by: ReadonlyMap<string, Muc>;
  /** mọi mục theo thứ tự mục lục */
  ds: Muc[];
  /** tên các cấp, vd ["Lớp", "Chương", "Bài"] */
  cap: string[];
  /** mục gốc duy nhất (tên thư viện) không hiện ra; mục ngoài cùng thêm mới nằm trong nó */
  rootId: string | null;
  /** mục còn mục con mà vẫn giữ hình: các hình đó chưa xếp vào mục cuối */
  chuaXep: { id: string; n: number }[];
}

const SO = /^((?:Lớp|Phân môn|Phần|Chương|Chuyên đề|Bài|Dạng)\s+[\dIVX]+)\s*[.:]\s*(.+)$/, CAP = /^(Lớp|Phân môn|Phần|Chương|Chuyên đề|Bài|Dạng)\s/;

export function docCay(ns: readonly KhoNut[]): KhoToc {
  const co = new Set(ns.map((n) => n.id)), kids = new Map<string | null, KhoNut[]>();
  for (const n of ns) { const k = n.parent_id && co.has(n.parent_id) ? n.parent_id : null, a = kids.get(k); if (a) a.push(n); else kids.set(k, [n]); }
  const by = new Map<string, Muc>(), ds: Muc[] = [], chuaXep: KhoToc['chuaXep'] = [];
  const rieng = (n: KhoNut) => n.dem - (kids.get(n.id) ?? []).reduce((s, c) => s + c.dem, 0);
  const them = (n: KhoNut, cap: number, cha: Muc | null): Muc => {
    const so = SO.exec(n.name), m: Muc = { id: n.id, name: n.name, no: so?.[1] ?? '', ten: so?.[2] ?? n.name, dem: n.dem, rieng: rieng(n), cap, cha, con: [] };
    by.set(m.id, m); ds.push(m);
    m.con = (kids.get(n.id) ?? []).map((c) => them(c, cap + 1, m));
    if (m.con.length && m.rieng > 0) chuaXep.push({ id: m.id, n: m.rieng });
    return m;
  };
  let tops = kids.get(null) ?? [], rootId: string | null = null;
  if (tops.length === 1 && kids.has(tops[0].id)) {
    rootId = tops[0].id;
    if (rieng(tops[0]) > 0) chuaXep.push({ id: rootId, n: rieng(tops[0]) });
    tops = kids.get(rootId)!;
  }
  const goc = tops.map((n) => them(n, 0, null)), cap: string[] = [];
  for (const m of ds) cap[m.cap] ??= CAP.exec(m.name)?.[1] ?? 'Mục';
  return { goc, by, ds, cap, rootId, chuaXep };
}

/** Đường từ ngoài cùng tới mục, gồm cả nó. */
export const duong = (m: Muc | null): Muc[] => (m ? [...duong(m.cha), m] : []);
/** Tên đủ để phân biệt các "Bài 1" với nhau: "Lớp 12 › Chương 1 › Bài 2. Cực trị". */
export const tenDu = (m: Muc): string => duong(m).map((x) => (x === m ? x.name : x.no || x.name)).join(' › ');

/** Mục trước hoặc mục kế cùng cấp, trong cùng mục ngoài cùng (Lớp), bỏ qua mục trống. */
export function mucKe(t: KhoToc, m: Muc | null, d: 1 | -1): Muc | null {
  if (!m) return null;
  const goc = duong(m)[0], row = t.ds.filter((x) => x.cap === m.cap && (m.cap === 0 || duong(x)[0] === goc) && (x === m || x.dem > 0));
  return row[row.indexOf(m) + d] ?? null;
}

/** Mục có tên khớp chữ tìm (không cần dấu, mọi từ phải có), mục nhiều hình đứng trước. */
export function timMuc(t: KhoToc, q: string): Muc[] {
  const w = fold(q).split(/\s+/).filter(Boolean);
  return w.length ? t.ds.filter((m) => { const s = fold(m.name); return w.every((x) => s.includes(x)); }).sort((a, b) => b.dem - a.dem) : [];
}

const LO = 200; // Rust trả nhiều nhất 200 hình một lần
/** Các hình chưa xếp vào mục cuối. Rust chỉ lọc được theo cả nhánh nên phải lọc lại ở đây; kết quả xếp theo mã mục nên đọc qua mã đó là dừng. */
export async function layChuaXep(t: KhoToc, tim: (node: string, offset: number, limit: number) => Promise<KhoKetQua>, conCan: () => boolean = () => true): Promise<KhoMuc[]> {
  const out: KhoMuc[] = [];
  for (const { id } of t.chuaXep) {
    for (let o = 0; conCan(); o += LO) {
      const { muc } = await tim(id, o, LO);
      for (const m of muc) if (m.node_id === id) out.push(m);
      if (muc.length < LO || muc[muc.length - 1].node_id > id) break;
    }
  }
  return out;
}
