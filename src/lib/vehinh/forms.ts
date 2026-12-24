// Bảng thông số của từng loại đối tượng (dùng cho cả khung thuộc tính lẫn các bảng nhập), và dựng hình từ phương trình gõ vào.
import { ev, num, parse, r3, type Ast } from './expr';
import { is3d, type Builder, type Fig, type Obj, type Vals } from './scene';

/** n số · t chữ · f công thức theo x · a nhiều dòng · c bật/tắt · m màu · s danh sách chọn */
export type Field = [key: string, label: string, type: 'n' | 't' | 'f' | 'a' | 'c' | 'm' | 's', opts?: [string, string][]];
const Q: Field = ['q', 'Xoay (độ)', 'n'], CHE: Field = ['che', 'Che nét phía sau', 'c'];
export const FORM: Record<string, Field[]> = {
  ham: [['f', 'y =', 'f'], ['a', 'Từ x =', 'n'], ['b', 'Đến x =', 'n'], ['ten', 'Ghi tên đồ thị', 'c'], ['tn', 'Tên', 't'], ['tc', 'Tiệm cận', 'c']],
  bpt: [['l', 'Mỗi dòng một bất phương trình', 'a'], ['m', 'Cách vẽ', 's', [['to', 'Tô miền nghiệm'], ['gach', 'Gạch bỏ phần loại']]], ['dinh', 'Ghi toạ độ đỉnh', 'c'], ['pt', 'Ghi phương trình bờ', 'c']],
  dtich: [['f', 'f(x) =', 'f'], ['g', 'g(x) =', 'f'], ['a', 'Từ x =', 't'], ['b', 'Đến x =', 't'], ['S', 'Nhãn miền', 't'], ['can', 'Ghi hai cận', 'c']],
  khoitx: [['t', 'Quay quanh', 's', [['Ox', 'Trục Ox'], ['Oy', 'Trục Oy']]], ['f', 'f(x) =', 'f'], ['g', 'Khoét g(x) =', 'f'], ['a', 'Từ', 't'], ['b', 'Đến', 't'], ['td', 'Thiết diện tại', 't']],
  dtlg: [['g', 'Góc (120 hoặc 2pi/3)', 't'], ['r', 'Bán kính', 'n'], ['sin', 'sin', 'c'], ['cos', 'cos', 'c'], ['tan', 'Trục tan', 'c'], ['cot', 'Trục cot', 'c'], ['al', 'Ghi góc là α', 'c'], ['db', 'Các góc đặc biệt', 'c'], ['nua', 'Chỉ nửa đường tròn', 'c'], ['cs', 'Màu sin', 'm'], ['cc', 'Màu cos', 'm']],
  ddong: [['dl', 'Đại lượng', 's', [['x', 'Li độ'], ['v', 'Vận tốc'], ['a', 'Gia tốc']]], ['A', 'Biên độ A', 't'], ['T', 'Chu kì T', 't'], ['p', 'Pha đầu (0, 90 hoặc pi/3)', 't'], ['n', 'Số chu kì', 's', [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']]], ['td', 'Tắt dần', 'c'], ['tr', 'Kèm chuyển động tròn đều', 'c']],
  day: [['n', 'Số vòng', 'n'], ['t', 'Góc bắt đầu', 'n']], vanh: [['r1', 'R', 'n'], ['r2', 'r', 'n']],
  elip: [['a', 'a', 'n'], ['b', 'b', 'n'], Q], hyp: [['a', 'a', 'n'], ['b', 'b', 'n'], ['t', 'Độ dài nhánh', 'n'], Q, ['tc', 'Tiệm cận', 'c']], parab: [['k', 'a', 'n'], ['w', 'Nửa bề rộng', 'n'], Q],
  circ: [['r', 'Bán kính', 'n']], cau: [['r', 'Bán kính', 'n'], ['xd', 'Vẽ xích đạo', 'c'], ['mo', 'Trong suốt', 'c']], tron: [['r1', 'Bán kính đáy', 'n'], ['r2', 'Bán kính trên', 'n'], ['mo', 'Trong suốt', 'c']], kh: [['r', 'Bán kính', 'n'], ['h', 'Chiều cao', 'n']],
  khoi: [['mo', 'Trong suốt', 'c']], poly: [CHE], mp: [['n', 'Tên', 't'], ['s', 'Cỡ', 'n'], CHE], cong: [['kin', 'Khép kín', 'c']], cung: [['kin', 'Vẽ dây cung', 'c']],
  goc: [['lb', 'Tên góc', 't'], ['do', 'Ghi số đo', 'c'], ['sc', 'Số cung', 's', [['1', '1'], ['2', '2'], ['3', '3']]], ['s', 'Cỡ (mm)', 'n'], ['lon', 'Góc phía ngoài', 'c']], gv: [['s', 'Cỡ (mm)', 'n']],
  dodai: [['lb', 'Nhãn (trống = số đo)', 't']], bang: [['n', 'Số vạch', 's', [['1', '1'], ['2', '2'], ['3', '3']]]],
  chu: [['t', 'Nội dung', 't'], ['s', 'Cỡ chữ', 'n'], Q], vat: [['s', 'Phóng to', 'n'], Q, ['lat', 'Lật ngang', 'c'], ['net', 'Chỉ nét đen', 'c']],
};
/** giá trị ngầm định của ô bật/tắt khi chưa đặt */
export const ON_BY_DEFAULT = new Set(['tc', 'xd', 'can']);
export const KNAME: Record<string, string> = { pt: 'Điểm', seg: 'Đoạn thẳng', poly: 'Đa giác', gap: 'Đường gấp khúc', circ: 'Đường tròn', cung: 'Cung tròn', quat: 'Hình quạt', elip: 'Elip', hyp: 'Hypebol', parab: 'Parabol', vanh: 'Vành khăn', cong: 'Nét cong', gv: 'Góc vuông', goc: 'Góc', dodai: 'Độ dài', bang: 'Dấu bằng nhau', chu: 'Chữ', mp: 'Mặt phẳng', cau: 'Mặt cầu', tron: 'Khối tròn xoay', kh: 'Khối cong', khoi: 'Khối đa diện', gcau: 'Đường tròn giao tuyến', day: 'Dây quấn', ham: 'Đồ thị', nmp: 'Nửa mặt phẳng', bpt: 'Miền nghiệm', dtich: 'Diện tích', khoitx: 'Khối tròn xoay', dtlg: 'Đường tròn lượng giác', ddong: 'Dao động điều hoà', vat: 'Đồ vật', raw: 'Lệnh TikZ' };
export const titleOf = (f: Fig, o: Obj): string => { const nm = (i: string) => f.objs.find((x) => x.id === i)?.v.n ?? '', vis = o.r.filter((i) => f.objs.find((x) => x.id === i)?.v.te !== 0); if (o.k === 'pt') return `Điểm ${o.v.n}`; if (o.k === 'seg' && o.v.a) return `Vectơ ${vis.map(nm).join('')}`; if (o.k === 'tron') return Number(o.v.r2 ?? 0) === 0 ? 'Hình nón' : 'Hình trụ, nón cụt'; return ['seg', 'poly', 'goc', 'gv', 'khoi', 'gap'].includes(o.k) && vis.length === o.r.length && vis.length < 9 ? `${KNAME[o.k]} ${vis.map(nm).join('')}` : KNAME[o.k] ?? o.k; };

/** viết lại biểu thức thành chữ gõ được; `x` thay cho biến x */
export function toSrc(a: Ast, x = 'x'): string {
  const P = (b: Ast, lv: number): string => { const s = toSrc(b, x), l = b.k === 'bin' ? { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3 }[b.op] : b.k === 'neg' ? 1 : b.k === 'num' && (b.v < 0 || /e/.test(String(b.v))) ? 1 : 9; return l < lv ? `(${s})` : s; };
  if (a.k === 'num') return Math.abs(a.v - Math.E) < 1e-12 ? 'e' : Math.abs(a.v - Math.PI) < 1e-12 ? 'pi' : String(a.v);
  if (a.k === 'var') return a.n === 'x' ? x : a.n; if (a.k === 'neg') return `-${P(a.a, 2)}`;
  if (a.k === 'fn') return a.n === 'abs' ? `abs(${toSrc(a.a[0], x)})` : a.n === 'logb' ? `ln(${toSrc(a.a[1], x)})/ln(${toSrc(a.a[0], x)})` : `${a.n}(${a.a.map((q) => toSrc(q, x)).join(',')})`;
  const l = a.op === '+' || a.op === '-' ? 1 : a.op === '^' ? 3 : 2; return a.op === '^' ? `${P(a.a, 4)}^${P(a.b, 4)}` : `${P(a.a, l)}${a.op}${P(a.b, a.op === '-' || a.op === '/' ? l + 1 : l)}`;
}
export const BIEN_DOI: [string, string, string][] = [['len', 'f(x) + k', '1'], ['ngang', 'f(x + k)', '1'], ['dan', 'k·f(x)', '2'], ['co', 'f(kx)', '2'], ['ox', '−f(x)', ''], ['oy', 'f(−x)', ''], ['tri', '|f(x)|', ''], ['tri2', 'f(|x|)', '']];
export function bienDoi(f: string, kind: string, k: string): string {
  const a = parse(f), s = toSrc(a), q = `(${k || '1'})`, sub = (x: string) => toSrc(a, `(${x})`), plus = (h: string) => { const v = num(k); return Number.isFinite(v) && v < 0 ? `${h}-${r3(-v, 6)}` : `${h}+${k}`; };
  return kind === 'len' ? plus(s) : kind === 'ngang' ? sub(plus('x')) : kind === 'dan' ? `${q}*(${s})` : kind === 'co' ? sub(`${q}*x`) : kind === 'ox' ? `-(${s})` : kind === 'oy' ? sub('-x') : kind === 'tri' ? `abs(${s})` : sub('abs(x)');
}

// ---- phương trình ----
export const PT_MAU: Record<string, [string, string, string][]> = {
  oxy: [['diem', 'Điểm', 'A(1; 2), B(-2; 1)'], ['vecto', 'Vectơ', 'u(2; 1)'], ['dt', 'Đường thẳng', '2x - y + 1 = 0'], ['qua', 'Qua hai điểm', 'A(-1; -1), B(2; 1)'], ['dagiac', 'Đa giác', 'A(1; 3), B(-2; -1), C(3; -1)'], ['dt', 'Đường tròn', '(x-1)^2 + (y-1)^2 = 4'], ['dt', 'Elip', 'x^2/9 + y^2/4 = 1'], ['dt', 'Hypebol', 'x^2/4 - y^2 = 1'], ['dt', 'Parabol', 'y^2 = 4x']],
  oxyz: [['diem', 'Điểm', 'A(1; 2; 3)'], ['vecto', 'Vectơ', 'u(1; 2; 2)'], ['dtkg', 'Đường thẳng', 'M(1; 0; 1), u(1; 2; 1)'], ['qua', 'Qua hai điểm', 'A(1; 0; 1), B(2; 3; 2)'], ['dt', 'Mặt phẳng', 'x/2 + y/3 + z/3 = 1'], ['dt', 'Mặt cầu', '(x-1)^2 + (y-2)^2 + (z-2)^2 = 4'], ['dagiac', 'Đa giác, tứ diện', 'A(0; 0; 3), B(2; 0; 0), C(0; 3; 0), D(0; 0; 0)']],
};
function tuples(s: string): { n?: string; p: number[] }[] {
  const out: { n?: string; p: number[] }[] = [];
  for (let i = 0; i < s.length; i++) if (s[i] === '(') { let d = 0, j = i; for (; j < s.length; j++) { if (s[j] === '(') d++; else if (s[j] === ')' && !--d) break; } const n = /([A-Za-z][\w']*)\s*=?\s*$/.exec(s.slice(0, i))?.[1], body = s.slice(i + 1, j), p = body.split(body.includes(';') ? ';' : ',').map((x) => num(x)); if (p.length < 2 || p.some((x) => !Number.isFinite(x))) throw new Error(`Toạ độ (${body}) chưa đúng. Ví dụ: A(1; 2).`); out.push({ n, p }); i = j; }
  if (!out.length) throw new Error('Chưa thấy toạ độ nào. Ví dụ: A(1; 2).'); return out;
}
/** hệ số của đa thức bậc hai F = lhs − rhs */
function quad(src: string): { F: (x: number, y: number, z: number) => number; q: [number, number, number]; l: [number, number, number]; c: number } | null {
  const m = src.split('='); if (m.length !== 2) return null; const A = parse(m[0], ['x', 'y', 'z']), B = parse(m[1], ['x', 'y', 'z']), F = (x: number, y: number, z: number) => ev(A, { x, y, z }) - ev(B, { x, y, z });
  const c = F(0, 0, 0), e = [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const, q = e.map(([x, y, z]) => (F(x, y, z) + F(-x, -y, -z)) / 2 - c) as [number, number, number], l = e.map(([x, y, z]) => (F(x, y, z) - F(-x, -y, -z)) / 2) as [number, number, number];
  const G = (x: number, y: number, z: number) => q[0] * x * x + q[1] * y * y + q[2] * z * z + l[0] * x + l[1] * y + l[2] * z + c;
  return [[1.3, -0.7, 2.1], [-2.2, 1.9, 0.4], [3.1, 2.7, -1.5]].every(([x, y, z]) => Math.abs(F(x, y, z) - G(x, y, z)) < 1e-6 * (1 + Math.abs(F(x, y, z)))) ? { F, q, l, c } : null;
}
const near = (x: number) => Math.abs(x) < 1e-9;
/** Dựng hình từ một dòng phương trình / toạ độ; trả câu báo lỗi nếu không hiểu. */
export function phuongTrinh(b: Builder, kind: string, src: string): string | void {
  const d3 = is3d(b.f), O = () => b.f.objs.find((o) => o.k === 'pt' && o.v.d === 'td' && near(o.v.x) && near(o.v.y) && near(o.v.z ?? 0))?.id ?? b.free(0, 0, 0, 'O', true);
  if (kind !== 'dt') {
    const t = tuples(src); if (t.some((x) => x.p.length !== (d3 ? 3 : 2))) return d3 ? 'Trong Oxyz mỗi điểm cần ba toạ độ, ví dụ A(1; 2; 3).' : 'Trong Oxy mỗi điểm cần hai toạ độ, ví dụ A(1; 2).';
    if (kind === 'vecto') { for (const x of t) b.add('seg', [O(), b.free(x.p[0], x.p[1], x.p[2] ?? 0, undefined, true)], { a: '->', lb: `\\vec{${x.n ?? 'u'}}` }); return; }
    if (kind === 'dtkg') { if (t.length < 2) return 'Cần một điểm và một vectơ chỉ phương, ví dụ M(1; 0; 1), u(1; 2; 1).'; const [m, u] = t, M = b.free(m.p[0], m.p[1], m.p[2], m.n), N = b.free(m.p[0] + u.p[0], m.p[1] + u.p[1], m.p[2] + u.p[2], undefined, true); b.add('seg', [M, N], { e0: 1.5, e1: 0.8 }); return; }
    const ids = t.map((x) => b.free(x.p[0], x.p[1], x.p[2] ?? 0, x.n));
    if (kind === 'qua') { if (ids.length < 2) return 'Cần hai điểm.'; b.add('seg', ids.slice(0, 2), { e0: 1.2, e1: 1.2 }); }
    if (kind === 'dagiac') { if (ids.length < 3) return 'Cần ít nhất ba điểm.'; if (d3 && ids.length === 4 && !coplanar(t.map((x) => x.p))) b.add('khoi', ids, { F: [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]] }); else b.add('poly', ids); }
    return;
  }
  const s = src.replace(/²/g, '^2').replace(/−/g, '-'), Q = quad(s.includes('=') ? s : `${s}=0`); if (!Q) return 'Chưa đọc được phương trình này.';
  const { q, l, c } = Q, [A, B, C] = q, lin = near(A) && near(B) && near(C);
  if (d3) {
    if (lin) {
      const [a, e, g] = l; if (near(a) && near(e) && near(g)) return 'Phương trình không có x, y, z.';
      if (![a, e, g, c].some(near)) { const P = [b.free(-c / a, 0, 0, 'A'), b.free(0, -c / e, 0, 'B'), b.free(0, 0, -c / g, 'C')]; b.add('poly', P, {}, { f: 'blue', fo: 0.5 }); return; }
      // mặt phẳng song song với trục hoặc qua gốc: ba điểm quanh hình chiếu của tâm vùng vẽ
      const n = Math.hypot(a, e, g), u = [a / n, e / n, g / n], m = [2, 2, 1.5], k = (a * m[0] + e * m[1] + g * m[2] + c) / n, H = m.map((x, i) => x - k * u[i]), v = Math.abs(u[2]) > 0.95 ? [1, 0, 0] : [-u[1], u[0], 0], vl = Math.hypot(...v), p = v.map((x) => x / vl), w = [u[1] * p[2] - u[2] * p[1], u[2] * p[0] - u[0] * p[2], u[0] * p[1] - u[1] * p[0]];
      const at = (i: number, j: number) => b.free(...([0, 1, 2].map((t) => Math.round((H[t] + 2 * i * p[t] + 2 * j * w[t]) * 1000) / 1000) as [number, number, number]), undefined, true); b.add('mp', [at(-1, -1), at(1, -1), at(0, 1)], { n: 'P' }, { f: 'blue', fo: 0.5 }); return;
    }
    if (near(A - B) && near(B - C)) { const I = l.map((x) => -x / (2 * A)), r2 = I.reduce((t, x) => t + x * x, 0) - c / A; if (r2 <= 0) return 'Bán kính âm: không phải mặt cầu.'; b.add('cau', [b.free(I[0], I[1], I[2], 'I')], { r: Math.sqrt(r2) }); return; }
    return 'Trong Oxyz chỉ vẽ được mặt phẳng và mặt cầu.';
  }
  if (lin) { const [a, e] = l; if (near(a) && near(e)) return 'Phương trình không có x, y.'; const { x, y } = b.f.ax, P: [number, number][] = []; if (!near(e)) for (const t of x) { const v = (-c - a * t) / e; if (v >= y[0] - 1e-9 && v <= y[1] + 1e-9) P.push([t, v]); } if (!near(a)) for (const t of y) { const v = (-c - e * t) / a; if (v > x[0] && v < x[1]) P.push([v, t]); } if (P.length < 2) return 'Đường thẳng nằm ngoài vùng đang vẽ. Hãy nới khung trong Hệ trục.'; b.add('seg', P.slice(0, 2).map(([u, v]) => b.free(Math.round(u * 1000) / 1000, Math.round(v * 1000) / 1000, 0, undefined, true)), {}, { w: 'thick' }); return; }
  if (!near(A) && !near(B)) {
    const x0 = -l[0] / (2 * A), y0 = -l[1] / (2 * B), k = A * x0 * x0 + B * y0 * y0 - c, p = k / A, r = k / B;
    if (near(A - B)) { if (p <= 0) return 'Bán kính âm: không phải đường tròn.'; b.add('circ', [b.free(x0, y0, 0, 'I')], { r: Math.sqrt(p) }, { w: 'thick' }); return; }
    const cen = b.free(x0, y0, 0, 'I', near(x0) && near(y0)), foci = (f: number, v: boolean) => [-1, 1].forEach((t, i) => b.pt('dich', [cen], v ? { y: t * f } : { x: t * f }, `F_${i + 1}`));
    if (p > 0 && r > 0) { b.add('elip', [cen], { a: Math.sqrt(p), b: Math.sqrt(r) }, { w: 'thick' }); foci(Math.sqrt(Math.abs(p - r)), r > p); return; }
    if (p * r < 0) { const v = r > 0, a = Math.sqrt(Math.max(p, r)), e = Math.sqrt(-Math.min(p, r)); b.add('hyp', [cen], { a, b: e, t: Math.acosh(Math.max(1.5, Math.min(12, (v ? b.f.ax.y[1] : b.f.ax.x[1]) / a))), q: v ? 90 : 0, tc: 1 }, { w: 'thick' }); foci(Math.sqrt(a * a + e * e), v); return; }
    return 'Phương trình này không có điểm nào.';
  }
  const v = near(A), a = v ? B : A, m = v ? l[1] : l[0], n = v ? l[0] : l[1]; if (near(n)) return 'Chưa đọc được phương trình này.'; // v: y² theo x
  const w0 = -m / (2 * a), h0 = -(c - (m * m) / (4 * a)) / n, k = -a / n, V = v ? b.free(h0, w0, 0, 'V', true) : b.free(w0, h0, 0, 'V', true), H = Math.max(1, (v ? Math.abs((k > 0 ? b.f.ax.x[1] : b.f.ax.x[0]) - h0) : Math.abs((k > 0 ? b.f.ax.y[1] : b.f.ax.y[0]) - h0)) - 0.4), lim = (v ? Math.min(b.f.ax.y[1], -b.f.ax.y[0]) : 99);
  b.add('parab', [V], { k: v ? k : k, w: Math.min(Math.sqrt(H / Math.abs(k)), Math.max(1, lim)), q: v ? -90 : 0 }, { w: 'thick' }); if (v) b.pt('dich', [V], { x: 1 / (4 * k) }, 'F');
}
function coplanar(p: number[][]): boolean { const d = (i: number) => p[i].map((x, k) => x - p[0][k]), [a, b, c] = [d(1), d(2), d(3)]; return Math.abs(a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) < 1e-9; }
export const HAM_MAU: [string, string][] = [['x + 1', 'x+1'], ['x² − 2x − 1', 'x^2-2x-1'], ['Bậc ba', 'x^3-3x+1'], ['Trùng phương', 'x^4/2-2x^2+1'], ['(2x−1)/(x−1)', '(2x-1)/(x-1)'], ['(x²−x+1)/(x−1)', '(x^2-x+1)/(x-1)'], ['2ˣ', '2^x'], ['log₂x', 'log_2(x)'], ['2sin x', '2sin(x)'], ['2cos x', '2cos(x)'], ['tan x', 'tan(x)'], ['√(x+2)', 'sqrt(x+2)'], ['|x − 1|', 'abs(x-1)'], ['x = a', 'x=2']];
/** hàm lượng giác A·sin(ωx + φ) + k */
export function hamLg(v: Vals): string { const A = String(v.A || '1'), w = String(v.w || '1'), p = String(v.p || '0'), k = String(v.k || '0'), arg = `${w === '1' ? '' : `${w}*`}x${num(p) ? `${num(p) > 0 ? '+' : ''}${p}` : ''}`; return `${A === '1' ? '' : `${A}*`}${v.h || 'sin'}(${arg})${num(k) ? `${num(k) > 0 ? '+' : ''}${k}` : ''}`; }
