// Khung chi tiết câu đang chọn: xem như trên giấy hoặc xem mã LaTeX, sang câu trước, câu sau; chân khung là các thao tác với câu này.
// "Xem lớn" (Enter) mở cửa sổ đầy đủ để kiểm duyệt, xác minh dạng.
import { useEffect, useMemo, useRef, useState } from 'react';
import { parseExTest } from '../lib/extest';
import { tocPath, tocTitle, type TocNode } from '../lib/banktree';
import { texTokens } from '../lib/banktriage';
import { seqLabel } from '../lib/id';
import { TYPE_LABEL, type Question } from '../lib/types';
import { Badge, type CardBadge } from './BankCards';
import { Down, nf } from './BankDrop';
import { IcCheck, IcChev, IcCopy, IcExpand, IcPlay, IcTrash } from './Icons';
import { LevelMark } from './QSheet';
import { QuestionView, Tex } from './QuestionView';

const VIEW_KEY = 'hedu.bankdetail.view', SOL_KEY = 'hedu.bankprev.sol', FS_KEY = 'hedu.bankdetail.fs';
const FS = { min: 14, max: 24, def: 17 };
const read = <T,>(k: string, f: (v: string | null) => T): T => { try { return f(localStorage.getItem(k)); } catch { return f(null); } };
const keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* chỉ là tiện lợi */ } };

interface Props {
  q: Question;
  code: string | null;
  /** mục của câu; null = chưa phân loại */
  node: TocNode | null;
  /** chữ hiện khi chưa phân loại, vd "Lớp 12" */
  gradeName: string;
  /** trạng thái xác minh Dạng, vd "Dạng do máy xếp" */
  verify: string | null;
  badge: CardBadge;
  /** việc còn thiếu (vd "Chưa có ID"), chỉ để nhắc, không chặn duyệt */
  issues: string[];
  /** lời báo cụ thể khi kiểm mã của câu */
  notes: string[];
  index: number;
  total: number;
  onStep(d: 1 | -1): void;
  onGo(n: TocNode): void;
  onEdit(): void;
  onBig(): void;
  onDuplicate(): void;
  onDelete(): void;
  onApprove(): void;
  onAddToExam?(): void;
  onSlides(): void;
  toast(msg: string): void;
}

export function BankDetail({ q, code, node, gradeName, verify, badge, issues, notes, index, total, onStep, onGo, onEdit, onBig, onDuplicate, onDelete, onApprove, onAddToExam, onSlides, toast }: Props) {
  const p = useMemo(() => parseExTest(q.latex), [q.latex]);
  const [tex, setTex] = useState(() => read(VIEW_KEY, (v) => v === 'latex'));
  const [sol, setSol] = useState(() => read(SOL_KEY, (v) => v !== '0'));
  const [fs, setFs] = useState(() => read(FS_KEY, (v) => { const n = Number(v); return n >= FS.min && n <= FS.max ? n : FS.def; }));
  const view = (latex: boolean) => { setTex(latex); keep(VIEW_KEY, latex ? 'latex' : 'preview'); };
  const size = (n: number) => { setFs(n); keep(FS_KEY, String(n)); };
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [q.uid]);
  const toks = useMemo(() => (tex ? texTokens(q.latex) : []), [tex, q.latex]);
  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); toast(`Đã sao chép ${what}.`); } catch { toast('Không sao chép được. Hãy bôi đen rồi bấm Ctrl C.'); }
  };
  const approved = q.review === 'approved', no = seqLabel(q.seq);
  return (
    <section className="ch-pane ch-det" aria-label={`Chi tiết câu ${no}`}>
      <div className="ch-dh">
        <b className="seq">{no}</b>
        {code ? <button type="button" className="ch-id" onClick={() => { void copy(code, `mã ${code}`); }} title="Bấm để sao chép mã ID">{code}<IcCopy size={12} /></button> : <span className="ch-id no">chưa có ID</span>}
        <span className="ch-sp" />
        <span className="ch-seg" role="group" aria-label="Chế độ xem">
          <button type="button" aria-pressed={!tex} onClick={() => view(false)}>Xem</button>
          <button type="button" aria-pressed={tex} onClick={() => view(true)}>Mã LaTeX</button>
        </span>
        <span className="ch-fz" role="group" aria-label="Cỡ chữ">
          <button type="button" className="ch-ib" disabled={tex || fs <= FS.min} onClick={() => size(fs - 1)} title="Chữ nhỏ hơn" aria-label="Chữ nhỏ hơn">A−</button>
          <button type="button" className="ch-ib" disabled={tex || fs >= FS.max} onClick={() => size(fs + 1)} title="Chữ lớn hơn" aria-label="Chữ lớn hơn">A+</button>
        </span>
        <span className="ch-pg">
          <button type="button" className="ch-ib lf" disabled={index <= 0} onClick={() => onStep(-1)} title="Câu trước (↑)" aria-label="Câu trước"><IcChev size={14} /></button>
          {nf.format(index + 1)}/{nf.format(total)}
          <button type="button" className="ch-ib" disabled={index >= total - 1} onClick={() => onStep(1)} title="Câu sau (↓)" aria-label="Câu sau"><IcChev size={14} /></button>
        </span>
      </div>
      <div className="ch-db" ref={body}>
        {issues.length > 0 && (!approved || notes.length > 0) && <p className="ch-todo">Câu này còn: {issues.map((x) => x[0].toLowerCase() + x.slice(1)).join(', ')}{notes.length > 0 && <><br />{notes.slice(0, 3).join(' ')}</>}</p>}
        {tex ? (
          <div className="ch-code">
            <pre>{toks.map((t, i) => (t.t === 'txt' ? t.s : <span key={i} className={`tk-${t.t}`}>{t.s}</span>))}</pre>
            <button type="button" className="ch-btn" onClick={() => { void copy(q.latex, 'mã LaTeX'); }}><IcCopy size={14} />Sao chép</button>
          </div>
        ) : (
          <article className={`ch-sheet lvm-${q.level}`} style={{ ['--ch-fs' as string]: `${fs}px` }}>
            <header><LevelMark level={q.level} /><span>{TYPE_LABEL[q.type]}</span>{badge.tone === 'draft' ? <span className="ch-st">{badge.label}</span> : badge.tone !== 'warn' && <Badge {...badge} />}</header>
            <p className="ch-wh">
              {node ? <button type="button" onClick={() => onGo(node)} title={`Mở mục này: ${tocPath(node).map(tocTitle).join(' › ')}`}>{tocTitle(node)}</button>
                : <span>{gradeName}, chưa phân loại. <button type="button" className="ch-lk" onClick={onEdit}>Chọn dạng…</button></span>}
              {verify && <span className="ch-tg">{verify}</span>}{q.tags.map((t) => <span key={t} className="ch-tg">{t}</span>)}
            </p>
            <QuestionView key={q.uid} p={p} raw={q.latex} showSolution={false} />
            <details className="ch-sol" open={sol} onToggle={(e) => { const o = e.currentTarget.open; if (o !== sol) { setSol(o); keep(SOL_KEY, o ? '1' : '0'); } }}>
              <summary>Lời giải<Down /></summary>
              {sol && (p.solution ? <div className="q"><Tex as="div" src={p.solution} defs={p.defs} /></div> : <p className="ch-none">Câu này chưa có lời giải.</p>)}
            </details>
          </article>
        )}
      </div>
      <div className="ch-df">
        <button type="button" className="ch-btn ic dan" onClick={onDelete} title="Chuyển vào Thùng rác" aria-label="Chuyển vào Thùng rác"><IcTrash size={17} /></button>
        <button type="button" className="ch-btn ic" onClick={onDuplicate} title="Nhân bản câu này" aria-label="Nhân bản"><IcCopy size={16} /><span>Nhân bản</span></button>
        <button type="button" className="ch-btn ic" onClick={onSlides} title="Trình chiếu câu này" aria-label="Trình chiếu"><IcPlay size={17} /><span>Trình chiếu</span></button>
        <button type="button" className="ch-btn ic" onClick={onBig} title="Mở cửa sổ đầy đủ: kiểm duyệt, xác minh dạng (Enter)" aria-label="Xem lớn"><IcExpand /><span>Xem lớn</span></button>
        <span className="ch-sp" />
        {onAddToExam && <button type="button" className="ch-btn" onClick={onAddToExam}>Thêm vào đề</button>}
        <button type="button" className="ch-btn" onClick={onEdit} title="Sửa câu (phím E)">Sửa <kbd>E</kbd></button>
        <button type="button" className={`ch-btn ${approved ? 'okb' : 'pri'}`} onClick={onApprove} title={approved ? 'Bấm để bỏ duyệt' : 'Duyệt rồi sang câu kế (phím D)'}>{approved ? <><IcCheck size={14} />Đã duyệt</> : <>Duyệt <kbd>D</kbd></>}</button>
      </div>
    </section>
  );
}
