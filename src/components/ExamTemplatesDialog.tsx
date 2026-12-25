// Mẫu ma trận đề: lưu ma trận hiện tại thành mẫu có tên, áp dụng (thay hoặc thêm), đổi tên, nhân bản, xóa có xác nhận.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ask } from './Ask';
import { useTaxonomy } from '../lib/curriculum';
import type { Draft } from '../lib/examdraft';
import { newRowId } from '../lib/examdraft';
import { applyTemplate, checkCompat, createTemplate, deleteTemplate, duplicateTemplate, listTemplates, renameTemplate, snapshotFrom, templatesWritable, unsupportedCount, useTemplates, type ApplyMode, type Template } from '../lib/examtemplates';
import { POLICY_LABEL } from '../lib/examgen';

const dateText = (t: number) => new Date(t).toLocaleDateString('vi-VN');

export function ExamTemplatesDialog({ draft, onApply, onClose, onToast }: {
  draft: Draft;
  /** next = bản nháp sau khi áp dụng, prev = bản trước đó (để hoàn tác) */
  onApply(next: Draft, prev: Draft, note: string): void;
  onClose(): void;
  onToast(m: string): void;
}) {
  const ver = useTemplates();
  const { tax } = useTaxonomy();
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<{ id: string; text: string } | null>(null);
  const first = useRef<HTMLInputElement>(null);
  const list = useMemo(() => listTemplates(), [ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const hidden = useMemo(() => unsupportedCount(), [ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const writable = templatesWritable();

  useEffect(() => {
    first.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) { e.preventDefault(); e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', k, true);
    return () => document.removeEventListener('keydown', k, true);
  }, [busy, onClose]);

  const run = async (f: () => Promise<{ ok: boolean; why?: string }>, okMsg: string) => {
    setBusy(true); setMsg(null);
    try { const r = await f(); if (r.ok) onToast(okMsg); else setMsg(r.why ?? 'Không thực hiện được.'); return r.ok; } finally { setBusy(false); }
  };

  const save = async () => {
    const ok = await run(() => createTemplate(snapshotFrom(draft, tax, name)), `Đã lưu mẫu “${name.trim()}”.`);
    if (ok) setName('');
  };
  const apply = async (t: Template, mode: ApplyMode) => {
    const has = draft.rows.length > 0;
    const locks = Object.values(draft.locked).flat().length;
    if (mode === 'replace' && has && !(await ask({ title: `Thay ma trận hiện tại bằng mẫu “${t.name}”?`, ok: 'Thay ma trận', text: `Ma trận hiện tại (${draft.rows.length} câu${locks ? `, ${locks} câu đã khóa sẽ được bỏ khóa` : ''}) sẽ được thay. Thông tin trường, kì thi được giữ. Sau khi áp dụng bạn có thể bấm “Hoàn tác áp dụng mẫu”.` }))) return;
    const r = applyTemplate(t, draft, tax, mode, newRowId);
    onApply(r.draft, draft, `Đã ${mode === 'replace' ? 'thay ma trận bằng' : 'thêm vào ma trận'} mẫu “${t.name}” (${r.added} dòng${r.bad ? `, ${r.bad} dòng không còn hợp lệ với cây hiện tại — được giữ để bạn xem lại` : ''}).`);
    onClose();
  };
  const remove = async (t: Template) => {
    if (!(await ask({ title: `Xoá mẫu “${t.name}”?`, ok: 'Xoá mẫu', cancel: 'Giữ lại', danger: true, text: 'Không lấy lại được (bản sao lưu cũ vẫn giữ mẫu nếu có).' }))) return;
    await run(() => deleteTemplate(t.id), `Đã xóa mẫu “${t.name}”.`);
  };

  return (
    <>
      <div className="cfm-scrim" onClick={() => { if (!busy) onClose(); }} />
      <div className="cfm sd-tpl" role="dialog" aria-modal="true" aria-label="Kho ma trận">
        <h3>Kho ma trận</h3>
        <div className="cfm-body">
          {!writable && <p className="te-bad" role="alert">Tệp mẫu hiện không ghi được (không đọc được tệp mẫu hoặc đang khôi phục dữ liệu). HEdu không ghi đè tệp đó. Bạn vẫn xem được các mẫu đã có (nếu đọc được) nhưng chưa tạo/sửa được.</p>}
          <div className="sd-tpl-new">
            <label className="lbl">Lưu ma trận đang soạn ({draft.rows.length} câu) thành mẫu
              <input ref={first} className="inp" type="text" maxLength={80} placeholder="Tên mẫu, vd Giữa kỳ I lớp 12" value={name} disabled={busy} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && name.trim() && draft.rows.length) void save(); }} />
            </label>
            <button type="button" className="btn btn-accent" disabled={busy || !writable || !name.trim() || draft.rows.length === 0} onClick={() => { void save(); }}>Lưu mẫu</button>
          </div>
          <p className="te-note">Mẫu giữ ma trận, nguồn câu, thang điểm, số mã và cách trộn. Không giữ câu đã khoá hay thông tin trường, kỳ thi.</p>
          {msg && <p className="te-bad" role="alert">{msg}</p>}

          <h4>Mẫu đã lưu ({list.length})</h4>
          {list.length === 0 && <p className="te-note">Chưa có mẫu nào.</p>}
          <ul>
            {list.map((t) => {
              const c = checkCompat(t, tax);
              return (
                <li key={t.id}>
                  {edit?.id === t.id ? <>
                    <span className="sd-tpl-t"><input className="inp" type="text" aria-label="Tên mới của mẫu" maxLength={80} value={edit.text} autoFocus onChange={(e) => setEdit({ id: t.id, text: e.target.value })} /></span>
                    <button type="button" className="btn" disabled={busy} onClick={() => { void run(() => renameTemplate(t.id, edit.text), 'Đã đổi tên mẫu.').then((ok) => { if (ok) setEdit(null); }); }}>Lưu tên</button>
                    <button type="button" className="btn btn-ghost" onClick={() => setEdit(null)}>Hủy</button>
                  </> : <>
                    <span className="sd-tpl-t"><b>{t.name}</b><span className="te-note">{t.rows.reduce((a, r) => a + r.count, 0)} câu · {t.codes} mã · {POLICY_LABEL[t.policy]} · {dateText(t.updatedAt)}</span></span>
                    <button type="button" className="btn" disabled={busy} title="Thay ma trận đang soạn bằng mẫu này" onClick={() => { void apply(t, 'replace'); }}>Dùng mẫu này</button>
                    <button type="button" className="btn btn-ghost" disabled={busy} title="Giữ ma trận đang soạn, thêm các câu của mẫu vào" onClick={() => { void apply(t, 'add'); }}>Thêm vào</button>
                    {(c.bad > 0 || c.taxChanged) && <span className={c.bad > 0 ? 'te-bad' : 'te-note'}>{c.bad > 0 ? `${c.bad} dòng không còn hợp lệ với cây hiện tại (${c.rows.filter((r) => r.state === 'mat').length} đã xóa, ${c.rows.filter((r) => r.state === 'doi-vi-tri').length} đổi vị trí)` : 'Cây chương trình đã đổi nhưng mọi dòng vẫn hợp lệ'}</span>}
                    <span className="sd-tpl-x">
                      <button type="button" className="linkbtn" disabled={busy || !writable} onClick={() => setEdit({ id: t.id, text: t.name })}>Đổi tên</button>
                      <button type="button" className="linkbtn" disabled={busy || !writable} onClick={() => { void run(() => duplicateTemplate(t.id), 'Đã nhân bản mẫu.'); }}>Nhân bản</button>
                      <button type="button" className="linkbtn del" disabled={busy || !writable} onClick={() => { void remove(t); }}>Xoá…</button>
                    </span>
                  </>}
                </li>
              );
            })}
          </ul>
          {hidden > 0 && <p className="te-note">{hidden} mẫu thuộc định dạng mới hơn bản HEdu này nên chưa dùng được; HEdu giữ nguyên chúng.</p>}
        </div>
        <div className="cfm-acts"><button type="button" className="btn btn-outline" disabled={busy} onClick={onClose}>Đóng</button></div>
      </div>
    </>
  );
}
