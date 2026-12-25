// Danh sách câu của màn Câu hỏi: xếp theo mục lục thì mỗi Dạng có một đầu nhóm dính trên cùng, tick một cái là chọn cả Dạng.
// Hai kiểu xem: danh sách (hai dòng đề, bấm để xem chi tiết bên phải) và lưới (đọc cả câu).
import { memo, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { parseExTest } from '../lib/extest';
import { figureOf } from '../lib/figure';
import { seqLabel } from '../lib/id';
import { stemHtml } from '../lib/snippet';
import { tocPath, tocTitle, type TocNode } from '../lib/banktree';
import { TYPE_LABEL, type Question } from '../lib/types';
import { Menu, nf } from './BankDrop';
import { Item } from './BankHead';
import { IcCheck, IcEdit, IcMore } from './Icons';
import { LevelMark } from './QSheet';
import { QuestionView } from './QuestionView';

export interface CardBadge { tone: 'ok' | 'warn' | 'bad' | 'draft'; label: string }
/** Nhãn trạng thái: chỉ hiện khi có gì để nói ("Chưa kiểm tra" là mặc định nên để trống). */
export const Badge = ({ tone, label }: CardBadge) => (tone === 'draft' ? null : <span className={`ch-st ${tone}`}>{tone === 'ok' && <IcCheck size={13} />}{label}</span>);

export interface CardActions {
  toggle(uid: string): void;
  pick(uid: string): void;
  big(uid: string): void;
  edit(uid: string): void;
  approve(uid: string): void;
  duplicate(uid: string): void;
  slides(uid: string): void;
  remove(uid: string): void;
}
interface CardProps extends CardBadge { q: Question; code: string | null; on: boolean; active: boolean; flash: boolean; act: RefObject<CardActions> }

const Row = memo(function Row({ q, code, tone, label, on, active, flash, act }: CardProps) {
  const html = useMemo(() => stemHtml(q.latex), [q.latex]);
  return (
    <div role="option" aria-selected={active} tabIndex={active ? 0 : -1} data-uid={q.uid} className={`ch-card${on ? ' ck' : ''}${flash ? ' is-flash' : ''}`} title={code ?? 'Chưa có ID'}
      onClick={() => act.current.pick(q.uid)} onDoubleClick={() => act.current.big(q.uid)}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); act.current.big(q.uid); } else if (e.key === ' ') { e.preventDefault(); act.current.toggle(q.uid); } }}>
      <label className="ch-ckz" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}><input type="checkbox" tabIndex={-1} checked={on} aria-label={`Chọn câu ${seqLabel(q.seq)}`} onChange={() => act.current.toggle(q.uid)} /></label>
      <div className="ch-ex" dangerouslySetInnerHTML={{ __html: html || '—' }} />
      <div className="ch-meta"><span className="seq">{seqLabel(q.seq)}</span><LevelMark level={q.level} /><span>{TYPE_LABEL[q.type]}</span>{figureOf(q) === 'yes' && <span>Có hình</span>}<Badge tone={tone} label={label} /></div>
    </div>
  );
});

const GridCard = memo(function GridCard({ q, code, tone, label, on, flash, act, sol, extra }: CardProps & { sol: boolean; extra: string }) {
  const p = useMemo(() => parseExTest(q.latex), [q.latex]);
  const no = seqLabel(q.seq);
  return (
    <article data-uid={q.uid} className={`ch-gcard lvm-${q.level}${on ? ' ck' : ''}${flash ? ' is-flash' : ''}`}>
      <div className="ch-gm">
        <input type="checkbox" checked={on} aria-label={`Chọn câu ${no}`} onChange={() => act.current.toggle(q.uid)} />
        <span className="seq" title={code ?? 'Chưa có ID'}>{no}</span><LevelMark level={q.level} /><span className="ty">{TYPE_LABEL[q.type]}</span><Badge tone={tone} label={label} />
        <span className="ac">
          <button type="button" className="ch-ib" onClick={() => act.current.edit(q.uid)} title="Sửa câu này" aria-label={`Sửa câu ${no}`}><IcEdit size={15} /></button>
          <Menu className="ch-ib" label={<IcMore size={16} />} title="Thao tác khác" name={`Thao tác với câu ${no}`}>
            <Item onClick={() => act.current.approve(q.uid)}>{q.review === 'approved' ? 'Bỏ duyệt' : 'Duyệt câu này'}</Item>
            <Item onClick={() => act.current.duplicate(q.uid)}>Nhân bản</Item>
            <Item onClick={() => act.current.slides(q.uid)}>Trình chiếu câu này</Item>
            <hr /><Item danger onClick={() => act.current.remove(q.uid)}>Chuyển vào Thùng rác…</Item>
          </Menu>
        </span>
      </div>
      <div className="ch-gb" role="button" tabIndex={0} aria-label={`Xem đầy đủ câu ${no}`} title="Bấm để xem đầy đủ" onClick={() => act.current.big(q.uid)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act.current.big(q.uid); } }}>
        <QuestionView p={p} variant="compact" showSolution={sol} raw={q.latex} />
      </div>
      {extra && <p className="ch-gx">{extra.split('\n').map((t) => <span key={t} className="ch-tg">{t}</span>)}</p>}
    </article>
  );
});

interface Props {
  /** câu ở trang này và cả danh sách đang lọc (đếm và chọn cả nhóm qua mọi trang) */
  rows: Question[];
  list: Question[];
  grid: boolean;
  sol: boolean;
  /** mục của câu, null = chưa phân loại; bỏ trống = không chia nhóm */
  nodeOf?: (q: Question) => TocNode | null;
  /** đang xem nhiều lớp: đầu nhóm ghi thêm tên lớp */
  withGrade: boolean;
  sel: ReadonlySet<string>;
  activeUid: string | null;
  flashUid: string | null;
  /** đổi trang, đổi mục, đổi bộ lọc thì khoá này đổi: danh sách về đầu */
  viewKey: string;
  codeOf(q: Question): string | null;
  badgeOf(q: Question): CardBadge;
  /** nhãn và trạng thái xác minh, chỉ hiện ở lưới (mỗi dòng một nhãn) */
  extraOf(q: Question): string;
  actions: CardActions;
  onGroup(uids: string[], on: boolean): void;
  top: ReactNode;
  children: ReactNode;
}

export function BankCards({ rows, list, grid, sol, nodeOf, withGrade, sel, activeUid, flashUid, viewKey, codeOf, badgeOf, extraOf, actions, onGroup, top, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const act = useRef(actions);
  act.current = actions;
  const groups = useMemo(() => {
    const out: { key: string; node: TocNode | null; rows: Question[]; uids: string[] }[] = [], by = new Map<TocNode | null, string[]>();
    if (!nodeOf) return [{ key: 'tat-ca', node: null, rows, uids: [] }];
    for (const q of rows) {
      const n = nodeOf(q);
      let g = out[out.length - 1];
      if (!g || g.node !== n) { g = { key: n?.key ?? 'chua', node: n, rows: [], uids: [] }; out.push(g); by.set(n, g.uids); }
      g.rows.push(q);
    }
    for (const q of list) by.get(nodeOf(q))?.push(q.uid);
    return out;
  }, [rows, list, nodeOf]);
  useLayoutEffect(() => { if (box.current) box.current.scrollTop = 0; }, [viewKey]);
  // đổi câu bằng ↑/↓ hoặc nút ở khung chi tiết thì dòng tương ứng cuộn vào khung nhìn, con trỏ bàn phím đi theo
  useEffect(() => {
    const el = activeUid ? box.current?.querySelector<HTMLElement>(`.ch-card[data-uid="${CSS.escape(activeUid)}"]`) : null;
    if (!el) return;
    el.scrollIntoView({ block: 'nearest' });
    const a = document.activeElement;
    if (a !== el && a instanceof HTMLElement && a.matches('.ch-card')) el.focus({ preventScroll: true });
  }, [activeUid, rows]);
  useEffect(() => { if (flashUid) box.current?.querySelector(`[data-uid="${CSS.escape(flashUid)}"]`)?.scrollIntoView({ block: 'center' }); }, [flashUid, rows]);

  const body = groups.map((g) => {
    const picked = nodeOf ? g.uids.reduce((n, u) => n + (sel.has(u) ? 1 : 0), 0) : 0, all = picked > 0 && picked === g.uids.length;
    const name = g.node ? tocTitle(g.node) : 'Chưa phân loại';
    return (
      <div key={g.key} role="group" aria-label={nodeOf ? name : undefined} className="ch-g">
        {nodeOf && (
          <div className="ch-gh" title={g.node ? tocPath(g.node).map(tocTitle).join(' › ') : undefined}>
            <label className="ch-ckz"><input type="checkbox" checked={all} ref={(el) => { if (el) el.indeterminate = picked > 0 && !all; }} aria-label={`Chọn cả ${nf.format(g.uids.length)} câu của ${name}`} onChange={() => onGroup(g.uids, !all)} /></label>
            {withGrade && g.node && <i>{g.node.grade.name}</i>}{g.node?.no && <b>{g.node.no}</b>}<span>{g.node ? g.node.name : 'Chưa phân loại'}</span><em>{nf.format(g.uids.length)} câu</em>
          </div>
        )}
        {g.rows.map((q) => {
          const p = { q, code: codeOf(q), on: sel.has(q.uid), active: activeUid === q.uid, flash: flashUid === q.uid, act, ...badgeOf(q) };
          return grid ? <GridCard key={q.uid} {...p} sol={sol} extra={extraOf(q)} /> : <Row key={q.uid} {...p} />;
        })}
      </div>
    );
  });
  return (
    <div ref={box} className={`ch-rows${grid ? ' is-grid' : ''}`}>
      {top}
      {rows.length > 0 && (grid ? body : <div role="listbox" aria-label="Câu trong mục" aria-multiselectable="true">{body}</div>)}
      {children}
    </div>
  );
}
