// Duyệt hàng loạt mọi câu đã có ID (mở từ nút Cần xử lí ở màn Câu hỏi). Chỉ ghi sau khi bấm nút, và tạo điểm khôi phục trước.
import { useMemo, useState } from 'react';
import { planApprove } from '../lib/approveids';
import { approveRun } from '../lib/approverun';
import type { effectiveOf } from '../lib/idreview';
import type { Question } from '../lib/types';
import { ConfirmDialog } from './ConfirmDialog';

const nf = new Intl.NumberFormat('vi-VN');
type EffOf = (q: Question) => ReturnType<typeof effectiveOf>;

export function ApproveAllDialog({ questions, effOf, taxRev, toast, onClose }: { questions: readonly Question[]; effOf: EffOf; taxRev: string; toast(m: string): void; onClose(): void }) {
  const [fix, setFix] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const plan = useMemo(() => planApprove(questions, effOf, { includeNeedsFix: fix }), [questions, effOf, fix]);
  const n = useMemo(() => new Set([...plan.review, ...plan.verify]).size, [plan]);
  const run = async () => {
    setBusy(true); setErr('');
    try {
      const r = await approveRun(plan, taxRev, effOf);
      if (r.ok) { toast(r.text); onClose(); return; }
      setErr(r.text);
    } catch (e) { setErr(`Chưa duyệt xong: ${e instanceof Error ? e.message : String(e)}. Bấm lại để làm nốt.`); }
    setBusy(false);
  };
  const rows: [string, number][] = [
    ['Đặt “Đã duyệt”', plan.review.length], ['Xác minh dạng, mức độ', plan.verify.length], ['Đã đủ cả hai', plan.already],
    ['Bỏ qua: chưa có ID', plan.skippedNoId], ['Bỏ qua: dạng cần xem lại', plan.skippedXemLai], ...(fix ? [] : [['Bỏ qua: đã đánh dấu Cần sửa', plan.skippedNeedsFix] as [string, number]]),
  ];
  return (
    <ConfirmDialog title="Duyệt mọi câu đã có ID?" confirmLabel={n ? `Duyệt ${nf.format(n)} câu` : 'Không còn câu nào'} busy={busy} disabled={!n} onConfirm={() => { void run(); }} onCancel={onClose}>
      Áp dụng cho toàn kho, không chỉ mục đang xem. HEdu tạo điểm khôi phục trước khi ghi.
      <dl className="ch-ap">{rows.map(([t, c]) => <div key={t}><dt>{t}</dt><dd>{nf.format(c)}</dd></div>)}</dl>
      <label className="ch-apk"><input type="checkbox" checked={fix} disabled={busy} onChange={(e) => setFix(e.target.checked)} />Gồm cả câu đang đánh dấu Cần sửa</label>
      {err && <p className="ch-aper" role="alert">{err}</p>}
    </ConfirmDialog>
  );
}
