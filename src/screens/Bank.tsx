// Màn Câu hỏi: duyệt ngân hàng theo mục lục Lớp → Phân môn → Chương → Bài → Dạng.
// Cột trái chọn mục và lọc; giữa là danh sách câu xếp theo mục lục; phải là chi tiết câu đang chọn. Mọi lựa chọn đều có sẵn số câu.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app-context';
import { ask, type AskOptions } from '../components/Ask';
import { AutoIdDialog } from '../components/AutoIdDialog';
import { BankCards, type CardActions, type CardBadge } from '../components/BankCards';
import { BankDetail } from '../components/BankDetail';
import { cssZoom, Down, Drop, Menu, nf } from '../components/BankDrop';
import { BankEmpty } from '../components/BankEmpty';
import { BankHead, Item } from '../components/BankHead';
import type { IdFilter } from '../components/BankMoreFilters';
import { BankSidebar } from '../components/BankSidebar';
import { BatchTagDialog, BatchTrashDialog } from '../components/BatchDialogs';
import { ClaudeIdDialog } from '../components/ClaudeIdDialog';
import { ClaudeReviewDialog } from '../components/ClaudeReviewDialog';
import { DupCheck } from '../components/DupCheck';
import { ExportChoiceDialog } from '../components/ExportChoiceDialog';
import { IcChev, IcColumn, IcGrid, IcRows, IcSearch } from '../components/Icons';
import { useEffectiveOf } from '../components/IdReviewControl';
import { QuestionDrawer } from '../components/QuestionDrawer';
import { QuestionModal } from '../components/QuestionModal';
import { VerifyQueue } from '../components/VerifyQueue';
import { attrCount, chapterBranchMap, clearAttrs, computeFacets, emptyFilters, facetCtx, levelsActive, NOID_UNKNOWN, pickGrade, pickNoId, rankIn, sanitize, scopeChosen, taxMaps, type BankFilters } from '../lib/bankfilter';
import { fold, parseBankQuery, queryOk } from '../lib/banksearch';
import { loadSession, saveSession } from '../lib/banksession';
import { depthOf, findToc, nodeStats, pickPath, selectedKey, statN, thinCounts, tocNo, tocOf, tocSibling, tocTitle, type TocNode } from '../lib/banktree';
import { ApproveAllDialog } from '../components/ApproveAllDialog';
import { taxRevision } from '../lib/taxpath';
import { contentNotes } from '../lib/bankhealth';
import { TRIAGE_LABEL, triageOk, type TriageKind } from '../lib/banktriage';
import { loadListWidth, loadPerPage, loadSort, loadTocPref, loadViewMode, PER_PAGE_CHOICES, saveListWidth, savePerPage, saveSort, saveTocPref, saveViewMode, type PerPage, type TocPref, type ViewMode } from '../lib/bankview';
import { withReview } from '../lib/batchops';
import { setCtxHidden, useCtxHidden } from '../lib/ctxcol';
import { place, useTaxonomy } from '../lib/curriculum';
import { BIG_OP, ensureRestorePoint } from '../lib/dbbackup';
import { decisionsLoaded, loadDecisions } from '../lib/dupdecisions';
import { parseExTest } from '../lib/extest';
import { featureOn } from '../lib/features';
import { questionCode, seqLabel } from '../lib/id';
import { applyFollowId, applyIdSync, AUTO_ID_MAX, clearAutoIdUndo, getAutoIdUndo, syncCounts, undoAutoId, undoConflicts, type AutoIdUndo } from '../lib/idapply';
import { idStatus } from '../lib/idsync';
import { SORT_LABEL, SORT_MODES, sortedCopy, type SortMode } from '../lib/qsort';
import { addMany, EXPORT_MAX, exportVerdict, pageState, prune, removeMany, selCounts, SELECT_ALL_CONFIRM_OVER, toggleOne } from '../lib/selection';
import { openSlides } from '../lib/slideshow';
import { duplicateQuestion, setReview, updateMany, useBank } from '../lib/store';
import { gradeLabel, shortName } from '../lib/taxonomy';
import { exportSizeMB } from '../lib/texexport';
import { verbatimTex } from '../lib/texproject';
import { moveManyToTrash, moveToTrash, trashBlockReason, undoMoveToTrash } from '../lib/trashflow';
import { LEVELS, REVIEW_LABEL, type Question, type ReviewStatus, type Taxonomy } from '../lib/types';
import { useNoIdOf, useTriage } from '../lib/usetriage';
import { scopeCounts } from '../lib/verifyqueue';

// Chữ để tìm và "ID khác vị trí" của từng câu được nhớ theo ĐỐI TƯỢNG câu: sửa hay duyệt chỉ tạo đối tượng mới cho câu bị đổi,
// nên không phải đọc lại cả kho sau mỗi thao tác. Cả hai phụ thuộc cây chương trình ⇒ đổi cây thì bỏ nhớ.
let seen: { tax: Taxonomy | null; text: WeakMap<Question, string>; off: WeakMap<Question, boolean>; done: readonly Question[] | null } = { tax: null, text: new WeakMap(), off: new WeakMap(), done: null };
const memoOf = (tax: Taxonomy) => (seen.tax === tax ? seen : (seen = { tax, text: new WeakMap(), off: new WeakMap(), done: null }));
function searchable(q: Question, tax: Taxonomy): string {
  const m = memoOf(tax).text, hit = m.get(q);
  if (hit !== undefined) return hit;
  const p = parseExTest(q.latex);
  const v = fold([p.stem, ...p.options.map((o) => o.text), p.solution ?? '', questionCode(q, q.level), q.tags.join(' ')].join(' ').replace(/\\[a-zA-Z]+/g, ' '));
  m.set(q, v);
  return v;
}
function misplaced(q: Question, tax: Taxonomy): boolean {
  const m = memoOf(tax).off;
  let v = m.get(q);
  if (v === undefined) { v = idStatus(q, tax).state === 'lech'; m.set(q, v); }
  return v;
}
/** Đọc dần cả kho lúc rảnh (mỗi lượt ~10 ms) để mở màn là thấy câu ngay, tới lúc gõ tìm thì đã có sẵn chữ. Trả về kho đã đọc xong. */
function useWarmBank(questions: readonly Question[], tax: Taxonomy): readonly Question[] | null {
  const [done, setDone] = useState(() => memoOf(tax).done);
  useEffect(() => {
    let i = 0;
    let t = setTimeout(function step() {
      const s = performance.now();
      while (i < questions.length && performance.now() - s < 10) { const q = questions[i++]; searchable(q, tax); misplaced(q, tax); }
      if (i < questions.length) t = setTimeout(step, 0); else { memoOf(tax).done = questions; setDone(questions); }
    }, 0);
    return () => clearTimeout(t);
  }, [questions, tax]);
  return done;
}

const VERIFY: Partial<Record<string, string>> = { gv: 'Dạng: GV đã xác minh', may: 'Dạng: máy xếp', 'xem-lai': 'Dạng: cần xem lại' };
/** hẹp hơn mức này thì cột chọn mục thành ngăn trượt; cột rộng ít nhất TOC_W; danh sách và chi tiết cần chừng này mới đứng cạnh nhau */
const DRAWER_UNDER = 680, TOC_W = 256, LIST_MIN = 340, DETAIL_MIN = 410;

export function BankScreen() {
  const { go, toast, showFile, nav } = useApp();
  const { questions } = useBank();
  const { tax } = useTaxonomy();
  const toc = tocOf(tax);

  const sess = useRef(nav.triage ? { f0: { ...emptyFilters(), all: true }, text: '', wide: false, sort: loadSort(), page: 0 } : loadSession()).current; // quay lại từ màn khác thì giữ bộ lọc, chữ tìm, sắp xếp, trang (chỉ trong bộ nhớ)
  const [f0, setF0] = useState<BankFilters>(() => sess?.f0 ?? emptyFilters()); // vị trí + thuộc tính; luôn đi qua sanitize trước khi dùng
  const [text, setTextState] = useState(() => sess?.text ?? '');
  const [applied, setApplied] = useState(text); // chữ đang áp dụng: gõ xong một nhịp mới tìm, kho lớn vẫn gõ mượt
  const [wide, setWide] = useState(() => sess?.wide ?? false); // tìm trong toàn kho thay vì mục đang chọn (chỉ có hiệu lực khi đang có chữ tìm)
  const [showSol, setShowSol] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [batch, setBatch] = useState<null | 'trash' | 'autoid' | 'tag'>(null); // hộp thoại thao tác hàng loạt
  const [autoUndo, setAutoUndo] = useState<AutoIdUndo | null>(() => getAutoIdUndo()); // Hoàn tác Gán ID (trong phiên)
  const [batchBusy, setBatchBusy] = useState(false);
  const [undo, setUndo] = useState<null | { qs: Question[]; n: number }>(null); // dải "Hoàn tác" sau khi chuyển vào Thùng rác
  const busyRef = useRef(false); // chống bấm liên tiếp trước khi giao diện kịp khoá nút
  const [viewUid, setViewUid] = useState<string | null>(null); // câu đang mở trong cửa sổ xem lớn
  const [viewEdit, setViewEdit] = useState(false); // đang sửa câu ngay trong cửa sổ đó
  const [openUid, setOpenUid] = useState<string | null>(nav.openUid ?? null); // câu đang sửa ở ngăn bên phải
  const opened = openUid ? questions.find((q) => q.uid === openUid) : undefined;
  const [page, setPage] = useState(() => sess?.page ?? 0);
  const [perPage, setPerPageState] = useState<PerPage>(loadPerPage);
  const [sort, setSortState] = useState<SortMode>(() => sess?.sort ?? loadSort());
  const [activeUid, setActiveUid] = useState<string | null>(null);
  /** câu cần nhảy tới khi danh sách đã đổi (vừa soạn xong, từ Kiểm tra trùng, hoàn tác duyệt…); miss = báo khi câu nằm ngoài danh sách */
  const [seek, setSeek] = useState<{ uid: string; miss?: boolean } | null>(nav.focusUid ? { uid: nav.focusUid, miss: true } : null);
  const [flashUid, setFlashUid] = useState<string | null>(null);
  const [dupOpen, setDupOpen] = useState<null | 'all' | 'sel'>(null); // Kiểm tra trùng: cả kho hoặc chỉ các câu đang chọn
  const [vqOpen, setVqOpen] = useState(false); // hàng đợi xác minh từng câu
  const [cidOpen, setCidOpen] = useState(false); // Gán ID nhờ Claude
  const [crvOpen, setCrvOpen] = useState(false); // Duyệt nội dung nhờ Claude
  const [apOpen, setApOpen] = useState(false); // Duyệt mọi câu đã có ID
  const [keysOpen, setKeysOpen] = useState(false);
  const [moreHits, setMoreHits] = useState(false);
  const [pref, setPrefState] = useState<TocPref>(loadTocPref);
  const setPref = (p: Partial<TocPref>) => { const n = { ...pref, ...p }; setPrefState(n); saveTocPref(n); };
  const setSort = (m: SortMode) => { setSortState(m); saveSort(m); setPage(0); };
  const setPerPage = (n: PerPage) => { setPerPageState(n); savePerPage(n); setPage(0); };
  const setText = (v: string) => { setTextState(v); setMoreHits(false); if (!v.trim()) { setApplied(v); setPage(0); } };
  useEffect(() => {
    if (text === applied) return;
    const t = setTimeout(() => { setApplied(text); setPage(0); }, 120);
    return () => clearTimeout(t);
  }, [text, applied]);

  const f = useMemo(() => sanitize(tax, f0), [tax, f0]);
  const setF = (n: BankFilters) => { setPage(0); setF0(n); };
  const hasText = applied.trim().length > 0;
  const query = useMemo(() => parseBankQuery(applied), [applied]);
  // gõ số câu (#2086) là tìm đúng câu đó nên luôn tìm toàn kho; chưa chọn mục nào mà gõ chữ thì cũng tìm toàn kho
  const unscoped = !scopeChosen(f), forceWide = unscoped || query.seqs.length > 0;
  const wideOn = hasText && (wide || forceWide);
  const at = toc.by.get(selectedKey(f) ?? '') ?? null;
  const gradeObj = tax.grades.find((g) => g.id === f.gradeId) ?? null;
  const chapter = gradeObj?.branches.flatMap((b) => b.chapters).find((c) => c.id === f.chapterId) ?? null;
  const lesson = chapter?.lessons.find((l) => l.id === f.lessonId) ?? null;

  // Trạng thái xác minh Dạng và "Cần xử lí" lọc cùng lượt với chữ tìm, để MỌI số đếm khớp đúng danh sách đang hiện
  const effOf = useEffectiveOf();
  const [idF, setIdF] = useState<IdFilter>('all');
  const qByUid = useMemo(() => new Map(questions.map((q) => [q.uid, q])), [questions]);
  const noIdOf = useNoIdOf();
  const tri = useTriage(questions, true); // đếm trên TOÀN kho, không theo bộ lọc
  const [triF, setTriF] = useState<TriageKind | 'all' | null>(nav.triage ?? null);
  /** Một lượt duyệt: danh sách hiện ra + số đếm theo chiều cho mọi ô lọc. */
  const facets = useMemo(() => {
    const anyText = query.words.length > 0 || query.seqs.length > 0;
    const ok = !anyText && !triF && idF === 'all' ? () => true : (uid: string) => {
      const q = qByUid.get(uid);
      if (!q || (triF && !triageOk(tri, uid, triF))) return false;
      if (anyText && !queryOk(query, query.words.length ? searchable(q, tax) : '', q.seq)) return false;
      if (idF === 'all') return true;
      const e = effOf(q);
      return idF === 'chua-phan-loai' ? e.unclassified : !e.unclassified && e.form === idF;
    };
    return computeFacets(questions, f, facetCtx(tax, ok, wideOn, sort, noIdOf, scopeChosen(f)));
  }, [questions, f, query, wideOn, tax, sort, idF, qByUid, effOf, noIdOf, triF, tri]);
  const list = facets.list;
  // Thống kê từng mục trên toàn kho (mức độ, thiếu lời giải, đã duyệt); không theo bộ lọc
  const stats = useMemo(() => nodeStats(questions, taxMaps(tax), noIdOf), [questions, tax, noIdOf]);
  const thin = useMemo(() => thinCounts(toc, stats), [toc, stats]);
  // câu đã xoá thì khỏi tập chọn
  useEffect(() => { setSel((s) => (s.size ? prune(s, new Set(questions.map((q) => q.uid))) as Set<string> : s)); }, [questions]);
  const selectedQs = useMemo(() => (sel.size ? sortedCopy(questions.filter((q) => sel.has(q.uid)), sort, rankIn(tax, noIdOf)) : []), [questions, sel, sort, tax, noIdOf]);
  const warm = useWarmBank(questions, tax);
  /** Câu có ID hợp lệ trong LaTeX nhưng nằm khác vị trí (thường do lúc nhập HEdu chưa đọc được ID, câu vào vị trí mặc định). */
  const lechUids = useMemo(() => (warm ?? []).filter((q) => misplaced(q, tax)).map((q) => q.uid), [warm, tax]);

  const pages = Math.max(1, Math.ceil(list.length / perPage));
  const cur = Math.min(page, pages - 1);
  useEffect(() => { saveSession({ f0, text, wide, sort, page: cur }); }, [f0, text, wide, sort, cur]);
  const shown = useMemo(() => list.slice(cur * perPage, cur * perPage + perPage), [list, cur, perPage]);
  const shownUids = useMemo(() => shown.map((q) => q.uid), [shown]);
  const counts = useMemo(() => selCounts(sel, shownUids, sel.size ? new Set(list.map((q) => q.uid)) : new Set()), [sel, shownUids, list]);
  const pState = pageState(sel, shownUids);

  // ---- bố cục theo bề rộng thật của khung ----
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(() => document.querySelector('main')?.clientWidth ?? window.innerWidth);
  useLayoutEffect(() => {
    const el = box.current!, fit = () => setW(el.offsetWidth), ro = new ResizeObserver(fit);
    fit();
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [mode, setMode] = useState<ViewMode>(loadViewMode);
  const pickMode = (m: ViewMode) => { setMode(m); saveViewMode(m); };
  const slim = w < DRAWER_UNDER, ctxHid = useCtxHidden(), docked = !slim && !ctxHid;
  const wideEnough = w - 42 - (docked ? TOC_W + 10 : 0) >= LIST_MIN + DETAIL_MIN;
  const [drawer, setDrawer] = useState(false);
  const tocBtn = useRef<HTMLButtonElement>(null);
  const closeDrawer = () => { setDrawer(false); tocBtn.current?.focus(); };
  useEffect(() => { if (!slim) setDrawer(false); }, [slim]);
  useEffect(() => {
    if (!drawer) return;
    box.current?.querySelector<HTMLElement>('.ch-toc [data-dd]')?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); closeDrawer(); } };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [drawer]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Mở bảng chọn của một cấp (từ dòng "dạng mỏng" trên đầu trang). */
  const openLevel = (i: number) => {
    setPref({ hideEmpty: false }); // dạng mỏng gồm cả dạng chưa có câu nào
    if (slim) setDrawer(true); else if (ctxHid) setCtxHidden(false);
    setTimeout(() => box.current?.querySelector<HTMLElement>(`[data-dd="${i}"]`)?.click(), 0);
  };

  // ---- đi tới mục, đi tới câu ----
  const goNode = (n: TocNode | null, keepText = false) => {
    setWide(false);
    if (!keepText || query.seqs.length) setText('');
    setF(n ? pickPath(f, n.path) : pickGrade(f, null));
  };
  const prevNode = wideOn ? null : tocSibling(toc, at, -1, facets.node), nextNode = wideOn ? null : tocSibling(toc, at, 1, facets.node);
  const noIdNum = typeof f.noId === 'number' ? f.noId : null;
  const noIdGrade = noIdNum === null ? null : toc.grades.find((g) => g.num === noIdNum) ?? null;
  // nút "Chưa phân loại": đang ở lớp nào thì đếm lớp đó, lớp đó không có thì đếm cả kho
  const noIdHere = f.noId ?? (at && facets.noIdBy.get(at.grade.num) ? at.grade.num : 'all');
  const noIdCount = noIdHere === 'all' ? facets.noId : facets.noIdBy.get(noIdHere) ?? 0;
  /** Chuyển tới đúng một câu: mở mục chứa câu, tới đúng trang, nháy sáng. */
  const gotoQuestion = (uid: string) => {
    const q = qByUid.get(uid);
    if (!q) return;
    setDupOpen(null); setWide(false); setText(''); setIdF('all'); setTriF(null);
    const unplaced = noIdOf(q) !== null, tm = taxMaps(tax), g = tm.chapterGrade.get(q.chapterId) ?? tm.gradeByNum.get(q.grade) ?? null;
    setF(unplaced ? { ...emptyFilters(), noId: 'all' } : { ...emptyFilters(), gradeId: g, branchId: chapterBranchMap(tax).get(q.chapterId) ?? null, chapterId: q.chapterId || null, lessonId: q.lessonId || null, all: !g });
    setSeek({ uid });
    toast(`Đã chuyển tới câu ${seqLabel(q.seq)}${unplaced ? ' (chưa phân loại)' : ''}.`);
  };
  useEffect(() => {
    if (!seek) return;
    const i = list.findIndex((q) => q.uid === seek.uid);
    if (i >= 0) { setPage(Math.floor(i / perPage)); setActiveUid(seek.uid); setFlashUid(seek.uid); }
    else if (seek.miss) toast('Câu vừa lưu nằm ngoài mục đang xem.', { label: 'Mở câu đó', run: () => gotoQuestion(seek.uid) });
    setSeek(null);
  }, [seek, list]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!flashUid) return; const t = setTimeout(() => setFlashUid(null), 2200); return () => clearTimeout(t); }, [flashUid]);

  /** Câu mới ở vị trí đang xem: chỉ khi đã chọn Lớp và không đang tìm toàn kho; mức độ chỉ gợi ý khi chọn đúng một mức. */
  const newHere = () => {
    if (wideOn || !gradeObj || f.noId != null) { go({ screen: 'editor', fromBank: true }); return; }
    const branch = gradeObj.branches.find((b) => b.id === f.branchId);
    const ch = chapter ?? (branch ?? gradeObj.branches[0])?.chapters[0] ?? null;
    const ls = lesson ?? ch?.lessons[0] ?? null;
    const fm = (ls && f.formId ? ls.forms.find((x) => x.id === f.formId) : null) ?? ls?.forms[0] ?? null;
    const level = levelsActive(f) && f.levels.size === 1 ? LEVELS.find((l) => f.levels.has(l)) : undefined;
    const label = [gradeLabel(gradeObj), ch && chapter ? shortName(ch.name) : null, ls && lesson ? shortName(ls.name) : null].filter(Boolean).join(' › ');
    go({ screen: 'editor', fromBank: true, newAt: { grade: gradeObj.grade, chapterId: ch?.id ?? '', lessonId: ls?.id ?? '', formId: fm?.id ?? '', level, label } });
  };

  const nFilter = attrCount(f) + (idF !== 'all' ? 1 : 0);
  const filtered = nFilter > 0 || hasText || triF !== null;
  const clearFilters = () => { setF(clearAttrs(f)); setIdF('all'); setTriF(null); };
  const resetAll = () => { setF(emptyFilters()); setText(''); setWide(false); setIdF('all'); setTriF(null); };
  // đang ở màn này mà ô Tìm mọi thứ (Ctrl K) bảo mở một câu hay mở Cần xử lí thì làm theo luôn
  const navSeen = useRef(nav);
  useEffect(() => {
    if (navSeen.current === nav) return;
    navSeen.current = nav;
    if (nav.openUid) setOpenUid(nav.openUid);
    if (nav.triage) { resetAll(); setF0({ ...emptyFilters(), all: true }); setTriF(nav.triage); }
  }, [nav]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Nút Cần xử lí: lọc trên toàn kho (số trong menu là của toàn kho); chưa chọn mục nào thì xem cả kho. */
  const pickTri = (k: TriageKind | 'all' | null) => { setTriF(k); setPage(0); if (k && !scopeChosen(f)) setF0({ ...f0, all: true }); };

  // ---- chọn câu, thao tác hàng loạt ----
  // Đổi mục, đổi bộ lọc hay chữ tìm GIỮ NGUYÊN các câu đã chọn; thanh thao tác báo rõ số câu ở mục khác,
  // và mọi thao tác hàng loạt đều nêu tổng số câu sẽ bị tác động trước khi chạy.
  const sure = (o: AskOptions & { run(): void }) => { void ask(o).then((yes) => { if (yes) o.run(); }); };
  const doSelectAll = () => { setSel(addMany(sel, list.map((q) => q.uid))); };
  const selectAllResults = () => {
    const n = nf.format(list.length);
    if (list.length > SELECT_ALL_CONFIRM_OVER) sure({ title: `Chọn ${n} câu?`, text: `Chọn tất cả ${n} câu đang có trong danh sách, ở mọi trang. Các câu đã chọn trước đó vẫn giữ.`, ok: `Chọn ${n} câu`, run: doSelectAll });
    else doSelectAll();
  };
  /** Chạy một thao tác hàng loạt: ghi MỘT lần, báo trung thực "Đã lưu X/Y" hoặc "Chưa lưu được". Giữ nguyên lựa chọn. */
  const runBatch = async (fn: (q: Question) => Question | null, what: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBatchBusy(true);
    const r = await updateMany(sel, fn);
    busyRef.current = false;
    setBatchBusy(false);
    setBatch(null);
    if (!r.ok) toast(`Chưa lưu được ${what} — KHÔNG câu nào bị thay đổi. Hãy kiểm tra ổ đĩa rồi thử lại.`);
    else if (r.changed === 0) toast(`Không có gì thay đổi: các câu đã chọn đã đúng như vậy.`);
    else toast(`Đã lưu ${what}: ${nf.format(r.changed)}/${nf.format(r.total)} câu${r.changed < r.total ? ` (${nf.format(r.total - r.changed)} câu đã đúng sẵn)` : ''}.`);
  };
  /** Hoàn tác lần Gán ID gần nhất: câu đã bị sửa tiếp / xoá thì giữ nguyên (hỏi trước khi làm). */
  const runAutoUndo = async (u: AutoIdUndo) => {
    if (busyRef.current) return;
    busyRef.current = true;
    const r = await undoAutoId(u);
    busyRef.current = false;
    if (!r.ok) { toast('Chưa hoàn tác được — KHÔNG câu nào bị thay đổi. Hãy kiểm tra ổ đĩa rồi thử lại.'); return; }
    setAutoUndo(getAutoIdUndo());
    toast(`Đã hoàn tác (vị trí, mức độ, ID trong LaTeX) cho ${nf.format(r.restored)} câu${r.conflicts ? `; ${nf.format(r.conflicts)} câu đã bị sửa tiếp hoặc xoá nên giữ nguyên` : ''}.`);
  };
  const askAutoUndo = () => {
    const u = autoUndo;
    if (!u) return;
    const n = undoConflicts(u, new Map(questions.map((q) => [q.uid, q]))).length;
    if (n === 0) { void runAutoUndo(u); return; }
    sure({ title: `Hoàn tác cập nhật ID cho ${nf.format(u.items.length - n)} câu?`, text: `${nf.format(n)} câu đã bị sửa tiếp (vị trí, mức độ hoặc nội dung) hoặc đã xoá sau lần gán — các câu đó GIỮ NGUYÊN, không bị ghi đè.`, ok: 'Hoàn tác', run: () => { void runAutoUndo(u); } });
  };
  /** câu đang chọn đã có vị trí thật (câu Chưa có ID không bao giờ được thêm ID theo vị trí giữ chỗ) */
  const placedSel = useMemo(() => selectedQs.filter((q) => noIdOf(q) === null), [selectedQs, noIdOf]);
  const noIdSel = selectedQs.length - placedSel.length;
  const noIdNote = noIdSel ? ` ${nf.format(noIdSel)} câu Chưa có ID: KHÔNG đụng (chọn Dạng cho từng câu hoặc dùng Gán ID nhờ Claude).` : '';
  const askIdSync = () => {
    const n = syncCounts(placedSel);
    const other = n.lech + n['id-loi'] + n['vi-tri-loi'];
    if (n['chua-co-id'] === 0) { toast(`Không có câu nào cần thêm ID: ${nf.format(n.khop)} câu đã khớp${other ? `, ${nf.format(other)} câu có ID lệch/lỗi — mở từng câu để chọn bên đúng` : ''}.${noIdNote}`); return; }
    sure({
      title: `Thêm ID vào LaTeX cho ${nf.format(n['chua-co-id'])} câu?`,
      text: `HEdu ghi %[ID] theo vị trí + mức độ đang lưu ngay sau \\begin{ex} của ${nf.format(n['chua-co-id'])} câu chưa có ID; nội dung câu, kiểm duyệt, nhãn không đổi. ${nf.format(n.khop)} câu đã khớp: giữ nguyên.${other ? ` ${nf.format(n.lech)} câu có ID khác vị trí, ${nf.format(n['id-loi'])} câu có ID lỗi, ${nf.format(n['vi-tri-loi'])} câu có vị trí chưa ra được ID: KHÔNG đụng — mở từng câu để xử lý.` : ''}${noIdNote} Có thể Hoàn tác ngay sau đó.`,
      ok: `Thêm ID cho ${nf.format(n['chua-co-id'])} câu`,
      run: () => { void runIdSync(); },
    });
  };
  const askFollowId = () => sure({
    title: `Đưa ${nf.format(lechUids.length)} câu về vị trí theo ID trong LaTeX?`,
    text: `Các câu này có ID hợp lệ trong mã LaTeX (vd %[0D3H1-2]) nhưng đang nằm ở vị trí khác — thường do lúc nhập HEdu chưa đọc được ID nên xếp vào vị trí mặc định. HEdu chuyển vị trí và mức độ về đúng như ID; nội dung LaTeX không đổi. Có thể Hoàn tác ngay sau đó.`,
    ok: `Đưa ${nf.format(lechUids.length)} câu về đúng vị trí`,
    run: () => { void runFollowId(); },
  });
  const runFollowId = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBatchBusy(true);
    const r = await applyFollowId(lechUids);
    busyRef.current = false;
    setBatchBusy(false);
    if (!r.ok) { toast('Chưa lưu được — KHÔNG câu nào bị thay đổi. Hãy kiểm tra ổ đĩa rồi thử lại.'); return; }
    setAutoUndo(getAutoIdUndo());
    toast(r.changed ? `Đã đưa ${nf.format(r.changed)} câu về vị trí theo ID. Có thể Hoàn tác.` : 'Không có gì thay đổi.');
  };
  const runIdSync = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBatchBusy(true);
    const r = await applyIdSync(placedSel.map((q) => q.uid));
    busyRef.current = false;
    setBatchBusy(false);
    if (!r.ok) { toast('Chưa lưu được — KHÔNG câu nào bị thay đổi. Hãy kiểm tra ổ đĩa rồi thử lại.'); return; }
    setAutoUndo(getAutoIdUndo());
    toast(r.changed ? `Đã thêm ID vào LaTeX cho ${nf.format(r.changed)} câu.` : 'Không có gì thay đổi.');
  };
  const openTrashBatch = async () => { if (!decisionsLoaded()) await loadDecisions(); setBatch('trash'); };
  /** Xoá hàng loạt vào Thùng rác: tất cả hoặc không câu nào; chỉ nói "Đã chuyển N câu" khi cả thùng rác và ngân hàng đã ghi xong. */
  const runTrashBatch = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBatchBusy(true);
    const moved = selectedQs;
    const rp = await ensureRestorePoint('xoa-hang-loat', moved.length >= BIG_OP); // SQLite: điểm khôi phục trước khi xoá hàng loạt
    if (!rp.ok) { busyRef.current = false; setBatchBusy(false); setBatch(null); toast(rp.message); return; }
    const r = await moveManyToTrash(moved);
    busyRef.current = false;
    setBatchBusy(false);
    setBatch(null);
    if (r.ok) { setUndo({ qs: moved, n: r.moved }); return; }
    toast(r.strayInTrash ? `${r.message} Lưu ý: ${nf.format(r.strayInTrash)} câu đang có bản trong Thùng rác (không mất gì); mở màn Thùng rác nếu cần dọn.` : r.message);
  };
  const runUndo = async () => {
    if (!undo || busyRef.current) return;
    busyRef.current = true;
    const u = undo;
    const r = await undoMoveToTrash(u.qs);
    busyRef.current = false;
    setUndo(null);
    if (!r.ok) { toast(r.message); return; }
    toast(r.strayInTrash ? `Đã khôi phục ${nf.format(r.restored)} câu về Ngân hàng. Lưu ý: còn bản trong Thùng rác (không mất gì), có thể dọn ở màn Thùng rác.` : `Đã khôi phục ${nf.format(r.restored)} câu về Ngân hàng.`);
  };
  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), 30000); return () => clearTimeout(t); }, [undo]);
  const [exportPick, setExportPick] = useState(false);
  const runFileOnly = () => {
    setExportPick(false);
    showFile({ title: `${selectedQs.length} câu đã chọn`, name: 'cau-hoi-da-chon.tex', text: verbatimTex(selectedQs), mime: 'application/x-tex' });
  };
  const runExport = () => setExportPick(true);
  const exportSelected = () => {
    const n = selectedQs.length, v = exportVerdict(n);
    if (v === 'refuse') { toast(`Mỗi lần xuất .tex tối đa ${nf.format(EXPORT_MAX)} câu (đang chọn ${nf.format(n)}). Hãy bỏ bớt hoặc xuất theo từng chương.`); return; }
    if (v === 'warn') { sure({ title: `Xuất ${nf.format(n)} câu ra .tex?`, text: `File khoảng ${exportSizeMB(selectedQs).toFixed(1)} MB và hộp xem có thể chậm. Nên xuất theo từng chương nếu không cần tất cả một lần.`, ok: 'Vẫn xuất', run: runExport }); return; }
    runExport();
  };

  // ---- câu đang xem ----
  const prevOn = mode === 'table' && wideEnough && shown.length > 0;
  const prevQ = mode === 'table' && shown.length ? shown.find((q) => q.uid === activeUid) ?? shown[0] : null;
  const prevIdx = useMemo(() => (prevQ ? list.findIndex((q) => q.uid === prevQ.uid) : -1), [list, prevQ]);
  /** ↑/↓: sang câu trước, câu sau theo cả danh sách đang lọc, sang trang khi cần */
  const stepPrev = (d: number) => {
    const i = prevIdx + d;
    if (prevIdx < 0 || i < 0 || i >= list.length) return;
    setActiveUid(list[i].uid);
    setPage(Math.floor(i / perPage));
  };
  const viewIdx = viewUid ? list.findIndex((q) => q.uid === viewUid) : -1;
  const viewQ = viewIdx >= 0 ? list[viewIdx] : null;
  /** mở cửa sổ xem một câu; dòng đó vẫn được tô sáng sau khi đóng */
  const openView = (uid: string, edit = false) => { setViewUid(uid); setActiveUid(uid); if (edit) setViewEdit(true); };
  const stepView = (d: number) => {
    const i = viewIdx + d;
    if (i < 0 || i >= list.length) return;
    openView(list[i].uid);
    setPage(Math.floor(i / perPage));
  };

  /** Đổi trạng thái duyệt; nếu câu rời khỏi bộ lọc đang bật thì báo nhẹ. */
  const changeReview = async (q: Question, s: ReviewStatus | undefined): Promise<boolean> => {
    const ok = await setReview(q.uid, s);
    if (ok && f.review !== 'all' && (s ?? 'unreviewed') !== f.review) toast(`Câu ${seqLabel(q.seq)} chuyển sang “${REVIEW_LABEL[s ?? 'unreviewed']}” nên không còn trong bộ lọc này.`);
    return ok;
  };
  /** Duyệt xong thì sang luôn câu kế để duyệt liền mạch, có Hoàn tác. Bấm vào câu đã duyệt là bỏ duyệt. */
  const approve = async (q: Question) => {
    if (q.review === 'approved') { await changeReview(q, undefined); return; }
    const was = q.review, i = list.findIndex((x) => x.uid === q.uid), leaves = f.review !== 'all' && f.review !== 'approved';
    const next = list[i + 1] ?? (leaves ? list[i - 1] : undefined);
    setActiveUid(next?.uid ?? q.uid);
    if (next) setPage(Math.floor((list[i + 1] ? i + (leaves ? 0 : 1) : i - 1) / perPage));
    if (!await setReview(q.uid, 'approved')) { setActiveUid(q.uid); return; } // app tự báo không ghi được đĩa
    toast(`Đã duyệt câu ${seqLabel(q.seq)}.`, { label: 'Hoàn tác', run: () => { void setReview(q.uid, was).then(() => setSeek({ uid: q.uid })); } });
  };
  /** Chuyển một câu vào Thùng rác (có hỏi) và bỏ khỏi các câu đang chọn. */
  const removeQuestion = async (q: Question) => {
    const no = seqLabel(q.seq), block = await trashBlockReason([q]);
    if (block) { toast(block); return; }
    if (!await ask({ title: `Chuyển câu ${no} vào Thùng rác?`, text: 'Lấy lại được từ màn Thùng rác.', ok: 'Chuyển vào Thùng rác', danger: true })) return;
    const mv = await moveManyToTrash([q]);
    if (!mv.ok) { toast(mv.why === 'trash-write' ? 'Không lưu được thùng rác nên CHƯA xoá câu. Hãy thử lại hoặc tạo file sao lưu trước.' : mv.message); return; }
    setSel((s) => removeMany(s, [q.uid]));
    toast(`Đã chuyển câu ${no} vào Thùng rác.`, { label: 'Mở Thùng rác', run: () => go({ screen: 'trash' }) });
  };
  const duplicate = (uid: string) => { const c = duplicateQuestion(uid); if (c) { setSeek({ uid: c.uid }); toast(`Đã nhân bản thành câu ${seqLabel(c.seq)}, nhớ sửa số liệu.`); } };
  const slides = (qs: Question[]) => openSlides('Ngân hàng', qs.map((q) => ({ latex: q.latex, uid: q.uid })));
  const canExam = featureOn('exam');

  const nodeOf = useMemo(() => (q: Question): TocNode | null => (noIdOf(q) !== null ? null : toc.by.get(`f:${q.formId}`) ?? toc.by.get(`l:${q.lessonId}`) ?? toc.by.get(`c:${q.chapterId}`) ?? null), [toc, noIdOf]);
  const codeOf = (q: Question): string | null => (noIdOf(q) !== null ? null : questionCode(q, q.level));
  const verifyOf = (q: Question): string | null => { const e = effOf(q); return e.unclassified ? null : VERIFY[e.form] ?? null; };
  /** Nhãn trạng thái: Cần sửa > Chưa có ID > Trùng > Thiếu lời giải > Đã duyệt > Chưa kiểm tra. Đang ở mục Chưa phân loại thì khỏi nhắc "Chưa có ID" ở từng câu. */
  const badgeOf = (q: Question): CardBadge => {
    if (q.review === 'needs_fix') return { tone: 'bad', label: REVIEW_LABEL.needs_fix };
    const ks = (tri.kinds.get(q.uid) ?? []).filter((k) => k !== 'noid' || f.noId == null);
    if (ks.length) return { tone: 'warn', label: TRIAGE_LABEL[ks.includes('noid') ? 'noid' : ks[0]] };
    return q.review === 'approved' ? { tone: 'ok', label: REVIEW_LABEL.approved } : { tone: 'draft', label: REVIEW_LABEL.unreviewed };
  };
  const byUid = (fn: (q: Question) => void) => (uid: string) => { const q = qByUid.get(uid); if (q) fn(q); };
  const actions: CardActions = {
    toggle: (uid) => setSel(toggleOne(sel, uid)), pick: (uid) => (prevOn ? setActiveUid(uid) : openView(uid)), big: (uid) => openView(uid), edit: (uid) => openView(uid, true),
    approve: byUid((q) => { void changeReview(q, q.review === 'approved' ? undefined : 'approved'); }), duplicate, slides: byUid((q) => slides([q])), remove: byUid((q) => { void removeQuestion(q); }),
  };

  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest?.('input:not([type="checkbox"]), textarea, select, [contenteditable="true"], [role="dialog"], .ch-dd') || document.querySelector('[aria-modal="true"]')) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const run = k === '/' ? () => { searchRef.current?.focus(); searchRef.current?.select(); }
        : k === '?' ? () => setKeysOpen(true)
        : k === '[' && prevNode ? () => goNode(prevNode, true)
        : k === ']' && nextNode ? () => goNode(nextNode, true)
        : k === 'PageDown' && cur < pages - 1 ? () => setPage(cur + 1)
        : k === 'PageUp' && cur > 0 ? () => setPage(cur - 1)
        : !prevQ ? null
        : k === 'ArrowDown' ? () => stepPrev(1)
        : k === 'ArrowUp' ? () => stepPrev(-1)
        : k === 'Enter' && !t.closest?.('button, a, summary, [role="button"]') ? () => openView(prevQ.uid)
        : k === 'e' ? () => openView(prevQ.uid, true)
        : k === 'd' && !e.repeat ? () => { if (prevQ.review === 'approved') stepPrev(1); else void approve(prevQ); }
        : null;
      if (run) { e.preventDefault(); run(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // ---- các mảnh giao diện ----
  const head = wideOn ? { no: '', name: 'Kết quả tìm trong toàn kho' }
    : f.noId != null ? { no: '', name: `Chưa phân loại${f.noId === 'all' ? '' : f.noId === NOID_UNKNOWN ? ', chưa rõ lớp' : `, Lớp ${f.noId}`}` }
    : at ? { no: tocNo(at), name: at.name } : { no: '', name: f.all ? 'Toàn bộ ngân hàng' : 'Câu hỏi' };
  const thinHere = at && at.kind !== 'form' && !wideOn && !filtered ? thin.get(at.key) ?? 0 : 0;
  const hits = useMemo(() => findToc(toc, applied, at?.grade.key ?? null), [toc, applied, at]);
  const hitMax = moreHits ? 30 : 3;
  const viewKey = `${selectedKey(f)}|${f.noId}|${applied}|${wideOn}|${sort}|${cur}|${perPage}|${nFilter}|${triF}|${mode}`;
  const other = counts.outScope, away = counts.outPage - counts.outScope;

  const selbar = sel.size > 0 && (
    <div className="ch-sel" role="region" aria-label="Thao tác với các câu đã chọn">
      <b>Đã chọn {nf.format(counts.total)} câu{(away > 0 || other > 0) && <small title="Đổi mục, đổi trang hay bộ lọc vẫn giữ các câu đã chọn">{[away > 0 && `${nf.format(away)} ở trang khác`, other > 0 && `${nf.format(other)} ở mục khác`].filter(Boolean).join(', ')}</small>}</b>
      {canExam && <button type="button" className="ch-btn pri" onClick={() => go({ screen: 'exam', examPick: selectedQs.map((q) => q.uid) })}>Thêm vào đề</button>}
      <button type="button" className="ch-btn" onClick={() => slides(selectedQs)} title="Chiếu các câu đã chọn lên màn hình lớp, hoặc lưu thành bộ trình chiếu">Trình chiếu…</button>
      <button type="button" className="ch-btn" onClick={exportSelected} title="Xuất các câu đã chọn ra tệp .tex, theo kiểu sắp xếp đang chọn">Xuất .tex</button>
      <Menu label={<>Thao tác khác<Down /></>}>
        <Item onClick={() => setCidOpen(true)} title="Xuất lô gồm đúng các câu đang chọn cho Claude (gán hoặc kiểm tra lại Dạng, mức độ)">Gán ID nhờ Claude…</Item>
        <Item title={`Gợi ý vị trí theo các câu đã có trong ngân hàng, xem trước rồi mới áp dụng; tối đa ${AUTO_ID_MAX} câu mỗi lượt`} onClick={() => { if (sel.size > AUTO_ID_MAX) toast(`Gán ID tự động: mỗi lượt tối đa ${nf.format(AUTO_ID_MAX)} câu (đang chọn ${nf.format(sel.size)}). Hãy bỏ bớt rồi làm từng lượt.`); else if (!placedSel.length) toast('Các câu đang chọn đều Chưa có ID: Gán ID tự động không áp dụng — dùng Gán ID nhờ Claude hoặc chọn Dạng trong Sửa câu.'); else setBatch('autoid'); }}>Gán ID tự động…</Item>
        <Item onClick={() => setCrvOpen(true)} title="Xuất lô gồm đúng các câu đang chọn cho Claude duyệt nội dung">Duyệt nhờ Claude…</Item>
        <hr />
        <Item onClick={() => setDupOpen('sel')} title="Quét trùng trong các câu đã chọn">Kiểm tra trùng</Item>
        <Item onClick={() => setBatch('tag')}>Gắn nhãn…</Item>
        <Item onClick={() => sure({ title: `Đánh dấu “Cần sửa” cho ${nf.format(sel.size)} câu?`, text: 'Chỉ đổi trạng thái duyệt, nội dung câu giữ nguyên. (HEdu không duyệt hàng loạt: việc duyệt do thầy cô xác nhận từng câu.)', ok: 'Đánh dấu Cần sửa', run: () => { void runBatch(withReview('needs_fix'), 'đánh dấu Cần sửa'); } })}>Đánh dấu “Cần sửa”</Item>
        <Item onClick={() => sure({ title: `Đưa ${nf.format(sel.size)} câu về “Chưa kiểm tra”?`, text: 'Các câu đang “Đã duyệt” hoặc “Cần sửa” sẽ trở về “Chưa kiểm tra”. Nội dung câu giữ nguyên.', ok: 'Về Chưa kiểm tra', run: () => { void runBatch(withReview(undefined), 'đưa về Chưa kiểm tra'); } })}>Về “Chưa kiểm tra”</Item>
        <Item onClick={askIdSync}>Đồng bộ ID vào LaTeX…</Item>
        <hr />
        <Item danger onClick={() => { void openTrashBatch(); }}>Chuyển vào Thùng rác…</Item>
      </Menu>
      <Menu label={<>Bỏ chọn<Down /></>}>
        <Item disabled={!counts.inPage} n={nf.format(counts.inPage)} onClick={() => setSel(removeMany(sel, shownUids))}>Câu ở trang này</Item>
        {other > 0 && <Item n={nf.format(other)} onClick={() => { const here = new Set(list.map((q) => q.uid)); setSel(new Set([...sel].filter((u) => here.has(u)))); }}>Câu ở mục khác</Item>}
        <Item n={nf.format(counts.total)} onClick={() => setSel(new Set())}>Tất cả</Item>
      </Menu>
    </div>
  );

  const sidebar = (
    <BankSidebar f={f} facets={facets} onF={setF} idF={idF} onIdF={(v) => { setPage(0); setIdF(v); }} nFilter={nFilter} onClear={clearFilters} canFilter={!unscoped || wideOn}
      picker={{ toc, at, noId: f.noId == null ? undefined : noIdGrade, all: !!f.all && f.noId == null && !at, counts: facets.node, wait: facets.nodeWait, total: facets.gradeAll, waitTotal: facets.waitAll, stats, thin: filtered ? null : thin, hideEmpty: pref.hideEmpty, onHideEmpty: (v) => setPref({ hideEmpty: v }), onPick: (n) => goNode(n, true) }}
      noId={{ n: noIdCount, on: f.noId != null && !wideOn, onPick: () => { setWide(false); setF(pickNoId(f, noIdHere)); } }}
      pins={pref.pins.flatMap((k) => toc.by.get(k) ?? [])} drawer={docked ? undefined : { n: list.length, onClose: closeDrawer }} />
  );

  const top = <>
    {hits.length > 0 && (
      <div className="ch-hits">
        <h2>Mục có tên khớp</h2>
        {hits.slice(0, hitMax).map((n) => <button key={n.key} type="button" className="ch-pr" onClick={() => goNode(n)} title={`Mở ${tocTitle(n)}`}><b>{n.no || '•'}</b><span><Mark text={n.name} find={applied} />{n.grade !== at?.grade && <small>{n.grade.name}</small>}</span><em>{nf.format(statN(stats.get(n.key)))}</em></button>)}
        {hits.length > hitMax && !moreHits && <button type="button" className="ch-lk" onClick={() => setMoreHits(true)}>Xem thêm {Math.min(hits.length, 30) - 3} mục</button>}
      </div>
    )}
    {f.noId != null && !wideOn && list.length > 0 && (
      <p className="ch-hint">Các câu này chưa có ID nên chưa nằm trong bài nào. Mở từng câu để chọn dạng, hoặc <button type="button" className="ch-lk" onClick={() => setCidOpen(true)}>gán ID nhờ Claude…</button>
        {noIdNum !== null && facets.noId > list.length && <> <button type="button" className="ch-lk" onClick={() => setF(pickNoId(f, 'all'))}>Xem của mọi lớp ({nf.format(facets.noId)})</button></>}</p>
    )}
  </>;

  return (
    <div ref={box} className={`ch${w < 900 ? ' is-nar' : ''}${wideOn ? ' is-wide' : ''}`}>
      <BankHead {...head} shown={list.length} scope={unscoped ? null : { total: facets.inScope, approved: facets.okInScope }} bank={questions.length} wide={wideOn} filtered={filtered}
        where={at && at !== at.grade && !wideOn ? at.grade.name : ''}
        pin={at && !wideOn ? { on: pref.pins.includes(at.key), onToggle: () => { const on = pref.pins.includes(at.key); setPref({ pins: on ? pref.pins.filter((k) => k !== at.key) : [...pref.pins, at.key] }); toast(on ? 'Đã bỏ ghim.' : 'Đã ghim vào cột bên trái.'); } } : null}
        onClearFilter={() => { clearFilters(); setText(''); setWide(false); }} thin={thinHere ? { n: thinHere, onOpen: () => openLevel(depthOf(at!) + 1) } : null}
        prev={prevNode} next={nextNode} onGo={(n) => goNode(n, true)} tri={tri} triF={triF} onTri={pickTri} onApproveAll={() => setApOpen(true)} onImport={() => go({ screen: 'import' })} onNew={newHere} selbar={selbar || null}
        tools={<>
          <Item onClick={() => setDupOpen('all')}>Kiểm tra trùng</Item>
          <VerifyItem list={list} effOf={effOf} onClick={() => setVqOpen(true)} />
          <hr />
          <Item onClick={() => setCidOpen(true)} title="Xuất lô câu cần gán ID cho Claude, nhập đề xuất về hàng đợi Xác minh">Gán ID nhờ Claude…</Item>
          <Item onClick={() => setCrvOpen(true)} title="Xuất lô câu Chưa kiểm tra cho Claude kiểm đề, đáp án, lời giải">Duyệt nhờ Claude…</Item>
          <hr />
          <Item onClick={resetAll} disabled={unscoped && !filtered && !text} title="Bỏ mục đang xem, bộ lọc và chữ tìm. Các câu đã chọn vẫn giữ">Đặt lại toàn bộ</Item>
          <Item onClick={() => setKeysOpen(true)} n="?">Phím tắt</Item>
        </>} />
      {lechUids.length > 0 && <p className="ch-warn" role="status"><b>{nf.format(lechUids.length)} câu có ID trong LaTeX khác vị trí đang lưu.</b> <span>Thường do lúc nhập HEdu chưa đọc được ID nên câu vào vị trí mặc định.</span> <button type="button" className="ch-lk" disabled={batchBusy} onClick={askFollowId}>Đưa về đúng vị trí theo ID…</button></p>}

      <div className={`ch-panes${prevOn ? ' has-det' : ''}`}>
        {docked && sidebar}
        {drawer && !docked && <><div className="ch-scrim" onClick={closeDrawer} />{sidebar}</>}
        <section className="ch-pane ch-list" aria-label="Danh sách câu hỏi">
          <div className="ch-l1">
            <button ref={tocBtn} type="button" className="ch-btn ic" aria-expanded={docked || drawer} onClick={() => (slim ? setDrawer(true) : setCtxHidden(!ctxHid))} title={slim ? 'Mở cột chọn mục và lọc câu' : `${ctxHid ? 'Hiện' : 'Ẩn'} cột chọn mục (Ctrl B)`} aria-label={docked ? 'Ẩn cột chọn mục' : 'Chọn mục'}><IcColumn size={17} />{!docked && <><span>Chọn mục</span>{nFilter > 0 && <i>{nFilter}</i>}</>}</button>
            <label className="ch-find">
              <IcSearch size={16} /><span className="sr-only">Tìm câu hoặc mục</span>
              <input ref={searchRef} type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Tìm câu, bài, dạng, ID, #số" title="Phím /"
                onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); box.current?.querySelector<HTMLElement>('.ch-hits .ch-pr, .ch-card[tabindex="0"]')?.focus(); } }} />
              {text.trim() && (forceWide ? <span className="ch-tb">toàn kho</span> : <Drop label="Tìm ở đâu" name={`Tìm ở đâu: ${wide ? 'toàn kho' : 'mục này'}`} className="ch-tb" align="right" value={wide ? 'all' : 'here'} rows={[{ id: 'here', label: 'Trong mục này' }, { id: 'all', label: 'Trong toàn kho' }]} onPick={(v) => { setWide(v === 'all'); setPage(0); }}>{wide ? 'toàn kho' : 'mục này'}<Down /></Drop>)}
            </label>
            <span className="ch-seg is-ic" role="group" aria-label="Kiểu xem">
              <button type="button" aria-pressed={mode === 'table'} onClick={() => pickMode('table')} title="Danh sách" aria-label="Danh sách"><IcRows size={15} /></button>
              <button type="button" aria-pressed={mode === 'cards'} onClick={() => pickMode('cards')} title="Lưới, đọc cả câu" aria-label="Lưới, đọc cả câu"><IcGrid size={15} /></button>
            </span>
          </div>
          {shown.length > 0 && (
            <div className="ch-qt">
              <label className="ch-cb" title="Chọn hoặc bỏ chọn các câu ở trang này"><input type="checkbox" checked={pState === 'all'} ref={(el) => { if (el) el.indeterminate = pState === 'some'; }} onChange={() => setSel(pState === 'all' ? removeMany(sel, shownUids) : addMany(sel, shownUids))} />Chọn trang</label>
              {list.length > shown.length && counts.total - other < list.length && <button type="button" className="ch-lk" onClick={selectAllResults} title="Chọn mọi câu trong danh sách, ở tất cả các trang">Chọn cả {nf.format(list.length)} câu</button>}
              {mode === 'cards' && <label className="ch-cb"><input type="checkbox" checked={showSol} onChange={(e) => setShowSol(e.target.checked)} />Lời giải</label>}
              <span className="ch-sp" />
              <Drop label="Sắp xếp" name={`Sắp xếp: ${SORT_LABEL[sort]}`} title="Sắp xếp" className="ch-tb" align="right" value={sort} rows={SORT_MODES.map((m) => ({ id: m, label: SORT_LABEL[m] }))} onPick={(v) => setSort(v as SortMode)}>{SORT_LABEL[sort]}<Down /></Drop>
            </div>
          )}
          <BankCards rows={shown} list={list} grid={mode === 'cards'} sol={showSol} nodeOf={sort === 'toc' && f.noId == null ? nodeOf : undefined} withGrade={wideOn || !at} sel={sel} activeUid={prevQ?.uid ?? null} flashUid={flashUid} viewKey={viewKey}
            codeOf={codeOf} badgeOf={badgeOf} extraOf={(q) => [verifyOf(q), ...q.tags].filter(Boolean).join('\n')} actions={actions} onGroup={(uids, on) => setSel(on ? addMany(sel, uids) : removeMany(sel, uids))} top={top}>
            {at && !wideOn && list.length > 0 && cur === pages - 1 && (
              <div className="ch-end"><span>Hết {(tocNo(at) || at.name).toLowerCase()}</span>{nextNode && <button type="button" className="ch-btn" onClick={() => goNode(nextNode, true)}><span>Sang {tocNo(nextNode) ? `${tocNo(nextNode).toLowerCase()}: ` : ''}{nextNode.name}</span><IcChev size={14} /></button>}</div>
            )}
            {!list.length && <BankEmpty toc={toc} at={at} f={f} facets={facets} stats={stats} thin={thin} totalQuestions={questions.length} text={applied} wide={wideOn} extra={triF !== null || idF !== 'all'} onF={setF} onGo={(n) => goNode(n, true)}
              onClearText={() => { setText(''); setWide(false); searchRef.current?.focus(); }} onWide={() => setWide(true)} onClearAttrs={clearFilters} onNew={newHere} onImport={() => go({ screen: 'import' })} />}
          </BankCards>
          {shown.length > 0 && (
            <div className="ch-lf">
              <span>{nf.format(cur * perPage + 1)}–{nf.format(cur * perPage + shown.length)} trong {nf.format(list.length)}</span>
              <Drop label="Số câu mỗi trang" name={`${perPage} câu mỗi trang`} title="Số câu mỗi trang" className="ch-tb" value={String(perPage)} rows={PER_PAGE_CHOICES.map((n) => ({ id: String(n), label: `${n} câu` }))} onPick={(v) => setPerPage(Number(v) as PerPage)}>{perPage} câu/trang<Down /></Drop>
              <span className="ch-sp" />
              {pages > 1 && <>
                <button type="button" className="ch-ib lf" disabled={cur === 0} onClick={() => setPage(cur - 1)} title="Trang trước (PageUp)" aria-label="Trang trước"><IcChev size={14} /></button>
                <label className="ch-pj"><input key={cur} type="number" min={1} max={pages} defaultValue={cur + 1} aria-label={`Trang, từ 1 tới ${pages}`}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                  onBlur={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n <= pages && n !== cur + 1) setPage(n - 1); else e.target.value = String(cur + 1); }} />/ {nf.format(pages)}</label>
                <button type="button" className="ch-ib" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} title="Trang sau (PageDown)" aria-label="Trang sau"><IcChev size={14} /></button>
              </>}
            </div>
          )}
        </section>
        {prevOn && prevQ && <>
          <Splitter />
          <BankDetail q={prevQ} code={codeOf(prevQ)} node={nodeOf(prevQ)} gradeName={(() => { const n = noIdOf(prevQ); return n ? `Lớp ${n}` : 'Chưa rõ lớp'; })()} verify={verifyOf(prevQ)} badge={badgeOf(prevQ)} issues={(tri.kinds.get(prevQ.uid) ?? []).map((k) => TRIAGE_LABEL[k])} notes={(tri.kinds.get(prevQ.uid) ?? []).some((k) => k === 'err' || k === 'warn') ? contentNotes(prevQ) : []}
            index={prevIdx} total={list.length} onStep={stepPrev} onGo={(n) => goNode(n)} onBig={() => openView(prevQ.uid)} onEdit={() => openView(prevQ.uid, true)} onDuplicate={() => duplicate(prevQ.uid)} onDelete={() => { void removeQuestion(prevQ); }}
            onApprove={() => { void approve(prevQ); }} onAddToExam={canExam ? () => go({ screen: 'exam', examPick: [prevQ.uid] }) : undefined} onSlides={() => slides([prevQ])} toast={toast} />
        </>}
      </div>

      {apOpen && <ApproveAllDialog questions={questions} effOf={effOf} taxRev={taxRevision(tax)} toast={toast} onClose={() => setApOpen(false)} />}
      {keysOpen && <Keys onClose={() => setKeysOpen(false)} />}
      {vqOpen && <VerifyQueue pool={list} onClose={() => setVqOpen(false)} />}
      {/* có câu đang tick ⇒ lô chỉ lấy các câu đó; không tick ⇒ lấy danh sách đang lọc */}
      {crvOpen && <ClaudeReviewDialog pool={sel.size ? selectedQs : list} fromSelection={sel.size > 0} toast={toast} onOpen={(uid) => { setCrvOpen(false); setOpenUid(uid); }} onClose={() => setCrvOpen(false)}
        whereOf={(q) => { const p = place(q.formId) ?? place(q.lessonId) ?? place(q.chapterId); return p ? [p.chapter?.name, p.lesson?.name, p.form?.name].filter(Boolean).join(' › ') : ''; }} />}
      {cidOpen && <ClaudeIdDialog pool={sel.size ? selectedQs : list} fromSelection={sel.size > 0} all={questions} tax={tax} effOf={effOf} toast={toast} onClose={() => setCidOpen(false)} onOpenQueue={() => setVqOpen(true)} />}
      {dupOpen && <DupCheck questions={questions} selected={sel} initialSelection={dupOpen === 'sel'} onClose={() => setDupOpen(null)} onOpen={setOpenUid} onGoto={gotoQuestion} onTrash={moveToTrash} />}
      {undo && (
        <div className="undo-bar" role="status">
          <span>Đã chuyển <b>{nf.format(undo.n)}</b> câu vào Thùng rác.</span>
          <button type="button" className="btn btn-sm btn-accent" onClick={() => { void runUndo(); }}>Hoàn tác</button>
          <button type="button" className="btn btn-sm" onClick={() => go({ screen: 'trash' })}>Mở Thùng rác</button>
          <button type="button" className="ico" aria-label="Đóng" onClick={() => setUndo(null)}>×</button>
        </div>
      )}
      {batch === 'autoid' && <AutoIdDialog qs={placedSel} onClose={() => setBatch(null)} onDone={(m) => { setBatch(null); setAutoUndo(getAutoIdUndo()); toast(m); }} />}
      {autoUndo && !undo && (
        <div className="undo-bar" role="status">
          <span>Đã cập nhật ID (vị trí/LaTeX) cho <b>{nf.format(autoUndo.items.length)}</b> câu. <small>Hoàn tác được trong phiên này.</small></span>
          <button type="button" className="btn btn-sm btn-accent" onClick={askAutoUndo}>Hoàn tác</button>
          <button type="button" className="ico" aria-label="Đóng (không hoàn tác nữa)" onClick={() => { clearAutoIdUndo(); setAutoUndo(null); }}>×</button>
        </div>
      )}
      {batch === 'tag' && <BatchTagDialog qs={selectedQs} busy={batchBusy} onRun={(fn) => { void runBatch(fn, 'nhãn'); }} onCancel={() => setBatch(null)} />}
      {batch === 'trash' && <BatchTrashDialog qs={selectedQs} busy={batchBusy} onRun={() => { void runTrashBatch(); }} onCancel={() => setBatch(null)} />}
      {exportPick && <ExportChoiceDialog qs={selectedQs} onFileOnly={runFileOnly} onClose={() => setExportPick(false)} onToast={toast} />}
      {viewQ && (
        <QuestionModal q={viewQ} index={viewIdx} total={list.length} eff={effOf(viewQ)} selected={sel.has(viewQ.uid)} onToggleSel={() => setSel(toggleOne(sel, viewQ.uid))}
          onAddToExam={canExam ? () => go({ screen: 'exam', examPick: [viewQ.uid] }) : undefined} onSlides={() => slides([viewQ])}
          onPrev={() => stepView(-1)} onNext={() => stepView(1)} editing={viewEdit} onEditing={setViewEdit} onReview={(s) => changeReview(viewQ, s)} onClose={() => { setViewUid(null); setViewEdit(false); }} />
      )}
      {opened && (() => {
        const i = list.findIndex((x) => x.uid === opened.uid);
        const steps = i < 0 ? undefined : { pos: `${i + 1} / ${list.length}`, prev: i > 0 ? () => setOpenUid(list[i - 1].uid) : undefined, next: i + 1 < list.length ? () => setOpenUid(list[i + 1].uid) : undefined };
        return <QuestionDrawer q={opened} onClose={() => setOpenUid(null)} onDirty={() => undefined} nav={steps} />;
      })()}
    </div>
  );
}

/** Dòng "Xác minh" trong menu Công cụ: số câu chỉ đếm khi menu mở (kho lớn đếm mất công). */
function VerifyItem({ list, effOf, onClick }: { list: Question[]; effOf: ReturnType<typeof useEffectiveOf>; onClick(): void }) {
  const n = useMemo(() => scopeCounts(list, effOf)['tat-ca'], [list, effOf]);
  return <Item onClick={onClick} disabled={!n} n={nf.format(n)} title="Xem từng câu, xác nhận dạng và mức độ bằng phím tắt">Xác minh dạng, mức độ</Item>;
}

/** Tô phần chữ khớp, so không dấu. */
function Mark({ text, find }: { text: string; find: string }) {
  const q = fold(find.trim()), i = q ? fold(text).indexOf(q) : -1;
  return i < 0 || fold(text).length !== text.length ? <>{text}</> : <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>;
}

/** Vạch giữa danh sách và chi tiết: kéo, hoặc ← → khi đang đứng ở vạch; bấm đúp về mặc định. */
function Splitter() {
  const el = useRef<HTMLDivElement>(null), from = useRef<{ x: number; w: number } | null>(null);
  const parts = () => ({ list: el.current!.previousElementSibling as HTMLElement, det: el.current!.nextElementSibling as HTMLElement });
  const apply = (px: number | null) => {
    const { list, det } = parts(), room = list.offsetWidth + det.offsetWidth - DETAIL_MIN;
    list.style.flexBasis = px == null ? '' : `${Math.round(Math.max(LIST_MIN, Math.min(room, px)))}px`;
    el.current!.setAttribute('aria-valuenow', String(list.offsetWidth));
  };
  const save = () => saveListWidth(parts().list.offsetWidth);
  useLayoutEffect(() => {
    const n = loadListWidth(), { list } = parts();
    if (n) list.style.flexBasis = `${n}px`; // cửa sổ hẹp lại thì danh sách tự co, không ghi đè số đã nhớ
    el.current!.setAttribute('aria-valuenow', String(list.offsetWidth));
    return () => { list.style.flexBasis = ''; };
  }, []);
  return (
    <div ref={el} className="ch-split" role="separator" aria-orientation="vertical" aria-label="Độ rộng danh sách" aria-valuemin={LIST_MIN} tabIndex={0} title="Kéo để đổi độ rộng, bấm đúp để về mặc định"
      onPointerDown={(e) => { from.current = { x: e.clientX, w: parts().list.offsetWidth }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (from.current) apply(from.current.w + (e.clientX - from.current.x) / cssZoom()); }}
      onPointerUp={(e) => { if (from.current && Math.abs(e.clientX - from.current.x) > 2) save(); from.current = null; }}
      onDoubleClick={() => { apply(null); saveListWidth(null); }}
      onKeyDown={(e) => { const d = e.key === 'ArrowLeft' ? -24 : e.key === 'ArrowRight' ? 24 : 0; if (d) { e.preventDefault(); apply(parts().list.offsetWidth + d); save(); } }} />
  );
}

const KEYS: [string, string][] = [['/', 'Tìm câu, bài, dạng'], ['[  ]', 'Mục trước, mục kế'], ['↑  ↓', 'Câu trước, câu sau'], ['Enter', 'Xem lớn'], ['D', 'Duyệt rồi sang câu kế'], ['E', 'Sửa câu'], ['Phím cách', 'Chọn câu đang đứng'], ['PageUp  PageDown', 'Trang trước, trang sau'], ['Ctrl B', 'Ẩn hoặc hiện cột chọn mục'], ['Esc', 'Đóng bảng, đóng cửa sổ']];
function Keys({ onClose }: { onClose(): void }) {
  const el = useRef<HTMLDialogElement>(null);
  useEffect(() => { el.current?.showModal(); }, []);
  return (
    <dialog ref={el} className="ch-keys" aria-modal="true" aria-labelledby="ch-keys-t" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div><h2 id="ch-keys-t">Phím tắt</h2><dl>{KEYS.map(([k, t]) => <div key={k}><dt>{k.split('  ').map((x) => <kbd key={x}>{x}</kbd>)}</dt><dd>{t}</dd></div>)}</dl><button type="button" className="ch-btn" onClick={onClose}>Đóng</button></div>
    </dialog>
  );
}
