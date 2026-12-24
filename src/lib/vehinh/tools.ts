// Bảng công cụ vẽ: mỗi công cụ khai báo cần bấm những gì và dựng ra đối tượng nào.
// `need` gồm các bước cách nhau bởi dấu cách:
//   p điểm · h điểm phụ (ẩn) · l đường (bấm một đoạn hoặc hai điểm) · T tam giác · f mặt/đa giác (bấm vào mặt hoặc ba điểm)
//   P dãy điểm (Enter hoặc bấm lại điểm đầu để xong) · c đường tròn · o đối tượng bất kỳ · O đối tượng hoặc điểm
//   g đồ thị · s khối · t khối tròn xoay · q vị trí tự do (không tạo điểm)
import { num } from './expr';
import { circleOf, cross, DEF, dot, evalFig, footK, is3d, lerp, meets, normal, solidOf, unit, vadd, vlen, vmul, vsub, type Builder, type Fig, type FigId, type Obj, type V3, type Vals } from './scene';

export interface Ask { k: string; n: string; d: string; /** danh sách chọn: giá trị → tên */ s?: [string, string][] }
export interface Tool { id: string; g: string; n: string; h: string; need: string; /** trang dùng được: p phẳng, o Oxy, k không gian, z Oxyz */ on: string; ask?: Ask[]; make(b: Builder, p: string[][], v: Vals): void | string }
export const PAGE_KEY: Record<FigId, string> = { phang: 'p', oxy: 'o', kg: 'k', oxyz: 'z' };
const G = { D: 'Đường', P: 'Điểm', C: 'Đường tròn', M: 'Mặt', B: 'Biến hình', K: 'Ký hiệu', N: 'Miền', X: 'Dựng khối' };
export const GROUPS: Record<FigId, string[]> = { phang: [G.D, G.P, G.C, G.B, G.K], oxy: [G.D, G.P, G.C, G.N, G.B, G.K], kg: [G.D, G.P, G.C, G.M, G.X, G.B, G.K], oxyz: [G.D, G.P, G.C, G.M, G.X, G.B, G.K] };

const flat = (b: Builder) => !is3d(b.f);
const mpOf = (b: Builder, ids: string[]) => (flat(b) ? {} : { mp: ids.slice(0, 3) });
const same = (a: V3, b: V3) => vlen(vsub(a, b)) < 1e-6;
/** điểm đã có đúng ở vị trí này thì dùng lại */
function reuse(b: Builder, id: string): string {
  const g = evalFig(b.f), q = g.P(id); if (!Number.isFinite(q[0])) return id;
  const o = b.f.objs.find((x) => x.k === 'pt' && x.id !== id && x.v.ch !== 0 && same(g.P(x.id), q));
  if (!o) return id; b.f.objs = b.f.objs.filter((x) => x.id !== id); return o.id;
}
const prime = (b: Builder, id: string) => { let n = `${String(b.get(id)?.v.n ?? 'A')}'`; while (b.f.objs.some((o) => o.k === 'pt' && o.v.n === n)) n += "'"; return n; };
/** ảnh của cả đối tượng qua một phép biến hình điểm */
function image(b: Builder, id: string, map: (p: string) => [string, string[], Vals]): void {
  const o = b.get(id); if (!o) return; const done = new Map<string, string>();
  const im = (p: string) => { let q = done.get(p); if (!q) { const [d, r, v] = map(p), hide = b.get(p)?.v.te === 0; q = b.pt(d, r, v, prime(b, p), hide); done.set(p, q); } return q; };
  if (o.k === 'pt') { im(id); return; }
  const v: Vals = { ...o.v }; for (const k of ['mp', 'dt']) if (Array.isArray(v[k])) v[k] = (v[k] as string[]).map(im); if (v.qua) v.qua = im(v.qua);
  b.add(o.k, o.r.map(im), v, { ...o.st });
}
const n2 = (v: Vals, k: string, d: number) => { const x = num(String(v[k] ?? d)); return Number.isFinite(x) ? x : d; };
const E = 0.8;
const seg = (b: Builder, a: string, c: string, v: Vals = {}, st = {}) => b.add('seg', [a, c], v, st);
/** chân vuông góc nằm ngoài đoạn thì kéo dài đoạn bằng nét đứt */
function reach(b: Builder, h: string, l: string[]): void { const g = evalFig(b.f), k = footK(g.P(h), g.P(l[0]), g.P(l[1])); if (k < -1e-6) seg(b, l[0], h, {}, { d: 'dashed' }); else if (k > 1 + 1e-6) seg(b, l[1], h, {}, { d: 'dashed' }); }
const onCircle = (b: Builder, p: string, c: string) => { const g = evalFig(b.f), q = circleOf(g, c); return !!q && Math.abs(vlen(vsub(g.P(p), q.o)) - q.r) < 1e-3; };
const T = (id: string, g: string, n: string, on: string, need: string, h: string, make: Tool['make'], ask?: Ask[]): Tool => ({ id, g, n, on, need, h, make, ask });
const A4 = 'pokz', A2 = 'po', A3 = 'kz';
const ptTool = (id: string, n: string, d: string, name: string) => T(id, G.P, n, A4, 'T', `Bấm vào một tam giác, hoặc bấm ba đỉnh để dựng ${n.toLowerCase()}.`, (b, [t]) => { b.pt(d, t.slice(0, 3), {}, name); });

export const TOOLS: Tool[] = [
  // ---- Đường ----
  T('doan', G.D, 'Đoạn thẳng', A4, 'p p', 'Bấm hai điểm để nối thành đoạn thẳng.', (b, [[a], [c]]) => { if (a !== c) seg(b, a, c); }),
  T('dagiac', G.D, 'Đa giác', A4, 'P', 'Bấm lần lượt các đỉnh, bấm lại đỉnh đầu (hoặc Enter) để khép hình.', (b, [p]) => { if (p.length > 2) b.add('poly', p); }),
  T('gap', G.D, 'Gấp khúc', A4, 'P', 'Bấm lần lượt các điểm, Enter để kết thúc.', (b, [p]) => { if (p.length > 1) b.add('gap', p); }),
  T('dthang', G.D, 'Đường thẳng', A4, 'p p', 'Bấm hai điểm; đường thẳng được kéo dài về hai phía.', (b, [[a], [c]]) => { if (a !== c) seg(b, a, c, { e0: E, e1: E }); }),
  T('tia', G.D, 'Tia', A4, 'p p', 'Bấm gốc tia rồi bấm một điểm trên tia.', (b, [[a], [c]]) => { if (a !== c) seg(b, a, c, { e1: 1.2 }); }),
  T('tiadoi', G.D, 'Tia đối', A4, 'p p', 'Bấm gốc A rồi điểm B: vẽ tia đối của tia AB.', (b, [[a], [c]]) => { if (a !== c) seg(b, a, b.pt('vitu', [c, a], { k: -1 }, undefined, true)); }),
  T('vecto', G.D, 'Vectơ', A4, 'p p', 'Bấm điểm đầu rồi điểm cuối của vectơ.', (b, [[a], [c]]) => { if (a !== c) seg(b, a, c, { a: '->' }); }),
  T('duongcao', G.D, 'Đường cao', A4, 'p l', 'Bấm đỉnh, rồi bấm cạnh đối diện.', (b, [[p], l]) => { const h = b.pt('chan', [p, l[0], l[1]], {}, 'H'); reach(b, h, l); seg(b, p, h); b.add('gv', [p, h, l[0]]); }),
  T('trungtuyen', G.D, 'Trung tuyến', A4, 'p l', 'Bấm đỉnh, rồi bấm cạnh đối diện.', (b, [[p], l]) => { const m = reuse(b, b.pt('chia', l.slice(0, 2), { k: 0.5, lock: 1 }, 'M')); seg(b, p, m); }),
  T('vuonggoc', G.D, 'Vuông góc', A4, 'p l', 'Bấm một điểm, rồi bấm đường thẳng: dựng đường thẳng qua điểm và vuông góc với đường đó.', (b, [[p], l]) => {
    const g = evalFig(b.f), on = vlen(vsub(lerp(g.P(l[0]), g.P(l[1]), footK(g.P(p), g.P(l[0]), g.P(l[1]))), g.P(p))) < 1e-6;
    if (on) { const q = b.pt('vuong', [p, l[0], l[1]], { k: 0.6 }, undefined, true); seg(b, p, q, { e0: E, e1: 0.3 }); b.add('gv', [q, p, p === l[0] ? l[1] : l[0]]); }
    else { const h = b.pt('chan', [p, l[0], l[1]], {}, undefined, true); reach(b, h, l); seg(b, p, h, { e0: 0.5, e1: E }); b.add('gv', [p, h, l[0]]); }
  }),
  T('songsong', G.D, 'Song song', A4, 'p l', 'Bấm một điểm, rồi bấm đường thẳng: dựng đường thẳng qua điểm và song song với đường đó.', (b, [[p], l]) => { seg(b, p, b.pt('ss', [p, l[0], l[1]], { k: 0.5 }, undefined, true), { e0: 1.2, e1: 1 }); }),
  T('trungtruc', G.D, 'Trung trực', A2, 'l', 'Bấm một đoạn thẳng (hoặc hai điểm).', (b, [l]) => { const m = b.pt('chia', l.slice(0, 2), { k: 0.5, lock: 1 }, undefined, true), q = b.pt('truc', l.slice(0, 2), { a: 90, k: 0.7, f: 'k' }, undefined, true); seg(b, m, q, { e0: 1, e1: 0.3 }); b.add('gv', [q, m, l[1]]); b.add('bang', [l[0], m], { n: 1 }); b.add('bang', [m, l[1]], { n: 1 }); }),
  T('phangiac', G.D, 'Phân giác', A4, 'p p p', 'Bấm một điểm trên cạnh, đỉnh góc, rồi một điểm trên cạnh kia.', (b, [[a], [o], [c]]) => { const d = b.pt('phangiac', [a, o, c], {}, 'D'); seg(b, o, d); b.add('goc', [a, o, d], { s: 5 }); b.add('goc', [d, o, c], { s: 6 }); }),
  T('tieptuyen', G.D, 'Tiếp tuyến', A2, 'p c', 'Bấm một điểm (ở ngoài hoặc trên đường tròn), rồi bấm đường tròn.', (b, [[p], [c]]) => {
    const o = b.get(c)!.r[0];
    if (onCircle(b, p, c)) { seg(b, p, b.pt('vuong', [p, o, p], { k: 0.8 }, undefined, true), { e0: 1.6 }); return; }
    const g = evalFig(b.f), q = circleOf(g, c); if (q && vlen(vsub(g.P(p), q.o)) < q.r) return 'Điểm nằm trong đường tròn nên không có tiếp tuyến.';
    for (const i of [0, 1]) seg(b, p, b.pt('tiep', [p, c], { i }));
  }),
  T('tieptuyenchung', G.D, 'Tiếp tuyến chung', A2, 'c c', 'Bấm hai đường tròn.', (b, [[c], [d]], v) => {
    if (c === d) return 'Hãy bấm hai đường tròn khác nhau.'; let n = 0;
    for (const i of v.loai === 'trong' ? [2, 3] : v.loai === 'ca' ? [0, 1, 2, 3] : [0, 1]) { if (!DEF.tiepchung.ev([], { i, e: 0 }, evalFig(b.f), { id: '', k: 'pt', r: [c, d], v: {}, st: {} })) continue; n++; seg(b, b.pt('tiepchung', [c, d], { i, e: 0 }), b.pt('tiepchung', [c, d], { i, e: 1 }), { e0: 0.5, e1: 0.5 }); }
    if (!n) return 'Hai đường tròn này không có tiếp tuyến chung loại đó.';
  }, [{ k: 'loai', n: 'Loại', d: 'ngoai', s: [['ngoai', 'Chung ngoài'], ['trong', 'Chung trong'], ['ca', 'Cả hai']] }]),
  T('netcong', G.D, 'Nét cong', A4, 'P', 'Bấm các điểm mà nét cong đi qua, Enter để kết thúc.', (b, [p]) => { if (p.length > 1) b.add('cong', p); }),
  T('vgmat', G.D, 'Vuông góc mặt', A3, 'p f', 'Bấm một điểm, rồi bấm mặt phẳng: hạ đường vuông góc xuống mặt.', (b, [[p], f]) => { const h = b.pt('chanmat', [p, ...f.slice(0, 3)], {}, 'H'); if (same(evalFig(b.f).P(h), evalFig(b.f).P(p))) return 'Điểm đã nằm trên mặt phẳng.'; seg(b, p, h); b.add('gv', [p, h, f.find((x) => !same(evalFig(b.f).P(x), evalFig(b.f).P(h)))!]); }),
  T('giaotuyen', G.D, 'Giao tuyến', A3, 'f f', 'Bấm hai mặt phẳng.', (b, [f, h]) => { const r = [...f.slice(0, 3), ...h.slice(0, 3)], m = b.pt('gtuyen', r, { i: 0 }, undefined, true), n = b.pt('gtuyen', r, { i: 1 }, undefined, true); if (!Number.isFinite(evalFig(b.f).P(m)[0])) return 'Hai mặt phẳng này song song hoặc trùng nhau.'; seg(b, m, n, {}, { c: 'red' }); }),
  T('vgchung', G.D, 'Vuông góc chung', A3, 'l l', 'Bấm hai đường thẳng chéo nhau.', (b, [l, m]) => { const r = [...l.slice(0, 2), ...m.slice(0, 2)], p = reuse(b, b.pt('vgchung', r, { i: 0 }, 'M')), q = reuse(b, b.pt('vgchung', r, { i: 1 }, 'N')), g = evalFig(b.f); if (!Number.isFinite(g.P(p)[0])) return 'Hai đường này song song.'; seg(b, p, q); const far = (x: string, z: string[]) => (same(g.P(x), g.P(z[0])) ? z[1] : z[0]); b.add('gv', [q, p, far(p, l)]); b.add('gv', [p, q, far(q, m)]); }),

  // ---- Điểm ----
  T('diem', G.P, 'Điểm', A4, 'p', 'Bấm để đặt điểm; bấm lên một nét thì điểm chạy theo nét đó.', () => {}),
  T('trungdiem', G.P, 'Trung điểm', A4, 'l', 'Bấm một đoạn thẳng (hoặc hai điểm).', (b, [l]) => { b.pt('chia', l.slice(0, 2), { k: 0.5, lock: 1 }, 'M'); }),
  T('chian', G.P, 'Chia n phần', A4, 'l', 'Bấm một đoạn thẳng để chia thành các phần bằng nhau.', (b, [l], v) => { const n = Math.max(2, Math.min(20, Math.round(n2(v, 'n', 3)))); for (let i = 1; i < n; i++) b.pt('chia', l.slice(0, 2), { k: i / n, lock: 1 }); }, [{ k: 'n', n: 'Số phần', d: '3' }]),
  T('chiak', G.P, 'Điểm chia k', A4, 'l', 'Bấm đoạn AB: đặt điểm M sao cho AM = k·AB.', (b, [l], v) => { b.pt('chia', l.slice(0, 2), { k: n2(v, 'k', 1 / 3), lock: 1 }, 'M'); }, [{ k: 'k', n: 'k =', d: '1/3' }]),
  T('giaodiem', G.P, 'Giao điểm', A4, 'o o', 'Bấm hai nét; hai đường thẳng chưa cắt nhau thì lấy giao điểm của phần kéo dài.', (b, [x, y]) => {
    if (x.length > 2 && y.length > 2) { const i = b.pt('gtl', [x[1], x[2], y[1], y[2]], {}, 'I'); if (Number.isFinite(evalFig(b.f).P(i)[0])) return; b.f.objs.pop(); return flat(b) ? 'Hai đường này song song.' : 'Hai đường này không cắt nhau trong không gian.'; }
    if (x[0] === y[0]) return 'Hãy bấm hai nét khác nhau.';
    if (!flat(b)) return 'Trong không gian chỉ lấy giao của hai đường thẳng, hoặc của đường và mặt.';
    const g = evalFig(b.f), l = meets(g, x[0], y[0]), e = [x, y].find((z) => z.length > 2);
    const on = l.map((q, i) => ({ q, i })).filter(({ q }) => !e || vlen(vsub(lerp(g.P(e[1]), g.P(e[2]), footK(q, g.P(e[1]), g.P(e[2]))), q)) < 1e-3);
    if (!on.length) return 'Hai nét này không cắt nhau.'; on.slice(0, 12).forEach(({ i }) => b.pt('gt', [x[0], y[0]], { i }));
  }),
  T('chanvg', G.P, 'Chân vuông góc', A4, 'p l', 'Bấm một điểm, rồi bấm đường thẳng.', (b, [[p], l]) => { b.pt('chan', [p, l[0], l[1]], {}, 'H'); }),
  ptTool('trongtam', 'Trọng tâm', 'trongtam', 'G'), ptTool('tructam', 'Trực tâm', 'tructam', 'H'), ptTool('ngoaitiep', 'Tâm ngoại tiếp', 'ngoaitiep', 'O'), ptTool('noitiep', 'Tâm nội tiếp', 'noitiep', 'I'),
  T('chieumatp', G.P, 'Chiếu lên mặt', A3, 'p f', 'Bấm một điểm, rồi bấm mặt phẳng.', (b, [[p], f]) => { b.pt('chanmat', [p, ...f.slice(0, 3)], {}, 'H'); }),
  T('duongcatmat', G.P, 'Đường cắt mặt', A3, 'l f', 'Bấm đường thẳng, rồi bấm mặt phẳng.', (b, [l, f]) => { const i = b.pt('gtmat', [l[0], l[1], ...f.slice(0, 3)], {}, 'I'); if (!Number.isFinite(evalFig(b.f).P(i)[0])) { b.f.objs.pop(); return 'Đường thẳng song song với mặt phẳng này.'; } }),

  // ---- Đường tròn ----
  T('tamdiem', G.C, 'Tâm và điểm', A4, 'p p', 'Bấm tâm, rồi bấm một điểm trên đường tròn.', (b, [[o], [a]]) => { if (o !== a) b.add('circ', [o, a]); }),
  T('tambk', G.C, 'Tâm và bán kính', A4, 'p', 'Bấm tâm; bán kính gõ ở ô bên trên.', (b, [[o]], v) => { b.add('circ', [o], { r: Math.abs(n2(v, 'r', 2)) }); }, [{ k: 'r', n: 'Bán kính', d: '2' }]),
  T('bkdoan', G.C, 'Bán kính là đoạn', A4, 'p l', 'Bấm tâm, rồi bấm đoạn thẳng làm bán kính.', (b, [[o], l]) => { b.add('circ', [o], { dt: l.slice(0, 2) }); }),
  T('qua3', G.C, 'Qua ba điểm', A4, 'T', 'Bấm một tam giác hoặc ba điểm.', (b, [t]) => { const o = b.pt('ngoaitiep', t.slice(0, 3), {}, 'O'); if (!Number.isFinite(evalFig(b.f).P(o)[0])) return 'Ba điểm này thẳng hàng.'; b.add('circ', [o, t[0]], mpOf(b, t)); }),
  T('noitieptron', G.C, 'Nội tiếp', A4, 'T', 'Bấm một tam giác hoặc ba đỉnh.', (b, [t]) => { const i = b.pt('noitiep', t.slice(0, 3), {}, 'I'), h = b.pt('chan', [i, t[0], t[1]], {}, undefined, true); b.add('circ', [i, h], mpOf(b, t)); }),
  T('cung3', G.C, 'Cung qua ba điểm', A4, 'p p p', 'Bấm điểm đầu, điểm giữa, điểm cuối của cung.', (b, [[a], [m], [c]]) => { const o = b.pt('ngoaitiep', [a, m, c], {}, undefined, true); if (!Number.isFinite(evalFig(b.f).P(o)[0])) return 'Ba điểm này thẳng hàng.'; b.add('cung', [o, a, c], { qua: m, ...mpOf(b, [a, m, c]) }); }),
  T('nuatron', G.C, 'Nửa đường tròn', A4, 'p p', 'Bấm hai đầu đường kính (từ trái sang phải thì nửa đường tròn nằm trên).', (b, [[a], [c]]) => { if (a !== c) b.add('cung', [b.pt('chia', [a, c], { k: 0.5, lock: 1 }, 'O'), c, a], { kin: 1 }); }),
  T('dagiacdeu', G.C, 'Đa giác đều', A4, 'p p', 'Bấm hai đỉnh kề nhau; số cạnh gõ ở ô bên trên.', (b, [[a], [c]], v) => { if (a === c) return; const n = Math.max(3, Math.min(24, Math.round(n2(v, 'n', 6)))), l = [a, c]; while (l.length < n) l.push(b.pt('quay', [l[l.length - 2], l[l.length - 1]], { a: 360 / n - 180, lock: 1 })); b.add('poly', l); }, [{ k: 'n', n: 'Số cạnh', d: '6' }]),
  T('vanhkhan', G.C, 'Vành khăn', A2, 'p', 'Bấm tâm.', (b, [[o]], v) => { b.add('vanh', [o], { r1: n2(v, 'r1', 2), r2: n2(v, 'r2', 1.2) }, { f: 'blue' }); }, [{ k: 'r1', n: 'R', d: '2' }, { k: 'r2', n: 'r', d: '1.2' }]),
  T('parabol', G.C, 'Parabol', A2, 'p', 'Bấm đỉnh parabol y = ax².', (b, [[o]], v) => { b.add('parab', [o], { k: n2(v, 'k', 1), w: Math.abs(n2(v, 'w', 1.8)) }); }, [{ k: 'k', n: 'a', d: '1' }, { k: 'w', n: 'Nửa bề rộng', d: '1.8' }]),
  T('cungtron', G.C, 'Cung tròn', A4, 'p p h', 'Bấm tâm, điểm đầu của cung, rồi hướng của điểm cuối (ngược chiều kim đồng hồ).', (b, [[o], [a], [c]]) => { b.add('cung', [o, a, c]); }),
  T('hinhquat', G.C, 'Hình quạt', A4, 'p p h', 'Bấm tâm, điểm đầu của cung, rồi hướng của điểm cuối.', (b, [[o], [a], [c]]) => { b.add('quat', [o, a, c], {}, { f: 'blue' }); }),
  T('elip', G.C, 'Elip', A2, 'p', 'Bấm tâm.', (b, [[o]], v) => { b.add('elip', [o], { a: Math.abs(n2(v, 'a', 2.5)), b: Math.abs(n2(v, 'b', 1.5)) }); }, [{ k: 'a', n: 'a', d: '2.5' }, { k: 'b', n: 'b', d: '1.5' }]),
  T('hypebol', G.C, 'Hypebol', A2, 'p', 'Bấm tâm.', (b, [[o]], v) => { b.add('hyp', [o], { a: Math.abs(n2(v, 'a', 1)), b: Math.abs(n2(v, 'b', 0.8)), t: 1.6, tc: 1 }); }, [{ k: 'a', n: 'a', d: '1' }, { k: 'b', n: 'b', d: '0.8' }]),
  T('non', G.C, 'Nón', A3, 'p', 'Bấm tâm đáy.', (b, [[o]], v) => { b.add('tron', [o, b.pt('dich', [o], { z: n2(v, 'h', 3.5) }, 'S')], { r1: Math.abs(n2(v, 'r', 1.6)), r2: 0 }); }, [{ k: 'r', n: 'r', d: '1.6' }, { k: 'h', n: 'h', d: '3.5' }]),
  T('tru', G.C, 'Trụ', A3, 'p', 'Bấm tâm đáy.', (b, [[o]], v) => { const r = Math.abs(n2(v, 'r', 1.5)); b.add('tron', [o, b.pt('dich', [o], { z: n2(v, 'h', 3) }, "O'")], { r1: r, r2: r }); }, [{ k: 'r', n: 'r', d: '1.5' }, { k: 'h', n: 'h', d: '3' }]),
  T('cau', G.C, 'Cầu', A3, 'p', 'Bấm tâm mặt cầu.', (b, [[o]], v) => { b.add('cau', [o], { r: Math.abs(n2(v, 'r', 2)) }); }, [{ k: 'r', n: 'R', d: '2' }]),

  // ---- Miền (Oxy) ----
  T('dientich', G.N, 'Diện tích', 'o', 'g', 'Bấm một đồ thị: tô miền giữa đồ thị đó và đường y = g(x).', (b, [[h]], v) => { b.add('dtich', [], { f: b.get(h)!.v.f, g: String(v.g ?? '0'), a: v.a ?? '', b: v.b ?? '', S: 'S' }, { f: 'blue' }); }, [{ k: 'g', n: 'g(x) =', d: '0' }, { k: 'a', n: 'từ x =', d: '' }, { k: 'b', n: 'đến x =', d: '' }]),
  T('nuamatphang', G.N, 'Nửa mặt phẳng', A2, 'l h', 'Bấm đường thẳng (hoặc hai điểm), rồi bấm một điểm về phía cần tô.', (b, [l, [p]]) => { b.add('nmp', [l[0], l[1], p], {}, { f: 'blue' }); }),

  // ---- Mặt (không gian) ----
  T('thietdien', G.M, 'Thiết diện', A3, 'p p p', 'Bấm ba điểm trên khối: dựng thiết diện cắt bởi mặt phẳng qua ba điểm đó.', (b, p) => section(b, p.map((x) => x[0]))),
  T('mp3', G.M, 'Mặt phẳng', A3, 'p p p', 'Bấm ba điểm không thẳng hàng.', (b, p) => { b.add('mp', p.map((x) => x[0]), { n: planeName(b.f) }, { f: 'blue', fo: 0.5 }); }),
  T('matss', G.M, 'Mặt song song', A3, 'p f', 'Bấm một điểm, rồi bấm mặt phẳng: dựng mặt phẳng qua điểm và song song với mặt đó.', (b, [[p], f]) => { b.add('mp', [p, b.pt('ss', [p, f[0], f[1]], { k: 0.5, lock: 1 }, undefined, true), b.pt('ss', [p, f[0], f[2]], { k: 0.5, lock: 1 }, undefined, true)], { n: planeName(b.f) }, { f: 'blue', fo: 0.5 }); }),
  T('matvg', G.M, 'Mặt vuông góc đường', A3, 'p l', 'Bấm một điểm, rồi bấm đường thẳng: dựng mặt phẳng qua điểm và vuông góc với đường đó.', (b, [[p], l]) => { b.add('mp', [p, b.pt('vgm', [p, l[0], l[1]], { i: 0, k: 1.5 }, undefined, true), b.pt('vgm', [p, l[0], l[1]], { i: 1, k: 1.5 }, undefined, true)], { n: planeName(b.f) }, { f: 'blue', fo: 0.5 }); }),
  T('tomat', G.M, 'Tô một mặt', A4, 'f', 'Bấm vào mặt cần tô (hoặc ba điểm).', (b, [f]) => { b.add('poly', f, { an: 1 }, { f: 'blue', fo: 0.6 }); }),
  T('matche', G.M, 'Mặt che khuất', A3, 'f', 'Bấm vào một đa giác để nó che (hoặc thôi che) các nét phía sau.', (b, [f]) => { const o = b.f.objs.find((x) => x.k === 'poly' && !x.v.an && x.r.length === f.length && f.every((i) => x.r.includes(i))); if (o) o.v = { ...o.v, che: o.v.che ? undefined : 1 }; else b.add('poly', f, { che: 1 }); }),

  // ---- Dựng khối ----
  T('lapphuong', G.X, 'Lập phương trên cạnh', A3, 'p p', 'Bấm hai đầu một cạnh đáy.', (b, [[a], [c]]) => { if (a === c) return; const d = b.pt('quay', [a, c], { a: -90, lock: 1 }), e = b.pt('quay', [c, a], { a: 90, lock: 1 }), base = [a, c, d, e]; prism(b, base, base.map((x) => b.pt('cao', [x, a, c], { k: 1 }, prime(b, x)))); }),
  T('tudiendeu', G.X, 'Tứ diện đều trên cạnh', A3, 'p p', 'Bấm hai đầu một cạnh đáy.', (b, [[a], [c]]) => { if (a === c) return; const d = b.pt('quay', [c, a], { a: 60, lock: 1 }), g = b.pt('trongtam', [a, c, d], {}, undefined, true), s = b.pt('cao', [g, a, c], { k: Math.sqrt(2 / 3) }, 'S'); pyramid(b, [a, c, d], s); }),
  T('langtru', G.X, 'Lăng trụ trên đáy', A3, 'P', 'Bấm vào đa giác đáy, hoặc bấm lần lượt các đỉnh đáy rồi Enter.', (b, [p], v) => { if (p.length < 3) return; dropBase(b, p); prism(b, p, p.map((x) => b.pt('dich', [x], { x: n2(v, 'x', 0), y: 0, z: n2(v, 'h', 3) }, prime(b, x)))); }, [{ k: 'h', n: 'Chiều cao', d: '3' }, { k: 'x', n: 'Độ xiên', d: '0' }]),
  T('hinhchop', G.X, 'Hình chóp trên đáy', A3, 'P', 'Bấm vào đa giác đáy, hoặc bấm lần lượt các đỉnh đáy rồi Enter.', (b, [p], v) => { if (p.length < 3) return; dropBase(b, p); const g = v.dinh === 'dinh' ? p[0] : b.pt('trongtam', p, {}, undefined, true); pyramid(b, p, b.pt('dich', [g], { z: n2(v, 'h', 3.5) }, 'S')); }, [{ k: 'h', n: 'Chiều cao', d: '3.5' }, { k: 'dinh', n: 'Đỉnh S ở trên', d: 'tam', s: [['tam', 'Tâm đáy'], ['dinh', 'Đỉnh đầu tiên']] }]),
  T('duongngan', G.X, 'Đường ngắn nhất', A3, 'p p', 'Bấm hai điểm trên mặt khối đa diện: vẽ đường ngắn nhất đi trên bề mặt.', (b, [[p], [q]]) => shortest(b, p, q)),
  T('dayquan', G.X, 'Dây quấn', A3, 't', 'Bấm vào hình trụ hoặc hình nón.', (b, [[t]], v) => { b.add('day', [t], { n: Math.max(0.25, n2(v, 'n', 2)), t: 0, d: 0.2 }, { c: 'red', w: 'thick' }); }, [{ k: 'n', n: 'Số vòng', d: '2' }]),
  T('tachkhoi', G.X, 'Tách khối', A3, 'f', 'Bấm vào thiết diện của khối đa diện: tách khối thành hai phần.', (b, [f], v) => split(b, f, n2(v, 'd', 2)), [{ k: 'd', n: 'Khoảng tách', d: '2' }]),
  T('traihinh', G.X, 'Trải hình', A3, 's', 'Bấm vào khối: hình trải được vẽ sang trang Hình phẳng.', () => {}),
  T('tachmp', G.X, 'Tách mặt phẳng', A3, 'f', 'Bấm vào một mặt: vẽ đúng hình dạng thật của mặt đó sang trang Hình phẳng.', () => {}),

  // ---- Biến hình ----
  T('dxtruc', G.B, 'Đối xứng trục', A4, 'O l', 'Bấm hình (hoặc điểm), rồi bấm trục đối xứng.', (b, [[o], l]) => image(b, o, (p) => ['dxtruc', [p, l[0], l[1]], {}])),
  T('dxtam', G.B, 'Đối xứng tâm', A4, 'O p', 'Bấm hình (hoặc điểm), rồi bấm tâm đối xứng.', (b, [[o], [c]]) => image(b, o, (p) => ['dxtam', [p, c], {}])),
  T('tinhtien', G.B, 'Tịnh tiến', A4, 'O p p', 'Bấm hình, rồi bấm điểm đầu và điểm cuối của vectơ tịnh tiến.', (b, [[o], [p], [q]]) => image(b, o, (x) => ['tinhtien', [x, p, q], {}])),
  T('quay', G.B, 'Phép quay', A4, 'O p', 'Bấm hình, rồi bấm tâm quay.', (b, [[o], [c]], v) => image(b, o, (p) => ['quay', [p, c], { a: n2(v, 'a', 60), lock: 1 }]), [{ k: 'a', n: 'Góc (độ)', d: '60' }]),
  T('vitu', G.B, 'Vị tự', A4, 'O p', 'Bấm hình, rồi bấm tâm vị tự.', (b, [[o], [c]], v) => image(b, o, (p) => ['vitu', [p, c], { k: n2(v, 'k', 2) }]), [{ k: 'k', n: 'Tỉ số k', d: '2' }]),
  T('chieuvg', G.B, 'Chiếu vuông góc', A4, 'O l', 'Bấm hình, rồi bấm đường thẳng.', (b, [[o], l]) => image(b, o, (p) => ['chan', [p, l[0], l[1]], {}])),
  T('chieuss', G.B, 'Chiếu song song', A2, 'O l l', 'Bấm hình, bấm phương chiếu, rồi bấm đường thẳng nhận ảnh.', (b, [[o], l, m]) => image(b, o, (p) => ['css', [p, l[0], l[1], m[0], m[1]], {}])),
  T('dagiacbang', G.B, 'Đa giác bằng nó', A4, 'o p', 'Bấm đa giác, rồi bấm nơi đặt đỉnh đầu tiên của bản sao.', (b, [[o], [q]]) => { const x = b.get(o); if (!x?.r.length) return; const f = x.r[0]; b.add(x.k, x.r.map((p) => (p === f ? q : b.pt('tinhtien', [p, f, q], {}, prime(b, p)))), { ...x.v }, { ...x.st }); }),
  T('dxmat', G.B, 'Đối xứng qua mặt', A3, 'O f', 'Bấm hình (hoặc điểm), rồi bấm mặt phẳng.', (b, [[o], f]) => image(b, o, (p) => ['dxmat', [p, ...f.slice(0, 3)], {}])),
  T('chieumat', G.B, 'Chiếu lên mặt', A3, 'O f', 'Bấm hình, rồi bấm mặt phẳng: chiếu vuông góc.', (b, [[o], f]) => image(b, o, (p) => ['chanmat', [p, ...f.slice(0, 3)], {}])),
  T('cssmat', G.B, 'Chiếu song song lên mặt', A3, 'O l f', 'Bấm hình, bấm phương chiếu, rồi bấm mặt phẳng.', (b, [[o], l, f]) => image(b, o, (p) => ['cssmat', [p, l[0], l[1], ...f.slice(0, 3)], {}])),
  T('tongvt', G.B, 'Tổng hai vectơ', A4, 'l l', 'Bấm hai vectơ; vectơ tổng vẽ từ gốc của vectơ thứ nhất.', (b, [l, m]) => { seg(b, l[0], b.pt('tinhtien', [l[1], m[0], m[1]]), { a: '->' }, { c: 'red' }); }),
  T('hieuvt', G.B, 'Hiệu hai vectơ', A4, 'l l', 'Bấm hai vectơ; vectơ hiệu vẽ từ gốc của vectơ thứ nhất.', (b, [l, m]) => { seg(b, l[0], b.pt('tinhtien', [l[1], m[1], m[0]]), { a: '->' }, { c: 'red' }); }),
  T('kvt', G.B, 'Vectơ k lần', A4, 'l', 'Bấm một vectơ.', (b, [l], v) => { seg(b, l[0], b.pt('vitu', [l[1], l[0]], { k: n2(v, 'k', 2) }), { a: '->' }, { c: 'red' }); }, [{ k: 'k', n: 'k', d: '2' }]),

  // ---- Ký hiệu ----
  T('gocvuong', G.K, 'Góc vuông', A4, 'p p p', 'Bấm một điểm trên cạnh, đỉnh góc, rồi một điểm trên cạnh kia.', (b, [[a], [o], [c]]) => { b.add('gv', [a, o, c]); }),
  T('goc', G.K, 'Góc', A4, 'p p p', 'Bấm một điểm trên cạnh, đỉnh góc, rồi một điểm trên cạnh kia.', (b, [[a], [o], [c]], v) => { b.add('goc', [a, o, c], { lb: v.lb || undefined }); }, [{ k: 'lb', n: 'Tên góc', d: 'α' }]),
  T('gocdo', G.K, 'Góc (số đo)', A4, 'p p p', 'Bấm một điểm trên cạnh, đỉnh góc, rồi một điểm trên cạnh kia; số đo đổi theo hình.', (b, [[a], [o], [c]]) => { b.add('goc', [a, o, c], { do: 1 }); }),
  T('haigoc', G.K, 'Hai góc bằng nhau', A4, 'p p p p p p', 'Bấm ba điểm của góc thứ nhất, rồi ba điểm của góc thứ hai.', (b, p, v) => { const sc = Math.max(1, Math.min(3, Math.round(n2(v, 'sc', 1)))), r = p.map((x) => x[0]); b.add('goc', r.slice(0, 3), { sc, s: 4 }); b.add('goc', r.slice(3), { sc, s: 4 }); }, [{ k: 'sc', n: 'Số cung', d: '1', s: [['1', '1'], ['2', '2'], ['3', '3']] }]),
  T('dodai', G.K, 'Độ dài', A4, 'l', 'Bấm một đoạn thẳng (hoặc hai điểm) để ghi độ dài; để trống nhãn thì ghi số đo đổi theo hình.', (b, [l], v) => { b.add('dodai', l.slice(0, 2), { lb: v.lb || undefined }); }, [{ k: 'lb', n: 'Nhãn', d: '' }]),
  T('bangnhau', G.K, 'Bằng nhau', A4, 'l', 'Bấm đoạn thẳng để đánh dấu; bấm lại để thêm vạch.', (b, [l]) => { const o = b.f.objs.find((x) => x.k === 'bang' && x.r.includes(l[0]) && x.r.includes(l[1])); if (!o) b.add('bang', l.slice(0, 2), { n: 1 }); else if (o.v.n >= 3) b.f.objs = b.f.objs.filter((x) => x !== o); else o.v = { ...o.v, n: o.v.n + 1 }; }),
  T('chu', G.K, 'Chữ, công thức', A4, 'q', 'Gõ nội dung ở ô bên trên, rồi bấm nơi đặt chữ.', (b, [[q]], v) => { const [x, y, z] = q.split(',').map(Number); b.add('chu', [], { x, y, z, t: v.t || '$y=x^2$' }); }, [{ k: 't', n: 'Nội dung', d: '$y=x^2$' }]),
];
export const toolOf = (id: string): Tool | undefined => TOOLS.find((t) => t.id === id);
/** mỗi bước bấm của công cụ */
export const steps = (t: Tool): string[] => t.need.split(' ');

const PLANES = ['P', 'Q', 'R', '\\alpha', '\\beta', '\\gamma'];
export function planeName(f: Fig): string { const u = new Set(f.objs.filter((o) => o.k === 'mp').map((o) => o.v.n)); return PLANES.find((p) => !u.has(p)) ?? `P_{${u.size}}`; }
export function prism(b: Builder, base: string[], top: string[], v: Vals = {}, st = {}): string { const n = base.length, r = [...base, ...top]; return b.add('khoi', r, { F: [base.map((_, i) => i), top.map((_, i) => n + i), ...base.map((_, i) => [i, (i + 1) % n, n + ((i + 1) % n), n + i])], ...v }, st); }
export function pyramid(b: Builder, base: string[], s: string, v: Vals = {}, st = {}): string { const n = base.length; return b.add('khoi', [...base, s], { F: [base.map((_, i) => i), ...base.map((_, i) => [i, (i + 1) % n, n])], ...v }, st); }
/** đa giác đáy đã vẽ sẵn thì bỏ đi, cạnh do khối vẽ (để tính nét khuất) */
function dropBase(b: Builder, p: string[]): void { b.f.objs = b.f.objs.filter((o) => !(o.k === 'poly' && !o.st.f && o.r.length === p.length && p.every((i) => o.r.includes(i)))); }

const facesOf = (o: Obj): string[][] => (o.v.F as number[][]).map((F) => F.map((i) => o.r[i]));
const inFace = (g: ReturnType<typeof evalFig>, F: string[], p: V3): boolean => {
  const q = F.map((i) => g.P(i)), n = unit(normal(q[0], q[1], q[2])); if (Math.abs(dot(vsub(p, q[0]), n)) > 1e-5) return false;
  let s = 0; for (let i = 0; i < q.length; i++) { const z = dot(cross(vsub(q[(i + 1) % q.length], q[i]), vsub(p, q[i])), n); if (Math.abs(z) < 1e-7) continue; if (s && Math.sign(z) !== s) return false; s = Math.sign(z); }
  return true;
};
/** Thiết diện của khối đa diện cắt bởi mặt phẳng (abc). */
export function section(b: Builder, pl: string[], style = { f: 'blue', fo: 0.6 }): string | void {
  const g = evalFig(b.f), [A, B, C] = pl.map((i) => g.P(i)), n = normal(A, B, C); if (vlen(n) < 1e-9) return 'Ba điểm này thẳng hàng.';
  const u = unit(n), side = (p: V3) => dot(vsub(p, A), u);
  // khối chứa nhiều điểm đã bấm nhất
  const S = b.f.objs.filter((o) => o.k === 'khoi').map((o) => ({ o, c: pl.filter((i) => facesOf(o).some((F) => inFace(g, F, g.P(i)))).length })).sort((x, y) => y.c - x.c)[0];
  if (!S) return 'Chưa có khối đa diện nào để cắt.';
  const edges = new Map<string, [string, string]>(); facesOf(S.o).forEach((F) => F.forEach((a, i) => { const c = F[(i + 1) % F.length]; edges.set([a, c].sort().join(), [a, c]); }));
  const got: { id: string; p: V3 }[] = [], has = (p: V3) => got.some((x) => same(x.p, p));
  for (const [a, c] of edges.values()) {
    const p = g.P(a), q = g.P(c), x = side(p), y = side(q);
    if (Math.abs(x) < 1e-7) { if (!has(p)) got.push({ id: a, p }); continue; } if (Math.abs(y) < 1e-7) { if (!has(q)) got.push({ id: c, p: q }); continue; }
    if (x * y > 0) continue; const h = lerp(p, q, x / (x - y)); if (has(h)) continue;
    const old = b.f.objs.find((o) => o.k === 'pt' && o.v.ch !== 0 && g.p.has(o.id) && same(g.P(o.id), h));
    got.push({ id: old?.id ?? b.pt('gtmat', [a, c, ...pl]), p: h });
  }
  if (got.length < 3) return 'Mặt phẳng này không cắt khối theo một đa giác.';
  const m = vmul(got.reduce<V3>((s, x) => vadd(s, x.p), [0, 0, 0]), 1 / got.length), e1 = unit(vsub(got[0].p, m)), e2 = cross(u, e1), ang = (p: V3) => Math.atan2(dot(vsub(p, m), e2), dot(vsub(p, m), e1));
  b.add('poly', got.sort((x, y) => ang(x.p) - ang(y.p)).map((x) => x.id), { td: S.o.id }, { ...style });
}
/** Tách khối theo thiết diện `f`: phần nằm phía trên mặt cắt được dời ra. */
export function split(b: Builder, f: string[], d: number): string | void {
  const g = evalFig(b.f), sec = b.f.objs.find((o) => o.k === 'poly' && o.v.td && f.every((i) => o.r.includes(i))) ?? b.f.objs.find((o) => o.k === 'poly' && o.v.td);
  const S = sec && b.get(sec.v.td); if (!sec || !S || S.k !== 'khoi') return 'Hãy dựng thiết diện trước, rồi bấm vào thiết diện.';
  const A = g.P(sec.r[0]), n = unit(normal(A, g.P(sec.r[1]), g.P(sec.r[2]))), side = (i: string) => { const x = dot(vsub(g.P(i), A), n); return Math.abs(x) < 1e-6 ? 0 : Math.sign(x); };
  const between = (a: string, c: string) => sec.r.find((i) => { const k = footK(g.P(i), g.P(a), g.P(c)); return k > 1e-6 && k < 1 - 1e-6 && same(lerp(g.P(a), g.P(c), k), g.P(i)); });
  const part = (s: number) => { const F: string[][] = []; for (const face of facesOf(S)) { const out: string[] = []; face.forEach((a, i) => { const c = face[(i + 1) % face.length], x = side(a), y = side(c); if (x === s || x === 0) out.push(a); if (x * y < 0) { const m = between(a, c); if (m) out.push(m); } }); if (out.length > 2 && out.some((i) => side(i) === s)) F.push(out); } F.push([...sec.r]); return F; };
  const mk = (F: string[][], map: (i: string) => string) => { const r = [...new Set(F.flat())]; b.add('khoi', r.map(map), { F: F.map((x) => x.map((i) => r.indexOf(i))) }, { ...S.st }); };
  // phần dời đi: phần có trọng tâm cao hơn (bằng nhau thì phần nằm bên phải hình vẽ)
  const c = (F: string[][]) => { const r = [...new Set(F.flat())]; return r.reduce((t, i) => t + g.P(i)[2] + g.proj(g.P(i))[0] * 1e-3, 0) / r.length; };
  let P = part(1), Q = part(-1); if (c(P) > c(Q)) [P, Q] = [Q, P];
  const up = new Map<string, string>(), mv = (i: string) => { let q = up.get(i); if (!q) { q = b.pt('dich', [i], Math.abs(n[2]) > 0.5 ? { z: d } : { y: d }, prime(b, i)); up.set(i, q); } return q; };
  mk(P, (i) => i); mk(Q, mv); b.add('poly', sec.r.map(mv), { an: 1 }, { ...sec.st });
  b.f.objs = b.f.objs.filter((o) => o !== S && o !== sec); b.add('poly', sec.r, { an: 1 }, { ...sec.st });
}

/** Trải các mặt của đa diện dọc theo một dãy mặt kề nhau, tìm đường thẳng ngắn nhất nối hai điểm. */
function shortest(b: Builder, p: string, q: string): string | void {
  const g = evalFig(b.f), P = g.P(p), Q = g.P(q), S = b.f.objs.find((o) => o.k === 'khoi' && [P, Q].every((x) => facesOf(o).some((F) => inFace(g, F, x)))); if (!S) return 'Hai điểm phải cùng nằm trên bề mặt một khối đa diện.';
  const F = facesOf(S); type P2 = [number, number]; type Best = { d: number; cuts: [string, string, number][] }; const z: { b: Best | null } = { b: null };
  // toạ độ phẳng của điểm X trong mặt có cạnh a–c đã đặt tại A2–C2, nằm phía đối diện mặt trước
  const place = (X: V3, a: V3, c: V3, A2: P2, C2: P2, s: number): P2 => { const l = vlen(vsub(c, a)), e = vmul(vsub(c, a), 1 / l), t = dot(vsub(X, a), e), h = vlen(vsub(vsub(X, a), vmul(e, t))), u: P2 = [(C2[0] - A2[0]) / l, (C2[1] - A2[1]) / l]; return [A2[0] + u[0] * t - s * u[1] * h, A2[1] + u[1] * t + s * u[0] * h]; };
  const go = (fi: number, at: Map<string, P2>, S2: P2, used: number[], cuts: { a: string; c: string; A: P2; C: P2 }[]) => {
    if (inFace(g, F[fi], Q)) {
      const [a, c] = [F[fi][0], F[fi][1]], other = F[fi].map((i) => at.get(i)!), A2 = at.get(a)!, C2 = at.get(c)!, turn = Math.sign(other.reduce((t, x) => t + (C2[0] - A2[0]) * (x[1] - A2[1]) - (C2[1] - A2[1]) * (x[0] - A2[0]), 0)) || 1, T2 = place(Q, g.P(a), g.P(c), A2, C2, turn);
      const d = Math.hypot(T2[0] - S2[0], T2[1] - S2[1]), out: [string, string, number][] = [];
      for (const k of cuts) { const D: P2 = [T2[0] - S2[0], T2[1] - S2[1]], E2: P2 = [k.C[0] - k.A[0], k.C[1] - k.A[1]], w = D[0] * E2[1] - D[1] * E2[0]; if (Math.abs(w) < 1e-12) return; const t = ((k.A[0] - S2[0]) * D[1] - (k.A[1] - S2[1]) * D[0]) / w; if (t < -1e-9 || t > 1 + 1e-9) return; out.push([k.a, k.c, Math.max(0, Math.min(1, t))]); }
      if (!z.b || d < z.b.d - 1e-9) z.b = { d, cuts: out };
    }
    if (used.length > 5) return;
    F[fi].forEach((a, i) => { const c = F[fi][(i + 1) % F[fi].length], nx = F.findIndex((f, j) => !used.includes(j) && f.includes(a) && f.includes(c)); if (nx < 0) return;
      const A2 = at.get(a)!, C2 = at.get(c)!, me = F[fi].map((x) => at.get(x)!), sd = -(Math.sign(me.reduce((t, x) => t + (C2[0] - A2[0]) * (x[1] - A2[1]) - (C2[1] - A2[1]) * (x[0] - A2[0]), 0)) || 1), m2 = new Map(F[nx].map((x) => [x, x === a ? A2 : x === c ? C2 : place(g.P(x), g.P(a), g.P(c), A2, C2, sd)] as const));
      go(nx, m2, S2, [...used, nx], [...cuts, { a, c, A: A2, C: C2 }]); });
  };
  F.forEach((f, i) => { if (!inFace(g, f, P)) return; const l = vlen(vsub(g.P(f[1]), g.P(f[0]))), A2: P2 = [0, 0], C2: P2 = [l, 0]; go(i, new Map(f.map((x) => [x, place(g.P(x), g.P(f[0]), g.P(f[1]), A2, C2, 1)] as const)), place(P, g.P(f[0]), g.P(f[1]), A2, C2, 1), [i], []); });
  if (!z.b) return 'Không tìm được đường đi trên bề mặt.';
  const mid = z.b.cuts.filter(([, , t], i, l) => !(i && t < 1e-9 && l[i - 1][2] < 1e-9)).map(([a, c, t]) => (t < 1e-6 ? a : t > 1 - 1e-6 ? c : b.pt('chia', [a, c], { k: t, lock: 1 })));
  b.add('gap', [p, ...mid, q].filter((x, i, l) => x !== l[i - 1]), {}, { c: 'red', w: 'thick' });
}

/** Trải khối ra mặt phẳng, thêm vào hình phẳng `b`. */
export function unfold(b: Builder, src: Fig, id: string): string | void {
  const g = evalFig(src), o = g.o.get(id); if (!o) return; const pl = (x: number, y: number, n?: string) => b.free(Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000, 0, n, n === undefined);
  const T3 = solidOf(g, o);
  if (T3) {
    const { r1, r2 } = T3, h = vlen(vsub(T3.o2, T3.o1)), l = Math.hypot(h, r1 - r2);
    if (Math.abs(r1 - r2) < 1e-9) { const w = 2 * Math.PI * r1, a = pl(0, 0, 'A'), c = pl(w, 0, 'B'), d = pl(w, h, 'C'), e = pl(0, h, 'D'); b.add('poly', [a, c, d, e]); b.add('circ', [pl(w / 2, -r1, 'O')], { r: r1 }); b.add('circ', [pl(w / 2, h + r1, "O'")], { r: r1 }); b.add('dodai', [e, d], { lb: '2\\pi r', lp: 'tren' }); b.add('dodai', [a, e], { lb: 'h', lp: 'trai' }); return; }
    const R = (l * Math.max(r1, r2)) / Math.abs(r1 - r2), q = R - l, al = (360 * Math.max(r1, r2)) / R, at = (x: number, t: number) => [x * Math.cos(t * Math.PI / 180), x * Math.sin(t * Math.PI / 180)] as const, s = -90 - al / 2, t = -90 + al / 2, O = pl(0, 0, 'S');
    const A = pl(...at(R, s), 'A'), B = pl(...at(R, t), 'B'); if (q < 1e-6) b.add('quat', [O, A, B]); else { b.add('cung', [O, A, B]); const C = pl(...at(q, s), 'C'), D = pl(...at(q, t), 'D'); b.add('cung', [O, C, D]); seg(b, A, C); seg(b, B, D); }
    b.add('circ', [pl(0, -R - Math.max(r1, r2), 'O')], { r: Math.max(r1, r2) }); return;
  }
  if (o.k !== 'khoi') return 'Chỉ trải được khối đa diện, hình trụ và hình nón.';
  const F = facesOf(o), done = new Set([0]); type P2 = [number, number];
  const place = (X: V3, a: V3, c: V3, A2: P2, C2: P2, s: number): P2 => { const L = vlen(vsub(c, a)), e = vmul(vsub(c, a), 1 / L), t = dot(vsub(X, a), e), h = vlen(vsub(vsub(X, a), vmul(e, t))), u: P2 = [(C2[0] - A2[0]) / L, (C2[1] - A2[1]) / L]; return [A2[0] + u[0] * t - s * u[1] * h, A2[1] + u[1] * t + s * u[0] * h]; };
  const ids = new Map<string, string>(), spot = (i: string, p: P2) => { const k = `${p[0].toFixed(3)},${p[1].toFixed(3)}`; let q = ids.get(k); if (!q) { q = pl(p[0], p[1], String(g.N(i))); ids.set(k, q); } return q; };
  // bắt đầu từ mặt đáy (mặt đầu), các mặt bên toả ra quanh đáy
  const f0 = F[0], l0 = vlen(vsub(g.P(f0[1]), g.P(f0[0]))), start = new Map(f0.map((x) => [x, place(g.P(x), g.P(f0[0]), g.P(f0[1]), [0, 0], [l0, 0], 1)] as const));
  b.add('poly', f0.map((i) => spot(i, start.get(i)!)));
  const q: { f: string[]; at: Map<string, P2> }[] = [{ f: f0, at: start }];
  while (q.length) { const { f, at } = q.shift()!; f.forEach((a, i) => { const c = f[(i + 1) % f.length], j = F.findIndex((x, k) => !done.has(k) && x.includes(a) && x.includes(c)); if (j < 0) return; done.add(j); const A2 = at.get(a)!, C2 = at.get(c)!, sd = -(Math.sign(f.reduce((t, x) => t + (C2[0] - A2[0]) * (at.get(x)![1] - A2[1]) - (C2[1] - A2[1]) * (at.get(x)![0] - A2[0]), 0)) || 1), m = new Map(F[j].map((x) => [x, x === a ? A2 : x === c ? C2 : place(g.P(x), g.P(a), g.P(c), A2, C2, sd)] as const)); b.add('poly', F[j].map((x) => spot(x, m.get(x)!))); q.push({ f: F[j], at: m }); }); }
}
/** Vẽ đúng hình dạng thật của mặt `face` (kèm các điểm nằm trong mặt và đoạn nối chúng) sang hình phẳng. */
export function flatten(b: Builder, src: Fig, face: string[]): void {
  const g = evalFig(src), A = g.P(face[0]), e = unit(vsub(g.P(face[1]), A)), n = unit(normal(A, g.P(face[1]), g.P(face[2]))); let w = cross(n, e); if (dot(w, vsub(g.P(face[2]), A)) < 0) w = vmul(w, -1);
  const id = new Map<string, string>(); for (const o of src.objs) if (o.k === 'pt' && g.p.has(o.id) && (face.includes(o.id) || o.v.ch !== 0)) { const d = vsub(g.P(o.id), A); if (Math.abs(dot(d, n)) < 1e-6) id.set(o.id, b.free(Math.round(dot(d, e) * 1000) / 1000, Math.round(dot(d, w) * 1000) / 1000, 0, String(o.v.n))); }
  b.add('poly', face.map((i) => id.get(i)!));
  for (const o of src.objs) if (['seg', 'gv', 'goc', 'bang', 'dodai'].includes(o.k) && o.r.every((i) => id.has(i))) b.add(o.k, o.r.map((i) => id.get(i)!), { ...o.v }, { ...o.st });
}
