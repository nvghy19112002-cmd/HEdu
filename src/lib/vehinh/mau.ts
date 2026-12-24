// Hình mẫu (phẳng) và khối mẫu (không gian): dựng bằng đúng các phép dựng của công cụ nên kéo đỉnh thì hình vẫn giữ dạng.
import { prism, pyramid, section } from './tools';
import type { Builder, Vals } from './scene';

export interface Mau { id: string; n: string; g?: string; make(b: Builder, x: number, y: number): void }
const q = (x: number) => Math.round(x * 1000) / 1000;
/** điểm quay quanh `o` một góc cố định */
const rot = (b: Builder, p: string, o: string, a: number, n: string) => b.pt('quay', [p, o], { a, lock: 1 }, n);
const perp = (b: Builder, r: string[], k: number, n: string) => b.pt('vuong', r, { k }, n);
const four = (b: Builder, a: string, c: string, d: string, n: string) => b.pt('tinhtien', [a, c, d], {}, n);
type P = (n: string, x: number, y: number) => string;
const M = (id: string, n: string, f: (b: Builder, p: P) => void): Mau => ({ id, n, make: (b, x, y) => f(b, (nm, u, v) => b.free(q(x + u), q(y + v), 0, nm)) });
const poly = (b: Builder, ...r: string[]) => b.add('poly', r);

export const MAU_PHANG: Mau[] = [
  M('tamgiac', 'Tam giác', (b, p) => { poly(b, p('A', -0.7, 1.6), p('B', -2, -1.2), p('C', 2.2, -1.2)); }),
  M('tgvuong', 'Tam giác vuông', (b, p) => { const A = p('A', -1.8, -1.2), B = p('B', -1.8, 1.4), C = b.pt('vuong', [A, A, B], { k: -1.4 }, 'C'); poly(b, A, B, C); b.add('gv', [B, A, C]); }),
  M('tgvuongcan', 'Tam giác vuông cân', (b, p) => { const A = p('A', -1.4, -1.3), B = p('B', -1.4, 1.5), C = rot(b, B, A, -90, 'C'); poly(b, A, B, C); b.add('gv', [B, A, C]); b.add('bang', [A, B]); b.add('bang', [A, C]); }),
  M('tghuyen', 'Vuông, cạnh huyền nằm ngang', (b, p) => { const B = p('B', -2.4, -0.9), C = p('C', 2.4, -0.9), A = b.pt('truc', [B, C], { a: 115, k: 1, f: 'a' }, 'A'); poly(b, A, B, C); b.add('gv', [B, A, C]); }),
  M('tgcanhuyen', 'Vuông cân, cạnh huyền nằm ngang', (b, p) => { const B = p('B', -2.2, -0.9), C = p('C', 2.2, -0.9), A = b.pt('truc', [B, C], { a: 90, k: 1, lock: 1 }, 'A'); poly(b, A, B, C); b.add('gv', [B, A, C]); b.add('bang', [A, B]); b.add('bang', [A, C]); }),
  M('tgduongcao', 'Tam giác có đường cao', (b, p) => { const A = p('A', -0.7, 1.6), B = p('B', -2, -1.2), C = p('C', 2.2, -1.2), H = b.pt('chan', [A, B, C], {}, 'H'); poly(b, A, B, C); b.add('seg', [A, H]); b.add('gv', [A, H, C]); }),
  M('tgcan', 'Tam giác cân', (b, p) => { const B = p('B', -1.5, -1.3), C = p('C', 1.5, -1.3), A = b.pt('truc', [B, C], { a: 90, k: 1.9, f: 'k' }, 'A'); poly(b, A, B, C); b.add('bang', [A, B]); b.add('bang', [A, C]); }),
  M('tgdeu', 'Tam giác đều', (b, p) => { const B = p('B', -1.7, -1.1), C = p('C', 1.7, -1.1), A = rot(b, C, B, 60, 'A'); poly(b, A, B, C); }),
  M('hinhvuong', 'Hình vuông', (b, p) => { const A = p('A', -1.4, 1.4), B = p('B', -1.4, -1.4), C = rot(b, A, B, -90, 'C'), D = rot(b, B, A, 90, 'D'); poly(b, A, B, C, D); }),
  M('chunhat', 'Hình chữ nhật', (b, p) => { const A = p('A', -2, 1.2), B = p('B', -2, -1.2), C = perp(b, [B, A, B], 1.65, 'C'), D = four(b, A, B, C, 'D'); poly(b, A, B, C, D); }),
  M('binhhanh', 'Hình bình hành', (b, p) => { const A = p('A', -1.3, 1.2), B = p('B', -2.2, -1.2), C = p('C', 1.4, -1.2), D = four(b, A, B, C, 'D'); poly(b, A, B, C, D); }),
  M('thoi', 'Hình thoi', (b, p) => { const A = p('A', -2.2, 0), C = p('C', 2.2, 0), B = b.pt('truc', [A, C], { a: -90, k: 0.6, f: 'k' }, 'B'), D = b.pt('dxtruc', [B, A, C], {}, 'D'); poly(b, A, B, C, D); }),
  M('thang', 'Hình thang', (b, p) => { const A = p('A', -1.1, 1.2), C = p('C', 2.3, -1.2), D = p('D', -2.2, -1.2), B = b.pt('ss', [A, D, C], { k: 0.5 }, 'B'); poly(b, A, B, C, D); }),
  M('thangvuong', 'Hình thang vuông', (b, p) => { const A = p('A', -1.8, 1.2), D = p('D', -1.8, -1.2), B = perp(b, [A, A, D], 0.85, 'B'), C = perp(b, [D, A, D], 1.6, 'C'); poly(b, A, B, C, D); b.add('gv', [D, A, B]); b.add('gv', [A, D, C]); }),
  M('ngugiac', 'Ngũ giác đều', (b, p) => { const O = p('O', 0, 0), A = p('A', 0, 1.8), l = [A]; for (let i = 1; i < 5; i++) l.push(rot(b, l[i - 1], O, 72, 'ABCDE'[i])); poly(b, ...l); }),
  M('lucgiac', 'Lục giác đều', (b, p) => { const O = p('O', 0, 0), A = p('A', -1.8, 0), l = [A]; for (let i = 1; i < 6; i++) l.push(rot(b, l[i - 1], O, 60, 'ABCDEF'[i])); poly(b, ...l); }),
  M('ngoaitiep', 'Đường tròn ngoại tiếp', (b, p) => { const A = p('A', -0.6, 1.9), B = p('B', -1.8, -0.9), C = p('C', 1.8, -0.9), O = b.pt('ngoaitiep', [A, B, C], {}, 'O'); poly(b, A, B, C); b.add('circ', [O, A]); }),
  M('noitiep', 'Đường tròn nội tiếp', (b, p) => { const A = p('A', -0.6, 2), B = p('B', -2, -1.2), C = p('C', 2.2, -1.2), I = b.pt('noitiep', [A, B, C], {}, 'I'), H = b.pt('chan', [I, B, C], {}, undefined, true); poly(b, A, B, C); b.add('circ', [I, H]); }),
  M('duongtron', 'Đường tròn', (b, p) => { b.add('circ', [p('O', 0, 0)], { r: 1.8 }); }),
  M('nuaduongtron', 'Nửa đường tròn', (b, p) => { const A = p('A', -2, -0.8), B = p('B', 2, -0.8), O = b.pt('chia', [A, B], { k: 0.5, lock: 1 }, 'O'); b.add('cung', [O, B, A], { kin: 1 }); }),
  M('quat', 'Hình quạt', (b, p) => { const O = p('O', -1, -0.8), A = p('A', 1.2, -0.8), B = b.pt('quay', [A, O], { a: 70 }, 'B'); b.add('quat', [O, A, B], {}, { f: 'blue' }); }),
  M('elip', 'Elip', (b, p) => { b.add('elip', [p('O', 0, 0)], { a: 2.4, b: 1.4 }); }),
  M('hypebol', 'Hypebol', (b, p) => { b.add('hyp', [p('O', 0, 0)], { a: 0.9, b: 0.7, t: 1.6, tc: 1 }); }),
  M('parabol', 'Parabol', (b, p) => { b.add('parab', [p('O', 0, -1.4)], { k: 0.9, w: 1.8 }); }),
  M('vanhkhan', 'Vành khăn', (b, p) => { b.add('vanh', [p('O', 0, 0)], { r1: 1.9, r2: 1.1 }, { f: 'blue' }); }),
  { id: 'dtlg', n: 'Đường tròn lượng giác', make: (b, x, y) => { b.add('dtlg', [], { x, y, r: 2, g: '60', sin: 1, cos: 1, al: 1 }); } },
];

// ---- khối ----
type K3 = (n: string, x: number, y: number, z?: number) => string;
const K = (g: string, id: string, n: string, f: (b: Builder, p: K3) => void): Mau => ({ g, id, n, make: (b, x, y) => f(b, (nm, u, v, w = 0) => b.free(q(x + u), q(y + v), q(w), nm)) });
const up = (b: Builder, p: string, z: number, n: string, v: Vals = {}, hide = false) => b.pt('dich', [p], { z, ...v }, n, hide);
const mid = (b: Builder, a: string, c: string, n: string, hide = false) => b.pt('chia', [a, c], { k: 0.5, lock: 1 }, n, hide);
const seg = (b: Builder, a: string, c: string, v: Vals = {}, st = {}) => b.add('seg', [a, c], v, st);
/** đáy đều n cạnh quanh tâm ẩn */
function regular(b: Builder, p: K3, n: number, r: number, a0: number, names: string, center?: string): [string, string[]] {
  const O = center ? p(center, 0, 0) : b.free(0, 0, 0, undefined, true), A = p(names[0], r * Math.cos(a0 * Math.PI / 180), r * Math.sin(a0 * Math.PI / 180)), l = [A];
  for (let i = 1; i < n; i++) l.push(rot(b, l[i - 1], O, 360 / n, names[i]));
  return [O, l];
}
/** hộp ABCD.A'B'C'D' (A sau-trái, B trước-trái, C trước-phải, D sau-phải); đỉnh trên đi theo A' */
const box = (b: Builder, p: K3, a: number, c: number, h: number, sx = 0, sy = 0) => {
  const A = p('A', -a / 2, -c / 2), B = p('B', a / 2, -c / 2), D = p('D', -a / 2, c / 2), C = four(b, B, A, D, 'C'), T = up(b, A, h, "A'", { x: sx, y: sy });
  return prism(b, [A, B, C, D], [T, four(b, B, A, T, "B'"), four(b, C, A, T, "C'"), four(b, D, A, T, "D'")]);
};
const CHOP = 'Hình chóp', LTR = 'Lăng trụ, hộp', TRON = 'Tròn xoay', TG = 'Tương giao';
/** mặt phẳng (n) nằm ngang, che các nét phía dưới; trả ba góc của nó */
const plane = (b: Builder, p: K3, n = 'P', s = 2.4): [string, string, string] => {
  const h = (x: number, y: number) => { const i = p('Z', x, y), o = b.get(i)!; o.v = { ...o.v, ch: 0, te: 0 }; return i; }, r: [string, string, string] = [h(s, -s), h(s, s), h(-s, s)];
  b.add('poly', [...r, b.pt('tinhtien', [r[0], r[1], r[2]], {}, undefined, true)], { che: 1, ten: n }, { f: 'blue', fo: 0.4 }); return r;
};

export const MAU_KHOI: Mau[] = [
  K(CHOP, 'tudien', 'Tứ diện', (b, p) => { const B = p('B', 1.2, -2.2), C = p('C', 2, 1), D = p('D', -1.2, 2), A = p('A', 0, -0.4, 3.4); pyramid(b, [B, C, D], A); }),
  K(CHOP, 'sabc', 'S.ABC, SA vuông góc đáy', (b, p) => { const A = p('A', -1, -2), B = p('B', 1.8, 0), C = p('C', -1, 2.4), S = up(b, A, 3.4, 'S'); pyramid(b, [A, B, C], S); b.add('gv', [S, A, B]); b.add('gv', [S, A, C]); }),
  K(CHOP, 'choptgdeu', 'Chóp tam giác đều', (b, p) => { const [O, l] = regular(b, p, 3, 2.2, -115, 'ABC', 'O'), S = up(b, O, 3.4, 'S'); pyramid(b, l, S); const M = mid(b, l[1], l[2], 'M'); seg(b, S, O); seg(b, l[0], M); b.add('gv', [S, O, M]); }),
  K(CHOP, 'choptgdeu4', 'Chóp tứ giác đều', (b, p) => { const A = p('A', -1.6, -1.6), B = p('B', 1.6, -1.6), C = rot(b, A, B, -90, 'C'), D = rot(b, B, A, 90, 'D'), O = b.pt('gtl', [A, C, B, D], {}, 'O'), S = up(b, O, 3.4, 'S'); pyramid(b, [A, B, C, D], S); seg(b, A, C); seg(b, B, D); seg(b, S, O); b.add('gv', [S, O, C]); }),
  K(CHOP, 'sabcd', 'S.ABCD, SA vuông góc đáy', (b, p) => { const A = p('A', -1.4, -1.8), B = p('B', 1.6, -1.8), D = b.pt('vuong', [A, A, B], { k: 1.2 }, 'D'), C = four(b, B, A, D, 'C'), S = up(b, A, 3.2, 'S'); pyramid(b, [A, B, C, D], S); b.add('gv', [S, A, B]); b.add('gv', [S, A, D]); }),
  K(CHOP, 'chopbh', 'Chóp đáy hình bình hành', (b, p) => { const A = p('A', -1.2, -1.4), B = p('B', 1.4, -2), D = p('D', -1.4, 2), C = four(b, B, A, D, 'C'), S = p('S', 0, 0, 3.4); pyramid(b, [A, B, C, D], S); }),
  K(CHOP, 'chopthang', 'Chóp đáy hình thang', (b, p) => { const A = p('A', -1.3, -2), D = p('D', -1.3, 2.4), B = p('B', 1.5, -1.8), C = b.pt('ss', [B, A, D], { k: 0.5 }, 'C'), S = up(b, A, 3.3, 'S'); pyramid(b, [A, B, C, D], S); }),
  K(CHOP, 'choptg', 'Chóp tam giác', (b, p) => { const A = p('A', -1, -2.2), B = p('B', 1.8, -0.2), C = p('C', -1, 2.2), S = p('S', -0.2, -0.2, 3.4); pyramid(b, [A, B, C], S); }),
  K(CHOP, 'batdien', 'Bát diện đều', (b, p) => { const [O, l] = regular(b, (n, x, y, z = 0) => p(n, x, y, z + 2.2), 4, 2.2, -65, 'ABCD', 'O'), E = b.pt('cao', [O, O, l[0]], { k: 1 }, 'E'), F = b.pt('cao', [O, O, l[0]], { k: -1 }, 'F'); b.add('khoi', [...l, E, F], { F: [0, 1, 2, 3].flatMap((i) => [[i, (i + 1) % 4, 4], [i, (i + 1) % 4, 5]]) }); }),
  K(CHOP, 'chopcut', 'Chóp cụt đều', (b, p) => { const A = p('A', -1.7, -1.7), B = p('B', 1.7, -1.7), C = rot(b, A, B, -90, 'C'), D = rot(b, B, A, 90, 'D'), O = b.pt('gtl', [A, C, B, D], {}, undefined, true), S = up(b, O, 5, 'S', {}, true); const l = [A, B, C, D]; prism(b, l, l.map((x, i) => b.pt('chia', [x, S], { k: 0.5, lock: 1 }, `${'ABCD'[i]}'`))); }),

  K(LTR, 'lapphuong', 'Hình lập phương', (b, p) => { const A = p('A', -1.4, -1.4), B = p('B', 1.4, -1.4), C = rot(b, A, B, -90, 'C'), D = rot(b, B, A, 90, 'D'), l = [A, B, C, D]; prism(b, l, l.map((x, i) => b.pt('cao', [x, A, B], { k: 1 }, `${'ABCD'[i]}'`))); }),
  K(LTR, 'hopcn', 'Hình hộp chữ nhật', (b, p) => { box(b, p, 2.4, 4, 2.2); }),
  K(LTR, 'hopho', 'Hộp không nắp', (b, p) => { const o = b.get(box(b, p, 2.4, 3.6, 1.8))!; o.v.F = (o.v.F as number[][]).filter((_, i) => i !== 1); o.st = { f: 'orange', fo: 0.35 }; }),
  K(LTR, 'hop', 'Hình hộp', (b, p) => { box(b, p, 2.2, 3.4, 2.4, -0.4, 0.9); }),
  K(LTR, 'lttgdeu', 'Lăng trụ tam giác đều', (b, p) => { const [, l] = regular(b, p, 3, 1.9, -100, 'ABC'); prism(b, l, l.map((x, i) => up(b, x, 3.2, `${'ABC'[i]}'`))); }),
  K(LTR, 'lttgxien', 'Lăng trụ tam giác xiên', (b, p) => { const A = p('A', -1, -1.9), B = p('B', 1.6, -0.4), C = p('C', -1, 1.7), A1 = up(b, A, 3, "A'", { x: 0, y: 1 }); prism(b, [A, B, C], [A1, four(b, B, A, A1, "B'"), four(b, C, A, A1, "C'")]); }),
  K(LTR, 'ltlucgiac', 'Lăng trụ lục giác đều', (b, p) => { const [, l] = regular(b, p, 6, 1.8, -75, 'ABCDEF'); prism(b, l, l.map((x, i) => up(b, x, 3, `${'ABCDEF'[i]}'`))); }),

  K(TRON, 'non', 'Hình nón', (b, p) => { const O = p('O', 0, 0), S = up(b, O, 3.6, 'S'), A = p('A', 0, 1.7); b.add('tron', [O, S, A], { r2: 0 }); seg(b, S, O); seg(b, O, A); b.add('gv', [S, O, A]); }),
  K(TRON, 'tru', 'Hình trụ', (b, p) => { const O = p('O', 0, 0), T = up(b, O, 3, "O'"); b.add('tron', [O, T], { r1: 1.6, r2: 1.6 }); seg(b, O, T); }),
  K(TRON, 'noncut', 'Hình nón cụt', (b, p) => { const O = p('O', 0, 0), T = up(b, O, 2.4, "O'"); b.add('tron', [O, T], { r1: 2, r2: 1.1 }); seg(b, O, T); }),
  K(TRON, 'cau', 'Mặt cầu', (b, p) => { const O = p('O', 0, 0, 2), A = b.pt('dich', [O], { x: 0, y: 2, z: 0 }, 'A'); b.add('cau', [O, A]); seg(b, O, A); }),
  K(TRON, 'trucut', 'Trụ cụt', (b, p) => { cong3(b, p, 'trucut', 1.6, 3); }),
  K(TRON, 'nem', 'Cái nêm', (b, p) => { cong3(b, p, 'nem', 1.9, 2.4); }),
  K(TRON, 'phantru', 'Phần trụ còn lại', (b, p) => { cong3(b, p, 'phantru', 1.7, 3); }),
  K(TRON, 'chomcau', 'Chỏm cầu', (b, p) => { cap(b, p, 0.9); }),
  K(TRON, 'nuacau', 'Nửa mặt cầu', (b, p) => { cap(b, p, 2); }),
  K(TRON, 'caungtnon', 'Mặt cầu ngoại tiếp nón', (b, p) => { const O = p('O', 0, 0, 2.2), S = b.pt('dich', [O], { z: 2.2 }, 'S'), H = b.pt('dich', [O], { z: -0.9 }, 'H'), r = Math.sqrt(2.2 * 2.2 - 0.81); b.add('cau', [O, S], { mo: 1 }); b.add('tron', [H, S], { r1: q(r), r2: 0 }); seg(b, S, H); }),

  K(TG, 'dtcatmp', 'Đường thẳng cắt mặt phẳng', (b, p) => { plane(b, p); const M = p('M', 0.4, 0), A = p('A', 0, -0.8, 2.4), B = b.pt('vitu', [A, M], { k: -0.75 }, 'B', true); seg(b, A, B, { e0: 0.3 }); }),
  K(TG, 'dtvgmp', 'Đường thẳng vuông góc mặt phẳng', (b, p) => { const r = plane(b, p), H = p('H', 0, 0), A = up(b, H, 2.6, 'A'), B = up(b, H, -1.6, 'B', {}, true); seg(b, A, B, { e0: 0.2 }); b.add('gv', [A, H, mid(b, r[1], r[2], 'Z', true)]); }),
  K(TG, 'dtssmp', 'Đường thẳng song song mặt phẳng', (b, p) => { plane(b, p); seg(b, p('A', 0, -2, 1.8), p('B', 0, 2, 1.8), { e0: 0.5, e1: 0.5 }); }),
  K(TG, 'dtnammp', 'Đường thẳng nằm trong mặt phẳng', (b, p) => { plane(b, p); seg(b, p('A', 0.6, -1.4), p('B', -0.6, 1.4), { e0: 0.4, e1: 0.4 }); }),
  K(TG, 'gocdtmp', 'Góc giữa đường thẳng và mặt phẳng', (b, p) => { const r = plane(b, p), I = p('I', 0, -1.2), A = p('A', 0, 1, 2.4), H = b.pt('chanmat', [A, ...r], {}, 'H'); seg(b, I, A, { e1: 0.4 }); seg(b, A, H); seg(b, I, H, { e1: 0.5 }); b.add('gv', [A, H, I]); b.add('goc', [H, I, A], { lb: 'φ', s: 6 }); }),
  K(TG, 'mpcatcau', 'Mặt phẳng cắt mặt cầu', (b, p) => { sphereCut(b, p, 1.1); }),
  K(TG, 'mpquatam', 'Mặt phẳng đi qua tâm mặt cầu', (b, p) => { sphereCut(b, p, 0); }),
  K(TG, 'mptiepxuc', 'Mặt phẳng tiếp xúc mặt cầu', (b, p) => { const r = plane(b, p, 'P', 2.6), H = p('H', 0, 0), O = up(b, H, 1.8, 'O'); b.add('cau', [O, H]); seg(b, O, H); b.add('gv', [O, H, mid(b, r[1], r[2], 'Z', true)]); }),
  K(TG, 'mpkhongcat', 'Mặt phẳng không cắt mặt cầu', (b, p) => { const r = plane(b, p, 'P', 2.6), H = p('H', 0, 0), O = up(b, H, 2.6, 'O'); b.add('cau', [O], { r: 1.6 }); seg(b, O, H); b.add('gv', [O, H, mid(b, r[1], r[2], 'Z', true)]); }),
  K(TG, 'matphang', 'Mặt phẳng (P)', (b, p) => { plane(b, p); }),
  K(TG, 'thietdien', 'Thiết diện hình lập phương', (b, p) => { const A = p('A', -1.5, -1.5), B = p('B', 1.5, -1.5), C = rot(b, A, B, -90, 'C'), D = rot(b, B, A, 90, 'D'), l = [A, B, C, D], t = l.map((x, i) => b.pt('cao', [x, A, B], { k: 1 }, `${'ABCD'[i]}'`)); prism(b, l, t); section(b, [mid(b, A, B, 'M'), mid(b, B, C, 'N'), mid(b, t[0], t[3], 'P')]); }),
];

/** khối cong dựng trên trục O–O': trụ cụt, cái nêm, phần trụ còn lại */
const cong3 = (b: Builder, p: K3, t: string, r: number, h: number) => { const O = p('O', 0, 0); b.add('kh', [O, up(b, O, h, "O'", {}, t === 'nem')], { t, r }); };
const cap = (b: Builder, p: K3, h: number) => { b.add('kh', [p(h >= 2 ? 'O' : 'H', 0, 0)], { t: 'chom', r: 2, h }); };
function sphereCut(b: Builder, p: K3, d: number): void {
  const r = plane(b, p, 'P', 2.9), H = p(d ? 'H' : 'O', 0, 0), O = d ? up(b, H, d, 'O') : H, S = b.add('cau', [O], { r: 2, xd: 0 });
  b.add('gcau', [S, H, ...r], {}, { c: 'red' }); if (d) { seg(b, O, H); const M = p('M', 0, Math.sqrt(4 - d * d)); seg(b, O, M); seg(b, H, M); b.add('gv', [O, H, M]); }
}
