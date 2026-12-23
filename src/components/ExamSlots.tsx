// Màn Soạn đề: dải ô (mỗi ô một câu của ma trận) và hàng câu trong danh sách "Chọn câu".
import { memo, useMemo, type ReactNode } from 'react';
import { place } from '../lib/curriculum';
import type { Slot } from '../lib/examgen';
import { shortName } from '../lib/taxonomy';
import { stemHtml } from '../lib/snippet';
import { LEVELS, LEVEL_LABEL, type Level } from '../lib/types';
import { IcLock, IcRefresh, IcSwap, IcUnlock } from './Icons';
import { LevelMark } from './QSheet';

export interface StripCell { key: string; part: string; level: Level | 'any'; uid?: string }

export function ExamStrip({ cells, score, active, onPick }: { cells: StripCell[]; score: string; active: string | null; onPick(uid: string): void }) {
  const got = cells.filter((c) => c.uid).length;
  const parts = [...new Set(cells.map((c) => c.part))];
  return (
    <section className="mk-strip" aria-label="Các câu của đề">
      <div className="mk-strip-h" aria-live="polite">
        <b>{got}</b><span>trên {cells.length} câu · {score} điểm</span>
        <span className="mk-leg">{LEVELS.map((l) => <span key={l} className={`lvm-${l}`}><i aria-hidden="true" />{LEVEL_LABEL[l]} <b>{cells.filter((c) => c.level === l).length}</b></span>)}</span>
      </div>
      <div className="mk-cells">
        {parts.map((p) => (
          <div key={p} role="group" aria-label={p}>
            <div>{cells.filter((c) => c.part === p).map((c, i) => {
              const t = `${p}, ô ${i + 1}: ${c.level === 'any' ? 'mọi mức' : LEVEL_LABEL[c.level]}${c.uid ? '' : ' · chưa có câu'}`;
              return <button key={c.key} type="button" className={`lvm-${c.level}${c.uid ? ' on' : ''}`} aria-pressed={!!c.uid && c.uid === active} disabled={!c.uid} title={t} aria-label={t} onClick={() => { if (c.uid) onPick(c.uid); }} />;
            })}</div>
            <small>{p}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

interface SlotProps {
  slot: Slot; number: number; active: boolean; locked: boolean; verifiedDa: boolean; exception: boolean;
  pinned: boolean; fixedOpt: boolean; isChoice: boolean; onPin(): void; onFixOpt(): void;
  grouped: boolean; canJoin: boolean; onGroup(): void;
  onSelect(): void; onLock(): void; onSwap(): void; onReroll(): void; swapping: boolean; children?: ReactNode;
}

/** Một câu trong danh sách: luôn thấy nút lấy câu khác và khoá; chọn câu thì hiện thêm các thao tác ít dùng. */
export function SlotRow({ slot, number, active, locked, verifiedDa, exception, pinned, fixedOpt, isChoice, onPin, onFixOpt, grouped, canJoin, onGroup, onSelect, onLock, onSwap, onReroll, swapping, children }: SlotProps) {
  const at = place(slot.q.lessonId);
  return (
    <div className={`mk-row lvm-${slot.q.level}${active ? ' on' : ''}`} data-slot={slot.q.uid}>
      <button type="button" className="mk-pick" aria-expanded={active} onClick={onSelect}>
        <span className="mk-n">{number}</span>
        <span className="mk-body">
          <Stem latex={slot.latex} />
          <span className="mk-meta">
            <LevelMark level={slot.q.level} />
            {at?.lesson && <span className="mk-where">{shortName(at.lesson.name)}</span>}
            {exception && <span className="te-flag warn" title="Ngoại lệ do giáo viên xác nhận: câu này không đạt mức lấy câu đang chọn">Ngoại lệ</span>}
            {!exception && slot.q.review !== 'approved' && <span className="te-flag warn" title="Câu này chưa được duyệt nội dung">Chưa duyệt</span>}
            {!verifiedDa && <span className="te-flag" title="Dạng hoặc mức độ chưa được giáo viên xác minh">Chưa xác minh Dạng</span>}
            {slot.note && <span className="te-flag" title={slot.note}>Giữ nguyên phương án</span>}
          </span>
        </span>
      </button>
      <button type="button" className="mk-ico" aria-label={`Câu ${number}: lấy ngẫu nhiên câu khác`} title="Loại câu này và lấy ngẫu nhiên một câu khác" onClick={onReroll}><IcRefresh size={16} /></button>
      <button type="button" className="mk-ico" aria-label={`Câu ${number}: ${locked ? 'bỏ khoá' : 'khoá'}`} aria-pressed={locked} title={locked ? 'Bỏ khoá câu này' : 'Khoá câu này: giữ nguyên khi bốc lại'} onClick={onLock}>{locked ? <IcLock size={17} /> : <IcUnlock size={17} />}</button>
      {active && (
        <div className="mk-more" role="group" aria-label={`Thao tác khác với câu ${number}`}>
          <button type="button" className="te-tool" title="Chọn một câu khác thay cho câu này" aria-expanded={swapping} onClick={onSwap}><IcSwap />Đổi câu</button>
          <button type="button" className="te-tool" aria-pressed={pinned} title={pinned ? 'Bỏ ghim vị trí' : 'Ghim vị trí: câu này luôn đứng đúng số thứ tự này ở mọi mã đề'} onClick={onPin}>{pinned ? 'Đã ghim vị trí' : 'Ghim vị trí'}</button>
          {(grouped || canJoin) && <button type="button" className="te-tool" aria-pressed={grouped} title={grouped ? 'Tách câu này khỏi chùm' : 'Nối với câu đứng trước thành chùm: luôn đứng liền nhau khi trộn (dùng chung đề dẫn hoặc hình)'} onClick={onGroup}>{grouped ? 'Đang trong chùm' : 'Nối chùm câu trước'}</button>}
          {isChoice && <button type="button" className="te-tool" aria-pressed={fixedOpt} title={fixedOpt ? 'Cho trộn phương án lại' : 'Giữ nguyên thứ tự phương án A–D của câu này ở mọi mã đề'} onClick={onFixOpt}>{fixedOpt ? 'Đã giữ phương án' : 'Giữ phương án'}</button>}
        </div>
      )}
      {children}
    </div>
  );
}

export const Stem = memo(function Stem({ latex }: { latex: string }) {
  const html = useMemo(() => stemHtml(latex) || '—', [latex]);
  return <span className="mk-stem" dangerouslySetInnerHTML={{ __html: html }} />;
});
