// Màn Thùng rác (độc lập): danh sách tìm/lọc/chọn nhiều + khung xem câu, khôi phục / xoá hẳn / xuất .tex qua các hàm an toàn.
// Câu trong Thùng rác là BẢN SNAPSHOT tại lúc bị xoá — màn hình chỉ đọc, không sửa nội dung, không tự gán vị trí khác.
// Xử lý xung đột chi tiết, chọn lại vị trí, dọn sạch: PR-4.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app-context';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Stem } from '../components/ExamSlots';
import { IcSearch, IcTrash } from '../components/Icons';
import { ExportChoiceDialog } from '../components/ExportChoiceDialog';
import { RelocateDialog } from '../components/RelocateDialog';
import { BIG_OP, ensureRestorePoint } from '../lib/dbbackup';
import { TrashViewer } from '../components/TrashViewer';
import { decisionsLoaded, isDecisionsWritable, loadDecisions, TRASH_CAP, trashList, useDecisions } from '../lib/dupdecisions';
import { parseExTest } from '../lib/extest';
import { seqLabel } from '../lib/id';
import { addMany, pageState, removeMany, selCounts, toggleOne } from '../lib/selection';
import { plainSnippet } from '../lib/snippet';
import { useBank } from '../lib/store';
import { verbatimTex } from '../lib/texproject';
import { isTrashBusy, locationProblem, purgeAllTrash, purgeFromTrash, restoreBlockOf, restoreFromTrash, RESTORE_BLOCK_TEXT, type RestoreBlock } from '../lib/trashflow';
import { afterRemoval, buildRows, capacityNote, dateText, DATE_LABEL, DEFAULT_FILTER, filterRows, isDefaultFilter, pageOf, PAGE_SIZES, SORT_LABEL, STATUS_LABEL, type DateFilter, type SortMode, type StatusFilter, type TrashFilter, type TrashRow } from '../lib/trashview';
import { TYPE_LABEL, TYPES, type Level, type Location, type QType, type Question } from '../lib/types';

const nf = new Intl.NumberFormat('vi-VN');
type Load = 'loading' | 'ok' | 'error';
/** Dưới độ rộng này khung xem thay hẳn danh sách (ngăn toàn màn hình, có nút "← Về Thùng rác"). */
const WIDE = 1100;

export function TrashScreen() {
  const { toast, go, showFile } = useApp();
  const { questions } = useBank();
  const ver = useDecisions();
  const [load, setLoad] = useState<Load>(decisionsLoaded() ? 'ok' : 'loading');
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<TrashFilter>(DEFAULT_FILTER);
  const [typed, setTyped] = useState('');
  const [size, setSize] = useState<number>(PAGE_SIZES[0]);
  const [page, setPage] = useState(0);
  const [sel, setSel] = useState<ReadonlySet<string>>(new Set());
  const [activeUid, setActiveUid] = useState<string | null>(null);
  const [ask, setAsk] = useState<null | { kind: 'purge'; uids: string[] } | { kind: 'restore'; uids: string[] } | { kind: 'purgeAll'; step: 1 | 2 }>(null);
  const [cmp, setCmp] = useState<TrashRow | null>(null);
  const [reloc, setReloc] = useState<TrashRow | null>(null);
  const [exportQs, setExportQs] = useState<Question[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.innerWidth < WIDE);
  const busyRef = useRef(false);
  const listRef = useRef<HTMLUListElement>(null);
  const nextRef = useRef<string | null>(null);

  useEffect(() => {
    const on = () => setNarrow(window.innerWidth < WIDE);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  useEffect(() => {
    if (decisionsLoaded()) { setLoad(isDecisionsWritable() ? 'ok' : 'error'); if (!isDecisionsWritable()) setLoadErr('Tệp Thùng rác không đọc được nên HEdu chỉ cho xem, không ghi để tránh làm mất dữ liệu.'); return; }
    let live = true;
    void loadDecisions().then((r) => { if (!live) return; if (r.ok) setLoad('ok'); else { setLoad('error'); setLoadErr(r.error ?? 'Không đọc được tệp Thùng rác.'); } });
    return () => { live = false; };
  }, []);

  // ô tìm: debounce để gõ trong 1.000 câu không dựng lại danh sách mỗi phím
  useEffect(() => { const t = setTimeout(() => { setFilter((f) => (f.text === typed ? f : { ...f, text: typed })); setPage(0); }, 200); return () => clearTimeout(t); }, [typed]);

  const items = useMemo(() => trashList(), [ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => buildRows(items, questions, locationProblem), [items, questions]);
  const results = useMemo(() => filterRows(rows, filter), [rows, filter]);
  const pg = pageOf(results, page, size);
  const resultUids = useMemo(() => new Set(results.map((r) => r.q.uid)), [results]);
  const pageUids = pg.items.map((r) => r.q.uid);
  const total = items.length;
  const counts = selCounts(sel, pageUids, resultUids);
  const allResultsSelected = results.length > 0 && results.every((r) => sel.has(r.q.uid));
  const ps = pageState(sel, pageUids);
  const note = capacityNote(total, TRASH_CAP);
  const readOnly = load === 'error';
  const bankByUid = useMemo(() => new Map(questions.map((q) => [q.uid, q] as const)), [questions]);
  const blockOf = (r: TrashRow): RestoreBlock | null => restoreBlockOf(r.q, bankByUid.get(r.q.uid));
  const active = useMemo(() => (activeUid ? rows.find((r) => r.q.uid === activeUid) ?? null : null), [rows, activeUid]);

  // bỏ khỏi ô chọn những câu không còn trong Thùng rác (đã khôi phục / xoá hẳn)
  useEffect(() => {
    const have = new Set(items.map((t) => t.q.uid));
    setSel((s) => { const keep = [...s].filter((u) => have.has(u)); return keep.length === s.size ? s : new Set(keep); });
  }, [items]);
  // câu đang xem rời Thùng rác ⇒ chuyển sang câu liền sau (hoặc liền trước), hết thì đóng khung xem
  useEffect(() => {
    if (activeUid && !items.some((t) => t.q.uid === activeUid)) {
      const n = nextRef.current;
      setActiveUid(n && items.some((t) => t.q.uid === n) ? n : null);
      nextRef.current = null;
    }
  }, [items, activeUid]);

  const setF = (p: Partial<TrashFilter>) => { setFilter((f) => ({ ...f, ...p })); setPage(0); };
  const clearFilter = () => { setTyped(''); setFilter(DEFAULT_FILTER); setPage(0); };
  const goPage = (p: number) => { setPage(p); listRef.current?.scrollTo({ top: 0 }); };

  const run = async (fn: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setMsg(null);
    try { await fn(); } finally { busyRef.current = false; setBusy(false); }
  };

  const restore = (uids: string[], relocate?: { loc: Location; level?: Level }) => run(async () => {
    if (activeUid && uids.includes(activeUid)) nextRef.current = afterRemoval(results, activeUid);
    const r = await restoreFromTrash(uids, relocate ? { relocate } : {});
    const lines = [r.message];
    for (const b of r.blocked.slice(0, 3)) lines.push(`${seqLabel(b.seq)}: ${RESTORE_BLOCK_TEXT[b.reason]}`);
    if (r.blocked.length > 3) lines.push(`… và ${r.blocked.length - 3} câu khác cần xử lý.`);
    setMsg({ ok: r.ok && r.blocked.length === 0 && r.strayInTrash.length === 0, text: lines.join(' ') });
    if (r.ok) toast(r.message);
  });
  const purge = (uids: string[]) => run(async () => {
    setAsk(null);
    if (activeUid && uids.includes(activeUid)) nextRef.current = afterRemoval(results, activeUid);
    const rp = await ensureRestorePoint('don-sach-thung-rac', uids.length >= BIG_OP);
    if (!rp.ok) { setMsg({ ok: false, text: rp.message }); return; }
    const r = await purgeFromTrash(uids);
    if (r.ok) { setMsg({ ok: true, text: `Đã xoá vĩnh viễn ${nf.format(r.purged)} câu khỏi Thùng rác.` }); toast(`Đã xoá hẳn ${nf.format(r.purged)} câu khỏi Thùng rác.`); }
    else setMsg({ ok: false, text: r.message });
  });

  const purgeAll = () => run(async () => {
    setAsk(null);
    const rp = await ensureRestorePoint('don-sach-thung-rac');
    if (!rp.ok) { setMsg({ ok: false, text: rp.message }); return; }
    const r = await purgeAllTrash();
    if (r.ok) { setActiveUid(null); setSel(new Set()); setMsg({ ok: true, text: `Đã dọn sạch Thùng rác: xoá vĩnh viễn ${nf.format(r.purged)} câu. Ngân hàng không bị ảnh hưởng.` }); toast(`Đã dọn sạch Thùng rác (${nf.format(r.purged)} câu).`); }
    else setMsg({ ok: false, text: r.message });
  });
  /** Khôi phục nhiều câu: hỏi trước, nói rõ bao nhiêu câu làm được / bao nhiêu câu cần xử lý (giữ nguyên trong Thùng rác). */
  const restorePlan = (uids: readonly string[]) => {
    const set = new Set(uids);
    const rs = rows.filter((r) => set.has(r.q.uid));
    const blocked = rs.filter((r) => blockOf(r) !== null).length;
    return { total: rs.length, ready: rs.length - blocked, blocked };
  };
  const anyBusy = (uids: readonly string[]) => busy || uids.some((u) => isTrashBusy(u));
  const selectedQs = (): Question[] => rows.filter((r) => sel.has(r.q.uid)).map((r) => r.q).sort((a, b) => a.seq - b.seq);
  const runFileOnly = () => {
    const qs = exportQs ?? [];
    setExportQs(null);
    showFile({ title: qs.length === 1 ? `Câu ${seqLabel(qs[0].seq)} (từ Thùng rác)` : `${qs.length} câu từ Thùng rác`, name: qs.length === 1 ? `thung-rac-${seqLabel(qs[0].seq).slice(1)}.tex` : 'thung-rac-cau-hoi.tex', text: verbatimTex(qs), mime: 'application/x-tex' });
  };

  const conflictPanel = (r: TrashRow) => {
    const why = blockOf(r);
    if (!why) return r.seqTaken ? <p className="sys-hint tr-conf-note">Số {seqLabel(r.q.seq)} đã có câu khác dùng: khi khôi phục, câu này sẽ được cấp số mới (nội dung và mã nội bộ giữ nguyên).</p> : null;
    return (
      <div className="note warn tr-conflict" role="status">
        <div className="note-body">
          <b>Cần xử lý trước khi khôi phục</b>
          <span>{RESTORE_BLOCK_TEXT[why]}</span>
          <span className="tr-conf-acts">
            {why !== 'bad-location' && <button type="button" className="btn btn-sm" onClick={() => go({ screen: 'bank', openUid: r.q.uid })}>Đến câu trong Ngân hàng</button>}
            {why === 'exists-different' && <button type="button" className="btn btn-sm" onClick={() => setCmp(r)}>So sánh hai bản</button>}
            {why === 'exists-same' && <button type="button" className="btn btn-sm btn-outline tr-danger" disabled={readOnly || busy} onClick={() => setAsk({ kind: 'purge', uids: [r.q.uid] })}>Xoá bản sao trong Thùng rác…</button>}
            {why === 'bad-location' && <><button type="button" className="btn btn-sm btn-accent" disabled={readOnly || busy} onClick={() => setReloc(r)}>Chọn vị trí mới và khôi phục…</button><span className="sys-hint">Hoặc Xuất .tex để giữ nội dung.</span></>}
          </span>
        </div>
      </div>
    );
  };

  const viewer = active && (
    <TrashViewer
      row={active} list={results} extra={conflictPanel(active)} busy={anyBusy([active.q.uid])} readOnly={readOnly}
      onNav={setActiveUid} onClose={() => setActiveUid(null)} onToast={toast}
      onRestore={() => { void restore([active.q.uid]); }}
      onPurge={() => setAsk({ kind: 'purge', uids: [active.q.uid] })}
      onExport={() => setExportQs([active.q])}
    />
  );

  return (
    <div className="ht ht2">
      <header className="page-head dt-head elb-head">
        <div className="te-title">
          <h1>Thùng rác</h1>
          <span className="te-sub">{load === 'loading' ? 'Đang đọc…' : load === 'error' && total === 0 ? 'Chưa đọc được' : <><span aria-live="polite">{nf.format(total)} / {nf.format(TRASH_CAP)} câu</span><span className="ht2-hide">, giữ tới khi bạn chủ động xoá hẳn</span></>}</span>
        </div>
        {total > 0 && (
          <>
            <button type="button" className="btn" disabled={readOnly || busy} onClick={() => setAsk({ kind: 'restore', uids: items.map((t) => t.q.uid) })}>Khôi phục tất cả…</button>
            <button type="button" className="btn tr-danger" disabled={readOnly || busy} onClick={() => setAsk({ kind: 'purgeAll', step: 1 })}>Dọn sạch…</button>
          </>
        )}
      </header>
      <div className="ht2-body">
        {narrow && viewer ? <div className="ht2-card ht2-view">{viewer}</div> : (
          <>
          <div className="ht2-card ht2-tr">
            {note && <div className={`note ht2-note ${note.level === 'full' ? 'bad' : 'warn'}`} role="status"><div className="note-body"><span>{note.text}</span></div></div>}
            {load === 'loading' && <div className="ht2-none" role="status"><b>Đang đọc Thùng rác…</b></div>}
            {load === 'error' && <div className="note ht2-note bad" role="alert"><div className="note-body"><b>Chưa đọc được Thùng rác</b><span>{loadErr} Các nút khôi phục và xoá hẳn đang tắt. Hãy tạo file sao lưu rồi kiểm tra tệp dữ liệu.</span></div></div>}

            {load !== 'loading' && total === 0 && !readOnly && (
              <div className="ht2-none" role="status">
                <b>Thùng rác trống</b>
                <span>Câu bạn xoá khỏi Ngân hàng hoặc Kiểm tra trùng sẽ xuất hiện tại đây.</span>
                <button type="button" className="btn btn-sm" onClick={() => go({ screen: 'bank' })}>Đi đến Ngân hàng</button>
              </div>
            )}

            {load !== 'loading' && total > 0 && (
              <>
                <div className="ht2-bar" role="search">
                  <label className="search sm"><IcSearch size={16} />
                    <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Tìm đề, số #, ID, LaTeX…" aria-label="Tìm trong Thùng rác" />
                  </label>
                  <label className="qsel">
                    <select aria-label="Lớp" value={String(filter.grade)} onChange={(e) => setF({ grade: e.target.value === 'all' ? 'all' : Number(e.target.value) })}>
                      <option value="all">Mọi lớp</option>
                      {[...new Set(items.map((t) => t.q.grade))].sort((a, b) => a - b).map((g) => <option key={g} value={g}>Lớp {g}</option>)}
                    </select>
                  </label>
                  <label className="qsel">
                    <select aria-label="Loại" value={filter.type} onChange={(e) => setF({ type: e.target.value as QType | 'all' })}>
                      <option value="all">Mọi loại câu</option>
                      {TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
                    </select>
                  </label>
                  <label className="qsel">
                    <select aria-label="Ngày xoá" value={filter.date} onChange={(e) => setF({ date: e.target.value as DateFilter })}>
                      {(Object.keys(DATE_LABEL) as DateFilter[]).map((d) => <option key={d} value={d}>{d === 'all' ? 'Xoá lúc nào cũng được' : `Xoá ${DATE_LABEL[d].toLowerCase()}`}</option>)}
                    </select>
                  </label>
                  <label className="qsel">
                    <select aria-label="Trạng thái" value={filter.status} onChange={(e) => setF({ status: e.target.value as StatusFilter })}>
                      {(Object.keys(STATUS_LABEL) as StatusFilter[]).map((s) => <option key={s} value={s}>{s === 'all' ? 'Mọi trạng thái' : STATUS_LABEL[s]}</option>)}
                    </select>
                  </label>
                  <label className="qsel">
                    <select aria-label="Sắp xếp" value={filter.sort} onChange={(e) => setF({ sort: e.target.value as SortMode })}>
                      {(Object.keys(SORT_LABEL) as SortMode[]).map((s) => <option key={s} value={s}>{SORT_LABEL[s]}</option>)}
                    </select>
                  </label>
                  {!(isDefaultFilter(filter) && typed === '') && <button type="button" className="btn btn-sm" onClick={clearFilter}>Xoá bộ lọc</button>}
                </div>

                {sel.size > 0 && (
                  <div className="ht2-sel" role="region" aria-label="Chọn nhiều câu trong Thùng rác">
                    <span className="ht2-sel-n"><b>Đã chọn {nf.format(counts.total)} câu</b>{counts.outScope > 0 && <small>{nf.format(counts.outScope)} câu nằm ngoài kết quả lọc</small>}</span>
                    {!allResultsSelected && results.length > 0 && <button type="button" className="btn btn-sm" onClick={() => setSel(addMany(sel, resultUids))}>Chọn tất cả {nf.format(results.length)} câu{isDefaultFilter(filter) ? '' : ' khớp lọc'}</button>}
                    <button type="button" className="btn btn-sm" onClick={() => setSel(new Set())}>Bỏ chọn tất cả</button>
                    <span className="ht2-gap" />
                    <button type="button" className="btn btn-sm btn-outline tr-danger" disabled={readOnly || anyBusy([...sel])} onClick={() => setAsk({ kind: 'purge', uids: [...sel] })}>Xoá hẳn đã chọn…</button>
                    <button type="button" className="btn btn-sm" onClick={() => setExportQs(selectedQs())}>Xuất .tex</button>
                    <button type="button" className="btn btn-sm btn-accent" disabled={readOnly || anyBusy([...sel])} onClick={() => setAsk({ kind: 'restore', uids: [...sel] })}>Khôi phục đã chọn</button>
                  </div>
                )}

                {msg && <div className={`note ht2-note ${msg.ok ? 'ok' : 'warn'}`} role="status"><div className="note-body"><span>{msg.text}</span></div></div>}

                {results.length === 0 ? (
                  <div className="ht2-none" role="status">
                    <b>Không có câu nào khớp bộ lọc</b>
                    <button type="button" className="btn btn-sm" onClick={clearFilter}>Xoá bộ lọc</button>
                  </div>
                ) : (
                  <>
                    <div className="ht2-th">
                      <input type="checkbox" checked={ps === 'all'} ref={(el) => { if (el) el.indeterminate = ps === 'some'; }} onChange={() => setSel(ps === 'all' ? removeMany(sel, pageUids) : addMany(sel, pageUids))} aria-label={`Chọn cả trang (${pageUids.length} câu)`} title={`Chọn cả trang (${pageUids.length} câu)`} />
                      <span>Câu hỏi</span><span className="ht2-date">Xoá lúc</span>
                    </div>
                    <ul className="ht2-rows" ref={listRef} aria-label="Các câu trong Thùng rác">
                      {pg.items.map((r) => <Row key={r.q.uid} r={r} on={sel.has(r.q.uid)} isActive={r.q.uid === activeUid} busy={readOnly || anyBusy([r.q.uid])} onToggle={() => setSel(toggleOne(sel, r.q.uid))} onOpen={() => setActiveUid(r.q.uid)} onRestore={() => { void restore([r.q.uid]); }} onPurge={() => setAsk({ kind: 'purge', uids: [r.q.uid] })} />)}
                    </ul>
                    <nav className="ht2-foot" aria-label="Phân trang">
                      <span>{nf.format(pg.from)}–{nf.format(pg.to)} trong {nf.format(results.length)} câu</span>
                      <span className="ht2-gap" />
                      <label className="qsel"><select aria-label="Số câu mỗi trang" value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(0); }}>{PAGE_SIZES.map((n) => <option key={n} value={n}>{n} câu mỗi trang</option>)}</select></label>
                      {pg.pages > 1 && (
                        <>
                          <button type="button" className="btn btn-sm" disabled={pg.page === 0} onClick={() => goPage(pg.page - 1)}>‹ Trước</button>
                          <span>Trang <b>{pg.page + 1}</b> / {nf.format(pg.pages)}</span>
                          <button type="button" className="btn btn-sm" disabled={pg.page >= pg.pages - 1} onClick={() => goPage(pg.page + 1)}>Sau ›</button>
                        </>
                      )}
                    </nav>
                  </>
                )}
              </>
            )}
          </div>
          {active && !narrow && <aside className="ht2-card ht2-view">{viewer}</aside>}
          </>
        )}
      </div>

      {ask?.kind === 'restore' && (() => {
        const pl = restorePlan(ask.uids);
        return (
          <ConfirmDialog
            title={`Khôi phục ${nf.format(pl.total)} câu về Ngân hàng?`}
            confirmLabel={pl.ready > 0 ? `Khôi phục ${nf.format(pl.ready)} câu` : 'Đóng'}
            cancelLabel="Chưa khôi phục"
            busy={busy}
            onConfirm={() => { const uids = ask.uids; setAsk(null); if (pl.ready > 0) void restore(uids); }}
            onCancel={() => setAsk(null)}
          >
            <p><b>{nf.format(pl.ready)}</b> câu khôi phục được{pl.blocked > 0 ? <>, <b>{nf.format(pl.blocked)}</b> câu cần xử lý (đã có trong Ngân hàng hoặc vị trí cũ không còn) — những câu này được giữ nguyên trong Thùng rác, không câu nào bị bỏ lặng lẽ.</> : '.'}</p>
            <p className="sys-hint">Câu nào trùng số thứ tự với câu khác sẽ được cấp số mới.</p>
          </ConfirmDialog>
        );
      })()}
      {ask?.kind === 'purgeAll' && (
        <ConfirmDialog
          danger
          title={ask.step === 1 ? 'Dọn sạch cả Thùng rác?' : `Chắc chắn xoá vĩnh viễn ${nf.format(total)} câu?`}
          confirmLabel={ask.step === 1 ? 'Tiếp tục…' : `Xoá hẳn ${nf.format(total)} câu`}
          cancelLabel={`Giữ lại ${nf.format(total)} câu`}
          busy={busy}
          onConfirm={() => { if (ask.step === 1) setAsk({ kind: 'purgeAll', step: 2 }); else void purgeAll(); }}
          onCancel={() => setAsk(null)}
        >
          {ask.step === 1 ? (
            <>
              <p>Thao tác này bỏ toàn bộ {nf.format(total)} câu trong Thùng rác. Câu trong Ngân hàng không bị ảnh hưởng.</p>
              <p>Nên làm trước: chọn tất cả rồi <b>Xuất .tex</b>, hoặc tạo file sao lưu ở mục Cài đặt.</p>
            </>
          ) : (
            <>
              <p>{nf.format(total)} câu này sẽ không thể khôi phục bằng HEdu sau thao tác.</p>
              <p className="sys-hint">Nếu bạn đã tạo file sao lưu trước đây, bản này có thể vẫn nằm trong file sao lưu đó (không chắc chắn).</p>
            </>
          )}
        </ConfirmDialog>
      )}
      {reloc && <RelocateDialog q={reloc.q} busy={busy} onCancel={() => setReloc(null)} onConfirm={(loc, level) => { const u = reloc.q.uid; setReloc(null); void restore([u], { loc, level }); }} />}
      {cmp && (
        <ConfirmDialog title={`So sánh câu ${seqLabel(cmp.q.seq)}: Thùng rác và Ngân hàng`} confirmLabel="Đóng" cancelLabel="Đóng" onConfirm={() => setCmp(null)} onCancel={() => setCmp(null)}>
          <div className="tr-cmp">
            <div><b>Bản trong Thùng rác</b><pre className="tr-pre" tabIndex={0}>{cmp.q.latex}</pre></div>
            <div><b>Bản đang trong Ngân hàng</b><pre className="tr-pre" tabIndex={0}>{bankByUid.get(cmp.q.uid)?.latex ?? '(câu này không còn trong Ngân hàng)'}</pre></div>
          </div>
          <p className="sys-hint">Chỉ xem, HEdu chưa ghi đè bản nào. Muốn giữ bản Thùng rác, hãy Xuất .tex rồi sửa trong Ngân hàng.</p>
        </ConfirmDialog>
      )}
      {ask?.kind === 'purge' && (
        <ConfirmDialog
          danger
          title={ask.uids.length === 1 ? 'Xoá vĩnh viễn câu này khỏi Thùng rác?' : `Xoá vĩnh viễn ${nf.format(ask.uids.length)} câu đã chọn khỏi Thùng rác?`}
          confirmLabel={ask.uids.length === 1 ? 'Xoá hẳn câu này' : `Xoá hẳn ${nf.format(ask.uids.length)} câu`}
          cancelLabel={ask.uids.length === 1 ? 'Giữ lại câu này' : `Giữ lại ${nf.format(ask.uids.length)} câu`}
          busy={busy}
          onConfirm={() => { void purge(ask.uids); }}
          onCancel={() => setAsk(null)}
        >
          <p>{ask.uids.length === 1 ? 'Câu này' : `${nf.format(ask.uids.length)} câu này`} sẽ không thể khôi phục bằng Thùng rác sau thao tác. Câu trong Ngân hàng không bị ảnh hưởng.</p>
          <p className="sys-hint">Nếu bạn đã tạo file sao lưu trước đây, bản này có thể vẫn nằm trong file sao lưu đó (không chắc chắn).</p>
        </ConfirmDialog>
      )}
      {exportQs && <ExportChoiceDialog qs={exportQs} onFileOnly={runFileOnly} onClose={() => setExportQs(null)} onToast={toast} />}
    </div>
  );
}

function Row({ r, on, isActive, busy, onToggle, onOpen, onRestore, onPurge }: { r: TrashRow; on: boolean; isActive: boolean; busy: boolean; onToggle(): void; onOpen(): void; onRestore(): void; onPurge(): void }) {
  const seq = seqLabel(r.q.seq);
  const blank = !plainSnippet(parseExTest(r.q.latex).stem, 160);
  return (
    <li className={`${on ? 'is-checked' : ''}${isActive ? ' is-active' : ''}`}>
      <input type="checkbox" checked={on} onChange={onToggle} aria-label={`Chọn câu ${seq}`} />
      <button type="button" className="ht2-open" aria-current={isActive ? 'true' : undefined} onClick={onOpen}>
        {blank ? <span className="mk-stem">(câu chưa có đề bài)</span> : <Stem latex={r.q.latex} />}
        <span className="ht2-meta">
          <span className="mono">{seq}</span><span className="mono">{r.id6}</span><span>{TYPE_LABEL[r.q.type]}</span>
          {r.inBank && <span className="is-bad">Đã có trong Ngân hàng</span>}
          {r.seqTaken && <span className="is-warn">Số đã được dùng</span>}
          {r.locationGone && <span className="is-bad">Vị trí cũ không còn</span>}
        </span>
      </button>
      <span className="ht2-date">{dateText(r.at)}</span>
      <span className="ht2-acts">
        <button type="button" className="btn btn-sm" disabled={busy} onClick={onRestore}>Khôi phục</button>
        <button type="button" className="btn btn-sm ht2-ico tr-danger" disabled={busy} title="Xoá hẳn…" aria-label={`Xoá hẳn câu ${seq}…`} onClick={onPurge}><IcTrash size={16} /></button>
      </span>
    </li>
  );
}
