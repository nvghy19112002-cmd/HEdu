// Khung thuộc tính nổi ở góc phải khung vẽ: sửa đối tượng đang chọn.
import { useRef, useState } from 'react';
import { FORM, titleOf } from '../../lib/vehinh/forms';
import { autoAngle } from '../../lib/vehinh/emit';
import { DEF, is3d, type Fig, type Geo, type Obj, type Style, type Vals } from '../../lib/vehinh/scene';
import { suaO } from '../../lib/vehinh/sua';
import { IcCopy, IcTrash, IcX } from '../Icons';
import { Mat } from './DanhSach';
import { Bat, Chon, KieuNet, OChu, OMau, OSo, Truong } from './Nhap';

const TO = new Set(['poly', 'circ', 'cung', 'quat', 'elip', 'vanh', 'mp', 'cau', 'tron', 'kh', 'khoi', 'nmp', 'dtich', 'khoitx', 'bpt', 'cong']), KHONG_NET = new Set(['nmp', 'dtich', 'chu', 'vat', 'raw', 'dtlg', 'ddong', 'bpt']);
const MUI: [string, string][] = [['', 'Không'], ['->', 'Đầu cuối →'], ['<-', 'Đầu đầu ←'], ['<->', 'Hai đầu ↔']];
const VI_TRI: [string, string, string][] = [['tren', 'Trên', 'Đặt trên'], ['duoi', 'Dưới', 'Đặt dưới'], ['trai', 'Trái', 'Đặt bên trái'], ['phai', 'Phải', 'Đặt bên phải'], ['doc', 'Dọc nét', 'Chữ nằm dọc theo nét']];
/** chỗ đứng (dời khỏi góc phải) và trạng thái thu gọn, giữ qua các lần chọn */
let dat: [number, number] = [0, 0], gon = false;
const GOC = ['30°', '45°', '60°', 'α', 'β', 'φ'];

export function ThuocTinh({ fig, geo, ids, on, onDelete, onCopy, onAn, onClose, onMsg, trai }: { fig: Fig; geo: Geo; ids: readonly string[]; /** `key` gộp các lần sửa liên tiếp cùng một ô thành một bước hoàn tác */ on(f: Fig, key: string): void; onDelete(): void; onCopy(): void; onAn(giau: boolean): void; onClose(): void; onMsg(s: string): void; /** đứng bên trái vì hình đang chọn nằm ở góc phải */ trai?: boolean }) {
  const the = useRef<HTMLElement>(null), keo = useRef<{ x: number; y: number; d: [number, number]; w: number; h: number; z: number } | null>(null), [cho, setCho] = useState(dat), [thu, setThu] = useState(gon);
  const list = ids.map((i) => geo.o.get(i)).filter((o): o is Obj => !!o); if (!list.length) return null; const o = list[0], one = list.length === 1, d3 = is3d(fig);
  const setV = (p: Vals, k: string) => on({ ...fig, objs: fig.objs.map((x) => (x.id === o.id ? { ...x, v: { ...x.v, ...p } } : x)) }, `v${o.id}${k}`), s = new Set(ids);
  const setSt = (p: Style, k: string) => on({ ...fig, objs: fig.objs.map((x) => (s.has(x.id) ? { ...x, st: { ...x.st, ...p } } : x)) }, `s${ids.join()}${k}`);
  const rename = (t: string) => { const n = suaO(fig, o.id, 'n', t); if (typeof n === 'string') onMsg(n); else if (n !== fig) on(n, `v${o.id}n`); }, an = list.every((x) => x.v.giau);
  const p = geo.P(o.id), free = o.v.d === 'td' || o.v.d === 'ma', xyz = (i: 0 | 1 | 2) => (x: number) => setV({ d: 'td', s: undefined, [['x', 'y', 'z'][i]]: x }, `xyz${i}`);
  return (
    <section ref={the} className={`vh-noi vh-tt${thu ? ' gon' : ''}${trai && !cho[0] && !cho[1] ? ' trai' : ''}`} style={{ transform: `translate(${cho[0]}px, ${cho[1]}px)` }} aria-label="Thuộc tính">
      <header title="Kéo để dời bảng này" onPointerDown={(e) => { if ((e.target as HTMLElement).closest('button')) return; const r = the.current!, p = r.offsetParent as HTMLElement; keo.current = { x: e.clientX, y: e.clientY, d: cho, w: p.clientWidth - r.offsetWidth - 20, h: p.clientHeight - 60, z: r.getBoundingClientRect().width / r.offsetWidth || 1 }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { const k = keo.current; if (k) setCho((dat = [Math.max(-k.w, Math.min(0, k.d[0] + (e.clientX - k.x) / k.z)), Math.max(0, Math.min(k.h, k.d[1] + (e.clientY - k.y) / k.z))])); }} onPointerUp={() => { keo.current = null; }}><b>{one ? titleOf(fig, o) : `${list.length} đối tượng`}</b><button type="button" title="Nhân đôi (Ctrl D)" aria-label="Nhân đôi" onClick={onCopy}><IcCopy size={16} /></button><button type="button" title={an ? 'Hiện lại' : 'Ẩn khỏi hình và mã'} aria-label={an ? 'Hiện lại' : 'Ẩn'} onClick={() => onAn(!an)}><Mat dong={an} /></button><button type="button" title="Xoá (Delete)" aria-label="Xoá" onClick={onDelete}><IcTrash size={16} /></button><button type="button" title={thu ? 'Mở rộng' : 'Thu gọn'} aria-label={thu ? 'Mở rộng' : 'Thu gọn'} aria-expanded={!thu} onClick={() => setThu((gon = !thu))}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={thu ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'} /></svg></button><button type="button" title="Đóng" aria-label="Đóng" onClick={onClose}><IcX size={15} /></button></header>
      {!thu && <div className="vh-tt-than">
        {one && o.k === 'pt' && <>
          <div className="vh-h"><span>Tên</span><OChu key={o.id} v={String(o.v.n)} label="Tên điểm" lazy plain on={rename} /></div>
          {free ? <div className="vh-h"><span>Toạ độ</span><OSo label="x" v={p[0]} on={xyz(0)} /><OSo label="y" v={p[1]} on={xyz(1)} />{d3 && <OSo label="z" v={p[2]} on={xyz(2)} />}</div> : <p className="vh-ghi">{DEF[o.v.d]?.n ?? 'Điểm dựng'}. Điểm này tự chạy theo hình.</p>}
          {o.v.d === 'chia' && <label className="vh-h"><span>Tỉ số k</span><OSo label="Tỉ số k" v={o.v.k} on={(k) => setV({ k }, 'k')} /></label>}{o.v.d === 'quay' && <label className="vh-h"><span>Góc quay</span><OSo label="Góc quay" v={o.v.a} on={(a) => setV({ a }, 'a')} /></label>}{o.v.d === 'vitu' && <label className="vh-h"><span>Tỉ số k</span><OSo label="Tỉ số vị tự" v={o.v.k} on={(k) => setV({ k }, 'k')} /></label>}
          <div className="vh-hang"><Bat v={o.v.ch !== 0} on={(x) => setV({ ch: x ? undefined : 0 }, 'ch')}>Chấm</Bat><Bat v={o.v.te !== 0} on={(x) => setV({ te: x ? undefined : 0 }, 'te')}>Ghi tên</Bat></div>
          {o.v.te !== 0 && <><div className="vh-h"><span>Chữ ghi</span><OChu v={String(o.v.lb ?? '')} ph={String(o.v.n)} label="Chữ ghi cạnh điểm" on={(x) => setV({ lb: x || undefined }, 'lb')} /></div>
            <div className="vh-h"><span>Hướng tên</span><OSo label="Hướng tên (độ)" v={o.v.g ?? autoAngle(geo, o.id)} on={(g) => setV({ g }, 'g')} />{o.v.g !== undefined && <button type="button" className="linkbtn" onClick={() => setV({ g: undefined, xa: undefined }, 'g0')}>Tự đặt</button>}</div></>}
          <div className="vh-h"><span>Màu</span><OMau v={o.st.c} label="Màu điểm" on={(c) => setSt({ c: c === 'black' ? undefined : c }, 'c')} /></div>
        </>}
        {one && o.k === 'seg' && <>
          <div className="vh-h"><span>Nhãn</span><OChu v={String(o.v.lb ?? '')} label="Nhãn của đoạn" on={(lb) => setV({ lb: lb || undefined, ...(lb ? { do: undefined } : {}) }, 'lb')} /></div><Bat v={!!o.v.do} on={(x) => setV({ do: x ? 1 : undefined, ...(x ? { lb: undefined } : {}) }, 'do')}>Ghi độ dài, tự đổi theo hình</Bat>
          {(o.v.lb || o.v.do) && <Chon label="Đặt nhãn" v={o.v.lp ?? ''} opts={VI_TRI} on={(lp) => setV({ lp: lp === o.v.lp ? undefined : lp }, 'lp')} />}
          <div className="vh-h"><span>Mũi tên</span><select className="xl-in" aria-label="Mũi tên" value={o.v.a ?? ''} onChange={(e) => setV({ a: e.target.value || undefined }, 'a')}>{MUI.map(([a, b]) => <option key={a} value={a}>{b}</option>)}{o.v.a && !MUI.some(([a]) => a === o.v.a) && <option value={o.v.a}>{o.v.a}</option>}</select></div>
          <div className="vh-h"><span>Vạch bằng nhau</span><Chon label="Số vạch bằng nhau" v={String(o.v.tk ?? 0)} opts={[['0', '0'], ['1', '1'], ['2', '2'], ['3', '3']]} on={(x) => setV({ tk: Number(x) || undefined }, 'tk')} /></div>
          <div className="vh-h"><span>Kéo dài (cm)</span><OSo label="Kéo dài phía đầu" v={o.v.e0 ?? 0} on={(x) => setV({ e0: x || undefined }, 'e0')} /><OSo label="Kéo dài phía cuối" v={o.v.e1 ?? 0} on={(x) => setV({ e1: x || undefined }, 'e1')} /></div>
        </>}
        {one && o.k === 'dodai' && <Chon label="Đặt nhãn" v={o.v.lp ?? ''} opts={VI_TRI} on={(lp) => setV({ lp: lp === o.v.lp ? undefined : lp }, 'lp')} />}
        {one && o.k === 'goc' && <span className="vh-chips">{GOC.map((x) => <button key={x} type="button" className="vh-chip" aria-pressed={o.v.lb === x} onClick={() => setV({ lb: o.v.lb === x ? undefined : x, do: undefined }, 'lb')}>{x}</button>)}</span>}
        {one && o.k === 'raw' ? <><p className="vh-ghi">Lệnh TikZ gõ tay, HEdu giữ nguyên văn khi sinh mã.</p><textarea className="xl-in vh-raw" aria-label="Lệnh TikZ" spellCheck={false} value={String(o.v.s)} onChange={(e) => setV({ s: e.target.value }, 'raw')} /></> : one && (FORM[o.k] ?? []).map((f) => <Truong key={f[0]} f={f} v={o.v} on={setV} />)}
        {one && ['circ', 'cau'].includes(o.k) && (o.r.length > 1 || o.v.dt) && <p className="vh-ghi">Bán kính chạy theo điểm trên hình.</p>}
        {!(one && o.k === 'pt') && list.some((x) => x.k !== 'raw') && <KieuNet st={list.find((x) => x.k !== 'pt')?.st ?? o.st} on={setSt} net={!list.every((x) => KHONG_NET.has(x.k))} to={list.some((x) => TO.has(x.k) && (x.k !== 'cong' || !!x.v.kin) && (x.k !== 'cung' || !!x.v.kin))} />}
        {one && (o.k === 'vat' || o.k === 'dodai' || o.k === 'chu') && o.k !== 'dodai' && <div className="vh-h"><span>Màu</span><OMau v={o.st.c ?? (o.k === 'vat' ? undefined : 'black')} label="Màu" on={(c) => setSt({ c: c === 'black' && o.k === 'chu' ? undefined : c }, 'c')} />{o.k === 'vat' && o.st.c && <button type="button" className="linkbtn" onClick={() => setSt({ c: undefined }, 'c0')}>Màu gốc</button>}</div>}
      </div>}
    </section>
  );
}
