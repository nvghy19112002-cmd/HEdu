// Kiểm thử lõi vẽ hình: mã sinh ra phải đọc lại được, công cụ dựng đúng hình học, sửa mã thì hình đổi theo.
import assert from 'node:assert/strict';
import { applyCode, statements } from './edit';
import { asTex, codeOf, fullDoc, needs, widenAxes } from './emit';
import { type Bbt, bbtTex, BBT0, BBT_MAU, khaoSat, khaoSat2, xetDau } from './bbt';
import { bdLoi, bdMau, bdTex, LOAI_BD } from './chart';
import { cayLoi, cayTex, CAY_MAU } from './tree';
import { fnOf, num, parse, pretty, toTex } from './expr';
import { bienDoi, HAM_MAU, phuongTrinh, PT_MAU } from './forms';
import { sample, toolIcon } from './icons';
import { MAU_KHOI, MAU_PHANG } from './mau';
import { boundsOf, readTikz } from './read';
import { Builder, clone, cross, dot, evalFig, newFig, normal, removeObjs, vlen, vsub, type Fig, type FigId } from './scene';
import { isFig, moMa, newDoc, readDoc, slug, TRANG, trangTrang, writeDoc } from './doc';
import { dragPoint, duplicate, edgesOf, endMany, giong, hitsAt, khoaHuong, moveObjs, noPick, paper, press, spotAt, viewOf } from './pick';
import { nhanNet } from './stroke';
import { catHinh, dsHinh, hinhMoi, moHinh, xoaHinh } from './kho';
import { anHien, chepRa, danVao, maKep, suaO, thuTu } from './sua';
import { flatten, toolOf, TOOLS, unfold } from './tools';
import { VAT, vatCode } from './dovat';

let n = 0, bad = 0; const ok = (name: string, f: () => void) => { try { f(); n++; } catch (e) { bad++; console.error(`✗ ${name}\n${(e as Error).message.slice(0, 700)}\n${(e as Error).stack?.split('\n').filter((l) => /at file/.test(l)).slice(0, 2).join('\n')}`); } };
const near = (a: number, b: number, e = 1e-6, m = '') => assert.ok(Math.abs(a - b) < e, `${m} ${a} ≠ ${b}`);
const clean = (code: string, name: string) => { const r = readTikz(code); assert.deepEqual(r.errs.map((e) => `${code.split('\n')[e.ln]} → ${e.msg}`), [], name); assert.ok(!/NaN|undefined|Infinity|\[object/.test(code), `${name}: mã có giá trị hỏng\n${code}`); return r; };
const make = (kind: FigId, f: (b: Builder) => void): Fig => { const g = newFig(kind); f(new Builder(g)); return g; };
const use = (b: Builder, id: string, picks: string[][], v = {}) => { const t = toolOf(id)!; return t.make(b, picks, { ...Object.fromEntries((t.ask ?? []).map((a) => [a.k, a.d])), ...v }); };

ok('biểu thức gõ tay', () => {
  near(num('sqrt(3)/2'), Math.sqrt(3) / 2); near(num('2pi/3'), 2 * Math.PI / 3); near(num('1,5'), 1.5); assert.ok(Number.isNaN(num('ab(')));
  near(fnOf('2x^2-|x|')(-3), 15); near(fnOf('log_2(x)')(8), 3); near(fnOf('-x^2')(3), -9);
  assert.equal(pretty(Math.sqrt(3) / 2), '\\frac{\\sqrt{3}}{2}'); assert.equal(pretty(-1 / 3), '-\\frac{1}{3}'); assert.match(toTex(parse('(2x-1)/(x-1)')), /frac\{2x-1\}\{x-1\}/);
  assert.equal(asTex('α'), '$\\alpha$'); assert.equal(asTex('Bảng tin'), 'Bảng tin'); assert.equal(asTex('60°'), '$60^\\circ$');
});
ok('mọi công cụ dựng được và mã đọc lại không lỗi', () => {
  for (const d3 of [false, true]) for (const t of TOOLS.filter((x) => (d3 ? /[kz]/ : /[po]/).test(x.on))) {
    const s = sample(t, d3)!, m = t.make(s.b, s.picks, Object.fromEntries((t.ask ?? []).map((a) => [a.k, a.d]))); if (t.id !== 'tachkhoi') assert.equal(m, undefined, `${t.id}: ${m}`);
    clean(codeOf(s.b.f).text, `${t.id} ${d3 ? '3D' : '2D'}`); assert.ok(toolIcon(t.id, d3 ? 'kg' : 'oxy').length > 40, `${t.id} thiếu biểu tượng`);
  }
});
ok('hình mẫu, khối mẫu, đồ vật', () => {
  for (const m of MAU_PHANG) clean(codeOf(make('phang', (b) => m.make(b, 0, 0))).text, m.id);
  for (const m of MAU_KHOI) for (const v of [{ a: 20, b: 18, sgk: false }, { a: 20, b: 18, sgk: true }, { a: 0, b: 0, sgk: false }, { a: 200, b: 50, sgk: false }]) { const f = make('kg', (b) => m.make(b, 0, 0)); f.view = v; clean(codeOf(f).text, `${m.id} ${JSON.stringify(v)}`); }
  for (const k of Object.keys(VAT)) for (const net of [false, true]) clean(`\\begin{tikzpicture}\n${vatCode(k, '#ff8800'.length ? 'red!60' : undefined, net).join('\n')}\n\\end{tikzpicture}`, k);
});
ok('phép dựng đúng hình học', () => {
  const f = make('phang', (b) => { const A = b.free(0.3, 3, 0, 'A'), B = b.free(-2, -1, 0, 'B'), C = b.free(3, -0.5, 0, 'C'); use(b, 'duongcao', [[A], [B, C]]); use(b, 'ngoaitiep', [[A, B, C]]); use(b, 'noitiep', [[A, B, C]]); use(b, 'tructam', [[A, B, C]]); });
  const g = evalFig(f), P = (nm: string) => g.P(f.objs.find((o) => o.v.n === nm)!.id), [A, B, C, H, O, I, K] = ['A', 'B', 'C', 'H', 'O', 'I', 'H_1'].map(P);
  near(dot(vsub(A, H), vsub(C, B)), 0); near(vlen(vsub(O, A)), vlen(vsub(O, B))); near(vlen(vsub(O, A)), vlen(vsub(O, C)));
  const dist = (X: typeof A, U: typeof A, V: typeof A) => vlen(cross(vsub(X, U), vsub(V, U))) / vlen(vsub(V, U)); near(dist(I, A, B), dist(I, B, C)); near(dist(I, A, B), dist(I, A, C)); near(dot(vsub(K, B), vsub(C, A)), 0);
  // toạ độ mà bộ đọc tính từ lệnh calc phải trùng với mô hình
  const r = readTikz(codeOf(f).text); for (const o of f.objs) if (o.k === 'pt') { const q = r.pts.get(o.v.n)!, w = g.P(o.id); near(q[0], w[0], 3e-3, o.v.n); near(q[1], w[1], 3e-3, o.v.n); }
});
ok('tiếp tuyến, giao điểm', () => {
  const f = make('phang', (b) => { const O = b.free(0, 0, 0, 'O'), M = b.free(5, 1, 0, 'M'), c = b.add('circ', [O], { r: 2 }); use(b, 'tieptuyen', [[M], [c]]); const N = b.free(-4, 0.5, 0, 'N'), s = b.add('seg', [N, M]); use(b, 'giaodiem', [[s, N, M], [c]]); });
  const g = evalFig(f), M = g.P(f.objs.find((o) => o.v.n === 'M')!.id); for (const o of f.objs.filter((x) => x.v.d === 'tiep')) { const T = g.P(o.id); near(vlen(T), 2); near(dot(T, vsub(M, T)), 0, 1e-6); }
  assert.equal(f.objs.filter((o) => o.v.d === 'gt').length, 2); f.objs.filter((o) => o.v.d === 'gt').forEach((o) => near(vlen(g.P(o.id)), 2, 1e-3));
});
const cube = (b: Builder) => { MAU_KHOI.find((m) => m.id === 'lapphuong')!.make(b, 0, 0); return (nm: string) => b.f.objs.find((o) => o.v.n === nm)!.id; };
ok('thiết diện, nét khuất, tách khối, trải hình, đường ngắn nhất', () => {
  const f = make('kg', (b) => { const p = cube(b), mid = (a: string, c: string) => b.pt('chia', [p(a), p(c)], { k: 0.5, lock: 1 }); assert.equal(use(b, 'thietdien', [[mid('A', 'B')], [mid('B', 'C')], [mid("A'", "D'")]]), undefined); });
  const s = f.objs.find((o) => o.k === 'poly')!; assert.equal(s.r.length, 6, 'mặt phẳng qua ba trung điểm cắt lập phương theo lục giác'); const g = evalFig(f), nn = normal(g.P(s.r[0]), g.P(s.r[1]), g.P(s.r[2])); s.r.forEach((i) => near(dot(vsub(g.P(i), g.P(s.r[0])), nn), 0));
  const code = codeOf(f).text; assert.match(code, /\\draw\[dashed\] [^\n]*\(A\)/, 'ba cạnh qua đỉnh khuất A phải là nét đứt'); assert.equal((code.match(/\\draw\[dashed\][^\n]*/g) ?? [])[0]?.match(/\(A\)/g)?.length, 2);
  const h = clone(f), hb = new Builder(h); assert.equal(use(hb, 'tachkhoi', [s.r]), undefined); assert.equal(h.objs.filter((o) => o.k === 'khoi').length, 2); clean(codeOf(h).text, 'tách khối');
  for (const id of ['lapphuong', 'choptgdeu4', 'non', 'tru', 'noncut', 'ltlucgiac']) { const src = make('kg', (b) => MAU_KHOI.find((m) => m.id === id)!.make(b, 0, 0)), solid = src.objs.find((o) => o.k === 'khoi' || o.k === 'tron')!, net = make('phang', (b) => { assert.equal(unfold(b, src, solid.id), undefined); }); clean(codeOf(net).text, `trải ${id}`); if (id === 'lapphuong') assert.equal(net.objs.filter((o) => o.k === 'poly').length, 6); }
  const q = make('kg', (b) => { const p = cube(b); assert.equal(use(b, 'duongngan', [[p('A')], [p("C'")]]), undefined); }), way = q.objs.find((o) => o.k === 'gap')!, G = evalFig(q); let L = 0; way.r.forEach((x, i) => { if (i) L += vlen(vsub(G.P(x), G.P(way.r[i - 1]))); }); near(L, 2.8 * Math.sqrt(5), 1e-3, 'đường ngắn nhất trên lập phương cạnh a từ A tới C′ là a√5');
  const flat = make('phang', (b) => flatten(b, f, s.r)); assert.equal(flat.objs.filter((o) => o.k === 'poly').length, 1); const e = evalFig(flat), hx = flat.objs.find((o) => o.k === 'poly')!.r.map((i) => e.P(i)); near(vlen(vsub(hx[0], hx[1])), 1.4 * Math.SQRT2, 2e-3);
});
ok('đồ thị và phương trình', () => {
  for (const [, h] of HAM_MAU) clean(codeOf(make('oxy', (b) => { b.add('ham', [], { f: h, ten: 1 }); })).text, h);
  for (const k of ['oxy', 'oxyz'] as const) for (const [id, nm, src] of PT_MAU[k]) { const f = make(k, (b) => assert.equal(phuongTrinh(b, id, src), undefined, nm)); clean(codeOf(f).text, nm); }
  assert.match(String(phuongTrinh(new Builder(newFig('oxy')), 'dt', 'x^2+y^2+9=0')), /không phải đường tròn/);
  near(fnOf(bienDoi('x^2-2x', 'ngang', '1'))(2), 3); near(fnOf(bienDoi('(x+1)/(x-2)', 'oy', ''))(1), 0); near(fnOf(bienDoi('x^3', 'tri2', ''))(-2), 8);
  clean(codeOf(make('oxy', (b) => { b.add('bpt', [], { l: 'x+y<=4\nx-2y<=2\nx>=0', dinh: 1, pt: 1 }); b.add('bpt', [], { l: 'x+y<4\ny>0', m: 'gach' }); b.add('dtich', [], { f: 'x^2-1', g: 'x+1', S: 'S' }, { f: 'blue' }); b.add('khoitx', [], { t: 'Ox', f: 'sqrt(x)', g: '0.5', a: '1', b: '4', td: '2' }); b.add('khoitx', [], { t: 'Oy', f: 'sqrt(x)', a: '1', b: '3' }); })).text, 'miền, khối');
  for (const v of [{ g: '120', sin: 1, cos: 1, tan: 1, cot: 1 }, { g: '-pi/3', al: 1, sin: 1, db: 1 }, { g: '2pi/3', nua: 1, cos: 1 }]) clean(codeOf(make('phang', (b) => { b.add('dtlg', [], { x: 0, y: 0, r: 2, ...v }); })).text, 'lượng giác'); for (const v of [{ dl: 'x', n: 2 }, { dl: 'v', td: 1, n: 3 }, { dl: 'a', tr: 1, p: 'pi/3', T: '2', n: 1 }]) clean(codeOf(make('phang', (b) => { b.add('ddong', [], { x: 0, y: 0, ...v }); })).text, 'dao động');
});
ok('bảng biến thiên', () => {
  const m = khaoSat('y=x^3-3x+1'); assert.deepEqual(m.cols.map((c) => [c.x, c.y]), [['-\\infty', '-\\infty'], ['-1', '3'], ['1', '-1'], ['+\\infty', '+\\infty']]); assert.deepEqual(m.s, ['+', '-', '+']);
  const h = khaoSat('(2x-1)/(x-1)'); assert.deepEqual(h.cols[1], { x: '1', d: '||', y: '-\\infty', y2: '+\\infty', dd: '||' }); assert.equal(h.cols[0].y, '2');
  const c = khaoSat('sqrt(4-x^2)'); assert.deepEqual(c.cols.map((x) => x.x), ['-2', '0', '2']); assert.equal(c.cols[0].d, '||'); assert.equal(khaoSat('s(t)=t^3-3t').v, 't'); assert.equal(khaoSat('cbrt(x)').cols[1]?.d, '||'); assert.deepEqual(khaoSat('sqrt(x^2-1)').s, ['-', 'h', '+']);
  assert.deepEqual(khaoSat('e^(-x^2)').cols.map((x) => x.y), ['0', '1', '0']); assert.throws(() => khaoSat('sin(x)'), /quá nhiều mốc/); assert.deepEqual(khaoSat('(x-1)(x+2)/(x-3)', '', '', true).s, ['-', '+', '-', '+']);
  assert.equal(khaoSat2('x^3-3x^2+1').cols[2].dd, '0'); for (const [, f] of BBT_MAU) clean(bbtTex({ ...BBT0, ...khaoSat(f) }).text, f);
});
ok('biểu đồ, cây xác suất', () => {
  for (const [t] of LOAI_BD) { const m = bdMau(t); assert.equal(bdLoi(m), '', t); clean(bdTex({ ...m, mau: { '0-1': '#ff8800' }, ten: 'Tên' }).map((l) => l.s).join('\n'), t); clean(bdTex({ ...m, gach: true, an: true }).map((l) => l.s).join('\n'), t); }
  assert.match(bdLoi({ ...bdMau('ghep'), sl: '1;2' }), /cần 5 tần số/);
  for (const [nm, f] of CAY_MAU) { assert.equal(cayLoi(f()), '', nm); clean(cayTex({ ...f(), kieu: 'ca', khung: true }).map((l) => l.s).join('\n'), nm); } assert.match(cayTex(CAY_MAU[2][1]()).map((l) => l.s).join('\n'), /\\tfrac\{15\}\{56\}/);
  const bad = CAY_MAU[0][1](); bad.k[1].p = '0,7'; assert.match(cayLoi(bad), /phải bằng 1/);
});
ok('sửa mã thì hình đổi theo, lệnh lạ giữ nguyên', () => {
  const f = make('phang', (b) => { MAU_PHANG[5].make(b, 0, 0); }), c = codeOf(f), same = applyCode(f, c.tags, c.text); assert.equal(codeOf(same).text, c.text); assert.deepEqual(same.objs.map((o) => o.id), f.objs.map((o) => o.id));
  const mv = applyCode(f, c.tags, c.text.replace(/\\coordinate \(A\) at \([^)]*\);/, '\\coordinate (A) at (1,2);')); assert.deepEqual([mv.objs[0].v.x, mv.objs[0].v.y], [1, 2]); assert.equal(mv.objs.find((o) => o.v.n === 'H')!.v.d, 'chan', 'H vẫn là chân đường cao');
  const st = applyCode(f, c.tags, c.text.replace('\\draw (A)--(H);', '\\draw[red, dashed] (A)--(H);')), sg = st.objs.find((o) => o.k === 'seg')!; assert.deepEqual([sg.st.c, sg.st.d], ['red', 'dashed']);
  const ad = applyCode(f, c.tags, c.text.replace('\\end{tikzpicture}', '  \\coordinate (M) at ($(B)!0.5!(C)$);\n  \\draw[blue] (A)--(M);\n  \\draw[decorate, decoration={brace}] (B)--(C) node[midway]{lạ};\n\\end{tikzpicture}')); assert.equal(ad.objs.find((o) => o.v.n === 'M')!.v.d, 'chia'); assert.ok(ad.objs.some((o) => o.k === 'seg' && o.st.c === 'blue')); assert.match(codeOf(ad).text, /decoration=\{brace\}\] \(B\)--\(C\) node\[midway\]\{lạ\};/);
  const del = applyCode(f, c.tags, c.text.split('\n').filter((l) => !/\(A\)--\(H\)/.test(l)).join('\n')); assert.ok(!del.objs.some((o) => o.k === 'seg')); const lab = applyCode(f, c.tags, c.text.replace(/B\/-?\d+/, 'B/90')); assert.equal(lab.objs.find((o) => o.v.n === 'B')!.v.g, 90);
  const pasted = '\\begin{tikzpicture}[scale=0.8]\n\\coordinate (A) at (0,0); \\coordinate (B) at (4,0);\n\\coordinate (C) at (1,3);\n\\draw[thick] (A)--(B)--(C)--cycle;\n\\foreach \\x in {1,2} \\draw (\\x,0)--(\\x,1);\n\\end{tikzpicture}', e = newFig('phang'), ec = codeOf(e), p = applyCode(e, ec.tags, pasted); assert.equal(p.scale, 0.8); assert.deepEqual(p.objs.map((o) => o.k), ['pt', 'pt', 'pt', 'poly', 'raw']); clean(codeOf(p).text, 'dán mã');
  assert.equal(statements('\\draw (0,0);\n% ghi chú\n\\begin{scope}\n\\draw (1,1);\n\\end{scope}\n\\fill (0,0) circle (1pt);').length, 4);
});
ok('xoá điểm thì bỏ cả hình dựng từ nó; tên thư viện; tài liệu đủ', () => {
  const f = make('phang', (b) => { MAU_PHANG[5].make(b, 0, 0); }), r = removeObjs(f, [f.objs[1].id]); assert.deepEqual(r.objs.map((o) => o.v.n ?? o.k), ['A', 'C']); assert.deepEqual(needs(codeOf(f).text).libs, ['calc', 'angles']); assert.match(fullDoc(bbtTex(BBT0).text), /\\usepackage\{tkz-tab\}/);
});
ok('bút vẽ tay', () => {
  const j = (i: number) => 0.02 * Math.sin(i * 7.3); const path = (p: [number, number][], m = 14) => p.slice(1).flatMap((q, i) => Array.from({ length: m }, (_, k) => [p[i][0] + ((q[0] - p[i][0]) * k) / m + j(k + i), p[i][1] + ((q[1] - p[i][1]) * k) / m + j(k * 3 + i)] as [number, number]));
  assert.equal(nhanNet(path([[0, 0], [4, 1]]))!.k, 'seg'); assert.equal(nhanNet(Array.from({ length: 60 }, (_, i) => [2 * Math.cos(i / 9.4) + j(i), 2 * Math.sin(i / 9.4) + j(i + 5)] as [number, number]))!.k, 'circ');
  const t = nhanNet(path([[0, 0], [4, 0], [1, 3], [0, 0.05]]))!; assert.equal(t.k, 'poly'); assert.equal((t as { p: unknown[] }).p.length, 3); assert.equal((nhanNet(path([[0, 0], [4, 0], [4, 3], [0, 3], [0, 0.1]])) as { p: unknown[] }).p.length, 4); assert.equal(nhanNet(path([[0, 0], [2, 2], [4, 0]]))!.k, 'gap');
  assert.equal(nhanNet(Array.from({ length: 80 }, (_, i) => [i / 15, Math.sin(i / 10)] as [number, number]))!.k, 'cong');
});
ok('khung bao', () => { const b = boundsOf(readTikz('\\begin{tikzpicture}\n\\draw (0,0)--(2,1);\n\\end{tikzpicture}').prims)!; near(b[2], 2, 0.05); near(b[3], 1, 0.05); });
/** bấm chuột lên giấy đúng như màn Vẽ hình làm */
const giay = (f: Fig) => { const g = evalFig(f), c = codeOf(f, g), r = readTikz(c.text); return { g, v: viewOf(r.prims, c.tags) }; }, O = { tol: 0.2, snap: true };
ok('bấm chuột: dựng đa giác, đường cao, kéo điểm, dời, nhân đôi', () => {
  let f = newFig('phang'); const dung = (id: string, qs: [number, number][], het = false) => { const h = clone(f), b = new Builder(h), t = toolOf(id)!, s = noPick(); let r = ''; for (const q of qs) { const { g, v } = giay(h); r = press(b, t, s, g, v, q, O); } assert.equal(het ? endMany(t, s) : r, 'xong', id); const m = t.make(b, s.picks, {}); assert.ok(!m, m ?? ''); f = h; };
  dung('dagiac', [[-3, 0], [3, 0], [1.05, 4.02]], true); assert.deepEqual(f.objs.filter((o) => o.k === 'pt').map((o) => [o.v.x, o.v.y]), [[-3, 0], [3, 0], [1, 4]], 'điểm phải dính vào nút lưới');
  dung('duongcao', [[1.1, 3.95], [-2, 0.05]]); const g = evalFig(f), h = f.objs.find((o) => o.k === 'pt' && o.v.d !== 'td')!; near(g.P(h.id)[0], 1); near(g.P(h.id)[1], 0);
  const { v } = giay(f), c = f.objs.filter((o) => o.k === 'pt')[2]; assert.deepEqual(spotAt(g, v, [1.05, 4.05], O), { id: c.id }); assert.ok(hitsAt(v, [0, 0.02], 0.1).length);
  const f2 = dragPoint(f, g, c.id, [2, 5], O)!; near(evalFig(f2).P(h.id)[0], 2, 1e-6, 'kéo đỉnh thì chân đường cao chạy theo'); near(evalFig(f2).P(h.id)[1], 0);
  const p = f.objs.find((o) => o.k === 'poly')!, f3 = moveObjs(f, g, [p.id], [0, 0], [1, 1], true); assert.deepEqual(evalFig(f3).P(p.r[0]).slice(0, 2), [-2, 1]);
  const d = duplicate(f, g, [p.id]); assert.equal(d.f.objs.filter((o) => o.k === 'poly').length, 2); clean(codeOf(d.f).text, 'nhân đôi'); assert.equal(new Set(d.f.objs.filter((o) => o.k === 'pt').map((o) => o.v.n)).size, d.f.objs.filter((o) => o.k === 'pt').length, 'tên điểm không trùng');
});
ok('tỉ lệ hình khác 1: vị trí bấm vẫn khớp nét vẽ', () => { const f = make('kg', (b) => MAU_KHOI.find((m) => m.id === 'lapphuong')!.make(b, 0, 0)); f.scale = 0.6; const { g, v } = giay(f); for (const o of f.objs) if (o.k === 'pt') assert.ok(hitsAt(v, paper(g, g.P(o.id)), 0.03).length, 'điểm lệch khỏi nét'); });
ok('khối mẫu: không có hai cạnh khác nhau chồng lên nhau khi nhìn thẳng', () => { for (const m of MAU_KHOI) { const g = evalFig(make('kg', (b) => m.make(b, 0, 0))), E = edgesOf(g); for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const [a, c, d, e] = [E[i].a, E[i].b, E[j].a, E[j].b].map((x) => g.P(x)), [A, C, D, F] = [a, c, d, e].map((x) => paper(g, x)), u = [C[0] - A[0], C[1] - A[1]], L = Math.hypot(u[0], u[1]); if (L < 0.1) continue; const off = (q: readonly number[]) => Math.abs(u[0] * (q[1] - A[1]) - u[1] * (q[0] - A[0])) / L, t = (q: readonly number[]) => (u[0] * (q[0] - A[0]) + u[1] * (q[1] - A[1])) / L; if (off(D) > 0.08 || off(F) > 0.08) continue; const chung = Math.min(L, Math.max(t(D), t(F))) - Math.max(0, Math.min(t(D), t(F))), l = vlen(vsub(c, a)); assert.ok(chung < 0.25 || (vlen(cross(vsub(c, a), vsub(d, a))) < 0.05 * l && vlen(cross(vsub(c, a), vsub(e, a))) < 0.05 * l), `${m.n}: hai cạnh chồng nhau`); } } });
ok('miền nghiệm: trục nới vừa các đỉnh, nhãn đỉnh nằm ngoài miền', () => { const f = newFig('oxy'), id = new Builder(f).add('bpt', [], { l: 'x+2y<=16\nx>=0\ny>=0\nx<=7', dinh: 1 }); widenAxes(f, id); assert.deepEqual([f.ax.x, f.ax.y], [[-4, 8], [-3, 9]]); const c = codeOf(f).text; clean(c, 'miền'); assert.match(c, /\(0,8\) circle \(1\.2pt\) node\[above right/); assert.match(c, /\(7,4\.5\) circle \(1\.2pt\) node\[above right/); });
ok('tệp hình: lưu rồi mở lại y nguyên, tệp hỏng thì báo', () => {
  const d = newDoc(); d.ten = 'Đề thi số 1'; d.t.kg = make('kg', (b) => MAU_KHOI[0].make(b, 0, 0)); d.trang = 'kg'; assert.deepEqual(JSON.parse(JSON.stringify(readDoc(writeDoc(d)))), JSON.parse(JSON.stringify(d))); assert.equal(TRANG.filter(([t]) => isFig(t)).length, 4); assert.equal(slug(d.ten), 'de-thi-so-1'); assert.equal(slug('???'), 'hinh');
  for (const x of ['', '{}', '[]', '{"app":"khac"}', writeDoc(d).slice(0, -40), writeDoc(d).replace(/"objs":\[/, '"objs":[{"k":"la","id":1},')]) assert.throws(() => readDoc(x), Error, x.slice(0, 40));
});
ok('chép và dán: giữ cách dựng, tên không trùng, dán sang trang khác, mã riêng của phần chép', () => {
  const f = make('phang', (b) => { const A = b.free(0, 3, 0, 'A'), B = b.free(-2, 0, 0, 'B'), C = b.free(3, 0, 0, 'C'); b.add('poly', [A, B, C]); use(b, 'duongcao', [[A], [B, C]]); }), g = evalFig(f), all = f.objs.filter((o) => o.k !== 'pt').map((o) => o.id), k = chepRa(f, g, all);
  const r = danVao(f, k, 1) as { f: Fig; ids: string[] }, q = evalFig(r.f), H = r.f.objs.find((o) => o.k === 'pt' && o.v.d !== 'td' && String(o.v.n).endsWith("'"))!; assert.equal(r.ids.length, all.length); near(q.P(H.id)[0], 1); near(q.P(H.id)[1], -1); clean(codeOf(r.f).text, 'dán');
  const names = r.f.objs.filter((o) => o.k === 'pt').map((o) => o.v.n); assert.equal(new Set(names).size, names.length); const one = chepRa(f, g, [f.objs.find((o) => o.k === 'seg')!.id]); assert.ok(one.objs.every((o) => o.k !== 'pt' || o.v.d === 'td'), 'chỉ chép đường cao thì chân đường cao thành điểm tự do');
  const x = danVao(newFig('oxy'), k, 0) as { f: Fig }; assert.equal(x.f.objs.length, k.objs.length); assert.match(String(danVao(newFig('kg'), k, 0)), /không dán chéo/); clean(maKep(f, one), 'mã phần chép'); assert.ok(!/cycle/.test(maKep(f, one)));
  const c = make('phang', (b) => { const O1 = b.free(0, 0, 0, 'O'), a = b.add('circ', [O1], { r: 2 }), M = b.free(3, 0, 0, 'M'), e = b.add('circ', [M], { r: 2 }); b.pt('gt', [a, e], { i: 0 }, 'P'); }), kc = chepRa(c, evalFig(c), c.objs.filter((o) => o.k === 'circ' || o.v.d === 'gt').map((o) => o.id)); assert.ok(kc.objs.some((o) => o.v.d === 'gt')); clean(codeOf((danVao(c, kc, 1) as { f: Fig }).f).text, 'giao điểm');
});
ok('thứ tự trên dưới, ẩn và hiện', () => {
  const f = make('phang', (b) => { const p = [[0, 0], [3, 0], [1, 2]].map(([x, y]) => b.free(x, y)); b.add('poly', p, {}, { f: 'red' }); b.add('circ', [p[0]], { r: 1 }, { f: 'blue' }); b.pt('tren', [b.f.objs[4].id], { t: 1 }, 'N'); }), [tg, tr] = [f.objs[3].id, f.objs[4].id];
  const t = thuTu(f, [tg], true), at = (h: Fig, i: string) => h.objs.findIndex((o) => o.id === i); assert.ok(at(t, tg) > at(t, tr)); assert.equal(t.objs.length, f.objs.length); const d = thuTu(f, [tr], false); assert.ok(at(d, tr) < at(d, tg)); for (const h of [t, d]) { h.objs.forEach((o, i) => o.r.forEach((r) => assert.ok(at(h, r) < i, 'phải đứng sau thứ nó dựa vào'))); clean(codeOf(h).text, 'thứ tự'); }
  const a = anHien(f, [tr], true); assert.ok(!/circle \(1\)/.test(codeOf(a).text)); assert.equal(codeOf(anHien(a, [tr], false)).text, codeOf(f).text); const c2 = codeOf(a), ap = applyCode(a, c2.tags, c2.text.replace('\\draw[fill=red', '\\draw[thick, fill=red')); assert.ok(ap.objs.some((o) => o.v.giau), 'sửa mã không làm mất hình đang ẩn');
  const k = make('kg', (b) => { const p = cube(b); b.add('seg', [p('A'), p("C'")]); }), kh = k.objs.find((o) => o.k === 'khoi')!; assert.ok(!/dashed/.test(codeOf(anHien(k, [kh.id], true)).text), 'khối ẩn không che nét khác');
});
ok('gióng thẳng và khoá hướng', () => {
  const f = make('phang', (b) => { b.free(1.23, 1.23, 0, 'A'); b.free(4, 3, 0, 'B'); }), { g, v } = giay(f), s = spotAt(g, v, [1.3, 2.23], O) as { at: [number, number, number] }; near(s.at[0], 1.23); assert.equal(giong(g, s.at).length, 1);
  near((spotAt(g, v, [1.15, 2.1], O) as { at: number[] }).at[0], 1.23, 1e-6, 'gần điểm cũ hơn nút lưới thì gióng theo điểm'); const p = khoaHuong([1, 1], [4.1, 1.3], true); near(p[0], 4); near(p[1], 1); const q = khoaHuong([0, 0], [2, 2.1], false); near(q[0], q[1]); const h = dragPoint(f, g, f.objs[1].id, [3.25, 1.3], O)!; near(h.objs[1].v.y, 1.23, 1e-6, 'kéo gần ngang hàng thì gióng theo');
});
ok('bảng xét dấu nhiều dòng', () => {
  const x = xetDau('2x+1\nx-3\n(2x+1)/(x-3)'); assert.equal(x.xs.length, 4); assert.deepEqual(x.hang.map((h) => h.s.join('')), ['-++', '--+', '+-+']); assert.deepEqual(x.hang.map((h) => h.d.join(',')), ['0,t', 't,0', '0,||']); const t = bbtTex({ ...BBT0, xd: x }).text; clean(t, 'xét dấu'); assert.equal(t.split('\\tkzTabLine').length, 4);
  assert.deepEqual(xetDau('x^2+1').hang[0].s, ['+']); clean(bbtTex({ ...BBT0, xd: xetDau('x^2+1') }).text, 'không có mốc'); assert.throws(() => xetDau('2x+'), /Dòng “2x\+”/); assert.throws(() => xetDau(' '), /ít nhất một/);
});
ok('mở mã có sẵn vào đúng trang', () => {
  for (const m of [MAU_KHOI[2], MAU_KHOI[12]]) for (const view of [{ a: 35, b: 25, sgk: false }, { a: 20, b: 18, sgk: true }]) { const f = make('kg', (b) => m.make(b, 0, 0)); f.view = view; const d = moMa(codeOf(f).text); assert.equal(d.trang, 'kg'); assert.deepEqual(d.t.kg.view, view, m.id); clean(codeOf(d.t.kg).text, m.id); }
  const la = moMa('\\begin{tikzpicture}[scale=0.7, x=0.8cm, y=1.2cm]\n\\draw (0,0)--(3,2);\n\\end{tikzpicture}'); assert.equal(la.trang, 'phang'); assert.match(codeOf(la.t.phang).text, /x=0\.8cm, y=1\.2cm/); assert.equal(moMa(bbtTex(BBT0).text).trang, 'bbt'); assert.ok(trangTrang(newDoc())); assert.ok(!trangTrang(la));
});

ok('ẩn hình thì điểm riêng của nó ẩn theo, điểm dùng chung ở lại; sửa nhanh', () => {
  const f = make('phang', (b) => { const [A, B, C, D] = [[0, 0, 'A'], [3, 0, 'B'], [1, 2, 'C'], [5, 2, 'D']].map(([x, y, n]) => b.free(x as number, y as number, 0, n as string)); b.add('poly', [A, B, C]); b.add('seg', [B, D]); }), id = f.objs.find((o) => o.k === 'poly')!.id, a = anHien(f, [id], true), an = (h: Fig) => h.objs.filter((o) => o.v.giau).map((o) => o.v.n ?? o.k).join();
  assert.equal(an(a), 'A,C,poly'); assert.equal(an(anHien(a, [id], false)), ''); const A = f.objs[0].id; assert.match(String(suaO(f, A, 'n', 'B')), /Đã có điểm tên B/); assert.equal((suaO(f, A, 'n', 'M') as Fig).objs[0].v.n, 'M'); assert.equal(suaO(f, A, 'n', 'A'), f);
  const h = make('oxy', (b) => { b.add('ham', [], { f: 'x^2' }); }); assert.equal(typeof suaO(h, h.objs[0].id, 'f', '2x+'), 'string'); assert.equal((suaO(h, h.objs[0].id, 'f', 'y = 2x') as Fig).objs[0].v.f, '2x');
});
ok('Hình của tôi: nhiều hình, bản cũ một hình, hình trắng không chiếm chỗ', () => {
  const kho = (o: Record<string, string> = {}) => ({ o, getItem: (k: string) => o[k] ?? null, setItem: (k: string, v: string) => { o[k] = v; }, removeItem: (k: string) => { delete o[k]; }, key: (i: number) => Object.keys(o)[i] ?? null, get length() { return Object.keys(o).length; } });
  const d = newDoc(); d.ten = 'Cũ'; d.t.phang = make('phang', (b) => { b.free(1, 2, 0, 'A'); }); const s = kho({ 'hedu.vehinh': writeDoc(d) }), m = moHinh(s); assert.equal(m.doc.ten, 'Cũ'); assert.equal(dsHinh(s).length, 1); assert.equal(moHinh(s).id, m.id);
  const n = hinhMoi(); catHinh(s, n.id, n.doc); assert.equal(dsHinh(s).length, 1, 'hình trắng không giữ'); catHinh(s, n.id, { ...d, ten: 'Mới' }, Date.now() + 5); assert.deepEqual(dsHinh(s).map((x) => x.doc.ten), ['Mới', 'Cũ']); assert.equal(moHinh(s).doc.ten, 'Mới'); xoaHinh(s, n.id); assert.equal(dsHinh(s).length, 1);
  s.setItem('hedu.vehinh.h.hong', '1\n{hỏng'); assert.equal(dsHinh(s).length, 1); assert.ok(trangTrang(moHinh(kho({ 'hedu.vehinh': '{hỏng' })).doc));
});

ok('cỡ bảng: tự tính, gõ tay, số không dùng được thì bỏ qua', () => {
  const d = (p: Partial<Bbt>) => bbtTex({ ...BBT0, ...p }).rows[1].trim(); assert.equal(d({}), '\\tkzTabInit[nocadre=false, lgt=1.2, espcl=2.5, deltacl=0.6]'); assert.equal(d({ cot1: 3, gian: 1.8, bo: true }), '\\tkzTabInit[nocadre, lgt=3, espcl=1.8, deltacl=0.6]'); assert.equal(d({ cot1: 0, gian: 99 }), d({}));
});
console.log(`vehinh: ${n} nhóm kiểm thử đạt`);
assert.equal(bad, 0, `${bad} nhóm kiểm thử vẽ hình không đạt`);
