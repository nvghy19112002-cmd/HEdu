// Chọn mục của màn Câu hỏi: năm nút Lớp, Phân môn, Chương, Bài, Dạng, bấm nút nào thì đổ xuống bảng của cấp đó.
// Bảng có sẵn số câu, phân bố mức độ, số câu chờ duyệt; trỏ vào một mục thì cột bên phải hiện cấp ngay dưới để đi thẳng tới.
import { useEffect, useRef, useState } from 'react';
import { depthOf, KIND_NAME, statN, tocNo, tocPath, tocTitle, TOC_KINDS, type NodeStat, type Toc, type TocNode } from '../lib/banktree';
import { LEVELS, LEVEL_LABEL } from '../lib/types';
import { cssZoom, Down, DropPanel, nf } from './BankDrop';

export interface TocPickerProps {
  toc: Toc;
  /** mục đang xem */
  at: TocNode | null;
  /** đang ở "Chưa phân loại": của lớp này (null = mọi lớp); undefined = không ở đó */
  noId: TocNode | null | undefined;
  /** đang xem cả kho */
  all: boolean;
  counts: ReadonlyMap<string, number>;
  wait: ReadonlyMap<string, number>;
  total: number;
  waitTotal: number;
  /** thống kê toàn kho, không theo bộ lọc */
  stats: ReadonlyMap<string, NodeStat>;
  /** số Dạng còn mỏng của từng mục; null khi đang lọc (số câu lúc đó không nói lên mục nào mỏng) */
  thin: ReadonlyMap<string, number> | null;
  hideEmpty: boolean;
  onHideEmpty(v: boolean): void;
  /** null = cả kho */
  onPick(n: TocNode | null): void;
}

const lower = (k: number) => KIND_NAME[TOC_KINDS[k]].toLowerCase();
export function statTitle(n: TocNode, s: NodeStat | undefined): string {
  if (!s) return `${tocTitle(n)}\nChưa có câu nào`;
  return `${tocTitle(n)}\n${LEVELS.map((l, i) => `${LEVEL_LABEL[l]} ${nf.format(s.lv[i])}`).join(', ')}\nĐã duyệt ${nf.format(s.approved)} trên ${nf.format(statN(s))} câu${s.noSol ? `, ${nf.format(s.noSol)} câu thiếu lời giải` : ''}`;
}

export function TocPicker(p: TocPickerProps) {
  const { toc, at, counts, stats, thin } = p;
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [peek, setPeek] = useState<TocNode | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const path = p.noId ? [p.noId] : tocPath(at), scoped = p.noId !== undefined;
  const btn = (i: number) => box.current?.querySelector<HTMLElement>(`[data-dd="${i}"]`);
  const show = (i: number) => { setPeek(path[i] ?? kids(i).find((n) => counts.get(n.key)) ?? null); setOpen(i); };
  const close = (back: boolean) => { window.clearTimeout(timer.current); const i = open; setOpen(null); if (back && i != null) btn(i)?.focus({ preventScroll: true }); };
  const kids = (i: number): TocNode[] => ((i ? path[i - 1]?.kids : toc.grades) ?? []).filter((n) => !p.hideEmpty || counts.get(n.key) || path.includes(n));
  /** Chọn bằng phím thì đứng ở nút của mục vừa chọn, bấm ↓ là chọn tiếp cấp dưới; chọn bằng chuột thì trả bàn phím về danh sách để ↑ ↓ duyệt câu. */
  const pick = (n: TocNode | null, i: number, mouse: boolean) => {
    close(false);
    p.onPick(n);
    if (!mouse) requestAnimationFrame(() => btn(n ? Math.max(i, depthOf(n)) : 0)?.focus({ preventScroll: true }));
  };
  const later = (n: TocNode) => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setPeek(n), 110); };

  const row = (n: TocNode, i: number, sub: boolean) => {
    const c = counts.get(n.key) ?? 0, w = p.wait.get(n.key) ?? 0, s = stats.get(n.key), few = thin?.get(n.key) ?? 0, isThin = n.kind === 'form' && few > 0, on = path.includes(n);
    return (
      <div key={n.key} role="option" tabIndex={-1} aria-selected={on} title={statTitle(n, s)} className={`ch-op${on ? ' on' : ''}${c ? '' : ' zero'}${!sub && peek === n ? ' is-peek' : ''}`}
        onClick={(e) => pick(n, i, e.detail > 0)} onFocus={sub ? undefined : () => setPeek(n)} onPointerEnter={sub ? undefined : () => later(n)} onPointerLeave={() => window.clearTimeout(timer.current)}>
        {n.no && <span className="no">{n.no}</span>}
        <span className="nm">{n.name}{few > 0 && !isThin && depthOf(n) > 1 && <small>{nf.format(few)} dạng còn mỏng</small>}</span>
        {!sub && <span className="mb" aria-hidden="true">{s && LEVELS.map((l, k) => (s.lv[k] ? <i key={l} className={`lvm-${l}`} style={{ flex: s.lv[k] }} /> : null))}</span>}
        <span className={`ct${isThin ? ' thin' : ''}`}>{nf.format(c)}<span className="sr-only"> câu{isThin ? ', còn mỏng' : ''}</span></span>
        {!sub && <span className="wt">{w ? nf.format(w) : c ? <span className="xg">xong</span> : ''}{c > 0 && <span className="sr-only"> chờ duyệt</span>}</span>}
      </div>
    );
  };

  const panel = () => {
    const i = open!, anchor = btn(i), up = i ? path[i - 1] : null;
    if (!anchor) return null;
    const rows = kids(i), room = (window.innerWidth - anchor.getBoundingClientRect().left) / cssZoom() - 10, two = i < 4 && room >= 770, w1 = Math.min(460, room);
    const cnt = up ? counts.get(up.key) ?? 0 : p.total, w = up ? p.wait.get(up.key) ?? 0 : p.waitTotal, on = up ? path[i] === undefined : p.all && !scoped;
    const sub = two ? peek : null, subs = sub?.kids.filter((n) => !p.hideEmpty || counts.get(n.key) || path.includes(n)) ?? [];
    return (
      <DropPanel anchor={anchor} width={two ? w1 + 330 : w1} atLeast={two ? Math.max(0, ...rows.map((n) => n.kids.length)) * 34 + 46 : 0} onClose={close}>
        <div className="ch-c1" style={two ? { flex: `0 0 ${w1}px` } : undefined}>
          <div className="ch-ddh"><b>{KIND_NAME[TOC_KINDS[i]]}</b><span className="mb">Mức độ</span><span className="ct">Câu</span><span className="wt">Chờ duyệt</span></div>
          <div className="ch-ddb" role="listbox" aria-label={`Chọn ${lower(i)}`}>
            <div role="option" tabIndex={-1} aria-selected={on} className={`ch-op${on ? ' on' : ''}`} onClick={(e) => pick(up, i, e.detail > 0)}>
              <span className="nm">{up ? `Tất cả ${lower(i)} trong ${up.no ? tocNo(up).toLowerCase() : up.name.toLowerCase()}` : 'Cả kho'}</span><span className="mb" aria-hidden="true" />
              <span className="ct">{nf.format(cnt)}<span className="sr-only"> câu</span></span>
              <span className="wt">{w ? nf.format(w) : cnt ? <span className="xg">xong</span> : ''}{cnt > 0 && <span className="sr-only"> chờ duyệt</span>}</span>
            </div>
            {rows.map((n) => row(n, i, false))}
            {!rows.length && <p className="ch-none">Chưa có mục nào.</p>}
          </div>
          <div className="ch-ddf"><label className="ch-cb"><input type="checkbox" checked={p.hideEmpty} onChange={(e) => p.onHideEmpty(e.target.checked)} />Ẩn mục chưa có câu</label></div>
        </div>
        {two && (
          <div className="ch-c2">
            {sub && <>
              <div className="ch-ddh"><b title={tocTitle(sub)}>{KIND_NAME[TOC_KINDS[i + 1]]} trong {sub.no ? tocNo(sub).toLowerCase() : sub.name}</b><span className="ct">Câu</span></div>
              <div className="ch-ddb" role="listbox" aria-label={`${KIND_NAME[TOC_KINDS[i + 1]]} trong ${tocTitle(sub)}`}>{subs.map((n) => row(n, i + 1, true))}{!subs.length && <p className="ch-none">Chưa có mục nào.</p>}</div>
            </>}
          </div>
        )}
      </DropPanel>
    );
  };

  return (
    <div ref={box} className="ch-grp" role="group" aria-label="Chọn mục">
      {TOC_KINDS.map((k, i) => {
        const c = path[i], up = i ? path[i - 1] : null, off = (i > 0 && !up) || (scoped && i > 1), n = !off && i && !scoped ? up!.kids.length : 0;
        const text = c ? c.name : off || (scoped && i > 0) ? KIND_NAME[k] : i ? `Tất cả ${n} ${lower(i)}` : p.all || scoped ? 'Cả kho' : 'Chọn lớp';
        return (
          <button key={k} type="button" data-dd={i} disabled={off} className={`ch-lv${c ? ' has' : ''}${c && c === at ? ' cur' : ''}`} title={c ? statTitle(c, stats.get(c.key)) : undefined}
            aria-haspopup="listbox" aria-expanded={open === i} onClick={() => (open === i ? close(false) : show(i))}
            onKeyDown={(e) => { if (open == null && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); e.stopPropagation(); show(i); } }}>
            <span className="v"><span className="sr-only">{KIND_NAME[k]}: </span>{c?.no && <b>{tocNo(c)} </b>}{text}</span>
            {c && <em>{nf.format(counts.get(c.key) ?? 0)}<span className="sr-only"> câu</span></em>}<Down />
          </button>
        );
      })}
      {open != null && panel()}
    </div>
  );
}
