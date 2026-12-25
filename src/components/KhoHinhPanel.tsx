import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../app-context';
import { chooseKhoFile, kichThuocText, khoNap, khoTrangThai, onKhoTienDo, type KhoNapKetQua, type KhoTrangThai } from '../lib/khohinh';
import { isDesktop } from '../lib/platform';
import { SetGroup, SetRow } from './SetRow';

const nf = new Intl.NumberFormat('vi-VN');
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Cài đặt → Dữ liệu & sao lưu → Kho hình TikZ: nạp kho hình từ tệp MathHub (.db) vào kho riêng của HEdu, xem số liệu. */
export function KhoHinhPanel({ onDone }: { /** nạp xong (được hay lỗi giữa chừng) */ onDone?(): void }) {
  const { toast } = useApp();
  const [st, setSt] = useState<KhoTrangThai | null>(null);
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState<{ da: number; tong: number } | null>(null);
  const [out, setOut] = useState<KhoNapKetQua | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const busyRef = useRef(false);
  const reload = useCallback(() => { khoTrangThai().then(setSt).catch((e) => setErr(msg(e))); }, []);
  useEffect(() => { if (isDesktop()) reload(); }, [reload]);

  const nap = async () => {
    if (busyRef.current) return;
    const path = await chooseKhoFile();
    if (!path) return;
    busyRef.current = true; setBusy(true); setErr(null); setOut(null); setProg({ da: 0, tong: 0 });
    const off = await onKhoTienDo(setProg).catch(() => () => undefined);
    try {
      const r = await khoNap(path);
      setOut(r);
      toast(`Đã nạp ${nf.format(r.moi)} hình vào kho hình.`);
    } catch (e) { setErr(msg(e)); } finally { off(); busyRef.current = false; setBusy(false); setProg(null); reload(); onDone?.(); }
  };

  if (!isDesktop()) return null;
  const when = st?.nap_luc ? new Date(st.nap_luc * 1000).toLocaleString('vi-VN') : null;
  return (
    <SetGroup label="Kho hình TikZ" title="Kho hình TikZ" hint="Hình vẽ để tìm và chèn vào câu hỏi, lưu ở tệp riêng trên máy này. Nạp từ tệp kho MathHub (.db): tệp gốc chỉ được đọc; nạp lại không ghi đè hình đã có, đã sửa hay đã xoá.">
      <SetRow t={st?.co ? `${nf.format(st.hinh)} hình, ${nf.format(st.nut)} mục` : 'Chưa có hình nào'}
        d={busy && prog && prog.tong > 0 ? <span role="status">Đã xử lý {nf.format(prog.da)} / {nf.format(prog.tong)} hình</span>
          : st?.co ? `Dung lượng ${kichThuocText(st.kich_thuoc)}${when ? `, nạp gần nhất ${when}` : ''}${st.thung_rac > 0 ? `, ${nf.format(st.thung_rac)} hình trong thùng rác` : ''}` : 'Chọn tệp kho MathHub để nạp hình.'}>
        <button type="button" className={`btn btn-sm${onDone ? ' btn-accent' : ''}`} disabled={busy} onClick={() => void nap()}>{busy ? 'Đang nạp…' : st?.co ? 'Nạp thêm, nạp lại…' : 'Nạp kho hình…'}</button>
      </SetRow>
      {out && (
        <span className="sys-hint" role="status">
          Xong sau {(out.ms / 1000).toFixed(1)} giây: nạp mới <b>{nf.format(out.moi)}</b>, đã có sẵn {nf.format(out.da_co)}, trùng mã {nf.format(out.trung)}, bỏ qua vì mã rỗng/quá lớn {nf.format(out.loi)} (trên {nf.format(out.tong)} hình, {nf.format(out.nut)} mục).
        </span>
      )}
      {err && <span className="sys-hint aid-bad" role="alert">{err}</span>}
    </SetGroup>
  );
}
