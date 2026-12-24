// Ba trang nhập theo bảng: bảng biến thiên, biểu đồ, cây xác suất. Tờ xem trước ở trên, ô nhập ở dưới.
import { useState } from 'react';
import { BBT0, BBT_MAU, deriv, khaoSat, khaoSat2, type Bbt, type Cot, type Dau } from '../../lib/vehinh/bbt';
import { bdLoi, bdMau, LOAI_BD, type Bd } from '../../lib/vehinh/chart';
import { CAY_MAU, cayLoi, probs, type Cay, type Nut } from '../../lib/vehinh/tree';
import { r3 } from '../../lib/vehinh/expr';
import { IcPlus, IcX } from '../Icons';
import { Bat, Chon, OChu, OMau } from './Nhap';

type On<T> = (m: T, key: string) => void;
const trong = (): Cot => ({ x: '', d: '', y: '', y2: '', dd: '' });
/** cách hiện giá trị trong ô: \infty viết gọn thành ∞ để dễ đọc, gõ inf cũng được */
const show = (s: string) => s.replace(/\\infty/g, '∞'), back = (s: string) => s.replace(/∞/g, '\\infty');
const DAU: [Dau, string][] = [['+', '+'], ['-', '−'], ['h', '▨'], ['', ' ']];

export function BangBbt({ m, on, onMsg }: { m: Bbt; on: On<Bbt>; onMsg(s: string): void }) {
  const lap = (src: string, a = m.a, b = m.b, p: Partial<Bbt> = {}) => { try { const n = { ...m, ...p }, r = (n.dd ? khaoSat2(src, a, b) : khaoSat(src, a, b, n.chi)); on({ ...n, a, b, ...r, f: src }, `lap${Date.now()}`); } catch (e) { onMsg(e instanceof Error ? e.message : 'Không lập được bảng cho hàm số này.'); } };
  const col = (i: number, p: Partial<Cot>, k: string) => on({ ...m, cols: m.cols.map((c, j) => (j === i ? { ...c, ...p } : c)) }, `c${i}${k}`), sign = (key: 's' | 's2', i: number) => { const l = m[key].slice(), at = DAU.findIndex((d) => d[0] === (l[i] ?? '')); l[i] = DAU[(at + 1) % DAU.length][0]; on({ ...m, [key]: l }, `${key}${i}`); };
  const them = (i: number) => on({ ...m, cols: [...m.cols.slice(0, i + 1), trong(), ...m.cols.slice(i + 1)], s: [...m.s.slice(0, i + 1), m.s[i] ?? '+', ...m.s.slice(i + 1)], s2: [...m.s2.slice(0, i + 1), m.s2[i] ?? '', ...m.s2.slice(i + 1)] }, `them${m.cols.length}`), bo = (i: number) => on({ ...m, cols: m.cols.filter((_, j) => j !== i), s: m.s.filter((_, j) => j !== Math.min(i, m.s.length - 1)), s2: m.s2.filter((_, j) => j !== Math.min(i, m.s2.length - 1)) }, `bo${m.cols.length}`);
  const o = (i: number, k: 'x' | 'y' | 'y2', l: string) => <input className="xl-in" aria-label={`${l}, cột ${i + 1}`} value={show(m.cols[i][k])} onChange={(e) => col(i, { [k]: back(e.target.value) }, k)} />;
  const dauO = (key: 's' | 's2', i: number, l: string) => <td key={`${key}${i}`} className="dau"><button type="button" title="Bấm để đổi: + , − , gạch bỏ (không xác định), trống" aria-label={`${l}, khoảng ${i + 1}: ${m[key][i] === '+' ? 'dương' : m[key][i] === '-' ? 'âm' : m[key][i] === 'h' ? 'không xác định' : 'trống'}`} onClick={() => sign(key, i)}>{DAU.find((d) => d[0] === (m[key][i] ?? ''))?.[1]}</button></td>;
  const moc = (k: 'd' | 'dd', i: number, l: string) => <select className="xl-in" aria-label={`${l} tại mốc ${i + 1}`} value={m.cols[i][k]} onChange={(e) => col(i, { [k]: e.target.value as Cot['d'] }, k)}><option value="">–</option><option value="0">0</option><option value="||">||</option></select>;
  return <div className="vh-nhap">
    <span className="vh-chips">{BBT_MAU.map(([n, f]) => <button key={n} type="button" className="vh-chip" onClick={() => lap(f, '', '')}>{n}</button>)}</span>
    <form className="vh-dong" onSubmit={(e) => { e.preventDefault(); lap(m.f); }}><span>Tên hàm</span><input className="xl-in vh-so" aria-label="Tên hàm" value={m.n} onChange={(e) => on({ ...m, n: e.target.value }, 'n')} /><b className="vh-y">=</b><OChu v={m.f} on={(f) => on({ ...m, f }, 'f')} label="Công thức hàm số" ham /><span>trên</span><input className="xl-in vh-so" placeholder="−∞" aria-label="Xét từ" value={show(m.a)} onChange={(e) => on({ ...m, a: back(e.target.value) }, 'a')} /><span>đến</span><input className="xl-in vh-so" placeholder="+∞" aria-label="Xét đến" value={show(m.b)} onChange={(e) => on({ ...m, b: back(e.target.value) }, 'b')} /><button type="submit" className="btn btn-accent btn-sm">Lập bảng</button></form>
    <div className="vh-hang"><Bat v={m.chi} on={(chi) => { if (m.f.trim()) lap(m.f, m.a, m.b, { chi, dd: chi ? false : m.dd }); else on({ ...m, chi }, 'chi'); }}>Chỉ xét dấu</Bat>{!m.chi && <Bat v={m.dd} on={(dd) => { if (dd && m.f.trim()) lap(m.f, m.a, m.b, { dd }); else on({ ...m, dd }, 'dd'); }}>Thêm dòng y″</Bat>}<Bat v={m.fx} on={(fx) => on({ ...m, fx, n: fx && m.n === 'y' ? `f(${m.v})` : !fx && /^f\(/.test(m.n) ? 'y' : m.n }, 'fx')}>Ghi f({m.v}) thay cho y</Bat><label className="vh-bat-tat">Biến <input className="xl-in vh-so" aria-label="Tên biến" value={m.v} onChange={(e) => on({ ...m, v: e.target.value || 'x' }, 'v')} /></label></div>
    <div className="vh-bbt-cuon"><table className="vh-bbt"><tbody>
      <tr><th scope="row">{m.v}</th>{m.cols.flatMap((_, i) => [<td key={i}>{o(i, 'x', `Giá trị ${m.v}`)}</td>, ...(i < m.cols.length - 1 ? [<td key={`t${i}`} className="them"><button type="button" title="Thêm một mốc ở đây" aria-label={`Thêm mốc sau cột ${i + 1}`} onClick={() => them(i)}><IcPlus size={13} /></button></td>] : [])])}</tr>
      <tr><th scope="row">{m.chi ? m.n : deriv(m.n)}</th>{m.cols.flatMap((_, i) => [<td key={i}>{moc('d', i, m.chi ? m.n : 'Đạo hàm')}</td>, ...(i < m.cols.length - 1 ? [dauO('s', i, 'Dấu')] : [])])}</tr>
      {m.dd && !m.chi && <tr><th scope="row">{deriv(m.n, 2)}</th>{m.cols.flatMap((_, i) => [<td key={i}>{moc('dd', i, 'Đạo hàm cấp hai')}</td>, ...(i < m.cols.length - 1 ? [dauO('s2', i, 'Dấu y″')] : [])])}</tr>}
      {!m.chi && <tr><th scope="row">{m.n}</th>{m.cols.flatMap((c, i) => [<td key={i} className={c.d === '||' && i > 0 && i < m.cols.length - 1 ? 'doi' : undefined}>{o(i, 'y', 'Giá trị hàm')}{c.d === '||' && i > 0 && i < m.cols.length - 1 && o(i, 'y2', 'Giá trị bên phải')}</td>, ...(i < m.cols.length - 1 ? [<td key={`t${i}`} />] : [])])}</tr>}
      <tr className="bo"><th scope="row"><span className="sr-only">Xoá cột</span></th>{m.cols.flatMap((_, i) => [<td key={i}>{m.cols.length > 2 && <button type="button" title="Xoá mốc này" aria-label={`Xoá mốc ${i + 1}`} onClick={() => bo(i)}><IcX size={12} /></button>}</td>, ...(i < m.cols.length - 1 ? [<td key={`t${i}`} />] : [])])}</tr>
    </tbody></table></div>
    <p className="vh-ghi">Gõ được: inf, sqrt(3)/2, 2/3, m+1. Ở ô y, mốc có || giữa bảng thì có hai ô: giới hạn bên trái và bên phải. <button type="button" className="linkbtn" onClick={() => on({ ...BBT0, cols: BBT0.cols.map((c) => ({ ...c, x: /inf/.test(c.x) ? c.x : '', y: '', d: c.d })), f: '' }, 'moi')}>Làm bảng trống</button></p>
  </div>;
}

export function BangBd({ m, on, sel, onSel }: { m: Bd; on: On<Bd>; sel: string | null; onSel(s: string | null): void }) {
  const t = <K extends keyof Bd>(k: K, v: Bd[K]) => on({ ...m, [k]: v }, k), loi = bdLoi(m), hop = m.t === 'hop', quat = m.t === 'quat', ghep = m.t === 'ghep' || m.t === 'dagiac';
  return <div className="vh-nhap"><Chon label="Loại biểu đồ" v={m.t} opts={LOAI_BD} on={(k) => { onSel(null); on(bdMau(k), 't'); }} />{loi && <p className="vh-loi" role="alert">{loi}</p>}
    <div className="vh-luoi2">
      <div className="vh-h doc"><span>Tên biểu đồ</span><OChu v={m.ten} label="Tên biểu đồ" on={(x) => t('ten', x)} /></div>
      {!hop && <div className="vh-h doc"><span>{ghep ? 'Các đầu mút nhóm, cách nhau dấu ;' : 'Tên các mục, cách nhau dấu ;'}</span><OChu v={m.muc} label="Tên các mục" plain on={(x) => t('muc', x)} /></div>}
      <div className="vh-h doc"><span>{hop ? 'Số liệu mỗi dòng một hộp: nhỏ nhất; Q1; trung vị; Q3; lớn nhất (hoặc cả dãy số)' : m.t === 'cotkep' || m.t === 'doan' ? 'Số liệu, mỗi dòng một dãy' : ghep ? 'Tần số từng nhóm' : 'Số liệu'}</span>{hop || m.t === 'cotkep' || m.t === 'doan' ? <OChu v={m.sl} label="Số liệu" dai plain on={(x) => t('sl', x)} /> : <OChu v={m.sl} label="Số liệu" plain on={(x) => t('sl', x)} />}</div>
      {(m.t === 'cotkep' || m.t === 'doan' || hop) && <div className="vh-h doc"><span>Tên từng dãy, cách nhau dấu ;</span><OChu v={m.day} label="Tên từng dãy" plain on={(x) => t('day', x)} /></div>}
      {!quat && <><div className="vh-h doc"><span>Tên trục ngang</span><OChu v={m.tx} label="Tên trục ngang" on={(x) => t('tx', x)} /></div>{!hop && <div className="vh-h doc"><span>Tên trục đứng</span><OChu v={m.ty} label="Tên trục đứng" on={(x) => t('ty', x)} /></div>}</>}
    </div>
    <div className="vh-hang"><Bat v={m.gach} on={(x) => t('gach', x)}>Gạch chéo thay cho màu (in đen trắng)</Bat><Bat v={m.an} on={(x) => t('an', x)}>Ẩn số trên hình</Bat></div>
    {sel && /^\d+-\d+$/.test(sel) ? <div className="vh-h"><span>Màu phần đang chọn</span><OMau v={m.mau[sel]} none label="Màu phần đang chọn" on={(c) => { const mau = { ...m.mau }; if (c) mau[sel] = c; else delete mau[sel]; on({ ...m, mau }, `mau${sel}`); }} /></div> : <p className="vh-ghi">Bấm vào một cột hoặc một phần trên hình để đổi màu riêng phần đó.</p>}</div>;
}

const at = (k: Nut[], p: number[], f: (n: Nut) => Nut | null): Nut[] => k.flatMap((n, i) => (i !== p[0] ? [n] : p.length === 1 ? ((x) => (x ? [x] : []))(f(n)) : [{ ...n, k: at(n.k, p.slice(1), f) }]));
const moi = (e = 'A'): Nut => ({ e, p: '', k: [] });
export function BangCay({ m, on, sel, onSel }: { m: Cay; on: On<Cay>; sel: string | null; onSel(s: string | null): void }) {
  const [mau, setMau] = useState(''), set = (p: number[], q: Partial<Nut> | null, key: string) => on({ ...m, k: at(m.k, p, (n) => (q ? { ...n, ...q } : null)) }, key + p.join('.')), loi = cayLoi(m), S = sel ? sel.split('.').map(Number) : null, get = (k: Nut[], p: number[]): Nut | undefined => (p.length === 1 ? k[p[0]] : k[p[0]] && get(k[p[0]].k, p.slice(1)));
  const cur = S && S.every(Number.isInteger) ? get(m.k, S) : undefined, tang = (k: Nut[]): Nut[] => k.map((n) => (n.k.length ? { ...n, k: tang(n.k) } : { ...n, k: [moi('B'), moi('\\overline{B}')] }));
  const nhanh = (k: Nut[], p: number[]): React.ReactNode => { const pr = probs(k); return <ul>{k.map((n, i) => { const q = [...p, i], id = q.join('.'); return <li key={i} className={id === sel ? 'on' : undefined}><div className="vh-nut" onFocus={() => onSel(id)}><OChu v={n.e} label={`Biến cố nhánh ${id}`} on={(e) => set(q, { e }, 'e')} /><span>P =</span><input className="xl-in vh-so" aria-label={`Xác suất nhánh ${id}`} value={n.p} placeholder={pr[i] !== null && Number.isFinite(pr[i]) ? r3(pr[i]!, 4).replace('.', ',') : 'còn lại'} onChange={(e) => set(q, { p: e.target.value }, 'p')} />
    <button type="button" title="Thêm nhánh con" aria-label={`Thêm nhánh con cho ${id}`} onClick={() => set(q, { k: [...n.k, moi(n.k.length ? `B_{${n.k.length + 1}}` : 'B')] }, `con${n.k.length}`)}><IcPlus size={14} /></button><button type="button" title="Xoá nhánh" aria-label={`Xoá nhánh ${id}`} disabled={!p.length && k.length === 1} onClick={() => { onSel(null); set(q, null, 'xoa'); }}><IcX size={13} /></button></div>{n.k.length > 0 && nhanh(n.k, q)}</li>; })}</ul>; };
  return <div className="vh-nhap"><span className="vh-chips">{CAY_MAU.map(([n, f]) => <button key={n} type="button" className="vh-chip" aria-pressed={mau === n} onClick={() => { setMau(n); onSel(null); on(f(), `mau${n}`); }}>{n}</button>)}</span>{loi && <p className="vh-loi" role="alert">{loi}</p>}
    <div className="vh-cay">{nhanh(m.k, [])}</div>
    <div className="vh-hang"><button type="button" className="btn btn-outline btn-sm" onClick={() => on({ ...m, k: [...m.k, moi(`A_{${m.k.length + 1}}`)] }, `dau${m.k.length}`)}>Thêm nhánh đầu</button><button type="button" className="btn btn-outline btn-sm" onClick={() => on({ ...m, k: tang(m.k) }, `tang${Date.now()}`)}>Thêm một tầng</button></div>
    <div className="vh-h"><span>Chữ trên nhánh</span><Chon label="Chữ trên nhánh" v={m.kieu} opts={[['so', 'Số'], ['kh', 'P(B|A)'], ['ca', 'Cả hai'], ['trong', 'Trống']]} on={(kieu) => on({ ...m, kieu }, 'kieu')} /></div>
    <div className="vh-hang"><Bat v={m.khung} on={(khung) => on({ ...m, khung }, 'khung')}>Đóng khung biến cố</Bat><Bat v={m.tich} on={(tich) => on({ ...m, tich }, 'tich')}>Ghi tích ở cuối nhánh</Bat></div>
    <div className="vh-luoi2"><div className="vh-h doc"><span>Tên các tầng, cách nhau dấu ;</span><OChu v={m.tang} label="Tên các tầng" plain on={(x) => on({ ...m, tang: x }, 'tangten')} /></div><div className="vh-h doc"><span>Chữ ở gốc</span><OChu v={m.goc} label="Chữ ở gốc" on={(goc) => on({ ...m, goc }, 'goc')} /></div></div>
    {cur && S && <div className="vh-h"><span>Màu nhánh đang chọn</span><OMau v={cur.c} label="Màu nhánh" on={(c) => set(S, { c: c === 'black' ? undefined : c }, 'mau')} /></div>}
    <p className="vh-ghi">Bỏ trống xác suất thì HEdu lấy phần còn lại cho đủ 1.</p></div>;
}
