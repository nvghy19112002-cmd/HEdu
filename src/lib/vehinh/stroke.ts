// Nhận nét vẽ tay: gần thẳng → đoạn thẳng, gần tròn → đường tròn, có góc → đa giác / gấp khúc, còn lại → nét cong trơn.
import type { Pt } from './read';

export type Net = { k: 'seg' | 'poly' | 'gap'; p: Pt[] } | { k: 'circ'; o: Pt; r: number } | { k: 'cong'; p: Pt[]; kin: boolean };
const d = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const off = (p: Pt, a: Pt, b: Pt) => { const l = d(a, b); return l < 1e-9 ? d(p, a) : Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l; };
/** giữ lại các đỉnh gãy (Douglas–Peucker) */
export function simplify(p: Pt[], tol: number): Pt[] {
  if (p.length < 3) return p.slice();
  let k = 0, m = 0; for (let i = 1; i < p.length - 1; i++) { const x = off(p[i], p[0], p[p.length - 1]); if (x > m) { m = x; k = i; } }
  return m <= tol ? [p[0], p[p.length - 1]] : [...simplify(p.slice(0, k + 1), tol).slice(0, -1), ...simplify(p.slice(k), tol)];
}
const turn = (a: Pt, b: Pt, c: Pt) => { const u = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(c[1] - b[1], c[0] - b[0]); let t = Math.abs(v - u); if (t > Math.PI) t = 2 * Math.PI - t; return t * 180 / Math.PI; };
/** `u` = cỡ nét nhỏ nhất có nghĩa (cm) */
export function nhanNet(raw: Pt[], u = 0.15): Net | null {
  const p = raw.filter((x, i) => !i || d(x, raw[i - 1]) > 1e-4); if (p.length < 2) return null;
  let L = 0; for (let i = 1; i < p.length; i++) L += d(p[i], p[i - 1]); if (L < u) return null;
  const a = p[0], z = p[p.length - 1], chord = d(a, z), closed = chord < Math.max(0.35, 0.16 * L);
  if (!closed && Math.max(...p.map((x) => off(x, a, z))) < Math.max(0.08, 0.06 * chord)) return { k: 'seg', p: [a, z] };
  if (closed) {

    // tâm tính theo hình bao để không lệch khi tay đi chậm một phía
    const xs = p.map((x) => x[0]), ys = p.map((x) => x[1]), o: Pt = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], R = p.map((x) => d(x, o)), r = R.reduce((s, x) => s + x, 0) / R.length;
    if (Math.sqrt(R.reduce((s, x) => s + (x - r) ** 2, 0) / R.length) < 0.085 * r) return { k: 'circ', o, r };
  }
  const size = Math.max(...p.map((x) => Math.max(Math.abs(x[0] - a[0]), Math.abs(x[1] - a[1])))), q = simplify(closed ? [...p, a] : p, Math.max(0.07, 0.07 * size));
  if (closed) {
    let v = q.slice(0, -1); // bỏ các đỉnh gần như thẳng hàng hoặc quá sát nhau
    for (let ch = true; ch && v.length > 3;) { ch = false; for (let i = 0; i < v.length; i++) { const b = v[(i + v.length - 1) % v.length], c = v[(i + 1) % v.length]; if (turn(b, v[i], c) < 24 || d(v[i], c) < 0.12 * size) { v = v.filter((_, j) => j !== i); ch = true; break; } } }
    if (v.length >= 3 && v.length <= 6) return { k: 'poly', p: v };
  } else if (q.length <= 6 && q.length > 2 && q.slice(1, -1).every((x, i) => turn(q[i], x, q[i + 2]) > 32)) {
    // góc thật thì đoạn giữa hai đỉnh phải thẳng
    let ok = true, j = 0; for (let i = 0; i + 1 < q.length; i++) { const e = p.indexOf(q[i + 1], j), part = p.slice(j, e + 1); if (e < 0 || Math.max(0, ...part.map((x) => off(x, q[i], q[i + 1]))) > Math.max(0.06, 0.05 * d(q[i], q[i + 1]))) { ok = false; break; } j = e; }
    if (ok) return { k: 'gap', p: q };
  }
  const n = Math.max(4, Math.min(16, Math.round(L / 0.6))), out: Pt[] = [a]; let acc = 0, next = L / n;
  for (let i = 1; i < p.length; i++) { acc += d(p[i], p[i - 1]); while (acc >= next - 1e-9 && out.length < n) { out.push(p[i]); next += L / n; } } if (!closed) out.push(z);
  return { k: 'cong', p: out.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100] as Pt), kin: closed };
}
