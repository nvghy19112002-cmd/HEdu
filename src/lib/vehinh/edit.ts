// Sửa mã bằng tay → cập nhật lại hình: so từng câu lệnh với mã đã sinh, câu nào không đổi thì đối tượng giữ nguyên,
// câu nào hiểu được thì thành đối tượng, câu lạ giữ nguyên văn (đối tượng 'raw').
import { num } from './expr';
import { colorName, type Line } from './emit';
import { group } from './expr';
import { Builder, clone, is3d, safeName, vectors, type Fig, type Obj, type Style, type V3, type Vals } from './scene';
import { readTikz, splitTop, type Pt } from './read';

/** tách mã thành từng câu: lệnh kết thúc bằng ; (ngoài ngoặc), khối \begin…\end, dòng chú thích */
export function statements(src: string): { s: string; ln: number }[] {
  const out: { s: string; ln: number }[] = []; let i = 0, ln = 0, d = 0, b = 0, st = 0, sl = 0, blank = true;
  const push = (e: number) => { const s = src.slice(st, e).trim(); if (s) out.push({ s, ln: sl }); st = e; blank = true; };
  for (; i < src.length; i++) {
    const c = src[i]; if (blank && !/\s/.test(c)) { sl = ln; blank = false; st = i; }
    if (c === '\n') { ln++; const h = src.slice(st, i).trim(); if (!d && !b && /^(\\begin\{tikzpicture\}|\\end\{tikzpicture\}|\\definecolor|\\colorlet|\\def\b|\\pgfmathsetmacro|\\tikzset|\\usetikzlibrary|\\tkz)/.test(h)) push(i); continue; }
    if (c === '\\') { const m = /^\\(begin|end)\{([\w*]+)\}/.exec(src.slice(i, i + 40)); if (m) { if (m[2] !== 'tikzpicture') { b += m[1] === 'begin' ? 1 : -1; if (b < 0) b = 0; i += m[0].length - 1; if (m[1] === 'end' && !b && !d) push(i + 1); continue; } i += m[0].length - 1; continue; } i++; continue; }
    if (c === '%') { const h = blank || !src.slice(st, i).trim(); while (i < src.length && src[i] !== '\n') i++; i--; if (h && !d && !b) push(i + 1); continue; }
    if (c === '{') d++; else if (c === '}') d = Math.max(0, d - 1); else if (c === ';' && !d && !b) push(i + 1);
  }
  push(src.length); return out;
}
const norm = (s: string) => s.replace(/\s+/g, ' ').replace(/ ?([,;(){}[\]=]) ?/g, '$1').trim();
/** cặp câu giống nhau giữa hai bản (dãy con chung dài nhất) */
function match(a: string[], b: string[]): Map<number, number> {
  let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++; let e = 0; while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  const A = a.slice(s, a.length - e), B = b.slice(s, b.length - e), T = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1)), m = new Map<number, number>();
  for (let i = 0; i < s; i++) m.set(i, i); for (let i = 1; i <= e; i++) m.set(b.length - i, a.length - i);
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) T[i][j] = A[i] === B[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  for (let i = 0, j = 0; i < A.length && j < B.length;) if (A[i] === B[j]) m.set(s + j++, s + i++); else if (T[i + 1][j] >= T[i][j + 1]) i++; else j++;
  return m;
}
const WID = ['ultra thin', 'very thin', 'thin', 'semithick', 'thick', 'very thick', 'ultra thick'], DSH = ['dashed', 'dotted', 'densely dashed', 'loosely dashed', 'densely dotted', 'loosely dotted', 'dash dot', 'densely dash dot', 'dash dot dot', 'solid'];
const NAMED = /^(black|white|red|blue|green|cyan|magenta|yellow|orange|violet|purple|brown|pink|teal|gray|lightgray|darkgray|olive|lime)(!.+)?$/, PATN: Record<string, string> = { 'north east lines': 'cheo', 'north west lines': 'nguoc', crosshatch: 'caro', 'crosshatch dots': 'cham' };
/** tuỳ chọn của \draw → kiểu nét; phần không hiểu giữ ở x */
export function styleOf(opts: string, fill = false): { st: Style; v: Vals } {
  const st: Style = {}, v: Vals = {}, rest: string[] = [], hex = (c: string) => { const m = /^mau([0-9A-F]{6})$/.exec(c); return m ? `#${m[1].toLowerCase()}` : c; };
  for (const o of splitTop(opts).map((s) => s.trim()).filter(Boolean)) {
    const [k, ...r] = o.split('='), key = k.trim(), val = r.join('=').trim();
    if (!r.length) { if (WID.includes(key)) st.w = key; else if (DSH.includes(key)) st.d = key; else if (/^(mau[0-9A-F]{6})$/.test(key) || NAMED.test(key)) { if (fill) st.f = hex(key); else st.c = hex(key); } else if (/^[<>|]*-[<>|]*$|-(latex|stealth)$/i.test(key) && key !== '-') v.a = key; else rest.push(o); continue; }
    if (key === 'draw' || key === 'color') st.c = hex(val); else if (key === 'fill') st.f = hex(val.replace(/^([a-zA-Z0-9]+)!15$/, '$1').replace(/^black!10$/, 'black')); else if (key === 'fill opacity' || (fill && key === 'opacity')) st.fo = Number(val); else if (key === 'pattern' && PATN[val]) st.fp = PATN[val]; else if (key === 'pattern color') st.f = hex(val);
    else if (key === 'shorten <' && /^-[\d.]+cm$/.test(val)) v.e0 = -parseFloat(val); else if (key === 'shorten >' && /^-[\d.]+cm$/.test(val)) v.e1 = -parseFloat(val); else rest.push(o);
  }
  if (st.fp && !st.f) st.f = 'black'; if (rest.length) st.x = rest.join(', '); return { st, v };
}

const NUMP = (s: string) => { const x = num(s.replace(/^\{|\}$/g, '')); return Number.isFinite(x) ? x : null; };
interface Ctx { b: Builder; ids: Map<string, string>; pts: Map<string, Pt> }
/** \coordinate (A) at (...) → cách dựng điểm */
function coordOf(expr: string, c: Ctx): { d: string; r: string[]; v: Vals } | null {
  const id = (n: string) => c.ids.get(n.trim()), t = expr.trim(), d3 = is3d(c.b.f); let m: RegExpExecArray | null;
  const p = splitTop(t).map(NUMP); if ((p.length === 2 || p.length === 3) && p.every((x) => x !== null)) return { d: 'td', r: [], v: { x: p[0], y: p[1], z: p[2] ?? 0 } };
  const all = (ns: string[]) => { const r = ns.map(id); return r.every(Boolean) ? (r as string[]) : null; }; let r: string[] | null;
  if ((m = /^\$\s*\(([^()$]+)\)\s*!\s*([^!()]+)\s*!\s*\(([^()$]+)\)\s*\$$/.exec(t)) && (r = all([m[1], m[3]]))) { const k = NUMP(m[2]); if (k !== null) return { d: 'chia', r, v: { k, lock: 1 } }; const q = /^(-?[\d.]+)\s*:$/.exec(m[2]); void q; }
  if (!d3 && (m = /^\$\s*\(([^()$]+)\)\s*!\s*\(([^()$]+)\)\s*!\s*\(([^()$]+)\)\s*\$$/.exec(t)) && (r = all([m[2], m[1], m[3]]))) return { d: 'chan', r, v: {} };
  if (!d3 && (m = /^\$\s*\(([^()$]+)\)\s*!\s*1\s*!\s*(-?[\d.]+)\s*:\s*\(([^()$]+)\)\s*\$$/.exec(t)) && (r = all([m[3], m[1]]))) return { d: 'quay', r, v: { a: Number(m[2]), lock: 1 } };
  if ((m = /^\$\s*\(([^()$]+)\)\s*\+\s*\(([^()$]+)\)\s*-\s*\(([^()$]+)\)\s*\$$/.exec(t))) { const v = splitTop(m[2]).map(NUMP); if (!(v.length > 1 && v.every((x) => x !== null)) && (r = all([m[1], m[3], m[2]]))) return { d: 'tinhtien', r, v: {} }; }
  if ((m = /^\$\s*\(([^()$]+)\)\s*\+\s*\(([^()$]+)\)\s*\$$/.exec(t)) && (r = all([m[1]]))) { const v = splitTop(m[2]).map(NUMP); if ((v.length === 2 || v.length === 3) && v.every((x) => x !== null)) return { d: 'dich', r, v: { x: v[0], y: v[1], z: v[2] ?? 0 } }; }
  if ((m = /^intersection of (.+?)--(.+?) and (.+?)--(.+)$/.exec(t)) && (r = all(m.slice(1, 5)))) return { d: 'gtl', r, v: {} };
  if ((m = /^barycentric cs:(.+)$/.exec(t))) { const w = m[1].split(',').map((x) => x.split('=')); r = all(w.map((x) => x[0])); const k = w.map((x) => Number(x[1])); if (r && r.length === 3 && k.every((x) => x === k[0] && x)) return { d: 'trongtam', r, v: {} }; }
  return null;
}
/** toạ độ mô hình của một điểm đã biết vị trí trên giấy */
function unproject(f: Fig, p: Pt): V3 { const [x, y] = vectors(f), D = x[0] * y[1] - x[1] * y[0] || 1; return [(p[0] * y[1] - p[1] * y[0]) / D, (p[1] * x[0] - p[0] * x[1]) / D, 0]; }

/** một câu lệnh → đối tượng (null = giữ nguyên văn) */
function parseOne(s: string, c: Ctx): Omit<Obj, 'id'> | null {
  let m = /^\\(draw|fill|filldraw)\s*/.exec(s); if (!m) return null; const cmd = m[1]; let t = s.slice(m[0].length).replace(/;$/, '').trim(), opts = '';
  if (t[0] === '[') { const g = group(t, 0, '[', ']'); if (!g) return null; opts = g[0]; t = t.slice(g[1]).trim(); }
  if (cmd === 'filldraw') return null; const { st, v } = styleOf(opts, cmd === 'fill'), id = (n: string) => c.ids.get(n.trim());
  // điểm viết bằng số thì tạo điểm ẩn
  const at = (e: string): string | null => { const q = id(e); if (q) return q; const p = splitTop(e).map(NUMP); return p.length >= 2 && p.length <= 3 && p.every((x) => x !== null) ? c.b.free(p[0]!, p[1]!, p[2] ?? 0, undefined, true) : null; };
  if ((m = /^\(([^()]+)\)\s*circle\s*(?:\(\s*([\d.]+)\s*(?:cm)?\s*\)|\[\s*radius\s*=\s*([\d.]+)\s*(?:cm)?\s*\])$/.exec(t)) && !v.a) { const o = at(m[1]); return o ? { k: 'circ', r: [o], v: { r: Number(m[2] ?? m[3]) }, st } : null; }
  if ((m = /^\(([^()]+)\)\s*ellipse\s*\(\s*([\d.]+)\s*and\s*([\d.]+)\s*\)$/.exec(t)) && !is3d(c.b.f)) { const o = at(m[1]); return o ? { k: 'elip', r: [o], v: { a: Number(m[2]), b: Number(m[3]) }, st } : null; }
  if (/^\([^()]+\)(\s*--\s*(\([^()]+\)|cycle))+$/.test(t)) {
    const cyc = /cycle$/.test(t), names = [...t.matchAll(/\(([^()]+)\)/g)].map((x) => x[1]); if (cmd === 'fill' && !cyc) return null;
    const r = names.map(at); if (!r.every(Boolean)) return null; const q = r as string[];
    if (cyc) return q.length > 2 ? { k: 'poly', r: q, v: cmd === 'fill' ? { an: 1 } : {}, st: cmd === 'fill' && !st.f && !st.fp ? { ...st, f: 'black' } : st } : null;
    return q.length === 2 ? { k: 'seg', r: q, v, st } : { k: 'gap', r: q, v: {}, st };
  }
  if ((m = /^pic\s*\[([^\]]*)\]\s*\{\s*right angle\s*=\s*(.+?)--(.+?)--(.+?)\s*\}$/.exec(t))) { const r = m.slice(2, 5).map(id); const z = /angle radius\s*=\s*([\d.]+)\s*(mm|cm)/.exec(m[1]); return r.every(Boolean) ? { k: 'gv', r: r as string[], v: { s: z ? Number(z[1]) * (z[2] === 'cm' ? 10 : 1) : 2 }, st } : null; }
  if ((m = /^plot\s*\[([^\]]*)\]\s*\(\s*\\x\s*,\s*\{(.+)\}\s*\)$/.exec(t)) && c.b.f.kind === 'oxy') { const d = /domain\s*=\s*([^:,]+):([^:,]+)/.exec(m[1]), f = m[2].replace(/\\x/g, 'x').replace(/\(\s*([^()]+?)\s*\)\s*r\b/g, '($1)').replace(/([a-z]+)\(([^()]+?) r\)/g, '$1($2)'); if (/ r\b|\\/.test(f)) return null; const [a, b] = d ? [NUMP(d[1]), NUMP(d[2])] : [null, null]; return a === null || b === null ? null : { k: 'ham', r: [], v: { f, a, b, tc: 0 }, st }; }
  return null;
}

/** Áp mã `text` (người dùng vừa sửa) lên hình `f`, biết `old` là các dòng mã đã sinh từ `f`. */
export function applyCode(f0: Fig, old: Line[], text: string): Fig {
  const f = clone(f0), b = new Builder(f), pts = readTikz(text).pts, A = old.filter((l) => l.s.trim()), B = statements(text);
  const body = old.map((l) => l.s).join('\n'), As = statements(body), at = new Map<number, Line>(); let ln = 0; for (const l of old) { l.s.split('\n').forEach(() => at.set(ln++, l)); }
  const an = As.map((s) => norm(s.s)), bn = B.map((s) => norm(s.s)), M = match(an, bn), used = new Set(M.values()), tag = (i: number): Line => at.get(As[i].ln)!; void A;
  // số câu mỗi đối tượng chiếm, và câu nào bị đổi / mất
  const own = new Map<string, number[]>(); As.forEach((_, i) => tag(i)?.ids.forEach((id) => own.set(id, [...(own.get(id) ?? []), i])));
  const isLab = (i: number) => /^\\foreach\s*\\p/.test(As[i].s) || (/^\\(fill|path)/.test(As[i].s) && tag(i).ids.length === 1 && b.get(tag(i).ids[0])?.k === 'pt'), gone = As.map((_, i) => i).filter((i) => !used.has(i));
  const names = () => new Map(f.objs.filter((o) => o.k === 'pt').map((o) => [String(o.v.n), o.id])), ctx: Ctx = { b, ids: names(), pts };
  // 1. toạ độ các điểm
  const coord = (s: string) => /^\\coordinate\s*(?:\[[^\]]*\])?\s*\(([^()]+)\)\s*at\s*\(([\s\S]+)\)\s*;$/.exec(s), fresh = B.map((_, j) => j).filter((j) => !M.has(j)), left = new Set(fresh);
  const lost = new Set(gone.filter((i) => coord(As[i].s)).map((i) => tag(i).ids[0]));
  for (const j of fresh) {
    const m = coord(B[j].s); if (!m) continue; left.delete(j); const n = safeName(m[1]) || m[1]; let id = ctx.ids.get(m[1]);
    if (!id) { // đổi tên: cùng biểu thức với một câu vừa mất
      const i = gone.find((k) => { const q = coord(As[k].s); return q && lost.has(tag(k).ids[0]) && norm(q[2]) === norm(m[2]); }); if (i !== undefined) { id = tag(i).ids[0]; const o = b.get(id)!; ctx.ids.delete(String(o.v.n)); o.v = { ...o.v, n }; ctx.ids.set(n, id); lost.delete(id); continue; }
    }
    const q = coordOf(m[2], ctx), p = pts.get(m[1]), w = q ?? (p ? { d: 'ma', r: [], v: { s: m[2].trim(), x: unproject(f, p)[0], y: unproject(f, p)[1], z: 0 } } : null); if (!w) continue;
    if (id) { const o = b.get(id)!, keep: Vals = {}; for (const k of ['n', 'ch', 'te', 'g', 'lb', 'xa']) if (o.v[k] !== undefined) keep[k] = o.v[k]; if (w.r.includes(id)) continue; o.r = w.r; o.v = { d: w.d, ...w.v, ...keep }; lost.delete(id); }
    else { id = b.pt(w.d, w.r, { ...w.v, ch: 0, te: 0 }, n); b.get(id)!.v.n = n; ctx.ids.set(n, id); }
  }
  // điểm bị xoá khỏi mã
  const dead = new Set(lost);
  // 2. nhãn điểm
  for (const i of gone) if (isLab(i)) tag(i).ids.forEach((id) => { const o = b.get(id); if (o) o.v = { ...o.v, ch: 0, te: 0, lb: undefined }; });
  for (const j of fresh) {
    const m = /^\\foreach\s*\\p\s*(\/\s*\\g)?\s*in\s*\{([\s\S]*?)\}\s*\\(fill|path)\s*(?:\[([^\]]*)\])?\s*\(\\p\)\s*(circle\s*\(\s*[\d.]+\s*pt\s*\))?\s*(\+\s*\(\\g:\s*([\d.]+)\s*(mm|cm)?\s*\)\s*node\s*(?:\[[^\]]*\])?\s*\{\s*\$\\p\$\s*\})?\s*;$/.exec(B[j].s); if (!m) continue;
    const items = splitTop(m[2]).map((x) => x.split('/').map((y) => y.trim())); if (!items.every((x) => ctx.ids.has(x[0]))) continue; left.delete(j);
    const xa = m[7] ? Number(m[7]) * (m[8] === 'mm' ? 1 : 10) : 3;
    for (const [n, g] of items) { const o = b.get(ctx.ids.get(n)!)!; const was = gone.map((i) => (isLab(i) ? new RegExp(`[{,]\\s*${n.replace(/[^\w]/g, '\\$&')}\\s*/\\s*(-?[\\d.]+)`).exec(As[i].s)?.[1] : undefined)).find(Boolean); o.v = { ...o.v, ch: m[5] ? undefined : 0, te: m[6] ? undefined : 0 }; if (g !== undefined && g !== was) o.v.g = Number(g); if (xa !== 3) o.v.xa = xa; const c = m[4] ? styleOf(m[4]).st.c : undefined; o.st = c ? { ...o.st, c } : { ...o.st, c: undefined }; }
  }
  // 3. dòng đầu: tỉ lệ, đơn vị trục, tuỳ chọn thêm
  for (const j of fresh) {
    if (/^\\end\{tikzpicture\}/.test(B[j].s)) { left.delete(j); continue; }
    const m = /^\\begin\{tikzpicture\}\s*(?:\[([\s\S]*)\])?$/.exec(B[j].s); if (!m) { if (/^\\definecolor\{mau[0-9A-F]{6}\}/.test(B[j].s)) left.delete(j); continue; } left.delete(j); const rest: string[] = [];
    for (const o of splitTop(m[1] ?? '').map((x) => x.trim()).filter(Boolean)) { const [k, ...r] = o.split('='), w = r.join('=').trim(), key = k.trim(); if (key === 'scale' && Number(w) > 0) f.scale = Number(w); else if ((key === 'x' || key === 'y') && f.kind === 'oxy' && /^[\d.]+cm$/.test(w)) f.ax = { ...f.ax, [key === 'x' ? 'ux' : 'uy']: parseFloat(w) }; else if (/^(font|line join|line cap|>|x|y|z)$/.test(key) && !(key === 'font' && w !== '\\footnotesize')) continue; else rest.push(o); }
    f.hx = rest.join(', ') || undefined;
  }
  // 4. các nét: đối tượng có câu bị đổi
  const drop = new Set<string>(), hit = new Map<string, number[]>(); for (const i of gone) if (!coord(As[i].s) && !isLab(i)) tag(i).ids.forEach((id) => hit.set(id, [...(hit.get(id) ?? []), i]));
  // câu mới gắn với đối tượng vừa mất câu ở đúng chỗ đó
  const prevOld = (j: number) => { for (let k = j - 1; k >= 0; k--) if (M.has(k)) return M.get(k)!; return -1; }, where = new Map<number, string | null>();
  for (const j of [...left].sort((x, y) => x - y)) { const p = prevOld(j), i = gone.find((g) => g > p && !isLab(g) && !coord(As[g].s) && tag(g).ids.length === 1 && ![...where.values()].includes(tag(g).ids[0])); where.set(j, i === undefined ? null : tag(i).ids[0]); }
  const raw = (s: string): Omit<Obj, 'id'> => ({ k: 'raw', r: [], v: { s }, st: {} });
  const place = (o: Omit<Obj, 'id'>, before: string | null): void => { const id = b.add(o.k, o.r, o.v, o.st), x = f.objs.pop()!; void id; const i = before ? f.objs.findIndex((z) => z.id === before) : -1; if (i >= 0) f.objs.splice(i, 0, x); else f.objs.push(x); };
  for (const [id, is] of hit) {
    if (id === '#truc') { // trục sửa tay: tắt trục tự sinh, giữ các câu của trục thành lệnh nguyên văn
      const js = [...left].filter((j) => where.get(j) === id); f.ax = { ...f.ax, on: false }; const keep = (own.get(id) ?? []).filter((i) => !is.includes(i)).map((i) => As[i].s); place(raw([...keep, ...js.map((j) => B[j].s)].join('\n')), f.objs.find((o) => o.k !== 'pt')?.id ?? null); js.forEach((j) => left.delete(j)); continue;
    }
    const o = b.get(id); if (!o) continue; const js = [...left].filter((j) => where.get(j) === id), total = own.get(id)!.length;
    if (total === 1 && js.length === 1) { // một câu ↔ một câu: chỉ đổi kiểu thì giữ đối tượng
      const s = B[js[0]].s, was = As[is[0]].s, cut = (x: string) => { const h = /^\\\w+\s*/.exec(x)?.[0] ?? '', t = x.slice(h.length); const g = t[0] === '[' ? group(t, 0, '[', ']') : null; return g ? { o: g[0], p: norm(h + t.slice(g[1])) } : { o: '', p: norm(x) }; }, a = cut(was), z = cut(s); left.delete(js[0]);
      if (a.p === z.p && ['seg', 'poly', 'gap', 'circ', 'cung', 'quat', 'gv', 'cau', 'vanh'].includes(o.k)) { const q = styleOf(z.o, /^\\fill/.test(s)), x = q.st.x?.split(',').map((y) => y.trim()).filter((y) => y && y !== 'even odd rule').join(', '); o.st = { ...q.st, x: x || undefined }; if (o.k === 'seg') o.v = { ...o.v, a: q.v.a, e0: q.v.e0, e1: q.v.e1 }; continue; }
      const n = parseOne(s, ctx) ?? raw(s); drop.add(id); place(n, id); continue;
    }
    if (!js.length && is.length === total) { drop.add(id); continue; } // xoá hẳn
    drop.add(id); const keep = own.get(id)!.filter((i) => !is.includes(i)).map((i) => ({ i, s: As[i].s })), list = [...keep, ...js.map((j, k) => ({ i: (is[k] ?? is[is.length - 1]) + 0.5, s: B[j].s }))].sort((x, y) => x.i - y.i); js.forEach((j) => left.delete(j));
    if (/^\\begin\{scope\}/.test(As[own.get(id)![0]].s) || list.length === 1) place(raw(list.map((x) => x.s).join('\n')), id); else for (const x of list) place(parseOne(x.s, ctx) ?? raw(x.s), id);
  }
  // 5. câu hoàn toàn mới
  for (const j of [...left].sort((x, y) => x - y)) place(parseOne(B[j].s, ctx) ?? raw(B[j].s), null);
  // điểm mất khỏi mã: bỏ nếu không còn ai dùng
  f.objs = f.objs.filter((o) => !drop.has(o.id)); const need = new Set(f.objs.flatMap((o) => [...o.r, ...(o.v.dt ?? []), ...(o.v.mp ?? [])])); f.objs = f.objs.filter((o) => !dead.has(o.id) || need.has(o.id));
  // điểm phải đứng sau những điểm nó dựa vào
  const seen = new Set<string>(), sorted: Obj[] = [], by = new Map(f.objs.map((o) => [o.id, o])), go = (o: Obj) => { if (seen.has(o.id)) return; seen.add(o.id); o.r.forEach((r) => { const x = by.get(r); if (x) go(x); }); sorted.push(o); }; f.objs.forEach(go); f.objs = sorted;
  void colorName; return f;
}
/** điểm đặt bằng biểu thức gõ tay: tính lại vị trí theo mã hiện tại (biểu thức có thể dựa vào điểm khác) */
export function refreshMa(f: Fig, code: string): Fig {
  if (!f.objs.some((o) => o.k === 'pt' && o.v.d === 'ma')) return f; const pts = readTikz(code).pts; let ch = false;
  const objs = f.objs.map((o) => { const p = o.k === 'pt' && o.v.d === 'ma' ? pts.get(String(o.v.n)) : undefined; if (!p) return o; const [x, y] = unproject(f, p); if (Math.abs(x - o.v.x) < 1e-4 && Math.abs(y - o.v.y) < 1e-4) return o; ch = true; return { ...o, v: { ...o.v, x, y } }; }); return ch ? { ...f, objs } : f;
}
