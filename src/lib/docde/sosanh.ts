// So hai lượt đọc của cùng một câu (hai model khác nhau). Chỗ nào khác nhau thì người dùng chọn; app không tự quyết.
import { diffTokens, type Tok } from '../dupdiff';
import { cacNhom, sauLenh } from './khoa';

interface Dau { t: string; a: number; b: number }
const DOI: Record<string, string> = { '\\dfrac': '\\frac', '\\tfrac': '\\frac', '\\leq': '\\le', '\\geq': '\\ge', '\\neq': '\\ne', '\\lbrace': '\\{', '\\rbrace': '\\}' };
const BO = /^(?:\\True|\\left|\\right|\\displaystyle|\\[,;:! ]|[{}$~\s])$/;

/** Cắt mã thành từng dấu có vị trí. Bỏ thứ không đổi nghĩa (khoảng trắng, ngoặc nhóm, \left, chú thích) và bỏ đáp án: lượt hai không có bảng khoá. */
export function catDau(tex: string): Dau[] {
  const sa = sauLenh(tex, 'shortans'), g = sa < 0 ? undefined : cacNhom(tex, sa, 1)[0];
  const out: Dau[] = [];
  for (const m of tex.matchAll(/(?<!\\)%[^\n]*|\\[A-Za-z]+|\\[^A-Za-z]|\d+(?:(?:\{,\}|[.,])\d+)?|\p{L}[\p{L}\p{M}]*|\S/gu)) {
    const t = m[0], a = m.index;
    if (t[0] === '%' || BO.test(t) || (g && a >= g.a && a < g.b)) continue;
    out.push({ t: DOI[t] ?? (/^\d/.test(t) ? t.replace(/\{,\}|\./, ',') : t.normalize('NFC')), a, b: a + t.length });
  }
  return out;
}

export interface Khac { /** đoạn của bản một, bản hai */ mot: string; hai: string; a: number; b: number; truoc: string; khoa: string }
export function soSanh(mot: string, hai: string): Khac[] {
  const A = catDau(mot), B = catDau(hai);
  const tok = (d: Dau[]): Tok[] => d.map((x) => ({ t: x.t, math: false, run: -1 }));
  const r = diffTokens(tok(A), tok(B));
  const out: Khac[] = [];
  for (let i = 0, j = 0; i < A.length || j < B.length;) {
    if (!r.a[i]?.changed && !r.b[j]?.changed) { i++; j++; continue; }
    const i0 = i, j0 = j;
    while (r.a[i]?.changed) i++;
    while (r.b[j]?.changed) j++;
    const cuoi = A[i0 - 1]?.b ?? 0;
    const x = { mot: i > i0 ? mot.slice(A[i0].a, A[i - 1].b) : '', hai: j > j0 ? hai.slice(B[j0].a, B[j - 1].b) : '', a: i > i0 ? A[i0].a : cuoi, b: i > i0 ? A[i - 1].b : cuoi };
    out.push({ ...x, truoc: mot.slice(Math.max(0, x.a - 24), x.a).replace(/^[\s\S]*?\{ex\}/, '').replace(/\s+/g, ' '), khoa: `${x.mot}→${x.hai}` });
  }
  return out;
}
const canBang = (s: string) => { let d = 0; for (const m of s.matchAll(/\\.|[{}]/gs)) if (m[0] === '{') d++; else if (m[0] === '}') d--; return d; };
/** Thay đoạn của bản một bằng đoạn của bản hai. Làm lệch ngoặc { } ⇒ null (để sửa tay). */
export function layBanHai(mot: string, k: Khac): string | null {
  const moi = `${mot.slice(0, k.a)}${k.mot || !k.hai ? '' : ' '}${k.hai}${mot.slice(k.b)}`;
  return canBang(moi) === canBang(mot) ? moi : null;
}
