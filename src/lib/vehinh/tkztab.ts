// Vẽ xem trước bảng tkz-tab (\tkzTabInit, \tkzTabLine, \tkzTabVar) thành nét và chữ cho khung vẽ.
import { splitTop, textSize, type Prim, type Pt } from './read';

export interface TabIn { ln: number; opts: string; rows: string; cols: string; lines: { ln: number; k: 'line' | 'var'; s: string }[] }

/** `set` ghi các nút (Nij) của tkz-tab: đường dọc i, đường kẻ ngang j */
export function tabPrims(t: TabIn, set?: (name: string, p: Pt) => void): Prim[] {
  const out: Prim[] = [];
  const opt = (k: string, d: number) => { const m = new RegExp(`(?:^|,)\\s*${k}\\s*=\\s*([\\d.]+)`).exec(t.opts); return m ? Number(m[1]) : d; };
  const lgt = opt('lgt', 2), esp = opt('espcl', 2), dl = opt('deltacl', 0.5), cadre = !/nocadre(?!\s*=\s*false)/.test(t.opts);
  const rows = splitTop(t.rows).map((r) => { const k = r.lastIndexOf('/'); return { n: r.slice(0, k).trim(), h: Number(r.slice(k + 1)) || 1 }; });
  const cols = splitTop(t.cols).map((c) => c.trim());
  const W = lgt + 2 * dl + esp * (cols.length - 1), X = (i: number) => lgt + dl + esp * i;
  const top: number[] = [0]; rows.forEach((r) => top.push(top[top.length - 1] - r.h));
  const line = (ln: number, a: Pt, b: Pt, x: Partial<Prim> = {}) => out.push({ ln, path: [['M', a], ['L', b]], stroke: '#000000', sw: 0.4, ...x });
  const text = (ln: number, p: Pt, tex: string, bg = false) => { if (tex.trim()) out.push({ ln, text: { p, tex: tex.trim(), ax: 0.5, ay: 0.5, pt: 10, c: '#000000', pad: 1.5, bf: bg ? '#ffffff' : undefined } }); };
  const H = top[top.length - 1];
  if (cadre) out.push({ ln: t.ln, path: [['M', [0, 0]], ['L', [W, 0]], ['L', [W, H]], ['L', [0, H]], ['Z']], stroke: '#000000', sw: 0.4 });
  for (let i = 1; i < rows.length; i++) line(t.ln, [0, top[i]], [W, top[i]]);
  line(t.ln, [lgt, 0], [lgt, H]);
  rows.forEach((r, i) => text(t.ln, [lgt / 2, (top[i] + top[i + 1]) / 2], r.n));
  if (set) cols.forEach((_, i) => top.forEach((y, j) => set(`N${i + 1}${j}`, [X(i), y])));
  cols.forEach((c, i) => text(t.ln, [X(i), (top[0] + top[1]) / 2], c));
  const bars = (ln: number, x: number, r: number) => { line(ln, [x - 0.04, top[r]], [x - 0.04, top[r + 1]]); line(ln, [x + 0.04, top[r]], [x + 0.04, top[r + 1]]); };

  const hatch = (ln: number, i: number, a: number, b: number) => out.push({ ln, path: [['M', [X(i), a]], ['L', [X(i + 1), a]], ['L', [X(i + 1), b]], ['L', [X(i), b]], ['Z']], pat: 'north west lines|#808080' });
  t.lines.forEach((l, li) => {
    const r = li + 1; if (r >= rows.length) return;
    const y0 = top[r], y1 = top[r + 1], mid = (y0 + y1) / 2;
    if (l.k === 'line') {
      splitTop(l.s).forEach((raw, k) => {
        const s = raw.trim(), x = lgt + dl + (esp * k) / 2;
        if (!s) return;
        if (k % 2 === 1) { if (s === 'h') hatch(l.ln, (k - 1) / 2, y0, y1); else text(l.ln, [x, mid], /\$/.test(s) ? s : `$${s}$`); return; }
        if (s === 'z' || s === 't') line(l.ln, [x, y0], [x, y1], { dash: [0.4, 2] });
        if (s === 'd') bars(l.ln, x, r);
        else if (s === 'z') text(l.ln, [x, mid], '$0$', true);
        else if (s !== 't') text(l.ln, [x, mid], /\$/.test(s) ? s : `$${s}$`);
      });
      return;
    }
    // hàng biến thiên
    interface V { x: number; y: number; w: number }
    let prev: V | null = null;
    const put = (x: number, sg: string, tex: string, side: number): V => { const [w, h] = textSize(tex, 10), y = sg === '+' ? y0 - h / 2 - 0.12 : y1 + h / 2 + 0.12, cx = x + side * (w / 2 + 0.12); text(l.ln, [cx, y], tex); return { x: cx, y, w: w / 2 + 0.12 }; };
    const go = (b: V) => { if (prev) { const dx = b.x - b.w - prev.x - prev.w; if (dx > 0.1) line(l.ln, [prev.x + prev.w, prev.y + (b.y - prev.y) * 0.06], [b.x - b.w, b.y - (b.y - prev.y) * 0.06], { a1: '>' }); } };
    splitTop(l.s).forEach((raw, k) => {
      const p = splitTop(raw, '/').map((z) => z.trim()), sg = p[0], x = X(k);
      if (!sg || sg === 'R') return;
      const m = /^([+-]?)(D|C|V|DH|H|CH|DC|CD)?([+-]?)$/.exec(sg);
      if (!m) return;
      if (!m[2]) { const v = put(x, m[1], p[1] ?? '', 0); go(v); prev = v; return; }
      if (m[2].includes('D')) bars(l.ln, x, r);
      if (m[1]) { const v = put(x, m[1], p[1] ?? '', m[2].includes('D') ? -1 : 0); go(v); prev = v; }
      if (m[2].includes('H')) { hatch(l.ln, k, y0, y1); prev = null; return; }
      if (m[3]) prev = put(x, m[3], (m[1] ? p[2] : p[1]) ?? '', 1); else if (m[2].includes('D')) prev = null;
    });
  });
  return out;
}
