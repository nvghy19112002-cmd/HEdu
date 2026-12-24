// Tài liệu của màn Vẽ hình: bảy trang, mỗi trang một hình riêng. Lưu trên máy (localStorage) và mở/lưu tệp .hinh.
import { BBT0, bbtTex, type Bbt } from './bbt';
import { bdMau, bdTex, type Bd } from './chart';
import { AXES_ID, codeOf, KIND, type Line } from './emit';
import { applyCode, refreshMa } from './edit';
import { splitTop } from './read';
import { newFig, type Fig, type FigId } from './scene';
import { CAY_MAU, cayTex, type Cay } from './tree';

export type Trang = FigId | 'bbt' | 'bd' | 'cay';
export const TRANG: [Trang, string][] = [['phang', 'Hình phẳng'], ['oxy', 'Toạ độ Oxy'], ['kg', 'Hình không gian'], ['oxyz', 'Toạ độ Oxyz'], ['bbt', 'Bảng biến thiên'], ['bd', 'Biểu đồ'], ['cay', 'Cây xác suất']];
export const isFig = (t: Trang): t is FigId => t === 'phang' || t === 'oxy' || t === 'kg' || t === 'oxyz';
/** `ma` = mã người dùng sửa tay ở ba trang bảng (thay cho mã sinh từ bảng) */
export interface Bang<T> { m: T; ma?: string }
export interface Trangs { phang: Fig; oxy: Fig; kg: Fig; oxyz: Fig; bbt: Bang<Bbt>; bd: Bang<Bd>; cay: Bang<Cay> }
export interface Doc { ten: string; trang: Trang; t: Trangs }
export const newPage = <K extends Trang>(k: K): Trangs[K] => (isFig(k) ? newFig(k) : k === 'bbt' ? { m: BBT0 } : k === 'bd' ? { m: bdMau('cot') } : { m: CAY_MAU[0][1]() }) as Trangs[K];
export const newDoc = (): Doc => ({ ten: 'Hình chưa đặt tên', trang: 'phang', t: Object.fromEntries(TRANG.map(([k]) => [k, newPage(k)])) as unknown as Trangs });

/** mã TikZ của một trang, kèm từng dòng thuộc phần nào */
export function pageCode(t: Trangs, k: Trang): { text: string; tags: Line[] } {
  if (isFig(k)) return codeOf(t[k]); const own = t[k].ma, plain = (s: string) => ({ text: s, tags: s.split('\n').map((l) => ({ s: l, ids: [] as string[] })) });
  if (own !== undefined) return plain(own); if (k === 'bbt') return plain(bbtTex(t.bbt.m).text);
  const tags = k === 'bd' ? bdTex(t.bd.m) : cayTex(t.cay.m); return { text: tags.map((l) => l.s).join('\n'), tags };
}

/** góc nhìn suy từ ba vectơ x=…, y=…, z=… mà HEdu ghi ở đầu hình không gian; null = không phải kiểu của HEdu */
function gocNhin(opt: string): Fig['view'] | null {
  const o = new Map(splitTop(opt).map((t) => { const i = t.indexOf('='); return [t.slice(0, i).trim(), t.slice(i + 1).replace(/[{}()\s]|cm/g, '').split(',').map(Number)] as const; })), x = o.get('x'), y = o.get('y'), z = o.get('z');
  if (![x, y, z].every((v) => v?.length === 2 && v.every(Number.isFinite))) return null; const gan = (p: number[], q: number[]) => p.every((v, i) => Math.abs(v - q[i]) < 0.004), D = Math.PI / 180;
  if (gan([...x!, ...y!, ...z!], [-0.5, -0.42, 1, 0, 0, 1])) return { a: 20, b: 18, sgk: true };
  const a = Math.atan2(-x![0], y![0]), b = Math.atan2(-(x![1] * Math.cos(a) + y![1] * Math.sin(a)), z![1]), v = { a: Math.round(a / D), b: Math.round(b / D), sgk: false }, A = v.a * D, B = v.b * D;
  return gan([...x!, ...y!, ...z!], [-Math.sin(A), -Math.cos(A) * Math.sin(B), Math.cos(A), -Math.sin(A) * Math.sin(B), 0, Math.cos(B)]) ? v : null;
}
export const khoiTikz = (t: string): string | undefined => /\\begin\{tikzpicture\}[\s\S]*?\\end\{tikzpicture\}/.exec(t)?.[0];
/** mở một khối tikzpicture có sẵn: chọn trang hợp với nó, lệnh nào không hiểu thì giữ nguyên văn */
export function moMa(ma: string, uu?: Trang): Doc {
  const d = newDoc(); if (/\\tkzTab/.test(ma)) { d.trang = 'bbt'; d.t.bbt = { ...d.t.bbt, ma }; return d; }
  const opt = /\\begin\{tikzpicture\}\s*\[((?:[^[\]]|\[[^\]]*\])*)\]/.exec(ma)?.[1] ?? '', nhin = gocNhin(opt), k: FigId = nhin ? (uu === 'oxyz' ? 'oxyz' : 'kg') : uu === 'oxy' ? 'oxy' : 'phang';
  const f = newFig(k); f.ax.on = false; if (nhin) f.view = nhin; const la = splitTop(opt).filter((t) => /^\s*[xyz]\s*=/.test(t)).map((t) => t.trim()), t = nhin || !la.length ? ma : ma.replace(opt, () => splitTop(opt).filter((x) => !/^\s*[xyz]\s*=/.test(x)).join(','));
  let g = applyCode(f, codeOf(f).tags, t); if (!nhin && la.length) g.hx = [...la, ...(g.hx ? [g.hx] : [])].join(', '); g = refreshMa(g, codeOf(g).text); d.trang = k; (d.t as unknown as Record<string, unknown>)[k] = g; return d;
}
/** bảy trang còn nguyên như lúc mới mở: khỏi cất */
export const trangTrang = (d: Doc): boolean => JSON.stringify(d.t) === JSON.stringify(newDoc().t);

const rec = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** kiểm tra một hình đọc từ tệp: đúng khuôn và sinh được mã; phần thiếu lấy theo hình mới */
function figOf(x: unknown, k: FigId): Fig | null {
  if (!rec(x) || !Array.isArray(x.objs)) return null; const d = newFig(k), ids = new Set<string>(), objs: Fig['objs'] = [];
  for (const o of x.objs) { if (!rec(o) || typeof o.id !== 'string' || typeof o.k !== 'string' || !(o.k === 'pt' || Object.hasOwn(KIND, o.k)) || !Array.isArray(o.r) || !rec(o.v) || ids.has(o.id) || o.id === AXES_ID || !o.r.every((r) => typeof r === 'string' && ids.has(r))) return null; ids.add(o.id); objs.push({ id: o.id, k: o.k, r: o.r as string[], v: o.v, st: rec(o.st) ? o.st : {} }); }
  const nid = Math.max(1, Number(x.nid) || 1, ...objs.map((o) => Number(/\d+$/.exec(o.id)?.[0] ?? 0) + 1));
  const f: Fig = { kind: k, objs, nid, view: { ...d.view, ...(rec(x.view) ? x.view : {}) }, ax: { ...d.ax, ...(rec(x.ax) ? x.ax : {}) }, scale: Number(x.scale) > 0 ? Number(x.scale) : 1, calc: x.calc !== false, hid: x.hid !== false, hx: typeof x.hx === 'string' ? x.hx : undefined };
  try { codeOf(f); return f; } catch { return null; }
}
/** đọc tài liệu từ JSON; ném lỗi tiếng Việt nếu không phải tệp hình của HEdu */
export function readDoc(text: string): Doc {
  let x: unknown; try { x = JSON.parse(text); } catch { throw new Error('Tệp này không phải tệp hình của HEdu.'); }
  if (!rec(x) || x.app !== 'hedu-ve-hinh' || !rec(x.t)) throw new Error('Tệp này không phải tệp hình của HEdu.');
  const d = newDoc(), t = x.t; let bad = 0;
  for (const [k] of TRANG) {
    const v = t[k]; if (v === undefined) continue; if (isFig(k)) { const f = figOf(v, k); if (f) d.t[k] = f; else bad++; continue; }
    if (!rec(v) || !rec(v.m)) { bad++; continue; } const one = { m: { ...(newPage(k).m as object), ...v.m }, ma: typeof v.ma === 'string' ? v.ma : undefined };
    try { pageCode({ ...d.t, [k]: { m: one.m } } as Trangs, k); (d.t as unknown as Record<string, unknown>)[k] = one; } catch { bad++; }
  }
  if (bad === Object.keys(t).length && bad) throw new Error('Tệp hình bị hỏng, không đọc được trang nào.');
  d.ten = typeof x.ten === 'string' && x.ten.trim() ? x.ten.slice(0, 120) : d.ten; if (TRANG.some(([k]) => k === x.trang)) d.trang = x.trang as Trang; return d;
}
export const writeDoc = (d: Doc): string => JSON.stringify({ app: 'hedu-ve-hinh', v: 1, ...d });
/** tên tệp: bỏ dấu, chữ thường, gạch nối */
export const slug = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'hinh';
