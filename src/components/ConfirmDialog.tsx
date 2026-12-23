// Hộp xác nhận dùng chung (thay đổi dữ liệu hàng loạt, chọn rất nhiều câu, xuất file lớn).
// Esc = huỷ. Với việc nguy hiểm, ô "Giữ lại / Huỷ" được focus sẵn để Enter không vô tình xác nhận.
import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface ConfirmProps {
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  /** tắt nút xác nhận (đang chạy, hoặc chưa đủ điều kiện) */
  busy?: boolean;
  /** khoá nút xác nhận vì chưa đủ điều kiện (nút giữ nguyên nhãn, không hiện "Đang xử lý…") */
  disabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ title, children, confirmLabel, cancelLabel = 'Huỷ', danger, busy, disabled, onConfirm, onCancel }: ConfirmProps) {
  const ok = useRef<HTMLButtonElement>(null);
  const no = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  // đóng hộp thì trả con trỏ về đúng nút vừa bấm để mở
  const [back] = useState(() => (typeof document === 'undefined' ? null : document.activeElement as HTMLElement | null));
  useEffect(() => () => { if (back?.isConnected) back.focus({ preventScroll: true }); }, [back]);
  // focus lại khi đổi tiêu đề (bước 2 của Dọn sạch) nhưng không giật con trỏ khỏi ô đang gõ
  useEffect(() => {
    const a = document.activeElement;
    if (a && box.current?.contains(a) && a.matches('input, select, textarea')) return;
    (danger ? no.current : ok.current)?.focus();
  }, [danger, title]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Tab' && box.current) { // Tab đi vòng trong hộp, không lọt ra màn phía sau
        const f = [...box.current.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], summary, [tabindex="0"]')].filter((x) => !x.matches(':disabled') && x.offsetParent !== null);
        const at = f.indexOf(document.activeElement as HTMLElement);
        if (f.length && (at < 0 || at === (e.shiftKey ? 0 : f.length - 1))) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
        return;
      }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!busy) onCancel(); }
    };
    document.addEventListener('keydown', k, true);
    return () => document.removeEventListener('keydown', k, true);
  }, [busy, onCancel]);
  return (
    <>
      <div className="cfm-scrim" onClick={() => { if (!busy) onCancel(); }} />
      <div ref={box} className={`cfm${danger ? ' is-danger' : ''}`} role="alertdialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3>
        {children && <div className="cfm-body">{children}</div>}
        <div className="cfm-acts">
          <button ref={no} type="button" className="btn btn-outline" disabled={busy} onClick={onCancel}>{cancelLabel}</button>
          <button ref={ok} type="button" className={`btn ${danger ? 'btn-danger' : 'btn-accent'}`} disabled={busy || disabled} onClick={onConfirm}>{busy ? 'Đang xử lý…' : confirmLabel}</button>
        </div>
      </div>
    </>
  );
}
