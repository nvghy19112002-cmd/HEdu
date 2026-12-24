// Biểu thức toán của màn Vẽ hình: đọc cách gõ thường (2x, x^2, sqrt(x), |x|, log_2(x), e^x) hoặc cú pháp pgfmath,
// tính giá trị, đổi sang pgfmath và LaTeX. Thuần, không phụ thuộc giao diện.
export type Ast =
  | { k: 'num'; v: number }
  | { k: 'var'; n: string }
  | { k: 'neg'; a: Ast }
  | { k: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Ast; b: Ast }
  | { k: 'fn'; n: string; a: Ast[] };

type Tok = { t: 'num' | 'id' | 'op'; v: string };
export type Env = Record<string, number | ((...a: number[]) => number)>;

const FN1 = ['arcsin', 'arccos', 'arctan', 'asin', 'acos', 'atan', 'sin', 'cos', 'tan', 'cot', 'sqrt', 'cbrt', 'ln', 'log', 'exp', 'abs'];
const D = Math.PI / 180;
/** hàm của pgfmath (góc tính theo độ) */
const PGF: Record<string, (...a: number[]) => number> = {
  sin: (x) => Math.sin(x * D), cos: (x) => Math.cos(x * D), tan: (x) => Math.tan(x * D), cot: (x) => 1 / Math.tan(x * D),
  asin: (x) => Math.asin(x) / D, acos: (x) => Math.acos(x) / D, atan: (x) => Math.atan(x) / D, atan2: (y, x) => Math.atan2(y, x) / D,
  sqrt: Math.sqrt, ln: Math.log, log10: Math.log10, log2: Math.log2, exp: Math.exp, abs: Math.abs, pow: Math.pow, veclen: Math.hypot,
  min: Math.min, max: Math.max, mod: (a, b) => a - b * Math.trunc(a / b), int: Math.trunc, round: Math.round, floor: Math.floor, ceil: Math.ceil,
  cosh: Math.cosh, sinh: Math.sinh, tanh: Math.tanh, deg: (x) => x / D, rad: (x) => x * D, sign: Math.sign, add: (a, b) => a + b, multiply: (a, b) => a * b, sec: (x) => 1 / Math.cos(x * D),
};
const RAD: Record<string, (...a: number[]) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, cot: (x) => 1 / Math.tan(x), asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sqrt: Math.sqrt, cbrt: Math.cbrt, ln: Math.log, log: Math.log10, exp: Math.exp, abs: Math.abs, logb: (b, x) => Math.log(x) / Math.log(b),
};

/** Gỡ một nhóm {…} bắt đầu ở i; trả [ruột, vị trí sau]. */
export function group(s: string, i: number, open = '{', close = '}'): [string, number] | null {
  if (s[i] !== open) return null;
  let d = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '\\') { j++; continue; }
    if (s[j] === open) d++;
    else if (s[j] === close && --d === 0) return [s.slice(i + 1, j), j + 1];
  }
  return null;
}

/** LaTeX và kí hiệu gõ tay → dạng thường của bộ đọc. */
function plain(src: string): string {
  let s = src.trim().replace(/\\left|\\right|\\,|\\;|\\!/g, '').replace(/\\cdot|\\times|·|×/g, '*').replace(/−|–/g, '-').replace(/π|\\pi/g, ' pi ').replace(/²/g, '^2').replace(/³/g, '^3').replace(/÷|:/g, '/');
  for (let g = 0; g < 40; g++) {
    const m = /\\[dt]?frac\s*(?=\{)|\\sqrt\s*(?=[[{])|√\s*(?=\()|\\?log_(?=[{\w])/.exec(s);
    if (!m) break;
    let i = m.index + m[0].length;
    if (m[0].includes('frac')) {
      const a = group(s, i); if (!a) break;
      while (s[a[1]] === ' ') a[1]++;
      const b = group(s, a[1]); if (!b) break;
      s = `${s.slice(0, m.index)}((${a[0]})/(${b[0]}))${s.slice(b[1])}`;
    } else if (m[0].includes('sqrt')) {
      let n = '';
      if (s[i] === '[') { const r = group(s, i, '[', ']'); if (!r) break; n = r[0]; i = r[1]; }
      const a = group(s, i); if (!a) break;
      s = `${s.slice(0, m.index)}${n === '3' ? 'cbrt' : 'sqrt'}(${a[0]})${s.slice(a[1])}`;
    } else if (m[0].startsWith('√')) s = `${s.slice(0, m.index)}sqrt${s.slice(i)}`;
    else {
      let b: string;
      const gr = group(s, i);
      if (gr) { b = gr[0]; i = gr[1]; } else { const q = /^(\d+(\.\d+)?|[a-z])/.exec(s.slice(i)); if (!q) break; b = q[0]; i += q[0].length; }
      s = `${s.slice(0, m.index)}logb[${b}]${s.slice(i)}`;
    }
  }
  return s.replace(/\\(?=[a-z])/g, '').replace(/[{]/g, '(').replace(/[}]/g, ')');
}

function lex(s: string, pgf: boolean, vars: readonly string[]): Tok[] {
  const out: Tok[] = [];
  for (let i = 0; i < s.length; ) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const num = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/.exec(s.slice(i));
    if (num) {
      const v = pgf ? num[0] : num[1];
      out.push({ t: 'num', v }); i += v.length; continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      const m = /^[a-zA-Z_][a-zA-Z_0-9]*/.exec(s.slice(i))![0];
      if (pgf) { out.push({ t: 'id', v: m }); i += m.length; continue; }
      // chữ liền: tách theo tên hàm, hằng, biến dài nhất trước ("xsinx" = x·sin x)
      const w = /^[a-zA-Z]+/.exec(m)![0];
      const hit = [...FN1, 'logb', 'pi', ...vars].filter((f) => w.startsWith(f)).sort((a, b) => b.length - a.length)[0] ?? w[0];
      out.push({ t: 'id', v: hit }); i += hit.length; continue;
    }
    if ('+-*/^()|,[]'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    throw new Error(`Không hiểu kí tự “${c}”.`);
  }
  return out;
}

/** Đọc biểu thức. `vars` = các biến được phép (mặc định x); pgf = cú pháp pgfmath (tên bất kì, hàm nhiều đối số). */
export function parse(src: string, vars: readonly string[] = ['x'], pgf = false): Ast {
  const tk = lex(pgf ? src.replace(/[{]/g, '(').replace(/[}]/g, ')') : plain(src), pgf, vars);
  if (!tk.length) throw new Error('Chưa nhập biểu thức.');
  let p = 0, bars = 0;
  const is = (v: string) => tk[p]?.t === 'op' && tk[p].v === v;
  const need = (v: string) => { if (!is(v)) throw new Error(`Thiếu dấu “${v}”.`); p++; };
  const starts = () => { const t = tk[p]; return !!t && !pgf && (t.t !== 'op' || t.v === '(' || (t.v === '|' && bars === 0)); };
  const expr = (): Ast => {
    let a = term();
    while (is('+') || is('-')) { const op = tk[p++].v as '+'; a = { k: 'bin', op, a, b: term() }; }
    return a;
  };
  const term = (): Ast => {
    let a = unary();
    for (;;) {
      if (is('*') || is('/')) { const op = tk[p++].v as '*'; a = { k: 'bin', op, a, b: unary() }; }
      else if (starts()) a = { k: 'bin', op: '*', a, b: power() };
      else return a;
    }
  };
  const unary = (): Ast => (is('-') ? (p++, { k: 'neg', a: unary() }) : is('+') ? (p++, unary()) : power());
  const power = (): Ast => {
    const a = prim();
    if (!is('^')) return a;
    p++;
    return { k: 'bin', op: '^', a, b: is('-') ? (p++, { k: 'neg', a: power() }) : power() };
  };
  const prim = (): Ast => {
    const t = tk[p++];
    if (!t) throw new Error('Biểu thức còn thiếu vế sau.');
    if (t.t === 'num') return { k: 'num', v: +t.v };
    if (t.v === '(') { const b0 = bars; bars = 0; const a = expr(); need(')'); bars = b0; return a; }
    if (t.v === '|') { bars++; const a = expr(); need('|'); bars--; return { k: 'fn', n: 'abs', a: [a] }; }
    if (t.t === 'op') throw new Error(`Dấu “${t.v}” đặt chưa đúng chỗ.`);
    const id = t.v;
    if (pgf) {
      if (!is('(')) return { k: 'var', n: id };
      p++;
      const a = [expr()];
      // hậu tố r: đổi radian sang độ
      const rad = () => { if (tk[p]?.t === 'id' && tk[p].v === 'r') { p++; a[a.length - 1] = { k: 'fn', n: 'deg', a: [a[a.length - 1]] }; } };
      rad();
      while (is(',')) { p++; a.push(expr()); rad(); }
      need(')');
      return { k: 'fn', n: id, a };
    }
    if (vars.includes(id)) return { k: 'var', n: id };
    if (id === 'pi' || id === 'e') return { k: 'var', n: id };
    if (id === 'logb') { need('['); const b = expr(); need(']'); return { k: 'fn', n: 'logb', a: [b, arg()] }; }
    if (FN1.includes(id)) {
      const n = id.replace(/^arc/, 'a');
      if (is('^')) { p++; const e = prim(); return { k: 'bin', op: '^', a: { k: 'fn', n, a: [arg()] }, b: e }; } // sin^2 x
      return { k: 'fn', n, a: [arg()] };
    }
    throw new Error(`Không hiểu “${id}”. Dùng ${vars.join(', ')}, pi, e và các hàm sin, cos, tan, cot, sqrt, ln, log, abs.`);
  };
  /** đối số của hàm: có ngoặc, hoặc viết liền như sin 2x */
  const arg = (): Ast => {
    if (is('(')) { p++; const a = expr(); need(')'); return a; }
    let a = is('-') ? (p++, { k: 'neg', a: power() } as Ast) : power();
    while (tk[p] && tk[p].t !== 'op' && !(tk[p].t === 'id' && FN1.includes(tk[p].v))) a = { k: 'bin', op: '*', a, b: power() };
    return a;
  };
  const a = expr();
  if (p < tk.length) throw new Error(`Thừa “${tk[p].v}”.`);
  return a;
}

export function ev(a: Ast, env: Env, pgf = false): number {
  switch (a.k) {
    case 'num': return a.v;
    case 'neg': return -ev(a.a, env, pgf);
    case 'var': { const v = env[a.n]; if (typeof v === 'number') return v; if (a.n === 'pi') return Math.PI; if (a.n === 'e') return Math.E; if (typeof v === 'function') return v(); throw new Error(`Chưa có giá trị của “${a.n}”.`); }
    case 'fn': {
      const u = env[a.n], f = typeof u === 'function' ? u : (pgf ? PGF : RAD)[a.n];
      if (!f) throw new Error(`Không có hàm “${a.n}”.`);
      return f(...a.a.map((x) => ev(x, env, pgf)));
    }
    case 'bin': {
      const l = ev(a.a, env, pgf), r = ev(a.b, env, pgf);
      return a.op === '+' ? l + r : a.op === '-' ? l - r : a.op === '*' ? l * r : a.op === '/' ? l / r : Math.pow(l, r);
    }
  }
}

/** Hàm một biến từ chuỗi gõ (góc theo radian). */
export function fnOf(src: string, v = 'x'): (x: number) => number {
  const a = parse(src, [v]);
  return (x) => { const y = ev(a, { [v]: x }); return typeof y === 'number' ? y : NaN; };
}
/** Số từ chuỗi gõ: 2, 1/2, sqrt(3)/2, 2pi/3, dấu phẩy thập phân. NaN nếu sai. */
export function num(src: string): number {
  try { return ev(parse(src.replace(/(\d),(\d)/g, '$1.$2'), []), {}); } catch { return NaN; }
}

export const r3 = (n: number, d = 3): string => { const s = (Math.round(n * 10 ** d) / 10 ** d).toString(); return s === '-0' ? '0' : s; };

const PREC = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 } as const;
const prec = (a: Ast): number => (a.k === 'bin' ? PREC[a.op] : a.k === 'neg' ? 1.5 : a.k === 'num' && a.v < 0 ? 1.5 : 9);

/** Sang pgfmath; `v` là tên biến trong TikZ (vd \x). Lượng giác thêm hậu tố r vì pgfmath tính theo độ. */
export function toPgf(a: Ast, v = '\\x'): string {
  const w = (x: Ast, p: number) => (prec(x) < p ? `(${toPgf(x, v)})` : toPgf(x, v));
  switch (a.k) {
    case 'num': return r3(a.v, 6);
    case 'var': return a.n === 'pi' || a.n === 'e' ? a.n : v;
    case 'neg': return `-${w(a.a, 2)}`;
    case 'fn': {
      const u = toPgf(a.a[a.a.length - 1], v);
      if (['sin', 'cos', 'tan', 'cot'].includes(a.n)) return `${a.n}((${u}) r)`;
      if (a.n[0] === 'a' && a.n !== 'abs') return `rad(${a.n}(${u}))`;
      if (a.n === 'cbrt') return `(${u})/abs(${u})*abs(${u})^(1/3)`;
      if (a.n === 'log') return `log10(${u})`;
      if (a.n === 'logb') return `ln(${u})/ln(${toPgf(a.a[0], v)})`;
      return `${a.n}(${u})`;
    }
    case 'bin': {
      if (a.op === '^') {
        if (a.a.k === 'var' && a.a.n === 'e') return `exp(${toPgf(a.b, v)})`;
        // cơ số luôn bọc ngoặc: \x mang giá trị âm thì -2^2 = -4
        return `${a.a.k === 'num' && a.a.v >= 0 ? toPgf(a.a, v) : `(${toPgf(a.a, v)})`}^${a.b.k === 'num' && a.b.v >= 0 ? toPgf(a.b, v) : `(${toPgf(a.b, v)})`}`;
      }
      const p = PREC[a.op];
      return `${w(a.a, p)}${a.op}${w(a.b, a.op === '+' || a.op === '*' ? p + (a.b.k === 'neg' ? 1 : 0) : p + 1)}`;
    }
  }
}

/** Sang LaTeX (không kèm $). */
export function toTex(a: Ast): string {
  const w = (x: Ast, p: number) => (prec(x) < p ? `\\left(${toTex(x)}\\right)` : toTex(x));
  switch (a.k) {
    case 'num': return r3(a.v, 6).replace('.', '{,}');
    case 'var': return a.n === 'pi' ? '\\pi ' : a.n === 'e' ? '\\mathrm{e}' : a.n;
    case 'neg': return `-${w(a.a, 2)}`;
    case 'fn': {
      const u = a.a[a.a.length - 1];
      if (a.n === 'sqrt') return `\\sqrt{${toTex(u)}}`;
      if (a.n === 'cbrt') return `\\sqrt[3]{${toTex(u)}}`;
      if (a.n === 'abs') return `\\left|${toTex(u)}\\right|`;
      if (a.n === 'exp') return `\\mathrm{e}^{${toTex(u)}}`;
      const name = a.n === 'logb' ? `\\log_{${toTex(a.a[0])}}` : `\\${a.n.replace(/^a(?=sin|cos|tan)/, 'arc')}`;
      return u.k === 'num' || u.k === 'var' || (u.k === 'bin' && (u.op === '*' || u.op === '^') && u.a.k !== 'bin') ? `${name} ${toTex(u)}` : `${name}\\left(${toTex(u)}\\right)`;
    }
    case 'bin': {
      if (a.op === '/') return `\\dfrac{${toTex(a.a)}}{${toTex(a.b)}}`;
      if (a.op === '^') return `${a.a.k === 'fn' && a.a.n !== 'abs' ? `\\left(${toTex(a.a)}\\right)` : w(a.a, 5)}^{${toTex(a.b)}}`;
      if (a.op === '*') {
        const l = w(a.a, 2), r = w(a.b, 2);
        return a.b.k === 'num' || (a.b.k === 'bin' && a.b.op === '^' && a.b.a.k === 'num') ? `${l}\\cdot ${r}` : `${l}${r}`;
      }
      return `${toTex(a.a)}${a.op}${w(a.b, a.op === '-' ? 2 : a.b.k === 'neg' ? 2 : 1)}`;
    }
  }
}
/** LaTeX của chuỗi gõ; đọc không được thì trả nguyên văn. */
export function texOf(src: string, vars: readonly string[] = ['x']): string { try { return toTex(parse(src, vars)); } catch { return src; } }

export interface Lin { a: number; b: number; c: number; d: number }
/** Đọc phương trình/bất phương trình bậc nhất hai hoặc ba ẩn: vế trái − vế phải = ax + by + cz + d. */
export function linear(src: string): (Lin & { op: string }) | null {
  const s = src.replace(/\\leq?\b|≤/g, '<=').replace(/\\geq?\b|≥/g, '>=').replace(/\\le(?![a-z])/g, '<=').replace(/\\ge(?![a-z])/g, '>=');
  const m = /^(.*?)(<=|>=|<|>|=)(.*)$/.exec(s);
  if (!m) return null;
  try {
    const l = parse(m[1], ['x', 'y', 'z']), r = parse(m[3], ['x', 'y', 'z']);
    const f = (x: number, y: number, z: number) => ev(l, { x, y, z }) - ev(r, { x, y, z });
    const d = f(0, 0, 0), a = f(1, 0, 0) - d, b = f(0, 1, 0) - d, c = f(0, 0, 1) - d;
    if (![a, b, c, d].every(Number.isFinite) || Math.abs(f(2, 3, -5) - (2 * a + 3 * b - 5 * c + d)) > 1e-7) return null;
    return { a, b, c, d, op: m[2] };
  } catch { return null; }
}

/** Viết số thực thành dạng đẹp: nguyên, phân số, a√b/c, (a±√b)/c, bội của π, e, ln n. Không nhận ra thì 2 chữ số thập phân. */
export function pretty(x: number): string {
  if (x === Infinity) return '+\\infty';
  if (x === -Infinity) return '-\\infty';
  if (!Number.isFinite(x)) return '';
  const near = (u: number, v: number) => Math.abs(u - v) < 2e-6 * Math.max(1, Math.abs(u));
  const frac = (y: number, max = 36): [number, number] | null => { for (let q = 1; q <= max; q++) { const p = Math.round(y * q); if (near(y, p / q)) return [p, q]; } return null; };
  const s = x < 0 ? '-' : '', y = Math.abs(x);
  const show = (p: number, q: number, u = '') => `${s}${q === 1 ? `${p === 1 && u ? '' : p}${u}` : `\\frac{${p === 1 && u ? '' : p}${u}}{${q}}`}`;
  const f = frac(y);
  if (f) return f[0] === 0 ? '0' : show(f[0], f[1]);
  const pi = frac(y / Math.PI, 24); if (pi && pi[0] <= 60) return show(pi[0], pi[1], '\\pi');
  const sq = frac(y * y, 144);
  if (sq && sq[0] * sq[1] < 40000) {
    let n = sq[0] * sq[1], o = 1;
    for (let k = Math.floor(Math.sqrt(n)); k > 1; k--) if (n % (k * k) === 0) { o = k; n /= k * k; break; }
    let q = sq[1]; for (let g = q; g > 1; g--) if (o % g === 0 && q % g === 0) { o /= g; q /= g; break; }
    return show(o, q, `\\sqrt{${n}}`);
  }
  for (const q of [1, 2, 3, 4, 5, 6]) for (let p = -20; p <= 20; p++) {
    const t = x * q - p, n = Math.round(t * t);
    if (p && n > 0 && n < 400 && near(Math.abs(t), Math.sqrt(n))) {
      let m = n, o = 1; for (let k = Math.floor(Math.sqrt(n)); k > 1; k--) if (n % (k * k) === 0) { o = k; m = n / (k * k); break; }
      const top = `${p}${t < 0 ? '-' : '+'}${o === 1 ? '' : o}\\sqrt{${m}}`;
      return q === 1 ? top : `\\frac{${top}}{${q}}`;
    }
  }
  for (const [u, t] of [[Math.E, '\\mathrm{e}'], [1 / Math.E, '\\mathrm{e}^{-1}'], [Math.E ** 2, '\\mathrm{e}^{2}'], [Math.E ** -2, '\\mathrm{e}^{-2}']] as const) { const k = frac(y / u, 8); if (k && k[0] <= 20) return show(k[0], k[1], t); }
  for (let n = 2; n <= 12; n++) { const k = frac(y / Math.log(n), 4); if (k && k[0] <= 6) return show(k[0], k[1], `\\ln ${n}`); }
  for (let k = -12; k <= 12; k++) for (let n = 2; n <= 12; n++) if (k && near(x, k - Math.log(n))) return `${k}-\\ln ${n}`; else if (k && near(x, k + Math.log(n))) return `${k}+\\ln ${n}`;
  return `${r3(x, 2)}`.replace('.', '{,}');
}
