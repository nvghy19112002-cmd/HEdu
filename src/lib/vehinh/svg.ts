// Nét đã đọc từ TikZ → chuỗi SVG (khung vẽ, ảnh thu nhỏ, xuất ảnh dùng chung). Đơn vị: cm × k px, trục y lật lại.
import { boundsOf, PT, type Prim, type Pt, type Seg } from './read';

const f = (x: number) => (Math.round(x * 100) / 100).toString();
export function dOf(path: readonly Seg[], k: number): string {
  let s = ''; const p = (q: Pt) => `${f(q[0] * k)} ${f(-q[1] * k)}`;
  for (const c of path) s += c[0] === 'Z' ? 'Z' : c[0] === 'C' ? `C${p(c[1])} ${p(c[2])} ${p(c[3])}` : `${c[0]}${p(c[1])}`;
  return s;
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** đầu mũi tên tại `p` hướng `d` (đơn vị); trả nét vẽ và độ lùi của thân */
function tip(kind: string, p: Pt, d: Pt, lw: number, col: string, k: number): { s: string; back: number } {
  const u = PT, n: Pt = [-d[1], d[0]], at = (a: number, b: number): Pt => [p[0] + d[0] * a + n[0] * b, p[1] + d[1] * a + n[1] * b];
  const poly = (l: Pt[]) => `<path d="${dOf([['M', l[0]], ...l.slice(1).map((q) => ['L', q] as Seg), ['Z']], k)}" fill="${col}"/>`;
  const line = (l: Pt[]) => `<path d="${dOf([['M', l[0]], ...l.slice(1).map((q) => ['L', q] as Seg)], k)}" fill="none" stroke="${col}" stroke-width="${f(lw * PT * k)}"/>`;
  const w = 0.28 + 0.3 * lw;
  if (kind === '|') return { s: line([at(0, 2 * u + lw * u), at(0, -2 * u - lw * u)]), back: 0 };
  if (/^(latex|Latex|Triangle|triangle)/.test(kind)) return { s: poly([at(0, 0), at(-10 * w * u, 3.75 * w * u), at(-10 * w * u, -3.75 * w * u)]), back: 9 * w * u };
  if (/^[Ss]tealth/.test(kind)) return { s: poly([at(0, 0), at(-8 * w * u, 4 * w * u), at(-5 * w * u, 0), at(-8 * w * u, -4 * w * u)]), back: 5 * w * u };
  const a = (1.4 + 1.6 * lw) * u; // mũi tên kiểu "to" mặc định của TikZ
  return { s: line([at(-a, a), at(0, 0), at(-a, -a)]), back: 0 };
}

const PAT: Record<string, (c: string, t: number) => string> = {
  'north east lines': (c, t) => `<path d="M0 ${t}L${t} 0M${-t / 4} ${t / 4}L${t / 4} ${-t / 4}M${t * 0.75} ${t * 1.25}L${t * 1.25} ${t * 0.75}" stroke="${c}" stroke-width="${t * 0.12}"/>`,
  'north west lines': (c, t) => `<path d="M0 0L${t} ${t}M${-t / 4} ${t * 0.75}L${t / 4} ${t * 1.25}M${t * 0.75} ${-t / 4}L${t * 1.25} ${t / 4}" stroke="${c}" stroke-width="${t * 0.12}"/>`,
  crosshatch: (c, t) => `<path d="M0 0L${t} ${t}M0 ${t}L${t} 0" stroke="${c}" stroke-width="${t * 0.12}"/>`,
  grid: (c, t) => `<path d="M0 0H${t}M0 0V${t}" stroke="${c}" stroke-width="${t * 0.2}"/>`,
  'horizontal lines': (c, t) => `<path d="M0 ${t / 2}H${t}" stroke="${c}" stroke-width="${t * 0.12}"/>`,
  'vertical lines': (c, t) => `<path d="M${t / 2} 0V${t}" stroke="${c}" stroke-width="${t * 0.12}"/>`,
  dots: (c, t) => `<circle cx="${t / 2}" cy="${t / 2}" r="${t * 0.15}" fill="${c}"/>`,
  'crosshatch dots': (c, t) => `<circle cx="${t / 4}" cy="${t / 4}" r="${t * 0.14}" fill="${c}"/><circle cx="${t * 0.75}" cy="${t * 0.75}" r="${t * 0.14}" fill="${c}"/>`,
};

/** thân SVG (không gồm thẻ <svg>); `id` = tiền tố cho định danh trong trang; `lwMin` = nét mảnh nhất (px) */
export function svgBody(prims: readonly Prim[], k: number, id: string, lwMin = 0): string {
  const defs = new Map<string, string>(); let out = '', open = 0, clip: Seg[][] | undefined;
  const mk = (key: string, body: (n: string) => string) => { let n = defs.get(key)?.match(/id="([^"]+)"/)?.[1]; if (!n) { n = `${id}${defs.size}`; defs.set(key, body(n)); } return n; };
  for (const p of prims) {
    if (!p.path) continue;
    if (p.clip !== clip) {
      out += '</g>'.repeat(open); open = 0; clip = p.clip;
      for (const c of clip ?? []) { const d = dOf(c, k); out += `<g clip-path="url(#${mk(`c${d}`, (n) => `<clipPath id="${n}"><path d="${d}"/></clipPath>`)})">`; open++; }
    }
    if (p.stroke) {
      const lw = Math.max(lwMin, (p.sw ?? 0.4) * PT * k); let path = p.path.slice() as Seg[], heads = '';
      const end = (s: Seg): Pt => (s[0] === 'C' ? s[3] : s[0] === 'Z' ? [0, 0] : s[1]);
      const dir = (a: Pt, b: Pt): Pt => { const x = a[0] - b[0], y = a[1] - b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
      if (p.a1 && path.length > 1) { const s = path[path.length - 1], q = end(path[path.length - 2]); if (s[0] !== 'Z' && s[0] !== 'M') { const e = end(s), from = s[0] === 'C' ? (Math.hypot(s[2][0] - e[0], s[2][1] - e[1]) > 1e-6 ? s[2] : s[1]) : q, d = dir(e, from), t = tip(p.a1, e, d, p.sw ?? 0.4, p.stroke, k); heads += t.s; const b: Pt = [e[0] - d[0] * t.back, e[1] - d[1] * t.back]; path[path.length - 1] = s[0] === 'C' ? ['C', s[1], s[2], b] : ['L', b]; } }
      if (p.a0 && path.length > 1 && path[0][0] === 'M') { const a = path[0][1] as Pt, s = path[1], from: Pt = s[0] === 'C' ? s[1] : end(s), d = dir(a, from), t = tip(p.a0, a, d, p.sw ?? 0.4, p.stroke, k); heads += t.s; path = [['M', [a[0] - d[0] * t.back, a[1] - d[1] * t.back]], ...path.slice(1)]; }
      out += `<path d="${dOf(path, k)}" fill="none" stroke="${p.stroke}" stroke-width="${f(lw)}"${p.dash ? ` stroke-dasharray="${p.dash.map((x) => f(Math.max(x, 0.4) * PT * k)).join(' ')}"` : ''}${p.so !== undefined ? ` stroke-opacity="${p.so}"` : ''}/>${heads}`;
      continue;
    }
    let fill = p.fill ?? 'none';
    if (p.pat) { const [n, c] = p.pat.split('|'), t = 3.2 * PT * k, g = PAT[n] ?? PAT['north east lines']; fill = `url(#${mk(`p${p.pat}`, (i) => `<pattern id="${i}" width="${f(t)}" height="${f(t)}" patternUnits="userSpaceOnUse">${g(c, t)}</pattern>`)})`; }
    else if (p.grad) { const g = p.grad, key = `g${JSON.stringify(g)}`; fill = `url(#${mk(key, (i) => (g.t === 'ball' ? `<radialGradient id="${i}" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="${g.c[0]}"/><stop offset="1" stop-color="#000"/></radialGradient>` : `<linearGradient id="${i}"${g.t === 'v' ? ' x2="0" y2="1"' : ''}><stop offset="0" stop-color="${g.c[0]}"/><stop offset="1" stop-color="${g.c[1]}"/></linearGradient>`))})`; }
    out += `<path d="${dOf(p.path, k)}" fill="${fill}"${p.eo ? ' fill-rule="evenodd"' : ''}${p.fo !== undefined ? ` fill-opacity="${p.fo}"` : ''}/>`;
  }
  out += '</g>'.repeat(open);
  return (defs.size ? `<defs>${[...defs.values()].join('')}</defs>` : '') + out;
}

/** ảnh thu nhỏ: chữ viết bằng <text> thường (bỏ dấu $), vừa khít khung w × h px */
export function thumb(prims: readonly Prim[], w: number, h: number, id: string, text = false): string {
  const b = boundsOf(prims); if (!b) return '';
  const bw = Math.max(0.2, b[2] - b[0]), bh = Math.max(0.2, b[3] - b[1]), k = Math.min((w - 6) / bw, (h - 6) / bh, 60);
  const cx = ((b[0] + b[2]) / 2) * k, cy = (-(b[1] + b[3]) / 2) * k;
  const t = text ? prims.filter((p) => p.text).map((p) => { const q = p.text!; return `<text x="${f(q.p[0] * k + (0.5 - q.ax) * 9)}" y="${f(-q.p[1] * k + 3.5 + (0.5 - q.ay) * 11)}" font-size="10" text-anchor="middle" fill="${q.c}">${esc(q.tex.replace(/[$\\{}]/g, '').slice(0, 6))}</text>`; }).join('') : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${f(cx - w / 2)} ${f(cy - h / 2)} ${w} ${h}" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${svgBody(prims, k, id, 0.9)}${t}</svg>`;
}
