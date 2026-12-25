// Cài đặt → Dữ liệu & sao lưu → Sao lưu trọn bộ ra ổ khác: chọn thư mục, chép ngay, lấy lại phần thiếu hoặc cả ngân hàng câu.
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../app-context';
import { restoreFrom } from '../lib/dbbackup';
import { formatBytes } from '../lib/examlib';
import { chooseFolder } from '../lib/exampdf';
import { useBank } from '../lib/store';
import { fillFromFull, findFull, fullBackup, loadFullDir, saveFullDir, type FullCopy } from '../lib/fullbackup';
import { ConfirmDialog } from './ConfirmDialog';
import { PathText, SetGroup, SetRow } from './SetRow';

const nf = (n: number) => n.toLocaleString('vi-VN');
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const what = ({ so }: FullCopy) => `${[`${nf(so.cau)} câu`, so.de && `${nf(so.de)} đề`, so.docDe && `${nf(so.docDe)} đề đang đọc`, so.anh && `${nf(so.anh)} ảnh câu`, so.khoHinh && 'Kho hình'].filter(Boolean).join(', ')} · ${formatBytes(so.bytes)}`;
const when = (c: FullCopy) => new Date(c.so.at * 1000).toLocaleString('vi-VN');

export function FullBackupPanel({ stamp }: { /** đổi khi vừa sao lưu xong ở chỗ khác */ stamp: number }) {
  const { toast } = useApp();
  const { questions } = useBank();
  const [dir, setDir] = useState(loadFullDir);
  const [last, setLast] = useState<FullCopy | null>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [pick, setPick] = useState<FullCopy | null>(null);
  const [bank, setBank] = useState(false);
  const reload = useCallback(() => { if (dir) findFull(dir).then(setLast, () => setLast(null)); else setLast(null); }, [dir]);
  useEffect(reload, [reload, stamp]);

  const run = async (label: string, f: () => Promise<void>) => {
    setBusy(label); setErr('');
    try { await f(); } catch (e) { setErr(msg(e)); } finally { setBusy(''); }
  };
  const copy = () => run('chep', async () => { const r = await fullBackup(true); if (r) { setLast(r); toast(`Đã sao lưu trọn bộ: ${what(r)}.`); } });
  const choose = async () => {
    const d = await chooseFolder('Chọn thư mục sao lưu, nên ở ổ khác hoặc USB');
    if (!d) return;
    const cu = dir;
    saveFullDir(d);
    await run('chep', async () => {
      try { const r = await fullBackup(true); setDir(d); if (r) toast(`Đã sao lưu trọn bộ: ${what(r)}.`); }
      catch (e) { saveFullDir(cu); throw e; } // nơi không dùng được thì giữ thư mục cũ
    });
  };
  const find = async () => {
    const d = await chooseFolder('Chọn thư mục có bản sao lưu trọn bộ');
    if (d) await run('tim', async () => { const c = await findFull(d); setBank(!questions.length && c.so.cau > 0); setPick(c); });
  };
  const restore = (c: FullCopy) => run('lay', async () => {
    const r = await fillFromFull(c.duongDan);
    setPick(null);
    const got = [r.de && `${nf(r.de)} đề`, r.docDe && `${nf(r.docDe)} đề đang đọc`, r.anh && `${nf(r.anh)} ảnh câu`, r.hinh && `${nf(r.hinh)} hình trong Kho hình`, r.banNhap + r.banTex && `${nf(r.banNhap + r.banTex)} bản nháp`].filter(Boolean).join(', ');
    toast(got ? `Đã lấy lại: ${got}.` : 'Máy này không thiếu gì so với bản sao lưu.');
    if (bank) await restoreFrom({ path: `${c.duongDan}\\hedu.db` }); // tự chụp điểm khôi phục trước, xong thì tải lại
  });

  return (
    <SetGroup label="Sao lưu trọn bộ" title="Sao lưu trọn bộ ra ổ khác" hint="Chép câu hỏi, đề, Kho hình, ảnh câu, đề đang đọc và bản nháp sang ổ khác hoặc USB, để hỏng ổ đĩa vẫn còn dữ liệu. HEdu giữ 3 bản gần nhất và tự chép theo lịch sao lưu tự động.">
        <SetRow t="Thư mục sao lưu" d={dir ? <PathText path={dir} /> : 'Chưa chọn, nên mọi bản sao lưu đang nằm cùng ổ với dữ liệu gốc.'}>
          <button type="button" className="btn btn-sm" disabled={!!busy} onClick={() => void choose()}>{busy === 'chep' && !dir ? 'Đang sao lưu…' : dir ? 'Đổi thư mục…' : 'Chọn thư mục…'}</button>
        </SetRow>
        {dir && <SetRow t={last ? `Bản gần nhất: ${when(last)}` : 'Chưa thấy bản nào'} d={last ? what(last) : 'Thư mục chưa có bản sao lưu, hoặc USB chưa cắm.'}>
          <button type="button" className="btn btn-sm" disabled={!!busy} onClick={() => void copy()}>{busy === 'chep' ? 'Đang sao lưu…' : 'Sao lưu trọn bộ ngay'}</button>
        </SetRow>}
        <SetRow t="Lấy lại từ bản trọn bộ" d="Thêm những thứ máy này đang thiếu, không ghi đè thứ đang có.">
          <button type="button" className="btn btn-sm" disabled={!!busy} onClick={() => void find()}>{busy === 'tim' ? 'Đang tìm…' : 'Chọn bản sao lưu…'}</button>
        </SetRow>
      {err && !pick && <span className="sys-hint aid-bad" role="alert">{err}</span>}
      {pick && (
        <ConfirmDialog title="Lấy lại từ bản sao lưu trọn bộ" confirmLabel={bank ? 'Lấy lại và thay ngân hàng câu' : 'Lấy lại phần thiếu'} busy={busy === 'lay'} onCancel={() => { setPick(null); setErr(''); }} onConfirm={() => void restore(pick)}>
          <p>Bản lúc <b>{when(pick)}</b>: {what(pick)}.</p>
          <p>HEdu thêm đề, ảnh, hình trong Kho hình, đề đang đọc và bản nháp mà máy này chưa có. Thứ đang có trên máy giữ nguyên.</p>
          <label className="vc-ck"><input type="checkbox" checked={bank} disabled={!!busy} onChange={(e) => setBank(e.target.checked)} />Thay cả ngân hàng câu hiện tại bằng {nf(pick.so.cau)} câu trong bản này (HEdu tạo điểm khôi phục trước)</label>
          {err && <p className="aid-bad" role="alert">{err}</p>}
        </ConfirmDialog>
      )}
    </SetGroup>
  );
}
