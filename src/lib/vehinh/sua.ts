// Lệnh sửa trên nhóm đối tượng: chép và dán (kể cả sang trang khác), thứ tự trên dưới, ẩn và hiện.
import { codeOf } from './emit';
import { fnOf } from './expr';
import { clone, is3d, safeName, sapXep, type Fig, type Geo, type Obj, type Vals } from './scene';

/** phần đã chép: đứng riêng được, không còn dính tới hình gốc */
export interface Kep { d3: boolean; objs: Obj[]; ids: string[] }
const CO_DIEM = ['mp', 'dt'], rd = (x: number) => Math.round(x * 1000) / 1000;
/** các đối tượng mà `o` dựa vào trực tiếp */
const dua = (o: Obj): string[] => [...o.r, ...CO_DIEM.flatMap((k) => (Array.isArray(o.v[k]) ? (o.v[k] as string[]) : [])), ...(o.v.qua ? [o.v.qua as string] : [])];
const doiId = (o: Obj, m: (i: string) => string): Obj => { const v: Vals = { ...o.v }; for (const k of CO_DIEM) if (Array.isArray(v[k])) v[k] = (v[k] as string[]).map(m); if (v.qua) v.qua = m(v.qua as string); return { ...o, r: o.r.map(m), v }; };

/** chép các đối tượng cùng những điểm chúng cần; điểm dựng từ hình không được chép theo thì thành điểm tự do ở đúng chỗ đó */
export function chepRa(f: Fig, g: Geo, ids: readonly string[]): Kep {
  const S = new Set(ids.filter((i) => g.o.has(i))), them = (i: string) => { if (S.has(i)) return; S.add(i); const o = g.o.get(i); if (o && o.k !== 'pt') dua(o).forEach(them); };
  for (const i of [...S]) { const o = g.o.get(i)!; if (o.k !== 'pt') dua(o).forEach(them); }
  const objs = f.objs.filter((o) => S.has(o.id)).map((o): Obj => {
    const c = structuredClone(o); if (o.k !== 'pt' || o.v.d === 'td' || (o.v.d !== 'ma' && o.r.length > 0 && o.r.every((i) => S.has(i)))) return c;
    const p = g.P(o.id), v: Vals = { d: 'td', x: rd(p[0]), y: rd(p[1]), z: rd(p[2]) }; for (const k of ['n', 'ch', 'te', 'g', 'lb', 'xa', 'giau']) if (o.v[k] !== undefined) v[k] = o.v[k]; return { ...c, r: [], v };
  });
  return { d3: is3d(f), objs, ids: ids.filter((i) => S.has(i)) };
}
/** dán vào hình, lệch `d` cm; tên trùng thì thêm dấu phẩy */
export function danVao(f0: Fig, k: Kep, d: number): { f: Fig; ids: string[] } | string {
  if (k.d3 !== is3d(f0)) return 'Hình phẳng và hình không gian không dán chéo được.';
  const f = clone(f0), m = new Map<string, string>(), used = new Set(f.objs.filter((o) => o.k === 'pt').map((o) => String(o.v.n)));
  for (const o of k.objs) {
    const c = doiId(structuredClone(o), (i) => m.get(i) ?? i), id = `${o.k === 'pt' ? 'p' : 'o'}${f.nid++}`; m.set(o.id, id); c.id = id;
    if (o.k === 'pt') { let n = String(o.v.n); while (used.has(n)) n += "'"; used.add(n); c.v.n = n; }
    if (o.k === 'pt' ? o.v.d === 'td' : c.v.x !== undefined) { c.v.x = rd(Number(c.v.x) + d); c.v.y = rd(Number(c.v.y) - d); } else if (o.k === 'cong' && !o.r.length) { c.v.x = d; c.v.y = -d; }
    f.objs.push(c);
  }
  try { codeOf(f); } catch { return 'Hình vừa chép không dùng được ở trang này.'; }
  return { f, ids: k.ids.map((i) => m.get(i)!).filter(Boolean) };
}
/** mã TikZ của riêng phần đã chép, để dán thẳng vào tệp LaTeX */
export const maKep = (f: Fig, k: Kep): string => codeOf({ ...f, objs: k.objs, ax: { ...f.ax, on: false } }).text;

/** đưa lên trên cùng (vẽ sau) hoặc xuống dưới cùng (vẽ trước) */
export function thuTu(f: Fig, ids: readonly string[], len: boolean): Fig {
  const s = new Set(ids), a = f.objs.filter((o) => o.k !== 'pt' && s.has(o.id)), b = f.objs.filter((o) => o.k === 'pt' || !s.has(o.id)); return a.length ? { ...f, objs: sapXep(len ? [...b, ...a] : [...a, ...b]) } : f;
}
/** ẩn hoặc hiện lại; đối tượng ẩn vẫn còn trong hình nhưng không vẽ và không ghi vào mã. Điểm chỉ phục vụ những hình bị ẩn thì ẩn theo; hiện hình thì điểm của nó hiện theo */
export function anHien(f: Fig, ids: readonly string[], giau: boolean): Fig {
  const s = new Set(ids), by = new Map(f.objs.map((o) => [o.id, o]));
  if (giau) { for (const p of [...f.objs].reverse()) if (p.k === 'pt' && !s.has(p.id)) { const u = f.objs.filter((o) => dua(o).includes(p.id)); if (u.some((o) => s.has(o.id)) && u.every((o) => s.has(o.id) || o.v.giau)) s.add(p.id); } }
  else for (const i of ids) { const o = by.get(i); if (o && o.k !== 'pt') dua(o).filter((r) => by.get(r)?.k === 'pt').forEach((r) => s.add(r)); }
  return { ...f, objs: f.objs.map((o) => (s.has(o.id) && !!o.v.giau !== giau ? { ...o, v: { ...o.v, giau: giau ? 1 : undefined } } : o)) };
}
/** sửa một ô ngay trên hình; chuỗi = lời nhắc, giữ nguyên hình */
export function suaO(f: Fig, id: string, k: string, t: string): Fig | string {
  const o = f.objs.find((x) => x.id === id); if (!o) return f; let v: Vals = { [k]: t.trim() || undefined };
  if (o.k === 'pt' && k === 'n') { const n = safeName(t); if (!n) return 'Tên điểm phải có ít nhất một chữ cái hoặc chữ số.'; if (f.objs.some((x) => x.k === 'pt' && x.id !== id && x.v.n === n)) return `Đã có điểm tên ${n}.`; v = { n, ...(o.v.te === 0 ? { te: undefined } : {}) }; }
  else if (k === 'lb' && t.trim()) v.do = undefined; else if (o.k === 'ham') v = { f: t.replace(/^\s*(y|f\(x\))\s*=/, '').trim() }; else if (o.k === 'chu' && !t.trim()) return 'Chữ trống thì hãy xoá luôn đối tượng này.';
  const n = { ...f, objs: f.objs.map((x) => (x.id === id ? { ...x, v: { ...x.v, ...v } } : x)) }; if (Object.entries(v).every(([a, b]) => (o.v[a] ?? undefined) === b)) return f;
  try { if (o.k === 'ham' && !/^x\s*=/.test(String(v.f))) fnOf(String(v.f)); codeOf(n); return n; } catch (e) { return e instanceof Error ? e.message : 'Nội dung vừa gõ chưa đúng.'; }
}
