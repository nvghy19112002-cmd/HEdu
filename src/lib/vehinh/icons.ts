// Biểu tượng công cụ: chạy chính công cụ đó trên một hình mẫu nhỏ rồi thu lại — nét có sẵn màu chữ, nét vừa dựng màu nhấn.
import { codeOf } from './emit';
import { readTikz, type Prim } from './read';
import { Builder, newFig, type FigId } from './scene';
import { boundsOf, type Pt } from './read';
import { svgBody } from './svg';
import { prism } from './tools';
import { steps, toolOf, type Tool } from './tools';

/** chỗ bấm mẫu: mỗi bước một mục; toạ độ cách nhau dấu phẩy, nhiều điểm cách nhau dấu cách */
const DEF2: Record<string, string> = { p: '0,0|3,1.2|1.2,2.6|3.2,3|0.3,1.4|2.5,3.2', l: '0,0 4,0|0.4,1.6 3.4,3', T: '0,0 4,0 1.4,3', f: '0,0 4,0 4,3|', P: '0,0.4 2,-0.5 3.6,0.8 2.6,2.8 0.6,2.6', c: '0,0,1.6|4.2,0.3,1', O: '0.2,0.2 1.6,0.5 0.8,1.9', q: '1,1', h: '1,2.6', g: 'x', s: 'k', t: 't' };
const S2: Record<string, string> = {
  duongcao: 'p1.4,2.8|l0,0 4,0', trungtuyen: 'p0.8,2.8|l0,0 4,0', vuonggoc: 'p1.6,2|l0,0 4,0', songsong: 'p1.6,1.9|l0,0 4,0.6', chanvg: 'p1.4,2.6|l0,0 4,0', phangiac: 'p3.6,0|p0,0|p2.2,2.8', tieptuyen: 'p4,0|c0,0,1.6', cung3: 'p0,0|p1.8,1.5|p3.8,0', nuatron: 'p0,0|p3.6,0', dagiacdeu: 'p0,0|p1.8,0', cungtron: 'p0,0|p3,0|h1,2.6', hinhquat: 'p0,0|p3,0|h1,2.6',
  gocvuong: 'p3,0|p0,0|p0,3', goc: 'p3,0|p0,0|p2,2.6', gocdo: 'p3,0|p0,0|p2,2.6', haigoc: 'p2,0|p0,0|p1.4,1.6|p4.6,0|p2.6,0|p4,1.6', dxtruc: 'O0,0 1.4,0.3 0.5,2|l2,-0.4 2,2.6', dxtam: 'O0,0 1.4,0.3 0.5,1.8|p2,1', tinhtien: 'O0,0 1.2,0.2 0.5,1.6|p2,2.4|p4.2,2.8', quay: 'O2,0 3.6,0 2.8,1.2|p0,0', vitu: 'O1,0.4 2,0.4 1.6,1.4|p0,0', chieuvg: 'O0.6,1.2 3,1.8 1.6,3|l0,0 4,0', chieuss: 'O0.4,1.4 2,1.8 1,3|l3.4,3 4,1.8|l0,0 4.2,0', dagiacbang: 'O0,0 1.6,0.2 0.7,1.8|p2.6,0.6', tongvt: 'l0,0 2.4,0.4|l2.8,1 3.4,2.8', hieuvt: 'l0,0 2.6,0.4|l0.4,1.4 1.4,3', kvt: 'l0,0 1.8,1', giaodiem: 'l0,0 4,2.6|l0,2.4 4,0.2', nuamatphang: 'l0,0 4,2.6|h3.4,0', bkdoan: 'p1.4,1.4|l3.4,0 4.6,1', tamdiem: 'p0,0|p1.8,0.6', parabol: 'p0,0', trungtruc: 'l0,0 4,0', tiadoi: 'p2,1|p4,1.8', gap: 'P0,0 1.2,2.4 2.4,0.4 3.8,2.6', netcong: 'P0,0 1.2,2.2 2.6,0.4 3.8,2.6', dodai: 'l0,0 4,0', bangnhau: 'l0,0 4,1.6', chian: 'l0,0 4,1.6', chiak: 'l0,0 4,1.6', trungdiem: 'l0,0 4,1.6',
};
const S3: Record<string, string> = {
  vgmat: 'p0,0,2.6|f-2,-2,0 2,-2,0 2,2,0 -2,2,0', giaotuyen: 'f-2,-2,0 2,-2,0 2,2,0 -2,2,0|f0,-1.6,-1 0,1.6,-1 0,1.6,1.8 0,-1.6,1.8', vgchung: 'l-1.6,-2,0 1.6,-2,0|l0,-2,2.6 0,2,2.6', chieumatp: 'p0,0,2.4|f-2,-2,0 2,-2,0 2,2,0 -2,2,0', duongcatmat: 'l0,-1,2 0,1.2,-1.4|f-2,-2,0 2,-2,0 2,2,0 -2,2,0', matss: 'p0,0,1.8|f-1.6,-2,0 1.6,-2,0 1.6,2,0 -1.6,2,0', matvg: 'p0,0,0|l0,-0.2,-1.8 0,0.2,1.8', mp3: 'p1,-1.6,0|p1,1.6,0|p-1.6,0.4,0.8', tomat: 'f-1.6,-2,0 1.6,-2,0 1.6,2,0 -1.6,2,0', matche: 'f-1.6,-2,0 1.6,-2,0 1.6,2,0 -1.6,2,0',
  thietdien: '#1,-1,0.2|1,0.1,2|-0.2,1,2', lapphuong: 'p1,-1,0|p1,1,0', tudiendeu: 'p1,-1.2,0|p1,1.2,0', langtru: 'P1,-1.2,0 1,1,0 -1.2,0.2,0', hinhchop: 'P1,-1.4,0 1,1.2,0 -1.2,1.4,0 -1.2,-1.2,0', dxmat: 'p0,0,1.6|f-2,-2,0 2,-2,0 2,2,0 -2,2,0', chieumat: 'O0,-1.2,2 0,1.2,2.4 -0.6,0,1.4|f-2,-2,0 2,-2,0 2,2,0 -2,2,0', cssmat: 'O0,-1.2,2 0,0.8,2.2 -0.6,0,1.4|l1,1.8,2.4 1,2.4,0.6|f-2,-2.4,0 2,-2.4,0 2,2.4,0 -2,2.4,0', duongngan: '#1,-0.6,1.6|-0.6,1,0.5',
};
const G = (d: string, a = '', t = '') => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.5"/>${a ? `<path d="${a}" fill="none" stroke="var(--vh-nhan)" stroke-width="1.6"/>` : ''}${t}`;
const T = (x: number, y: number, s: string, z = 11, c = 'currentColor') => `<text x="${x}" y="${y}" font-size="${z}" font-family="Cambria, 'Times New Roman', serif" font-style="italic" text-anchor="middle" fill="${c}">${s}</text>`;
/** biểu tượng vẽ tay (khung 28×22) cho các nút không phải công cụ dựng hình */
export const HAND: Record<string, string> = {
  chon: '<path d="M9 3v14.5l3.8-3.4 2.5 5.4 2.6-1.2-2.5-5.2h5.1z" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  but: G('M6 19l1.3-4.6L18.6 3.1a1.8 1.8 0 0 1 2.6 0l.8.8a1.8 1.8 0 0 1 0 2.6L10.7 17.8z', 'M16.4 5.4l3.4 3.4'), tay: G('M12 19h11M6 14.4L15.6 4.8a1.8 1.8 0 0 1 2.5 0l4 4a1.8 1.8 0 0 1 0 2.5L14.4 19h-4z', 'M11 9.4l6.6 6.6'),
  mau: G('M4 18L10 5l7 13z', 'M16 8h8v8h-6.3'), dothi: G('M3 18h22M7 21V2', 'M4 17c5 0 6-12 9.500-12S17 15 24 5'), mien: G('M3 18h22M7 21V2', 'M7 6l13 12M11 9.700V18M15 13.400V18'), pt: G('M3 4h8M3 9h6', '', T(17, 17, 'ax+b', 11, 'var(--vh-nhan)')), lg: G('M14 2.500a8.500 8.500 0 1 0 0 17a8.500 8.500 0 1 0 0-17M3 11h22M14 1v20', 'M14 11l6-6v6'), dovat: G('M4 20V11l6-5 6 5v9z', 'M21 20v-6M21 14a3.500 3.500 0 1 0 0-7a3.500 3.500 0 1 0 0 7'), truc: G('M4 17h20l-3-2.500M24 17l-3 2.500M8 21V2L5.500 5M8 2l2.500 3', 'M12 15.500v3M16 15.500v3M20 15.500v3M6.500 13h3M6.500 9h3'),
  chu: G('', '', T(9, 16, 'A', 16) + T(20, 16, 'x²', 13, 'var(--vh-nhan)')), traihinh: G('M10 8h7v7h-7z', 'M10 8V2h7v6M10 15v6h7v-6M3 8h7v7H3zM17 8h7v7h-7z'), tachmp: G('M3 15l5-7h9l-5 7z', 'M17 3h8v8h-8zM12 5h3'), tachkhoi: G('M4 19V11h9v8z', 'M8 8l3-4h9l-3 4zM8 8h9'), dayquan: G('M8 5v12M20 5v12M8 5a6 2 0 1 0 12 0a6 2 0 1 0-12 0M8 17a6 2 0 0 0 12 0', 'M8 14c4 3 9 1 12-3M8 9c4 3 9 1 12-3'), dientich: G('M3 18h22M7 21V2M5 9c6-9 10 8 18-4', 'M9 7v11M12.500 9v9M16 10v8M19.500 9v9'), dodai: G('M4 14h20M4 11v6M24 11v6', '', T(14, 9, 'a', 11, 'var(--vh-nhan)')), bangnhau: G('M3 17L25 6', 'M12 8l3.500 7M14.500 7l3.500 7'),
};
const cache = new Map<string, string>();
/** ruột SVG (viewBox 0 0 28 22) của công cụ `id` trên trang `kind` */
export function toolIcon(id: string, kind: FigId): string {
  if (HAND[id]) return HAND[id]; const d3 = kind === 'kg' || kind === 'oxyz', key = `${id}${d3 ? 3 : 2}`; const old = cache.get(key); if (old !== undefined) return old;
  const t = toolOf(id); let s = ''; if (t) try { s = draw(t, d3); } catch { s = ''; }
  cache.set(key, s); return s;
}
export function sample(t: Tool, d3: boolean): { b: Builder; picks: string[][]; base: Set<string> } | null {
  const f = newFig(d3 ? 'kg' : t.on === 'o' ? 'oxy' : 'phang'), b = new Builder(f); f.ax.on = false;
  const sp = ((d3 && S3[t.id]) || S2[t.id] || '').split('|').filter(Boolean), need = steps(t), n: Record<string, number> = {}, picks: string[][] = [], P = (s: string) => { const [x, y, z] = s.split(',').map(Number); return b.free(x, d3 && z === undefined ? y * 0.9 - 1 : y, z ?? 0); };
  if (sp[0]?.[0] === '#') { const c = [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, y]) => b.free(x, y, 0)), u = c.map((x) => b.pt('dich', [x], { z: 2 })); prism(b, c, u); sp[0] = `p${sp[0].slice(1)}`; if (sp[1]) sp[1] = `p${sp[1]}`; if (sp[2]) sp[2] = `p${sp[2]}`; }
  for (let i = 0; i < need.length; i++) {
    const k = need[i] === 'o' ? 'O' : need[i], q = sp[i], kk = q ? q[0] : k, raw = q ? q.slice(1) : (DEF2[k] ?? '').split('|')[n[k] ?? 0] ?? (DEF2[k] ?? '').split('|')[0]; n[k] = (n[k] ?? 0) + 1; const l = kk === 'c' ? [] : raw.split(' ').filter(Boolean).map((x) => (/,/.test(x) && kk !== 'q' ? P(x) : x));
    if (kk === 'c') { const [x, y, r] = raw.split(',').map(Number); picks.push([b.add('circ', [b.free(x, y)], { r })]); }
    else if (kk === 'l') { const s = b.add('seg', l); picks.push(need[i] === 'o' ? [s, ...l] : l); } else if (kk === 'T') { b.add('poly', l); picks.push(l); } else if (kk === 'f') { b.add('poly', l); picks.push(l); } else if (kk === 'O') picks.push([b.add('poly', l)]);
    else if (kk === 'g') picks.push([b.add('ham', [], { f: 'x^2/2-1', tc: 0 })]); else if (kk === 's' || kk === 't') { const o = b.free(0, 0, 0), s = b.pt('dich', [o], { z: 2.6 }); picks.push([b.add('tron', [o, s], { r1: 1.2, r2: 1.2 })]); } else picks.push(kk === 'q' ? ['1,1,0'] : l);
  }
  return { b, picks, base: new Set(f.objs.map((o) => o.id)) };
}
function draw(t: Tool, d3: boolean): string {
  const s = sample(t, d3); if (!s) return ''; const { b, picks, base } = s, v = Object.fromEntries((t.ask ?? []).map((a) => [a.k, a.d])); t.make(b, picks, v);
  const f = b.f; for (const o of f.objs) if (o.k === 'pt') o.v = { ...o.v, te: 0 }; else { o.v = { ...o.v, lb: undefined, do: undefined, n: o.k === 'mp' ? undefined : o.v.n }; if (o.k === 'gv') o.v.s = 4; if (o.k === 'goc') o.v.s = Number(o.v.s ?? 4) * 2; }
  const c = codeOf(f), { prims } = readTikz(c.text), W = 28, H = 22, B = boundsOf(prims); if (!B) return '';
  const k = Math.min((W - 3) / Math.max(0.2, B[2] - B[0]), (H - 3) / Math.max(0.2, B[3] - B[1])), dx = W / 2 - ((B[0] + B[2]) / 2) * k, dy = H / 2 + ((B[1] + B[3]) / 2) * k;
  const flat: number[] = []; c.tags.forEach((g, i) => g.s.split('\n').forEach(() => flat.push(i)));
  const isNew = (p: Prim) => { const g = c.tags[flat[p.ln]]; const id = p.it !== undefined && g?.it ? g.it[p.it] : g?.ids[0]; return id !== undefined && !base.has(id); };
  const paint = (l: Prim[], col: string, w: number) => svgBody(l.map((p) => ({ ...p, stroke: p.stroke ? col : undefined, fill: p.fill ? col : undefined, pat: undefined, fo: p.fill ? (dotLike(p) ? 1 : 0.22) : undefined, sw: 0.4, dash: p.dash ? [2.6, 2.2] : undefined, clip: undefined }) as Prim), k, `ic${t.id}`, w);
  const dots = (l: Prim[], col: string) => l.filter(dotLike).map((p) => { const q = p.path![0][1] as Pt, r = 1 / 28.45; return `<circle cx="${((q[0] - r) * k).toFixed(1)}" cy="${(-q[1] * k).toFixed(1)}" r="1.500" fill="${col}"/>`; }).join('');
  const L = prims.filter((p) => p.path), a = L.filter((p) => !isNew(p)), n = L.filter(isNew), N = 'var(--vh-nhan)';
  return `<g transform="translate(${dx.toFixed(1)} ${dy.toFixed(1)})">${paint(a.filter((p) => !dotLike(p)), 'currentColor', 1.2)}${paint(n.filter((p) => !dotLike(p)), N, 1.5)}${dots(a, 'currentColor')}${dots(n, N)}</g>`;
}
/** chấm tròn của điểm (bán kính 1pt) */
const dotLike = (p: Prim) => { if (!p.fill || !p.path || p.path.length < 3 || p.path[0][0] !== 'M' || p.path[1][0] !== 'C') return false; const b = boundsOf([p]); return !!b && b[2] - b[0] < 0.08; };
export function iconSvg(id: string, kind: FigId): string { return `<svg viewBox="0 0 28 22" width="28" height="22" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">${toolIcon(id, kind)}</svg>`; }
