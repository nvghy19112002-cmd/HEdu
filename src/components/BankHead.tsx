// Đầu màn Câu hỏi: đang ở mục nào, bao nhiêu câu, đã duyệt tới đâu, sang mục trước hoặc mục kế; có câu đang chọn thì chỗ này thành thanh thao tác.
import type { ReactNode } from 'react';
import { tocTitle, type TocNode } from '../lib/banktree';
import { TRIAGE_HINT, TRIAGE_KINDS, TRIAGE_LABEL, type TriageKind, type TriageResult } from '../lib/banktriage';
import { Down, Menu, nf } from './BankDrop';
import { IcChev, IcPlus, IcStar } from './Icons';

/** các loại phải đọc kĩ từng câu mới biết */
const CHECKED: ReadonlySet<TriageKind> = new Set<TriageKind>(['err', 'ctl', 'ans', 'warn']);

/** Một dòng trong menu: chữ bên trái, số bên phải. */
export function Item({ onClick, n, title, danger, disabled, on, children }: { onClick(): void; n?: ReactNode; title?: string; danger?: boolean; disabled?: boolean; on?: boolean; children: ReactNode }) {
  return <button type="button" role={on === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={on} tabIndex={-1} className={danger ? 'dan' : undefined} disabled={disabled} title={title} onClick={onClick}><span>{children}</span>{n != null && <em>{n}</em>}</button>;
}

export interface BankHeadProps {
  no: string;
  name: string;
  /** lớp của mục đang xem (mục là cả lớp thì để trống) */
  where: string;
  /** null = chỗ này không ghim được (cả kho, kết quả tìm…) */
  pin: { on: boolean; onToggle(): void } | null;
  /** số câu đang hiện, số câu của mục, số câu đã duyệt của mục */
  shown: number;
  scope: { total: number; approved: number } | null;
  /** chưa chọn mục: tổng kho */
  bank: number;
  wide: boolean;
  filtered: boolean;
  onClearFilter(): void;
  /** số Dạng còn mỏng trong mục, bấm để mở bảng xem là dạng nào */
  thin: { n: number; onOpen(): void } | null;
  prev: TocNode | null;
  next: TocNode | null;
  onGo(n: TocNode): void;
  tri: TriageResult;
  triF: TriageKind | 'all' | null;
  onTri(k: TriageKind | 'all' | null): void;
  /** mở hộp duyệt mọi câu đã có ID */
  onApproveAll(): void;
  tools: ReactNode;
  onImport(): void;
  onNew(): void;
  /** thanh thao tác khi có câu đang chọn */
  selbar: ReactNode;
}

export function BankHead(p: BankHeadProps) {
  const { scope, tri, triF } = p;
  const pct = scope?.total ? Math.round((scope.approved * 100) / scope.total) : 0;
  const step = (n: TocNode | null, next: boolean) => {
    const what = next ? 'Mục kế' : 'Mục trước', arrow = <span className={next ? undefined : 'lf'} aria-hidden="true"><IcChev size={14} /></span>;
    return <button type="button" disabled={!n} onClick={() => n && p.onGo(n)} title={n ? `${what}: ${tocTitle(n)} (phím ${next ? ']' : '['})` : undefined} aria-label={n ? `${what}: ${tocTitle(n)}` : what}>{next ? <>{n?.no}{arrow}</> : <>{arrow}{n?.no}</>}</button>;
  };
  return (
    <header className={`ch-head${p.selbar ? ' has-sel' : ''}`}>
      <div className="ch-ti">
        <div>
          <h1 title={`${p.no} ${p.name}`.trim()}>{p.no && <span>{p.no} </span>}{p.name}</h1>
          {p.pin && <button type="button" className={`ch-ib ch-star${p.pin.on ? ' on' : ''}`} aria-pressed={p.pin.on} onClick={p.pin.onToggle} title={p.pin.on ? 'Bỏ ghim mục này' : 'Ghim mục này vào cột bên trái'} aria-label={p.pin.on ? 'Bỏ ghim mục này' : 'Ghim mục này vào cột bên trái'}><IcStar /></button>}
        </div>
        <p role="status">
          {p.wide ? <span>{nf.format(p.shown)} câu khớp</span> : !scope ? <span>{nf.format(p.bank)} câu trong kho</span> : <>
            {p.where && <span className="wh">{p.where}</span>}
            <span>{p.filtered ? <><b>{nf.format(p.shown)}</b> trong {nf.format(scope.total)} câu</> : `${nf.format(scope.total)} câu`}</span>
            {scope.total > 0 && <><span className="ch-prg" title={`Đã duyệt ${pct}%`} aria-hidden="true"><i style={{ width: `${pct}%` }} /></span><span className="okc">{nf.format(scope.approved)} đã duyệt</span></>}
            {p.thin && <button type="button" className="ch-lk wn" onClick={p.thin.onOpen} title="Dạng có dưới 5 câu. Bấm để xem mục nào">{nf.format(p.thin.n)} dạng mỏng</button>}
          </>}
          {p.filtered && <button type="button" className="ch-lk" onClick={p.onClearFilter}>Bỏ lọc</button>}
        </p>
      </div>
      {p.selbar ?? <>
        {(p.prev || p.next) && <span className="ch-pn" role="group" aria-label="Sang mục trước, mục kế">{step(p.prev, false)}{step(p.next, true)}</span>}
        <Menu name="Cần xử lí" className={`ch-btn ch-tri${triF ? ' on' : ''}`} title="Câu lỗi, thiếu đáp án, trùng, chưa có ID, thiếu lời giải; đếm trên toàn kho"
          label={<><i aria-hidden="true" className={tri.total ? undefined : 'zero'} />{triF && triF !== 'all' ? TRIAGE_LABEL[triF] : 'Cần xử lí'} <b>{nf.format(triF && triF !== 'all' ? tri.count[triF] : tri.total)}{tri.pending || tri.checking ? '…' : ''}</b><Down /></>}>
          <Item on={triF === 'all'} onClick={() => p.onTri('all')} n={nf.format(tri.total)}>Tất cả việc cần xử lí</Item>
          {TRIAGE_KINDS.map((k) => <Item key={k} on={triF === k} disabled={tri.count[k] === 0} onClick={() => p.onTri(k)} title={TRIAGE_HINT[k]} n={k === 'dup' && tri.pending ? 'đang so…' : tri.checking && CHECKED.has(k) ? 'đang kiểm…' : nf.format(tri.count[k])}>{TRIAGE_LABEL[k]}</Item>)}
          <hr />
          {triF && <Item onClick={() => p.onTri(null)}>Bỏ lọc Cần xử lí</Item>}
          <Item onClick={p.onApproveAll} title="Đặt “Đã duyệt” và xác minh dạng, mức độ cho mọi câu đã có ID; xem trước số câu rồi mới ghi">Duyệt mọi câu đã có ID…</Item>
        </Menu>
        <Menu label={<>Công cụ<Down /></>}>{p.tools}</Menu>
        <button type="button" className="ch-btn" onClick={p.onImport}>Nhập đề</button>
        <button type="button" className="ch-btn pri" onClick={p.onNew} title="Soạn câu mới; đang xem mục nào thì điền sẵn vị trí mục đó"><IcPlus />Câu mới</button>
      </>}
    </header>
  );
}
