// Màn Soạn đề: thẻ tóm tắt (mỗi ô một câu của ma trận, số câu từng phần, độ khó) và hàng câu ở bước "Chọn câu".
import { memo, useMemo, useState, type ReactNode } from 'react';
import { place } from '../lib/curriculum';
import { PART_NAME, PARTS, type PartKey, type Slot } from '../lib/examgen';
import { difficultyLabel, MAX_PER_PART, type LevelStats } from '../lib/examslots';
import { shortName } from '../lib/taxonomy';
import { stemHtml } from '../lib/snippet';
import { LEVELS, LEVEL_LABEL, type Level } from '../lib/types';
import { IcCheck, IcLock, IcRefresh, IcSwap, IcUnlock } from './Icons';
import { LevelMark } from './QSheet';

export interface StripCell { key: string; part: PartKey; level: Level | 'any'; uid?: string }

/** Số câu một phần: −/+ hoặc gõ số rồi Enter/rời ô (không áp dụng giữa lúc gõ, tránh xóa nhầm ô). */
function PartCount({ label, value, onSet }: { label: string; value: number; onSet(n: number): void }) {
  const [txt, setTxt] = useState<string | null>(null);
  const commit = () => { if (txt === null) return; const n = Math.max(0, Math.min(MAX_PER_PART, Math.round(Number(txt)) || 0)); setTxt(null); if (n !== value) onSet(n); };
  return (
    <span className="sd-count">
      <button type="button" aria-label={`Bớt một câu ${label}`} disabled={value <= 0} onClick={() => onSet(value - 1)}>−</button>
      <input type="number" min={0} max={MAX_PER_PART} aria-label={`Số câu ${label}`} value={txt ?? String(value)} onChange={(e) => setTxt(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setTxt(null); }} />
      <button type="button" aria-label={`Thêm một câu ${label}`} disabled={value >= MAX_PER_PART} onClick={() => onSet(value + 1)}>+</button>
    </span>
  );
}

/** Tóm tắt đề: mỗi phần có bao nhiêu câu, ô nào còn trống, mức độ và độ khó. Có `onCount` thì chỉnh được số câu từng phần. */
export function ExamSummary({ cells, score, stats, active, onPick, onEmpty, onCount }: { cells: StripCell[]; score: string; stats: LevelStats; active: string | null; onPick(uid: string): void; onEmpty(rowId: string): void; onCount?(p: PartKey, n: number): void }) {
  const got = cells.filter((c) => c.uid).length;
  const known = stats.total - stats.unknown;
  return (
    <section className="sd-card sd-sum" aria-label="Các câu của đề">
      <div className="sd-sum-h" aria-live="polite">
        <b>{got}/{cells.length}</b><span>câu</span><b>{score}</b><span>điểm</span>
        {cells.length > 0 && (got < cells.length ? <span className="sd-pill bad">Thiếu {cells.length - got} câu</span> : <span className="sd-pill ok"><IcCheck size={13} />Đủ câu</span>)}
        {known > 0 && <span className="sd-diff" title="Độ khó tính từ mức độ của các câu, thang 0 đến 10">Độ khó <b>{stats.difficulty.toLocaleString('vi-VN')}/10</b> {difficultyLabel(stats.difficulty)}</span>}
      </div>
      <div className="sd-parts">
        {PARTS.map((p) => {
          const mine = cells.filter((c) => c.part === p);
          if (!mine.length && !onCount) return null;
          const [no, name] = PART_NAME[p].split(' · ');
          const have = mine.filter((c) => c.uid).length;
          return (
            <div key={p} className="sd-part" role="group" aria-label={PART_NAME[p]}>
              <div className="sd-part-h">
                <span><small>{no}</small><b>{name}</b></span>
                {onCount ? <PartCount label={name} value={mine.length} onSet={(n) => onCount(p, n)} /> : <em className={have < mine.length ? 'bad' : undefined}>{have}/{mine.length}</em>}
              </div>
              <div className="sd-cells">{mine.map((c, i) => {
                const t = `Câu ${i + 1}: ${c.level === 'any' ? 'mọi mức' : LEVEL_LABEL[c.level]}${c.uid ? '' : ', chưa có câu'}`;
                return <button key={c.key} type="button" className={`lvm-${c.level}${c.uid ? ' on' : ''}`} aria-pressed={!!c.uid && c.uid === active} title={t} aria-label={`${name}, ${t}`} onClick={() => (c.uid ? onPick(c.uid) : onEmpty(c.key))} />;
              })}</div>
            </div>
          );
        })}
      </div>
      {cells.length > 0 && (
        <div className="sd-leg">
          {LEVELS.map((l) => <span key={l} className={`lvm-${l}`}><i aria-hidden="true" />{LEVEL_LABEL[l]} <b>{stats[l]}</b></span>)}
          {stats.unknown > 0 && <span><i aria-hidden="true" />Chưa rõ mức <b>{stats.unknown}</b></span>}
          {known > 0 && <span className="sd-ratio" title="Tỉ lệ câu Nhận biết, Thông hiểu so với Vận dụng, Vận dụng cao. Tham khảo: đề kiểm tra thường 70/30">Cơ bản/nâng cao (%) <b>{stats.easyPct}/{stats.hardPct}</b></span>}
        </div>
      )}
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
