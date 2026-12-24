// "Hình của tôi": mỗi hình tự giữ trên máy một ô nhớ riêng; ô chính `hedu.vehinh` ghi mã của hình đang mở.
import { newDoc, readDoc, trangTrang, writeDoc, type Doc } from './doc';

type Nho = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
const KEY = 'hedu.vehinh', H = `${KEY}.h.`;
const maMoi = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
/** cất một hình; hình trắng thì bỏ ô của nó */
export function catHinh(s: Nho, id: string, d: Doc, t = Date.now()): void { if (trangTrang(d)) s.removeItem(H + id); else s.setItem(H + id, `${t}\n${writeDoc(d)}`); s.setItem(KEY, id); }
function doc1(s: Nho, id: string): { t: number; doc: Doc } | null { const x = s.getItem(H + id), i = x?.indexOf('\n') ?? -1; if (!x || i < 0) return null; try { return { t: Number(x.slice(0, i)) || 0, doc: readDoc(x.slice(i + 1)) }; } catch { return null; } }
/** hình mở lần trước; bản cũ của HEdu chỉ giữ một hình, ngay trong ô chính */
export function moHinh(s: Nho): { id: string; doc: Doc } {
  const x = s.getItem(KEY); if (x?.[0] === '{') { let doc: Doc | null = null; try { doc = readDoc(x); } catch { /* bản tự giữ hỏng */ } const id = maMoi(); if (doc) { catHinh(s, id, doc); return { id, doc }; } }
  const cu = x ? doc1(s, x) : null; return cu ? { id: x!, doc: cu.doc } : { id: maMoi(), doc: newDoc() };
}
/** mọi hình đang giữ, mới sửa đứng trước */
export function dsHinh(s: Nho): { id: string; t: number; doc: Doc }[] { const l: { id: string; t: number; doc: Doc }[] = []; for (let i = 0; i < s.length; i++) { const k = s.key(i); if (!k?.startsWith(H)) continue; const id = k.slice(H.length), o = doc1(s, id); if (o) l.push({ id, ...o }); } return l.sort((a, b) => b.t - a.t); }
export const xoaHinh = (s: Nho, id: string): void => s.removeItem(H + id);
export const hinhMoi = (): { id: string; doc: Doc } => ({ id: maMoi(), doc: newDoc() });
