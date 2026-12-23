import { useEffect, useState, useSyncExternalStore } from 'react';
import { FIG_MAX, FIG_MIN, getFigPrefs, setFigPrefs, subscribeFig } from '../lib/figscale';
import { getFit, getZoom, resetZoom, setFit, setZoom, stepZoom, subscribeZoom, ZOOM_DEFAULT, ZOOM_MAX, ZOOM_MIN } from '../lib/zoom';
import { SetRow } from './SetRow';

export const useZoom = (): number => useSyncExternalStore(subscribeZoom, getZoom, getZoom);
const pct = (z: number) => `${Math.round(z * 100)}%`;

/** Hiện mức zoom vài giây sau mỗi lần đổi; bấm vào để về 100%. */
export function ZoomIndicator() {
  const z = useZoom();
  const [shown, setShown] = useState(false);
  const [first, setFirst] = useState(true);
  useEffect(() => {
    if (first) { setFirst(false); return; }
    setShown(true);
    const t = setTimeout(() => setShown(false), 1800);
    return () => clearTimeout(t);
  }, [z]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!shown) return null;
  return (
    <div className="zoom-ind" role="status" aria-live="polite">
      <b>{pct(z)}</b>
      {z !== ZOOM_DEFAULT && <button type="button" className="btn btn-sm" onClick={resetZoom}>Về 100%</button>}
    </div>
  );
}

/** Khối điều chỉnh trong màn Hệ thống. */
export function ZoomPanel() {
  const z = useZoom();
  const fit = useSyncExternalStore(subscribeZoom, getFit, getFit);
  return (
    <section className="panel" aria-label="Cỡ hiển thị">
      <h2>Cỡ hiển thị</h2>
      <div className="ht2-set">
        <SetRow t="Phóng to, thu nhỏ" d="80–150%, chỉ lưu cho máy này. Cũng dùng được Ctrl + lăn chuột, chụm hai ngón, hoặc phím Ctrl + / Ctrl − / Ctrl 0.">
          <button type="button" className="btn btn-sm ht2-ico" aria-label="Thu nhỏ" disabled={z <= ZOOM_MIN} onClick={() => setZoom(stepZoom(z, -1))}>−</button>
          <b className="zoom-val" aria-live="polite">{pct(z)}</b>
          <button type="button" className="btn btn-sm ht2-ico" aria-label="Phóng to" disabled={z >= ZOOM_MAX} onClick={() => setZoom(stepZoom(z, 1))}>+</button>
          <button type="button" className="btn btn-sm" disabled={z === ZOOM_DEFAULT} onClick={resetZoom}>Đặt lại 100%</button>
        </SetRow>
        <SetRow t="Tự co giãn theo cửa sổ" d="Thu nhỏ cửa sổ thì cả giao diện nhỏ lại theo đúng tỉ lệ, bố cục giữ như khi mở toàn màn.">
          <input type="checkbox" className="ht2-sw" aria-label="Tự co giãn theo cửa sổ" checked={fit} onChange={(e) => setFit(e.target.checked)} />
        </SetRow>
      </div>
    </section>
  );
}

/** Cỡ hình TikZ trong xem nhanh: cân bằng cho các hình không quá to/quá nhỏ so với nhau. */
export function FigScalePanel() {
  const p = useSyncExternalStore(subscribeFig, getFigPrefs, getFigPrefs);
  return (
    <section className="panel" aria-label="Cỡ hình trong xem trước">
      <h2>Cỡ hình trong xem trước</h2>
      <span className="sys-hint">Chỉ đổi cách hiển thị, không đổi mã LaTeX. “Xem chuẩn” luôn là kích thước thật.</span>
      <div className="ht2-set">
        <SetRow t="Cách hiện hình" d="“Cân bằng” kéo các hình về gần một cỡ chung, giữ nguyên tỉ lệ; hình đã đặt \resizebox thì giữ theo mã.">
          <div className="seg" role="group" aria-label="Cách hiện hình">
            <button type="button" aria-pressed={p.mode === 'auto'} onClick={() => setFigPrefs({ mode: 'auto' })}>Cân bằng</button>
            <button type="button" aria-pressed={p.mode === 'raw'} onClick={() => setFigPrefs({ mode: 'raw' })}>Giữ nguyên</button>
          </div>
        </SetRow>
        <SetRow t="Thu, phóng hình" d="Nhân thêm vào cỡ hình ở trên.">
          <input type="range" min={FIG_MIN * 100} max={FIG_MAX * 100} step={5} value={Math.round(p.scale * 100)} onChange={(e) => setFigPrefs({ scale: Number(e.target.value) / 100 })} aria-label="Tỉ lệ hình" />
          <b className="zoom-val">{Math.round(p.scale * 100)}%</b>
          <button type="button" className="btn btn-sm" disabled={p.mode === 'auto' && p.scale === 1} onClick={() => setFigPrefs({ mode: 'auto', scale: 1 })}>Mặc định</button>
        </SetRow>
      </div>
    </section>
  );
}
