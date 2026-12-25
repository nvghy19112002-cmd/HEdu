// Ma trận đề theo TỪNG CÂU (kiểu TIAD): mỗi phần là bảng Câu 1…N; mỗi câu chọn Dạng bài (lớp → chương → bài → dạng), mức độ,
// xem số câu trong kho và câu đang được chọn. Hai cách lấy câu: Ngẫu nhiên (máy chọn, khóa được từng câu) hoặc Tự chọn (giáo viên chọn
// từng câu). Số câu mỗi phần đặt ở thẻ tóm tắt phía trên (mặc định 12/4/6/0). Phạm vi chung của cả phần ghi một lần ở đầu phần;
// hàng nào khác phạm vi chung mới ghi riêng. Chọn nhiều câu để đặt Dạng bài/mức độ một lần.
// Mọi câu vẫn là dòng ma trận số câu = 1 nên đi qua đúng bộ phân bổ, khóa câu, mẫu ma trận và xuất đề (examslots.ts).
import { memo, useEffect, useMemo, useState } from 'react';
import { IcAlert, IcDice, IcLock, IcUnlock, IcX } from './Icons';
import { Stem } from './ExamSlots';
import { chapters as chaptersOf, grades, place } from '../lib/curriculum';
import { nodeKey } from '../lib/banktree';
import { fmtScore, PART_NAME, PARTS, type PartKey, type Row, type Scoring } from '../lib/examgen';
import { scopeParts } from '../lib/examdraft';
import { FORM_THPT, partSlots } from '../lib/examslots';
import { shortName } from '../lib/taxonomy';
import { stemSnippet } from '../lib/snippet';
import { LEVELS, LEVEL_LABEL, type Level, type Question, type Taxonomy } from '../lib/types';
import { Down } from './BankDrop';

export type PickMode = 'random' | 'manual';
const scopeKey = (r: Row) => `${r.scope.kind}|${r.scope.id}`;
/** Phạm vi được nhiều câu của phần dùng nhất (từ 2 câu trở lên). */
const commonScope = (rs: readonly Row[]): string | null => {
  const n = new Map<string, number>();
  for (const r of rs) if (!r.flag) n.set(scopeKey(r), (n.get(scopeKey(r)) ?? 0) + 1);
  const top = [...n].sort((a, b) => b[1] - a[1])[0];
  return top && top[1] > 1 ? top[0] : null;
};
const snip = stemSnippet;
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase();

/** Chọn phạm vi (Dạng bài) cho một hay nhiều câu. Chỉ chọn trong cây hiện có; không tự đoán. Mỗi lựa chọn ghi số câu phù hợp trong kho. */
export function ScopePicker({ tax, stock, defaultGrade, initial, title, onPick, onCancel }: { tax: Taxonomy; stock: { counts: ReadonlyMap<string, number> }; defaultGrade: number; initial?: Row['scope']; title?: string; onPick(scope: Row['scope']): void; onCancel(): void }) {
  const n = (k: string) => ` (${(stock.counts.get(k) ?? 0).toLocaleString('vi-VN')})`;
  const gradeN = (g: number) => { const x = tax.grades.find((y) => y.grade === g); return x ? n(nodeKey('grade', x.id)) : ''; };
  const [grade, setGrade] = useState(initial?.kind === 'grade' ? Number(initial.id) : defaultGrade);
  const [chap, setChap] = useState(initial?.kind === 'chapter' ? initial.id : '');
  const [les, setLes] = useState('');
  const [form, setForm] = useState('');
  const chs = chaptersOf(grade);
  const lessons = chs.find((c) => c.id === chap)?.lessons ?? [];
  const forms = lessons.find((l) => l.id === les)?.forms ?? [];
  const scope: Row['scope'] = form ? { kind: 'form', id: form } : les ? { kind: 'lesson', id: les } : chap ? { kind: 'chapter', id: chap } : { kind: 'grade', id: String(grade) };
  return (
    <div className="te-pick" role="group" aria-label={title ?? 'Chọn Dạng bài'}>
      {title && <b className="te-pick-t">{title}</b>}
      <label className="lbl">Lớp<select className="sel" value={grade} onChange={(e) => { setGrade(Number(e.target.value)); setChap(''); setLes(''); setForm(''); }}>{[...grades()].reverse().map((g) => <option key={g} value={g}>Lớp {g}{gradeN(g)}</option>)}</select></label>
      <label className="lbl">Chương<select className="sel" value={chap} onChange={(e) => { setChap(e.target.value); setLes(''); setForm(''); }}><option value="">Cả lớp</option>{chs.map((c) => <option key={c.id} value={c.id}>{c.name}{n(nodeKey('chapter', c.id))}</option>)}</select></label>
      <label className="lbl">Bài<select className="sel" value={les} disabled={!chap} onChange={(e) => { setLes(e.target.value); setForm(''); }}><option value="">Cả chương</option>{lessons.map((l) => <option key={l.id} value={l.id}>{l.name}{n(nodeKey('lesson', l.id))}</option>)}</select></label>
      <label className="lbl">Dạng<select className="sel" value={form} disabled={!les} onChange={(e) => setForm(e.target.value)}><option value="">Mọi dạng</option>{forms.map((f) => <option key={f.id} value={f.id}>{f.name}{n(nodeKey('form', f.id))}</option>)}</select></label>
      <div className="te-pick-acts">
        <button type="button" className="btn btn-dark btn-sm" onClick={() => onPick(scope)}>Dùng phạm vi này</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>Hủy</button>
      </div>
    </div>
  );
}

interface Props {
  rows: readonly Row[];
  tax: Taxonomy;
  defaultGrade: number;
  scoring: Scoring;
  mode: PickMode;
  /** câu đang được chọn cho từng ô (theo id ô) */
  picks: Readonly<Record<string, readonly string[]>>;
  locked: Readonly<Record<string, readonly string[]>>;
  byUid: ReadonlyMap<string, Question>;
  stockOf(r: Row): number;
  candidatesOf(r: Row): Question[];
  /** số câu phù hợp theo từng mục (Lớp/Chương/Bài/Dạng), cho các ô đang đặt Dạng bài */
  treeStock(rows: readonly Row[]): { counts: ReadonlyMap<string, number>; total: number };
  /** sửa danh sách ô; `removed` = id ô bị bỏ/đổi yêu cầu (gỡ câu khóa) */
  onForm(f: Record<PartKey, number>): void;
  onPatch(ids: ReadonlySet<string>, patch: Partial<Pick<Row, 'scope' | 'level'>>): void;
  onDelete(id: string): void;
  onMove(id: string, dir: -1 | 1): void;
  onChoose(rowId: string, uid: string): void;
  onUnlock(rowId: string): void;
  onLock(rowId: string, uid: string): void;
  onReroll(uid: string): void;
}

export const SlotMatrix = memo(function SlotMatrix(p: Props) {
  const { rows, tax, defaultGrade, scoring, mode, picks, locked, byUid } = p;
  const [sel, setSel] = useState<Set<string>>(() => new Set());
  /** đang chọn phạm vi cho: id một ô, 'bulk' (các câu đã chọn) hoặc tên phần (p1…p4) */
  const [scopeFor, setScopeFor] = useState<string | null>(null);
  const [chooseFor, setChooseFor] = useState<string | null>(null);
  const [needle, setNeedle] = useState('');
  // ma trận mới (đang trống): đặt sẵn cấu trúc THPT 2025 = 12 / 4 / 6 / 0; giáo viên chỉnh số câu từng phần ở thẻ tóm tắt
  useEffect(() => { if (rows.length === 0) p.onForm(FORM_THPT); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const ids = useMemo(() => new Set(rows.map((r) => r.id)), [rows]);
  const selN = [...sel].filter((x) => ids.has(x)).length;
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const togglePart = (pk: PartKey, on: boolean) => setSel((s) => { const n = new Set(s); for (const r of partSlots(rows, pk)) if (on) n.add(r.id); else n.delete(r.id); return n; });
  const chooseRow = chooseFor ? rows.find((r) => r.id === chooseFor) : undefined;
  const cands = useMemo(() => {
    if (!chooseRow) return [];
    const q = fold(needle.trim());
    const cur = picks[chooseRow.id]?.[0];
    const all = p.candidatesOf(chooseRow).filter((c) => c.uid !== cur);
    return q ? all.filter((c) => fold(`${c.seq} ${snip(c.latex, 400)}`).includes(q)) : all;
  }, [chooseRow, needle, p, picks]);

  const scopeName = (r: Row) => {
    const sp = scopeParts(r.scope, tax);
    return sp ? { main: sp.main, path: sp.path.join(' › ') } : { main: r.label ? `${r.label}` : 'Mục không còn trong cây', path: '' };
  };

  const slotRow = (r: Row, i: number, common: string | null) => {
    const uid = picks[r.id]?.[0];
    const q = uid ? byUid.get(uid) : undefined;
    const isLocked = !!locked[r.id]?.length;
    const stock = p.stockOf(r);
    const sn = scopeName(r);
    const on = sel.has(r.id);
    const full = `${sn.path ? sn.path + ' › ' : ''}${sn.main}`;
    const les = q && place(q.lessonId)?.lesson;
    // cùng phạm vi chung của phần: ghi bài của câu đang chọn thay vì lặp lại tên phạm vi
    const same = !r.flag && scopeKey(r) === common;
    const choose = () => { setChooseFor(chooseFor === r.id ? null : r.id); setNeedle(''); };
    return (
      <div key={r.id} data-row={r.id} className={`sd-row lvm-${r.level}${on ? ' is-sel' : ''}${r.flag ? ' flagged' : ''}`} role="row">
        <span role="cell"><input type="checkbox" checked={on} aria-label={`Chọn câu ${i + 1}`} onChange={() => toggle(r.id)} /></span>
        <span className="sd-no" role="cell">{i + 1}</span>
        <span className="sd-q" role="cell">
          {q ? (
            <button type="button" className="sd-q-btn" aria-expanded={chooseFor === r.id} title="Bấm để chọn câu khác" onClick={choose}>
              <Stem latex={q.latex} />
              <small>#{q.seq}{r.level === 'any' && <> · {LEVEL_LABEL[q.level]}</>} · {isLocked ? <b>Đã khoá</b> : 'Máy chọn'}</small>
            </button>
          ) : (
            <button type="button" className="sd-q-btn none" aria-expanded={chooseFor === r.id} onClick={choose}>
              <IcAlert size={15} />{stock === 0 ? 'Nguồn đang chọn không có câu phù hợp' : mode === 'manual' ? 'Chưa chọn câu, bấm để chọn' : 'Chưa có câu: các câu phù hợp đã nằm ở ô khác'}
            </button>
          )}
        </span>
        <span className="sd-scope" role="cell">
          <button type="button" className={same ? 'same' : undefined} aria-expanded={scopeFor === r.id} aria-label={`Phạm vi câu ${i + 1}: ${full}. Bấm để đổi`} title={`Lấy từ: ${full}. Bấm để đổi`} onClick={() => setScopeFor(scopeFor === r.id ? null : r.id)}>
            {same ? <span>{les ? shortName(les.name) : sn.main}</span> : <><b>{sn.main}</b>{sn.path && <small>{sn.path}</small>}</>}
          </button>
          {r.flag && <span className="te-flag warn" title="Mục của câu này đã bị xóa hoặc đổi vị trí trong cây. Hãy chọn lại Dạng bài; chưa xuất được đề khi còn câu này.">{r.flag === 'mat' ? 'không còn trong cây' : 'đã đổi vị trí'}</span>}
        </span>
        <span className="sd-lv" role="cell">
          <select className="sel" aria-label={`Mức độ câu ${i + 1}`} value={r.level} onChange={(e) => p.onPatch(new Set([r.id]), { level: e.target.value as Level | 'any' })}>
            {LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}<option value="any">Mọi mức</option>
          </select>
        </span>
        <span className={`sd-stock${stock === 0 ? ' bad' : stock < 3 ? ' low' : ''}`} role="cell" title="Số câu khớp phạm vi, loại và mức độ trong nguồn đang chọn">{stock.toLocaleString('vi-VN')}</span>
        <span className="sd-acts" role="cell">
          {q && <button type="button" className="mk-ico" aria-pressed={isLocked} title={isLocked ? 'Bỏ khoá (máy được chọn câu khác)' : 'Khoá câu này: giữ nguyên khi bốc lại'} aria-label={`Câu ${i + 1}: ${isLocked ? 'bỏ khoá' : 'khoá'}`} onClick={() => (isLocked ? p.onUnlock(r.id) : p.onLock(r.id, q.uid))}>{isLocked ? <IcLock size={16} /> : <IcUnlock size={16} />}</button>}
          {q && mode === 'random' && <button type="button" className="mk-ico" title="Đổi ngẫu nhiên câu khác" aria-label={`Câu ${i + 1}: đổi ngẫu nhiên`} onClick={() => p.onReroll(q.uid)}><IcDice size={16} /></button>}
          <span className="sd-more">
            <button type="button" className="mk-ico" title="Lên" aria-label={`Câu ${i + 1}: đưa lên`} disabled={i === 0} onClick={() => p.onMove(r.id, -1)}>↑</button>
            <button type="button" className="mk-ico" title="Xuống" aria-label={`Câu ${i + 1}: đưa xuống`} onClick={() => p.onMove(r.id, 1)}>↓</button>
            <button type="button" className="mk-ico del" title="Bỏ câu này khỏi ma trận" aria-label={`Bỏ câu ${i + 1}`} onClick={() => p.onDelete(r.id)}><IcX size={16} /></button>
          </span>
        </span>
        {scopeFor === r.id && (
          <div className="sd-pop">
            <ScopePicker tax={tax} stock={p.treeStock([r])} defaultGrade={defaultGrade} initial={r.scope} title={`Phạm vi lấy câu ${i + 1}`} onCancel={() => setScopeFor(null)} onPick={(sc) => { p.onPatch(new Set([r.id]), { scope: sc }); setScopeFor(null); }} />
          </div>
        )}
        {chooseFor === r.id && (
          <div className="sd-pop te-swap" role="region" aria-label="Chọn câu cho ô">
            <div className="te-swap-h">
              <b>Chọn câu khác cho câu {i + 1} · {cands.length} câu phù hợp</b>
              <input className="inp sd-find" type="search" placeholder="Tìm theo số câu hoặc chữ…" value={needle} onChange={(e) => setNeedle(e.target.value)} autoFocus />
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setChooseFor(null)}>Đóng</button>
            </div>
            {cands.length === 0 ? <p className="te-note">Không còn câu nào khác khớp phạm vi và mức độ của ô này.</p> : (
              <ul>
                {cands.slice(0, 60).map((c) => (
                  <li key={c.uid}><span className="sd-cand"><Stem latex={c.latex} /><small>#{c.seq} · {LEVEL_LABEL[c.level]}</small></span><button type="button" className="btn btn-sm" onClick={() => { p.onChoose(r.id, c.uid); setChooseFor(null); }}>Chọn</button></li>
                ))}
                {cands.length > 60 && <li className="te-note">Còn {cands.length - 60} câu nữa, gõ chữ để tìm.</li>}
              </ul>
            )}
          </div>
        )}
      </div>
    );
  };

  const selIds = () => new Set([...sel].filter((x) => ids.has(x)));
  return (
    <div className="sd-mx">
      {selN > 0 && (
        <div className="sd-bulk" role="region" aria-label="Sửa nhiều câu">
          <b>Đã chọn {selN} câu</b>
          <button type="button" className="btn btn-sm" aria-expanded={scopeFor === 'bulk'} onClick={() => setScopeFor(scopeFor === 'bulk' ? null : 'bulk')}>Đổi phạm vi…</button>
          <select className="sel" aria-label="Đổi mức độ các câu đã chọn" value="" onChange={(e) => { if (e.target.value) p.onPatch(selIds(), { level: e.target.value as Level | 'any' }); }}>
            <option value="">Đổi mức độ…</option>{LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}<option value="any">Mọi mức</option>
          </select>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSel(new Set())}>Bỏ chọn</button>
          {scopeFor === 'bulk' && <div className="sd-pop"><ScopePicker tax={tax} stock={p.treeStock(rows.filter((x) => sel.has(x.id)))} defaultGrade={defaultGrade} title={`Phạm vi cho ${selN} câu đã chọn`} onCancel={() => setScopeFor(null)} onPick={(sc) => { p.onPatch(selIds(), { scope: sc }); setScopeFor(null); }} /></div>}
        </div>
      )}

      {rows.length === 0 && (
        <div className="sd-empty">
          <b>Ma trận đang trống</b>
          <span>Đặt số câu từng phần ở thẻ phía trên, hoặc bắt đầu bằng cấu trúc đề tốt nghiệp.</span>
          <button type="button" className="btn" onClick={() => p.onForm(FORM_THPT)}>Đặt 12 trắc nghiệm, 4 đúng/sai, 6 trả lời ngắn</button>
        </div>
      )}

      {PARTS.map((pk) => {
        const rs = partSlots(rows, pk);
        if (!rs.length) return null;
        const allOn = rs.every((r) => sel.has(r.id));
        const got = rs.filter((r) => picks[r.id]?.length).length;
        const common = commonScope(rs);
        const shared = rs.filter((r) => !r.flag && scopeKey(r) === common);
        return (
          <div key={pk} role="table" aria-label={PART_NAME[pk]}>
            <div className="sd-ph">
              <h2>{PART_NAME[pk].replace(' · ', '. ')}</h2>
              <span>{rs.length} câu, {fmtScore(rs.length * scoring[pk])} điểm{pk === 'p4' && ' (điểm mỗi câu đặt ở bước 3)'}</span>
              {got < rs.length && <span className="sd-pill bad">Thiếu {rs.length - got}</span>}
              {shared.length > 0 && <button type="button" className="sd-common" aria-expanded={scopeFor === pk} title={`Đổi phạm vi cho ${shared.length} câu đang lấy từ đây`} onClick={() => setScopeFor(scopeFor === pk ? null : pk)}>Lấy từ <b>{scopeName(shared[0]).main}</b> <Down /></button>}
            </div>
            {scopeFor === pk && shared.length > 0 && <div className="sd-pop"><ScopePicker tax={tax} stock={p.treeStock(shared)} defaultGrade={defaultGrade} initial={shared[0].scope} title={`Phạm vi cho ${shared.length} câu của ${PART_NAME[pk]}`} onCancel={() => setScopeFor(null)} onPick={(sc) => { p.onPatch(new Set(shared.map((r) => r.id)), { scope: sc }); setScopeFor(null); }} /></div>}
            <div className="sd-row sd-th" role="row">
              <span role="columnheader"><input type="checkbox" checked={allOn} aria-label={`Chọn cả ${PART_NAME[pk]}`} onChange={(e) => togglePart(pk, e.target.checked)} /></span>
              <span role="columnheader">Câu</span>
              <span role="columnheader">Nội dung</span>
              <span role="columnheader">Bài / Dạng</span>
              <span role="columnheader">Mức độ</span>
              <span className="sd-stock" role="columnheader" title="Số câu phù hợp trong nguồn đang chọn">Có sẵn</span>
              <span role="columnheader" aria-label="Thao tác" />
            </div>
            {rs.map((r, i) => slotRow(r, i, common))}
          </div>
        );
      })}
    </div>
  );
});
