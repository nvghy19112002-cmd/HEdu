// Màn "Soạn TeX" — Đợt 1a (claude/de-xuat-man-xu-li-tex.md mục 10): bàn nháp soạn các khối \begin{ex}…\end{ex}.
// Khung soạn (CodeEditor) + danh sách câu (phân tích CHỈ ĐỌC, texscratch.ts) + xem nhanh từng câu (gần đúng, có thể khác PDF).
// Một bản nháp duy nhất, lưu bền (scratchdraft.ts → texscratch.rs). Không ghi gì vào ngân hàng hay Thư viện đề; không sửa văn bản.
// Đợt 1b: "Biên dịch PDF" (nút hoặc Ctrl+Enter) — main.tex + content.tex nguyên văn (scratchbuild.ts) → Rust texscratch.rs; lỗi theo câu/dòng,
// PDF mang nhãn "bản trước" khi mã đã đổi; PDF nguyên văn (có thể chứa lời giải).
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app-context';
import { setImportHandoff, takeScratchHandoff } from '../lib/importhandoff';
import { CodeEditor, type CodeEditorHandle } from '../components/CodeEditor';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { IcAlert, IcCheck, IcCheckCircle, IcCopy, IcPlay, IcSearch, IcSpark, IcSwap } from '../components/Icons';
import { PdfViewer } from '../components/PdfViewer';
import { QuestionView } from '../components/QuestionView';
import { useTaxonomy } from '../lib/curriculum';
import { parseExTest } from '../lib/extest';
import { AUTOSAVE_MS, loadDraft, SAVE_LABEL, saveDraft, type SaveState } from '../lib/scratchdraft';
import { addDraft, deleteDraft, EMPTY_INDEX, loadIndex, MAIN_NAME, nameOf, removeDraft, renameDraft, saveIndex, setActive, type DraftIndex } from '../lib/scratchslots';
import { blockInfos, ID_STATE_LABEL, scanScratch, type BlockInfo } from '../lib/texscratch';
import type { Diag } from '../lib/examcompile';
import { missingPackages } from '../lib/missingpkg';
import { invoke, isDesktop } from '../lib/platform';
import { chenText, tikzTai, type TikzBlock } from '../lib/khochen';
import { KhoPicker, KhoSaveDialog } from '../components/KhoDialogs';
import { TikzSheet } from '../components/TikzSheet';
import { openSlides } from '../lib/slideshow';
import { khoLatex, scratchFigures, type ScratchFig } from '../lib/scratchtikz';
import { VeHinhChen } from './VeHinh';
import { errorReport, scratchFiles, whereLabel, whereOf } from '../lib/scratchbuild';
import { FIX_RULES, planFix, planSort } from '../lib/texfix';
import { ScratchReplace } from '../components/ScratchReplace';
import { ScratchClaudeId } from '../components/ScratchClaudeId';
import { appendText, exportName, openTexFiles } from '../lib/scratchfile';
import { checkScratchDup, type DupRun } from '../lib/scratchdup';
import { buildScratchExam, defaultExamName, whyNotExam } from '../lib/scratchexam';
import { createFromFiles } from '../lib/examsources';
import { checkScratchBlocks, needsLook, worstOf, type CheckRun } from '../lib/scratchcheck';
import { LEVEL_TEXT } from '../lib/check';
import { DUP_KIND_LABEL } from '../lib/dup2';
import { seqLabel } from '../lib/id';
import { stemSnippet } from '../lib/snippet';
import { getState } from '../lib/store';
import { saveTextFile } from '../lib/savefile';
import { downloadText } from '../app-context';
import { filterCounts, FILTER_LABEL, FILTER_ORDER, filterInfos, hasTikz, mapBlocks, pickBlocks, type ListFilter } from '../lib/scratchsel';
import type { ScratchScan } from '../lib/texscratch';

interface ScratchOut { status: 'ok' | 'failed' | 'timeout' | 'cancelled' | 'no-tex'; message: string; pages: number | null; runs: number; ms: number; texVersion: string; diagnostics: Diag[]; errorCount: number; warningCount: number; rawLog: string; invalidPdf: boolean; hasPdf: boolean }
const PKG_KEY = 'hedu.texscratch.goi';
const loadPkgs = (): string[] => { try { const v = JSON.parse(localStorage.getItem(PKG_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 50) : []; } catch { return []; } };

const KEY = 'nhap';
const MODE_KEY = 'hedu.texmode';
type VMode = 'code' | 'both' | 'view';
const nf = new Intl.NumberFormat('vi-VN');
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const lines = (xs: readonly number[]) => (xs.length > 4 ? `${xs.slice(0, 4).join(', ')}…` : xs.join(', '));

export function TexScratchScreen() {
  const { toast, go } = useApp();
  const { tax } = useTaxonomy();
  const ed = useRef<CodeEditorHandle>(null);
  const [text, setText] = useState('');
  const [ready, setReady] = useState(false);
  /** không đọc được bản nháp (kể cả bản dự phòng): khoá ghi để không đè lên tệp người dùng còn cứu được */
  const [blocked, setBlocked] = useState<string | null>(null);
  const [fromBackup, setFromBackup] = useState(false);
  const [save, setSave] = useState<SaveState>('da-luu');
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [vmode, setVmodeState] = useState<VMode>(() => { try { const v = localStorage.getItem(MODE_KEY); return v === 'code' || v === 'view' ? v : 'both'; } catch { return 'both'; } });
  const setVmode = (v: VMode) => { setVmodeState(v); try { localStorage.setItem(MODE_KEY, v); } catch { /* chỉ là tiện lợi */ } };
  const [pane, setPane] = useState<'code' | 'view'>('code'); // khung hẹp
  const [sel, setSel] = useState<number | null>(null);
  const [showSol, setShowSol] = useState(true);
  const [askClear, setAskClear] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [draftOpen, setDraftOpen] = useState(false);
  const draftRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!draftOpen) return;
    const off = (e: MouseEvent) => { if (!draftRef.current?.contains(e.target as Node)) setDraftOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { setDraftOpen(false); draftRef.current?.querySelector('button')?.focus(); } };
    document.addEventListener('mousedown', off); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', k); };
  }, [draftOpen]);
  const [khoOpen, setKhoOpen] = useState(false);
  const [ve, setVe] = useState<{ cu?: TikzBlock } | null>(null);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [claudeOpen, setClaudeOpen] = useState(false);
  /** các câu đang tick (theo số thứ tự khối); thao tác "đã chọn" chỉ chạy trên các câu này */
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const pickedRef = useRef<ReadonlySet<number>>(picked);
  pickedRef.current = picked;
  const [lfilter, setLfilter] = useState<ListFilter>('all');
  /** kết quả "Kiểm tra trùng": chỉ áp cho câu còn đúng văn bản lúc kiểm */
  const [dupRun, setDupRun] = useState<DupRun | null>(null);
  const [dupBusy, setDupBusy] = useState<{ pct: number; phase: string } | null>(null);
  const dupStop = useRef({ aborted: false });
  /** kết quả "Soát nội dung": chỉ áp cho câu còn đúng văn bản lúc soát */
  const [chkRun, setChkRun] = useState<CheckRun | null>(null);
  const [chkBusy, setChkBusy] = useState<{ done: number; total: number } | null>(null);
  const chkStop = useRef({ aborted: false });
  /** PDF đang hiện là của các câu này (null = cả bàn nháp) */
  const [pdfScope, setPdfScope] = useState<number[] | null>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!toolsOpen) return;
    const off = (e: MouseEvent) => { if (!toolsRef.current?.contains(e.target as Node)) setToolsOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { setToolsOpen(false); toolsRef.current?.querySelector('button')?.focus(); } };
    document.addEventListener('mousedown', off); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', k); };
  }, [toolsOpen]);
  const [fixFor, setFixFor] = useState<'fix' | 'sort' | null>(null);
  // biên dịch PDF
  const [tab, setTab] = useState<'cau' | 'pdf' | 'hinh' | 'van-de'>('cau');
  const [khoSave, setKhoSave] = useState<{ latex: string; n: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<ScratchOut | null>(null);
  /** nội dung lúc biên dịch THÀNH CÔNG gần nhất (PDF đang có là của nội dung này) */
  const [pdfText, setPdfText] = useState<string | null>(null);
  const [pdfGen, setPdfGen] = useState(0);
  const [extra, setExtra] = useState<string[]>(loadPkgs);
  const shared = useRef<string | null>(null);

  const latest = useRef('');
  const saved = useRef('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const blockedRef = useRef<string | null>(null);
  /** bàn nháp đang mở ('' = bàn nháp chính) và danh sách các bàn nháp riêng */
  const slotRef = useRef('');
  const [ix, setIx] = useState<DraftIndex>(EMPTY_INDEX);
  const [nameDlg, setNameDlg] = useState<{ kind: 'new' | 'rename' | 'exam'; initial: string } | null>(null);
  const [askDelete, setAskDelete] = useState(false);

  /** Lưu NGAY (Ctrl+S, rời màn, hết thời gian chờ). Các lần lưu chạy nối tiếp nhau, không chồng. */
  const flush = useCallback((): Promise<void> => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    chain.current = chain.current.then(async () => {
      if (blockedRef.current) return;
      const t = latest.current;
      if (t === saved.current) { setSave('da-luu'); return; }
      setSave('dang-luu');
      try {
        await saveDraft(t, slotRef.current);
        saved.current = t;
        ed.current?.markSaved(KEY, t);
        setSaveErr(null);
        setSave(latest.current === t ? 'da-luu' : 'chua-luu');
      } catch (e) {
        setSaveErr(msg(e));
        setSave('loi');
      }
    });
    return chain.current;
  }, []);

  useEffect(() => {
    let alive = true;
    loadIndex().then((index) => {
      slotRef.current = index.active;
      if (alive) setIx(index);
      return loadDraft(index.active);
    }).then((d) => {
      if (!alive) return;
      const t = d.text ?? '';
      latest.current = t; saved.current = t;
      setText(t); setFromBackup(d.fromBackup); setReady(true);
      ed.current?.open(KEY, t, false);
    }).catch((e) => {
      if (!alive) return;
      const m = `Không đọc được bản nháp đã lưu (${msg(e)}). HEdu không ghi đè lên tệp đó; nội dung mới sẽ KHÔNG được lưu cho tới khi mở lại được.`;
      blockedRef.current = m; setBlocked(m); setReady(true);
      ed.current?.open(KEY, '', false);
    });
    return () => {
      alive = false;
      // rời màn: lưu nốt phần chưa lưu
      if (latest.current !== saved.current && !blockedRef.current) void saveDraft(latest.current, slotRef.current).catch(() => undefined);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const onChangeText = (_k: string, t: string) => {
    latest.current = t;
    setText(t);
    if (blockedRef.current) return;
    setSave('chua-luu');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), AUTOSAVE_MS);
  };

  const slow = useDeferredValue(text);
  const scan = useMemo(() => scanScratch(slow), [slow]);
  const infos = useMemo(() => blockInfos(scan, tax), [scan, tax]);
  /** vài chữ đầu của đề cho danh sách; giữ lại kết quả của câu chưa đổi để gõ trong bàn nháp dài không phải tính lại hết */
  const stems = useRef(new Map<string, string>());
  const stemOf = useMemo(() => { const m = new Map<string, string>(); for (const b of scan.blocks) m.set(b.text, stems.current.get(b.text) ?? stemSnippet(b.text).replace(/\s*\[hình\]/g, '').replace(/\s+(?=[.,;:?!])/g, '')); stems.current = m; return m; }, [scan]);
  const cur: BlockInfo | null = infos.find((b) => b.block.n === sel) ?? infos[0] ?? null;
  const parsed = useMemo(() => (cur?.block.closed ? parseExTest(cur.block.text) : null), [cur]);
  const nId = infos.filter((b) => b.id.state === 'co-trong-cay').length;
  const nDone = infos.filter((b) => b.block.closed).length;
  const nBad = infos.filter((b) => b.problems > 0).length;
  /** câu đang tick còn tồn tại (văn bản có thể đã đổi từ lúc tick) */
  const scope = useMemo<ReadonlySet<number> | null>(() => { const s2 = new Set([...picked].filter((n) => n <= scan.blocks.length)); return s2.size ? s2 : null; }, [picked, scan]);
  const nScope = scope?.size ?? 0;
  const figsAll = useMemo(() => (tab === 'hinh' ? scratchFigures(slow, scan) : []), [tab, slow, scan]);
  const figs = useMemo(() => (scope ? figsAll.filter((x) => x.n !== null && scope.has(x.n)) : figsAll), [figsAll, scope]);

  // danh sách câu chạy theo câu đang soạn
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const box = listRef.current, li = box?.querySelector<HTMLElement>('.tsx-item.on')?.closest('li');
    if (!box || !li) return;
    if (li.offsetTop < box.scrollTop) box.scrollTop = li.offsetTop;
    else if (li.offsetTop + li.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = li.offsetTop + li.offsetHeight - box.clientHeight;
  }, [cur?.block.n, tab]);

  const compile = useCallback(async () => {
    if (busy) return;
    if (!isDesktop()) { toast('Biên dịch PDF chỉ có ở bản cài trên Windows (cần TeX Live).'); return; }
    // có câu đang tick ⇒ chỉ biên dịch các câu đó (lỗi vẫn báo theo dòng/câu của bàn nháp)
    const sc = scanScratch(latest.current);
    const ns = [...pickedRef.current].filter((n) => n <= sc.blocks.length).sort((a, b) => a - b);
    const sub = ns.length ? pickBlocks(latest.current, sc, ns) : null;
    const t = sub ? sub.text : latest.current;
    if (!t.trim()) { toast('Bàn nháp đang trống.'); return; }
    setBusy(true); setTab('pdf');
    try {
      await flush();
      if (shared.current === null) { try { shared.current = await invoke<string>('tikz_default_preamble'); } catch { shared.current = ''; } }
      const o0 = await invoke<ScratchOut>('tex_scratch_compile', { files: scratchFiles(t, shared.current, extra) });
      const o = sub ? { ...o0, diagnostics: o0.diagnostics.map((d) => ((d.file ?? '').replace(/^\.\//, '') === 'content.tex' && d.line != null && d.line > 0 ? { ...d, line: sub.orig[d.line - 1] ?? null } : d)) } : o0;
      setOut(o);
      if (o.status === 'ok') { setPdfText(t); setPdfScope(sub ? ns : null); setPdfGen((g) => g + 1); }
      else if (o.hasPdf) setPdfGen((g) => g || 1); // vẫn hiện PDF tốt gần nhất (nhãn "bản trước")
    } catch (e) {
      setOut({ status: 'failed', message: msg(e), pages: null, runs: 0, ms: 0, texVersion: '', diagnostics: [], errorCount: 0, warningCount: 0, rawLog: '', invalidPdf: false, hasPdf: false });
    } finally { setBusy(false); }
  }, [busy, extra, flush, toast]);
  const stop = () => { void invoke<boolean>('tex_scratch_compile_cancel'); };
  // Ctrl+Enter: biên dịch (Ctrl+S chỉ lưu nháp)
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); void compile(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [compile]);
  const errIdx = useRef(-1);
  const errs = useMemo(() => (out?.diagnostics ?? []).filter((d) => d.severity === 'error'), [out]);
  const hints = out && out.status !== 'ok' ? missingPackages(out.diagnostics, out.rawLog) : [];
  /** PDF đang hiện không phải của nội dung hiện tại (mã đã đổi, hoặc là PDF của lần trước khi mở lại màn) */
  const pdfNow = useMemo(() => (pdfScope ? pickBlocks(text, scan, pdfScope).text : text), [text, scan, pdfScope]);
  const stale = pdfGen > 0 && (pdfText === null || pdfText !== pdfNow);
  /** mở một khung bên phải (đang ở kiểu chỉ xem mã, hoặc cửa sổ hẹp, thì hiện khung đó ra) */
  const show = (t: typeof tab) => { setTab(t); setPane('view'); if (vmode === 'code') setVmode('both'); };
  /** bước nên làm kế: nút của bước này là nút xanh duy nhất */
  const pdfOk = out?.status === 'ok' && !stale && !busy;
  const step: 1 | 2 | 3 = !text.trim() || nBad ? 1 : pdfOk && nDone && (!pdfScope || nScope) ? 3 : 2;
  /** số lỗi biên dịch theo câu (để gắn nhãn ở danh sách và lọc) */
  const buildErr = useMemo(() => { const m = new Map<number, number>(); for (const d of errs) { const w = whereOf(d, scan); if (w.kind === 'noi-dung' && w.block != null) m.set(w.block, (m.get(w.block) ?? 0) + 1); } return m; }, [errs, scan]);
  /** câu nghi trùng còn hiệu lực (văn bản chưa đổi từ lúc kiểm) */
  const dupOf = useMemo(() => { const m = new Map<number, NonNullable<DupRun['marks'] extends Map<number, infer V> ? V : never>>(); if (!dupRun) return m; for (const b of scan.blocks) { const mk = dupRun.marks.get(b.n); if (mk && dupRun.snap.get(b.n) === b.text) m.set(b.n, mk); } return m; }, [dupRun, scan]);
  const chkOf = useMemo(() => { const m = new Map<number, NonNullable<CheckRun['issues'] extends Map<number, infer V> ? V : never>>(); if (!chkRun) return m; for (const b of scan.blocks) { const l = chkRun.issues.get(b.n); if (l && chkRun.snap.get(b.n) === b.text) m.set(b.n, l); } return m; }, [chkRun, scan]);
  const chkLook = useMemo(() => new Set([...chkOf].filter(([, l]) => needsLook(l)).map(([n]) => n)), [chkOf]);
  const fctx = useMemo(() => ({ buildErr: new Set(buildErr.keys()), picked: scope ?? new Set<number>(), dup: new Set(dupOf.keys()), check: chkLook }), [buildErr, scope, dupOf, chkLook]);
  const counts = useMemo(() => filterCounts(infos, fctx), [infos, fctx]);
  // tô cả khối \begin{ex}…\end{ex} của câu đang chọn và đỏ các dòng lỗi ngay trong khung mã
  const errLines = useMemo(() => {
    const s = new Set<number>();
    for (const b of infos) { const m = /^dòng (\d+)/.exec(b.firstProblem ?? ''); if (m) s.add(+m[1]); else if (!b.block.closed) s.add(b.block.line0); }
    for (const d of errs) { const w = whereOf(d, scan); if (w.kind === 'noi-dung' && w.line) s.add(w.line); }
    return [...s];
  }, [infos, errs, scan]);
  useEffect(() => {
    if (!ready) return;
    ed.current?.mark(KEY, { block: cur && infos.length > 0 ? [cur.block.line0, cur.block.line1] : null, errs: errLines });
  }, [ready, cur?.block.line0, cur?.block.line1, errLines, infos.length]); // eslint-disable-line react-hooks/exhaustive-deps
  /** con trỏ trong khung mã nằm trong câu nào thì chọn câu đó (danh sách + xem nhanh đi theo) */
  const onCursorLine = (_k: string, line: number) => {
    const b = scan.blocks.find((x) => line >= x.line0 && line <= x.line1);
    if (b && b.n !== sel) setSel(b.n);
  };
  /** tab Vấn đề: gom mọi lỗi/cảnh báo của bàn nháp; bấm để tới dòng */
  const issues = useMemo(() => {
    const out: { where: string; text: string; bad: boolean; go?: () => void }[] = [];
    const toLine = (line: number, n?: number) => () => { ed.current?.jump(KEY, line); if (n != null) setSel(n); setPane('code'); if (vmode === 'view') setVmode('both'); };
    if (scan.fullDoc.length) out.push({ where: `Dòng ${lines(scan.fullDoc)}`, text: 'Có vẻ là cả một tài liệu (\\documentclass, \\begin{document}). Màn này đã có sẵn khai báo; nên chỉ giữ các khối câu. HEdu không tự xoá phần nào.', bad: false, go: toLine(scan.fullDoc[0]) });
    if (scan.io.length) out.push({ where: `Dòng ${lines(scan.io.map((x) => x.line))}`, text: `Lệnh đọc/ghi tệp (${[...new Set(scan.io.map((x) => x.text))].join(', ')}): khi biên dịch chỉ đọc được tệp trong thư mục bàn nháp.`, bad: false, go: toLine(scan.io[0].line) });
    if (scan.strayEnds.length) out.push({ where: `Dòng ${lines(scan.strayEnds)}`, text: '\\end{ex} thừa.', bad: true, go: toLine(scan.strayEnds[0]) });
    if (scan.outside.length) out.push({ where: `Dòng ${lines(scan.outside.map((o) => o.line0))}`, text: `${scan.outside.length} đoạn nằm ngoài các khối câu: giữ nguyên, không tính là câu.`, bad: false, go: toLine(scan.outside[0].line0) });
    for (const b of infos) {
      if (b.firstProblem) out.push({ where: `Câu ${b.block.n}`, text: b.firstProblem + (b.problems > 1 ? ` (và ${b.problems - 1} lỗi khác)` : ''), bad: true, go: toLine(b.block.line0, b.block.n) });
      for (const i of chkOf.get(b.block.n) ?? []) if (i.level !== 'tin') out.push({ where: `Câu ${b.block.n}`, text: `${LEVEL_TEXT[i.level]}: ${i.message}`, bad: i.level === 'loi', go: toLine(b.block.line0, b.block.n) });
      const d = dupOf.get(b.block.n)?.[0];
      if (d) out.push({ where: `Câu ${b.block.n}`, text: `${DUP_KIND_LABEL[d.kind]}: ${d.with === 'bank' ? 'với một câu trong ngân hàng' : `với câu ${d.other}`}`, bad: false, go: toLine(b.block.line0, b.block.n) });
    }
    for (const d of errs) { const w = whereOf(d, scan); out.push({ where: whereLabel(w), text: `TeX: ${d.message}`, bad: true, go: w.kind === 'noi-dung' ? () => jumpTo(d) : undefined }); }
    return out;
  }, [scan, infos, chkOf, dupOf, errs, vmode]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => filterInfos(infos, lfilter, fctx), [infos, lfilter, fctx]);
  const togglePick = (n: number) => setPicked((p) => { const q = new Set(p); if (q.has(n)) q.delete(n); else q.add(n); return q; });
  const allShownPicked = shown.length > 0 && shown.every((b) => picked.has(b.block.n));
  const pickShown = () => setPicked((p) => { const q = new Set(p); if (allShownPicked) shown.forEach((b) => q.delete(b.block.n)); else shown.forEach((b) => q.add(b.block.n)); return q; });
  /** nhảy tới lỗi biên dịch kế tiếp trong danh sách (vòng lại từ đầu) */
  const nextErr = () => { const here = errs.filter((d) => whereOf(d, scan).kind === 'noi-dung'); if (!here.length) return; errIdx.current = (errIdx.current + 1) % here.length; jumpTo(here[errIdx.current]); };
  const addPkg = (p: string) => { const n = [...new Set([...extra, p])]; setExtra(n); try { localStorage.setItem(PKG_KEY, JSON.stringify(n)); } catch { /* chỉ là tiện lợi */ } toast(`Đã thêm gói ${p} vào khai báo của bàn nháp. Bấm Biên dịch PDF lại.`); };
  const copyReport = async () => { try { await navigator.clipboard.writeText(errorReport(out?.diagnostics ?? [], scan, latest.current)); toast('Đã sao chép báo lỗi. Dán vào tin nhắn gửi Claude.'); } catch { toast('Không sao chép được (bị chặn).'); } };
  const jumpTo = (d: Diag) => { const w = whereOf(d, scan); if (w.kind === 'noi-dung') { ed.current?.jump(KEY, w.line); if (w.block != null) setSel(w.block); setPane('code'); if (vmode === 'view') setVmode('both'); } };

  const pick = (b: BlockInfo) => { setSel(b.block.n); ed.current?.jump(KEY, b.block.line0); if (vmode === 'view') setVmode('both'); };
  /** Mở bàn nháp khác: lưu nốt bàn nháp đang mở, ghi nhớ bàn nháp đang mở, rồi nạp bàn nháp mới (kết quả lọc/chọn/trùng của bàn nháp cũ không mang sang). */
  const openSlot = async (id: string, index: DraftIndex, fresh = false) => {
    await flush();
    if (blockedRef.current && !fresh) { toast('Bàn nháp hiện tại không lưu được, nên chưa chuyển. Xem thông báo đỏ phía trên.'); return; }
    let t = '', fromB = false;
    if (!fresh) {
      try { const d = await loadDraft(id); t = d.text ?? ''; fromB = d.fromBackup; } catch (e) { toast(`Không mở được bàn nháp: ${msg(e)}`); return; }
    }
    const next = setActive(index, id);
    try { await saveIndex(next); } catch (e) { toast(`Không ghi nhớ được bàn nháp đang mở: ${msg(e)}`); }
    slotRef.current = id; setIx(next);
    blockedRef.current = null; setBlocked(null); setFromBackup(fromB); setSaveErr(null); setSave('da-luu');
    latest.current = t; saved.current = t; setText(t);
    ed.current?.reset(KEY, t);
    setPicked(new Set()); setLfilter('all'); setDupRun(null); setSel(null);
  };
  const createDraft = async (name: string) => {
    setNameDlg(null);
    const r = addDraft(ix, name);
    if ('error' in r) { toast(r.error); return; }
    await openSlot(r.id, r.ix, true);
    toast(`Đã tạo “${nameOf(r.ix, r.id)}”. Bàn nháp trước vẫn được giữ.`);
    ed.current?.focus();
  };
  // văn bản chuyển từ nơi khác (vd đề OCR thô ở hộp thoại Thiết lập đề): mở thành một bàn nháp mới
  useEffect(() => {
    if (!ready || blockedRef.current) return;
    const h = takeScratchHandoff();
    if (!h) return;
    void (async () => {
      const r = addDraft(ix, h.name);
      if ('error' in r) { toast(r.error); return; }
      await openSlot(r.id, r.ix, true);
      latest.current = h.text; setText(h.text);
      ed.current?.reset(KEY, h.text);
      await flush();
      toast(`Đã mở “${nameOf(r.ix, r.id)}” ở bàn nháp mới.${/\\begin\{ex\}/.test(h.text) ? '' : ' Thêm khung \\begin{ex}…\\end{ex} cho từng câu, rồi chép lại vào đề.'}`);
    })();
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const renameCurrent = async (name: string) => {
    setNameDlg(null);
    const n = renameDraft(ix, slotRef.current, name);
    if (n === ix) return;
    setIx(n);
    try { await saveIndex(n); } catch (e) { toast(`Không lưu được tên mới: ${msg(e)}`); }
  };
  const deleteCurrent = async () => {
    setAskDelete(false);
    const id = slotRef.current;
    if (!id) return;
    await flush();
    const next = removeDraft(ix, id);
    try { await deleteDraft(id); } catch (e) { toast(`Không xoá được: ${msg(e)}`); return; }
    await openSlot('', next);
    toast('Đã xoá bàn nháp. Đang mở bàn nháp chính.');
  };
  /** Áp dụng một thay đổi đã xem trước: thay cả văn bản (Ctrl+Z trong khung soạn lấy lại được), kèm nút Hoàn tác. */
  const applyText = (next: string, what: string) => {
    const prev = latest.current;
    setFixFor(null); setReplaceOpen(false); setClaudeOpen(false);
    if (next === prev) { toast(`${what}: không có gì thay đổi.`); return; }
    ed.current?.replaceDoc(KEY, next);
    toast(`Đã ${what.toLowerCase()}.`, { label: 'Hoàn tác', run: () => { if (latest.current === next) ed.current?.replaceDoc(KEY, prev); } });
  };
  /** Đưa các khối ex của bàn nháp sang màn Nhập liệu (qua đúng luồng nhập: rà trùng, kiểm ID, xem lại, rồi mới ghi). Bàn nháp giữ nguyên. */
  const toBank = async () => {
    const sc = scanScratch(latest.current);
    const sub = scope ? pickBlocks(latest.current, sc, scope) : null;
    if ((sub ? sc.blocks.filter((b) => scope!.has(b.n) && b.closed).length : nDone) === 0) { toast('Chưa có khối ex hoàn chỉnh (đủ \\begin{ex} và \\end{ex}) để đưa vào.'); return; }
    await flush();
    setImportHandoff(sub ? sub.text : latest.current);
    go({ screen: 'import' });
  };
  /** Mở tệp .tex/.txt: nội dung được NỐI vào cuối bàn nháp (không thay thế); Hoàn tác được. */
  const fileIn = useRef<HTMLInputElement>(null);
  const addOpened = (files: { name: string; text: string; guessed: boolean }[]) => {
    if (!files.length) return;
    const prev = latest.current;
    const next = files.reduce((acc, f) => appendText(acc, f.text), prev);
    if (next === prev) { toast('Tệp không có nội dung để thêm.'); return; }
    ed.current?.replaceDoc(KEY, next);
    const guessed = files.filter((f) => f.guessed).map((f) => f.name);
    toast(`Đã thêm ${files.length === 1 ? `tệp ${files[0].name}` : `${files.length} tệp`} vào cuối bàn nháp.${guessed.length ? ` Tệp ${guessed.join(', ')} đọc theo bảng mã đoán (Windows-1258): xem lại chữ tiếng Việt.` : ''}`, { label: 'Hoàn tác', run: () => { if (latest.current === next) ed.current?.replaceDoc(KEY, prev); } });
  };
  const openFiles = async () => {
    try {
      const r = await openTexFiles();
      if (r === null) { fileIn.current?.click(); return; }
      addOpened(r);
    } catch (e) { toast(`Không mở được tệp: ${msg(e)}`); }
  };
  const onPickWeb = async (list: FileList | null) => {
    if (!list?.length) return;
    const got = await Promise.all([...list].map(async (f) => ({ name: f.name, text: await f.text(), guessed: false })));
    addOpened(got);
    if (fileIn.current) fileIn.current.value = '';
  };
  /** Lưu bàn nháp (hoặc chỉ các câu đã chọn) ra tệp .tex nguyên văn */
  const saveFile = async () => {
    const t = scope ? pickBlocks(latest.current, scanScratch(latest.current), scope).text : latest.current;
    if (!t.trim()) { toast('Chưa có nội dung để lưu.'); return; }
    const name = exportName();
    const r = await saveTextFile(name, t, () => downloadText(name, t, 'text/plain'));
    if (r.kind === 'saved') toast(`Đã lưu ${r.path}.`);
    else if (r.kind === 'downloaded') toast(`Đã tải ${name} về máy.`);
    else if (r.kind === 'error') toast(`Không lưu được: ${r.message}`);
  };
  /** So các câu hoàn chỉnh (hoặc chỉ câu đã chọn) với ngân hàng và với nhau. Chỉ đọc; chạy khi bạn bấm. */
  const runDup = async () => {
    if (dupBusy) return;
    const sc = scanScratch(latest.current);
    const blocks = sc.blocks.filter((b) => b.closed && (!scope || scope.has(b.n))).map((b) => ({ n: b.n, text: b.text }));
    if (!blocks.length) { toast('Chưa có câu hoàn chỉnh để kiểm tra.'); return; }
    dupStop.current = { aborted: false };
    const sig = dupStop.current;
    setDupBusy({ pct: 0, phase: 'Đang chuẩn bị' });
    try {
      const r = await checkScratchDup(blocks, getState().questions, { signal: sig, onProgress: (f, phase) => { if (!sig.aborted) setDupBusy({ pct: Math.round(f * 100), phase }); } });
      if (!r.complete) { toast('Đã dừng kiểm tra trùng; chưa có kết quả đầy đủ nên không coi là "không trùng".'); return; }
      // giữ kết quả cũ của câu không nằm trong lượt này
      setDupRun((old) => {
        if (!old || !scope) return r;
        const marks = new Map(old.marks), snap = new Map(old.snap);
        for (const [n] of r.snap) { marks.delete(n); snap.set(n, r.snap.get(n)!); }
        for (const [n, v] of r.marks) marks.set(n, v);
        return { complete: true, marks, snap };
      });
      toast(r.marks.size ? `${r.marks.size}/${blocks.length} câu có thể trùng. Xem mục “Có thể trùng” ở danh sách câu.` : `Không thấy câu nào trùng (${blocks.length} câu đã kiểm).`);
      if (r.marks.size) setLfilter('dup');
    } catch (e) { toast(`Không kiểm tra được: ${msg(e)}`); } finally { setDupBusy(null); }
  };
  /** Dán nội dung đang copy (nếu trình duyệt cho đọc) vào bàn nháp, nối vào cuối. */
  const pasteClip = async () => {
    try { const t = await navigator.clipboard.readText(); if (!t.trim()) { toast('Bộ nhớ tạm đang trống.'); return; } addOpened([{ name: 'bộ nhớ tạm', text: t, guessed: false }]); }
    catch { toast('Không đọc được bộ nhớ tạm (bị chặn). Bấm vào khung rồi dán bằng Ctrl+V.'); ed.current?.focus(); }
  };
  /** Soát nội dung các câu hoàn chỉnh (hoặc chỉ câu đã chọn) bằng bộ kiểm của màn Nhập liệu. Chỉ báo, không sửa. */
  const runCheck = async () => {
    if (chkBusy) return;
    const sc = scanScratch(latest.current);
    const blocks = sc.blocks.filter((b) => b.closed && (!scope || scope.has(b.n))).map((b) => ({ n: b.n, text: b.text, line0: b.line0 }));
    if (!blocks.length) { toast('Chưa có câu hoàn chỉnh để soát.'); return; }
    chkStop.current = { aborted: false };
    const sig = chkStop.current;
    setChkBusy({ done: 0, total: blocks.length });
    try {
      const r = await checkScratchBlocks(blocks, { signal: sig, onProgress: (done, total) => { if (!sig.aborted) setChkBusy({ done, total }); } });
      if (!r.complete) { toast('Đã dừng soát; chưa có kết quả đầy đủ nên không coi là "không có lỗi".'); return; }
      setChkRun((old) => {
        if (!old || !scope) return r;
        const issues = new Map(old.issues), snap = new Map(old.snap);
        for (const [n] of r.snap) { issues.delete(n); snap.set(n, r.snap.get(n)!); }
        for (const [n, v] of r.issues) issues.set(n, v);
        return { complete: true, issues, snap };
      });
      const bad = [...r.issues.values()].filter((l) => needsLook(l)).length;
      toast(bad ? `${bad}/${blocks.length} câu cần xem lại. Xem mục “Cần xem lại” ở danh sách câu.` : `Đã soát ${blocks.length} câu: không thấy lỗi hay cảnh báo.`);
      if (bad) setLfilter('check');
    } catch (e) { toast(`Không soát được: ${msg(e)}`); } finally { setChkBusy(null); }
  };
  /** Lưu bàn nháp (hoặc các câu đã chọn) thành một đề MỚI trong Thư viện đề. Bàn nháp giữ nguyên; câu chép nguyên văn vào cauhoi.tex. */
  const saveAsExam = async (name: string) => {
    setNameDlg(null);
    if (!isDesktop()) { toast('Lưu vào Thư viện đề chỉ có ở bản cài trên Windows.'); return; }
    await flush();
    const sc = scanScratch(latest.current);
    const sub = scope ? pickBlocks(latest.current, sc, scope) : null;
    const content = sub ? sub.text : latest.current;
    const why = whyNotExam(scanScratch(content), content);
    if (why) { toast(why); return; }
    try {
      if (shared.current === null) { try { shared.current = await invoke<string>('tikz_default_preamble'); } catch { shared.current = ''; } }
      const texts = scanScratch(content).blocks.map((b) => b.text);
      const files = buildScratchExam(content, texts, shared.current, extra);
      const nm = name.trim() || defaultExamName(nameOf(ix, ix.active));
      const sum = await createFromFiles(nm, files, 'main.tex', 'cauhoi.tex', []);
      toast(`Đã lưu thành đề “${sum.name}” trong Thư viện đề (${texts.length} câu, chép nguyên văn). Bàn nháp vẫn còn nguyên.`, { label: 'Mở Thư viện đề', run: () => go({ screen: 'examlib' }) });
    } catch (e) { toast(`Không lưu được thành đề: ${msg(e)}`); }
  };
  const clearAll = () => { setAskClear(false); ed.current?.replaceDoc(KEY, ''); ed.current?.focus(); toast('Đã xoá nội dung bàn nháp. Bấm Ctrl+Z trong khung soạn để lấy lại.'); };

  return (
    <div className="stx tsx-page">
      <header className="page-head te-head dt-head stx-head">
        <div className="te-title stx-title">
          <h1>Soạn TeX</h1>
          <div className="tsx-more" ref={draftRef}>
            <button type="button" className="tsx-draft" aria-haspopup="menu" aria-expanded={draftOpen} onClick={() => setDraftOpen((o) => !o)} title="Đổi, tạo, đổi tên, xoá bàn nháp. Mỗi bàn nháp lưu riêng (vd. một đề, một chương)."><span>{nameOf(ix, ix.active)}</span><i className="stx-dn" aria-hidden="true" /></button>
            {draftOpen && (
              <div className="more-menu" role="menu" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setDraftOpen(false); draftRef.current?.querySelector('button')?.focus(); } }}>
                {[{ id: '', name: MAIN_NAME }, ...ix.items].map((d) => (
                  <button key={d.id || 'chinh'} type="button" role="menuitemradio" aria-checked={ix.active === d.id} className={ix.active === d.id ? 'on' : undefined} onClick={() => { setDraftOpen(false); if (d.id !== ix.active) void openSlot(d.id, ix); }}>{ix.active === d.id ? '✓ ' : ''}{d.name}</button>
                ))}
                <hr className="tsx-hr" />
                <button type="button" role="menuitem" onClick={() => { setDraftOpen(false); setNameDlg({ kind: 'new', initial: '' }); }}>Bàn nháp mới…</button>
                <button type="button" role="menuitem" disabled={!ix.active} onClick={() => { setDraftOpen(false); setNameDlg({ kind: 'rename', initial: nameOf(ix, ix.active) }); }}>Đổi tên bàn nháp này…</button>
                <button type="button" role="menuitem" className="danger" disabled={!ix.active} onClick={() => { setDraftOpen(false); setAskDelete(true); }}>Xoá bàn nháp này…</button>
              </div>
            )}
          </div>
          {save === 'chua-luu' && !blocked
            ? <button type="button" className="tsx-saved idle" onClick={() => void flush()} title="Bấm để lưu ngay (Ctrl+S)">{SAVE_LABEL[save]}</button>
            : <span className={`tsx-saved ${save === 'loi' || blocked ? 'bad' : save === 'da-luu' ? 'ok' : 'idle'}`} role="status" title={saveErr ?? undefined}>{blocked ? 'Không lưu được' : save === 'da-luu' ? '✓ Đã lưu nháp' : SAVE_LABEL[save]}</span>}
        </div>
        <input ref={fileIn} type="file" accept=".tex,.txt,text/plain" multiple hidden onChange={(e) => void onPickWeb(e.target.files)} />
        <div className="head-actions stx-acts" role="toolbar" aria-label="Công cụ bàn nháp">
          <div className="seg qe-vmode" role="group" aria-label="Chế độ xem">
            {([['code', 'Mã'], ['both', 'Mã + Xem'], ['view', 'Xem']] as const).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={vmode === k} onClick={() => setVmode(k)}>{l}</button>
            ))}
          </div>
          <div className="tsx-more" ref={toolsRef}>
            <button type="button" className="btn btn-sm stx-quiet" aria-haspopup="menu" aria-expanded={toolsOpen} onClick={() => setToolsOpen((o) => !o)}>Công cụ<i className="stx-dn" aria-hidden="true" /></button>
            {toolsOpen && (
              <div className="more-menu" role="menu" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setToolsOpen(false); toolsRef.current?.querySelector('button')?.focus(); } }}>
                <div className="stx-mg" role="presentation">Tệp</div>
                <button type="button" role="menuitem" onClick={() => { setToolsOpen(false); void openFiles(); }} disabled={!!blocked} autoFocus>Mở tệp .tex vào bàn nháp…</button>
                <button type="button" role="menuitem" disabled={!text.trim()} onClick={() => { setToolsOpen(false); void saveFile(); }}>Lưu ra tệp .tex…{nScope ? ' (câu đã chọn)' : ''}</button>
                <div className="stx-mg" role="presentation">Hình</div>
                <button type="button" role="menuitem" disabled={!!blocked} onClick={() => { setToolsOpen(false); setVe({ cu: tikzTai(ed.current?.text(KEY) ?? '', ed.current?.cursor(KEY)?.line ?? 0) }); }} title="Con trỏ đang ở trong mã một hình thì mở hình đó để sửa; không thì vẽ hình mới rồi chèn vào chỗ con trỏ">Vẽ hoặc sửa hình…</button>
                <button type="button" role="menuitem" disabled={!!blocked || !isDesktop()} onClick={() => { setToolsOpen(false); setKhoOpen(true); }} title="Chọn một hình trong Kho hình và chèn vào chỗ con trỏ">Chèn hình từ Kho hình…</button>
                <div className="stx-mg" role="presentation">Kiểm tra câu</div>
                <button type="button" role="menuitem" disabled={!nDone || !!chkBusy} onClick={() => { setToolsOpen(false); void runCheck(); }} title="Kiểm công thức, ngoặc, đáp án đúng, lời giải… như khi nhập vào Ngân hàng; chỉ báo, không sửa">Soát nội dung…{nScope ? ' (câu đã chọn)' : ''}</button>
                <button type="button" role="menuitem" disabled={!nDone || !!dupBusy} onClick={() => { setToolsOpen(false); void runDup(); }} title="So với ngân hàng và giữa các câu trong bàn nháp; chỉ đọc, không sửa gì">Kiểm tra trùng với ngân hàng…{nScope ? ' (câu đã chọn)' : ''}</button>
                <button type="button" role="menuitem" disabled={!nDone || !!blocked} onClick={() => { setToolsOpen(false); setClaudeOpen(true); }}>Gán ID nhờ Claude…{nScope ? ' (câu đã chọn)' : ''}</button>
                <div className="stx-mg" role="presentation">Dùng các câu này</div>
                <button type="button" role="menuitem" disabled={!nDone || !!blocked} onClick={() => { setToolsOpen(false); setNameDlg({ kind: 'exam', initial: defaultExamName(nameOf(ix, ix.active)) }); }} title="Tạo một đề mới trong mục Đề thi từ các câu của bàn nháp (nguyên văn)">Lưu thành đề trong Thư viện…{nScope ? ' (câu đã chọn)' : ''}</button>
                <button type="button" role="menuitem" disabled={!scan.blocks.some((b) => b.closed)} onClick={() => { setToolsOpen(false); openSlides(`Soạn TeX · ${nameOf(ix, ix.active)}`, scan.blocks.filter((b) => b.closed && (!scope || scope.has(b.n))).map((b) => ({ latex: b.text }))); }} title="Chiếu từng câu lên màn hình lớp, hoặc lưu thành bộ trình chiếu">Trình chiếu…{nScope ? ' (câu đã chọn)' : ''}</button>
                <hr className="tsx-hr" />
                <button type="button" role="menuitem" className="danger" disabled={!text} onClick={() => { setToolsOpen(false); setAskClear(true); }}>Xoá nội dung…</button>
              </div>
            )}
          </div>
          <button type="button" className={`btn btn-sm${step === 3 ? ' btn-accent' : ''}`} disabled={!nDone || !!blocked} onClick={() => void toBank()} title="Mở màn Nhập liệu với các câu của bàn nháp (hoặc chỉ các câu đã chọn): rà trùng, kiểm ID rồi mới ghi vào ngân hàng">Đưa vào ngân hàng{nDone ? <span className="tsx-nb">{nf.format(nScope || nDone)}</span> : null}</button>
          {busy
            ? <button type="button" className="btn btn-sm" onClick={stop}>Dừng biên dịch</button>
            : <button type="button" className={`btn btn-sm${step === 3 || !text.trim() ? '' : ' btn-accent'}`} disabled={!text.trim()} onClick={() => void compile()} title={nScope ? 'Chỉ biên dịch các câu đã chọn (Ctrl+Enter)' : 'Ctrl+Enter'}>{nScope ? `Biên dịch ${nf.format(nScope)} câu` : step === 3 ? 'Biên dịch lại' : 'Biên dịch PDF'}<kbd className="tsx-kb">Ctrl ↵</kbd></button>}
        </div>
      </header>

      {blocked && <div className="note bad" role="alert"><div className="note-body"><IcAlert size={16} /><span>{blocked}</span></div></div>}
      {fromBackup && <div className="note warn" role="status"><div className="note-body"><span>Bản nháp chính bị hỏng nên HEdu đã mở bản dự phòng gần nhất. Kiểm tra lại nội dung.</span></div></div>}
      {saveErr && !blocked && <div className="note bad" role="alert"><div className="note-body"><span>{saveErr}</span><button type="button" className="btn btn-sm" onClick={() => void flush()}>Thử lưu lại</button></div></div>}

      <div className="qe-tabs" role="tablist" aria-label="Khung đang xem">
        <button type="button" role="tab" aria-selected={pane === 'code'} onClick={() => setPane('code')}>Mã nguồn</button>
        <button type="button" role="tab" aria-selected={pane === 'view'} onClick={() => setPane('view')}>Bản xem</button>
      </div>

      <div className="qe-panes stx-panes" data-pane={pane} data-vmode={vmode}>
        <section className="qe-code stx-card" aria-label="Mã LaTeX">
          <div className="stx-bar">
            <h2>Mã nguồn</h2>
            {!ready && <span className="qe-pos">Đang mở bản nháp…</span>}
            <span className="stx-edact">
              <button type="button" className="btn btn-sm" disabled={!text} onClick={() => setReplaceOpen(true)} title={nScope ? 'Tìm và thay trong các câu đã chọn' : 'Tìm và thay thế'}><IcSearch size={15} />Tìm, thay</button>
              <button type="button" className="btn btn-sm" disabled={!text} onClick={() => setFixFor('fix')} title="Chuẩn hoá (có xem trước)"><IcSpark size={15} />Chuẩn hoá</button>
              <button type="button" className="btn btn-sm" disabled={!scan.blocks.length} onClick={() => setFixFor('sort')} title="Sắp các câu theo ID (có xem trước)"><IcSwap size={15} />Sắp theo ID</button>
            </span>
          </div>
          <div className="tsx-editor">
            <CodeEditor ref={ed} label="Soạn nội dung LaTeX" onDirty={() => undefined} onSave={() => void flush()} onChangeText={onChangeText} onCursor={onCursorLine} />
            {ready && !text && !blocked && (
              <div className="tsx-empty" role="note">
                <b>Bàn nháp đang trống</b>
                <ol>
                  <li>Dán các khối <code>\begin{'{ex}'}…\end{'{ex}'}</code> vào khung này (Ctrl+V), hoặc mở tệp .tex.</li>
                  <li>Xem từng câu ở bên phải; bấm <b>Biên dịch PDF</b> (Ctrl+Enter) để TeX Live dịch thử.</li>
                  <li>Gán ID, kiểm tra trùng rồi bấm <b>Đưa vào ngân hàng</b>.</li>
                </ol>
                <div className="head-actions">
                  <button type="button" className="btn btn-sm btn-accent" onClick={() => void pasteClip()}>Dán câu đã sao chép</button>
                  <button type="button" className="btn btn-sm" onClick={() => void openFiles()}>Mở tệp .tex…</button>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="qe-view tsx-view stx-card" aria-label="Câu hỏi">
          <div className="stx-bar">
            <div className="seg stx-tabs" role="group" aria-label="Khung bên phải">
              <button type="button" aria-pressed={tab === 'cau'} onClick={() => setTab('cau')} title="Dựng nhanh trong app, không qua TeX Live nên có thể khác PDF">Câu hỏi</button>
              <button type="button" aria-pressed={tab === 'pdf'} onClick={() => setTab('pdf')} title="Bản PDF do TeX Live dịch">PDF{busy ? ' …' : ''}</button>
              <button type="button" aria-pressed={tab === 'hinh'} onClick={() => setTab('hinh')} title="Liệt kê mọi khối tikzpicture: mã cạnh hình đã dịch, sửa và áp dụng">Hình{counts.tikz ? <b className="tsx-tb">{nf.format(counts.tikz)}</b> : null}</button>
              <button type="button" aria-pressed={tab === 'van-de'} onClick={() => setTab('van-de')} title="Mọi lỗi và cảnh báo của bàn nháp gom một chỗ; bấm để tới dòng">Vấn đề{issues.length ? <b className={`tsx-tb${issues.some((x) => x.bad) ? ' bad' : ''}`}>{nf.format(issues.length)}</b> : null}</button>
            </div>
          </div>
          {tab === 'hinh' && (
            <TikzSheet
              figs={figs} total={figsAll.length} onlyPicked={!!scope} toast={toast}
              onJump={(f: ScratchFig) => { ed.current?.jump(KEY, f.line); if (f.n !== null) setSel(f.n); setPane('code'); if (vmode === 'view') setVmode('both'); }}
              onCopy={(code) => { void navigator.clipboard?.writeText(code).then(() => toast('Đã sao chép mã hình.'), () => toast('Không sao chép được.')); }}
              onSave={(f, code) => setKhoSave({ latex: khoLatex({ code, defs: f.defs }), n: f.n })}
              onApply={(pos, from, to) => ed.current?.replaceAt(KEY, pos, from, to) ?? false}
            />
          )}
          {tab === 'pdf' && (
            <div className="tsx-pdf">
              {busy && <div className={`stx-run${pdfGen ? ' is-slim' : ''}`} role="status"><i aria-hidden="true" /><b>Đang biên dịch bằng TeX Live…</b><span>Bạn vẫn soạn tiếp được trong lúc chờ.</span></div>}
              {!busy && !out && <p className="sys-hint stx-none"><b>Chưa có bản PDF</b>Bấm Biên dịch PDF (Ctrl+Enter) để TeX Live dịch cả bàn nháp. Khai báo gói có sẵn; chỉ dịch khi bạn bấm.</p>}
              {out && !busy && !(out.status === 'ok' && errs.length === 0 && hints.length === 0) && (
                <div className={`note ${out.status === 'ok' ? 'ok' : 'bad'}`} role="status">
                  <div className="note-body">
                    <b>{out.message}</b>
                    {errs.length > 0 && (
                      <ul className="tsx-diags">
                        {errs.slice(0, 8).map((d, k) => { const w = whereOf(d, scan); return (
                          <li key={k}>{w.kind === 'noi-dung' ? <button type="button" className="linkbtn" onClick={() => jumpTo(d)}>{whereLabel(w)}</button> : <span>{whereLabel(w)}</span>}: {d.message}</li>
                        ); })}
                        {errs.length > 8 && <li>… và {errs.length - 8} lỗi nữa</li>}
                      </ul>
                    )}
                    {errs.length > 0 && <span className="sys-hint">TeX có thể dừng ở lỗi đầu tiên nên danh sách chưa chắc đủ mọi lỗi.</span>}
                    {hints.map((h) => <span key={h.pkg}>{h.why} <button type="button" className="btn btn-sm" onClick={() => addPkg(h.pkg)}>Thêm gói {h.pkg}</button></span>)}
                    {errs.length > 0 && <div className="stx-erract">{errs.length > 1 && <button type="button" className="btn btn-sm" onClick={nextErr}>Tới lỗi kế tiếp</button>}<button type="button" className="btn btn-sm" onClick={() => void copyReport()}><IcCopy size={14} />Sao chép báo lỗi</button></div>}
                  </div>
                </div>
              )}
              {pdfGen > 0 && (
                <>
                  {pdfScope && <p className="sys-hint" role="status">PDF này chỉ gồm {nf.format(pdfScope.length)} câu đã chọn (câu {lines(pdfScope)}).</p>}
                  {stale && <p className="q-warn" role="status">PDF dưới đây là của <b>bản trước</b> (mã đã đổi, hoặc lần biên dịch vừa rồi chưa thành công). Bấm Biên dịch PDF để cập nhật.</p>}
                  <div className="tsx-pdfbox">
                    <PdfViewer key={pdfGen} embedded id="xu-li-tex" title="Bàn nháp Soạn TeX" stale={stale || (!!out && out.status !== 'ok')} note="PDF nguyên văn: có thể chứa lời giải. Đừng phát cho học sinh khi chưa xem lại." load={() => invoke<ArrayBuffer>('tex_scratch_pdf')} />
                  </div>
                </>
              )}
            </div>
          )}
          {tab === 'van-de' && (
            <div className="tsx-issues">
              {issues.length === 0
                ? <p className="sys-hint"><b><IcCheckCircle size={18} />Không thấy vấn đề nào</b>Muốn kiểm kĩ hơn, mở Công cụ rồi chọn Soát nội dung hoặc Kiểm tra trùng. Lỗi TeX có sau khi Biên dịch PDF.</p>
                : <ul>{issues.map((x, k) => (
                    <li key={k} className={x.bad ? 'bad' : 'warn'}>
                      {x.go ? <button type="button" className="linkbtn" onClick={x.go}>{x.where}</button> : <span className="tsx-iw">{x.where}</span>}
                      <span>{x.text}</span>
                    </li>))}
                  </ul>}
            </div>
          )}
          {tab === 'cau' && <div className={`tsx-split${infos.length ? '' : ' is-empty'}`}>
            <div className="tsx-listwrap">
              <div className="stx-lhead">
                <label className="tsx-pickbar" title="Đánh dấu hoặc bỏ đánh dấu mọi câu đang hiện"><input type="checkbox" className="tsx-pick" checked={allShownPicked} disabled={!shown.length} onChange={pickShown} />{nScope ? `Đã chọn ${nf.format(nScope)}` : 'Chọn hết'}</label>
                {nScope > 0 && <button type="button" className="linkbtn" onClick={() => setPicked(new Set())}>Bỏ chọn</button>}
                <div className="tsx-filters" role="group" aria-label="Lọc danh sách câu">
                  {FILTER_ORDER.filter((f) => f === 'all' || counts[f] > 0 || f === lfilter).map((f) => (
                    <button key={f} type="button" className="tsx-chip" aria-pressed={lfilter === f} onClick={() => setLfilter(f)}>{FILTER_LABEL[f]} <b>{nf.format(counts[f])}</b></button>
                  ))}
                </div>
              </div>
              {chkBusy && <p className="sys-hint tsx-dupbusy" role="status">Đang soát nội dung… {chkBusy.done}/{chkBusy.total} <button type="button" className="linkbtn" onClick={() => { chkStop.current.aborted = true; }}>Dừng</button></p>}
              {dupBusy && <p className="sys-hint tsx-dupbusy" role="status">{dupBusy.phase}… {dupBusy.pct}% <button type="button" className="linkbtn" onClick={() => { dupStop.current.aborted = true; }}>Dừng</button></p>}
              <ol className="tsx-list" ref={listRef} aria-label="Danh sách câu">
                {infos.length === 0 && <li className="sys-hint">Chưa có khối <code>\begin{'{ex}'}</code> nào.</li>}
                {infos.length > 0 && shown.length === 0 && <li className="sys-hint">Không có câu nào thuộc mục “{FILTER_LABEL[lfilter]}”.</li>}
                {shown.map((b) => (
                  <li key={b.block.n} className="tsx-row">
                    <input type="checkbox" className="tsx-pick" checked={picked.has(b.block.n)} onChange={() => togglePick(b.block.n)} aria-label={`Chọn câu ${b.block.n}`} />
                    <button type="button" className={`tsx-item${cur?.block.n === b.block.n ? ' on' : ''}`} aria-current={cur?.block.n === b.block.n ? 'true' : undefined} onClick={() => pick(b)} title={`${b.firstProblem ? `${b.firstProblem}\n` : ''}Dòng ${b.block.line0}–${b.block.line1}`}>
                      <b>Câu {b.block.n}</b>
                      <span className="stx-stem">{stemOf.get(b.block.text) || 'Chưa có đề'}</span>
                      <span className="stx-marks">
                      {hasTikz(b.block.text) && <span className="tsx-tag" title="Có hình TikZ">hình</span>}
                      <span className={`tsx-id id-${b.id.state}`} title={ID_STATE_LABEL[b.id.state]}>{b.id.code ?? ID_STATE_LABEL[b.id.state]}{b.id.code && b.id.state !== 'co-trong-cay' ? <span className="stx-sr"> ({ID_STATE_LABEL[b.id.state]})</span> : null}</span>
                      {b.problems > 0 && <span className="tsx-bad"><IcAlert size={13} />{b.problems}</span>}
                      {dupOf.get(b.block.n)?.[0] && (() => { const m = dupOf.get(b.block.n)![0]; const q = m.with === 'bank' ? getState().questions.find((x) => x.uid === m.other) : null; return <span className="tsx-bad" title={DUP_KIND_LABEL[m.kind]}>{m.with === 'bank' ? `trùng ${q ? seqLabel(q.seq) : 'câu trong ngân hàng'}` : `trùng câu ${m.other}`}</span>; })()}
                      {chkOf.has(b.block.n) && worstOf(chkOf.get(b.block.n)) && worstOf(chkOf.get(b.block.n)) !== 'tin' && <span className="tsx-bad" title={chkOf.get(b.block.n)!.map((i) => i.message).join('\n')}>{worstOf(chkOf.get(b.block.n)) === 'loi' ? 'lỗi nội dung' : 'xem lại'}</span>}
                      {buildErr.has(b.block.n) && <span className="tsx-bad" title="TeX báo lỗi ở câu này">lỗi biên dịch</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
            <div className="stx-one">
            {cur && <div className="stx-onebar">
              <b>Câu {cur.block.n}</b><button type="button" className="linkbtn" onClick={() => { pick(cur); setPane('code'); }} title="Tới câu này trong khung mã">dòng {cur.block.line0}–{cur.block.line1}</button>
              <span className="tsx-sp" />
              <label className="sw"><input type="checkbox" checked={showSol} onChange={(e) => setShowSol(e.target.checked)} />Lời giải</label>
              {hasTikz(cur.block.text) && <button type="button" className="btn btn-sm" onClick={() => setTab('hinh')}>Sửa hình</button>}
              {parsed && <button type="button" className="btn btn-sm" onClick={() => openSlides(`Soạn TeX · Câu ${cur.block.n}`, [{ latex: cur.block.text }])} title="Chiếu câu này lên màn hình lớp"><IcPlay size={15} />Trình chiếu</button>}
            </div>}
            <div className="qe-sheet tsx-sheet">
              {!cur ? <p className="sys-hint stx-none"><b>Câu hỏi hiện ở đây</b>Dán câu vào khung Mã nguồn bên cạnh, từng câu sẽ được dựng để bạn xem ngay.</p>
                : !parsed ? <p className="q-warn">Câu {cur.block.n} chưa có <code>\end{'{ex}'}</code> nên chưa xem nhanh được.</p>
                : <>
                    {cur.firstProblem && <p className="q-warn">{cur.firstProblem}</p>}
                    {chkOf.get(cur.block.n)?.filter((i) => i.level !== 'tin').map((i, k) => <p key={k} className={i.level === 'loi' ? 'q-warn' : 'sys-hint'}><b>{LEVEL_TEXT[i.level]}:</b> {i.message}{i.detail ? <> — <code>{i.detail}</code></> : null}</p>)}
                    <div className="stx-paper">
                    <QuestionView p={parsed} number={cur.block.n} raw={cur.block.text} showSolution={showSol} />
                    </div>
                  </>}
            </div>
            </div>
          </div>}
        </section>
      </div>

      <footer className="stx-steps" aria-label="Các bước và trạng thái">
        <ol>
          <li className={nBad ? 'bad' : infos.length ? 'done' : 'now'} aria-current={step === 1 ? 'step' : undefined}>
            <button type="button" onClick={() => (nBad ? show('van-de') : infos.length ? show('cau') : ed.current?.focus())} title={nBad ? 'Xem các câu có lỗi' : 'Xem danh sách câu'}>
              <i>{nBad ? <IcAlert size={13} /> : infos.length ? <IcCheck size={13} /> : 1}</i><b>Soạn câu</b><span>{nBad ? `${nf.format(nBad)} câu có lỗi` : infos.length ? `${nf.format(infos.length)} câu, không thấy lỗi cú pháp` : text.trim() ? 'chưa có khối câu nào' : 'bàn nháp trống'}</span>
            </button>
          </li>
          <li className={busy ? 'now' : out && out.status !== 'ok' ? 'bad' : pdfOk ? 'done' : step === 2 ? 'now' : ''} aria-current={step === 2 ? 'step' : undefined}>
            <button type="button" onClick={() => show('pdf')} title="Xem khung PDF">
              <i>{!busy && out && out.status !== 'ok' ? <IcAlert size={13} /> : pdfOk ? <IcCheck size={13} /> : 2}</i><b>Biên dịch</b><span role="status">{busy ? 'đang chạy…' : !out ? 'chưa biên dịch' : out.status === 'ok' ? (stale ? 'PDF cũ, mã đã đổi' : 'PDF mới') : out.status === 'no-tex' ? 'chưa có TeX Live' : out.status === 'cancelled' ? 'đã dừng' : 'có lỗi, bấm để xem'}</span>
            </button>
          </li>
          <li className={step === 3 ? 'now' : ''} aria-current={step === 3 ? 'step' : undefined}>
            <button type="button" disabled={!infos.length} onClick={() => { setLfilter(counts['no-id'] ? 'no-id' : 'all'); show('cau'); }} title="ID đúng cú pháp và có trong cây chương trình (chưa phải giáo viên xác minh Dạng). Bấm để xem các câu chưa có ID.">
              <i>3</i><b>Đưa vào ngân hàng</b><span>{infos.length ? `${nf.format(nId)}/${nf.format(infos.length)} câu có ID` : 'gán ID, kiểm tra trùng'}</span>
            </button>
          </li>
        </ol>
      </footer>

      {ve && <VeHinhChen ma={ve.cu?.code} nut={ve.cu ? 'Cập nhật vào bàn nháp' : 'Đưa vào bàn nháp'} onThoi={() => setVe(null)} onXong={(c) => { const { cu } = ve; setVe(null); if (cu ? ed.current?.replaceAt(KEY, cu.start, cu.code, c) : ed.current?.insertAtCursor(KEY, chenText({ code: c, extra_preamble: '' }))) toast(cu ? 'Đã cập nhật hình.' : 'Đã chèn hình vào chỗ con trỏ.'); else toast(cu ? 'Bàn nháp đã đổi nên chưa thay được hình. Hãy mở lại từ hình cần sửa.' : 'Không chèn được: bàn nháp đang chỉ đọc.'); }} />}
      {khoSave && <KhoSaveDialog latex={khoSave.latex} stem={khoSave.n !== null ? (scan.blocks[khoSave.n - 1]?.text ?? '') : ''} seq={khoSave.n ?? undefined} onClose={() => setKhoSave(null)} onDone={(m) => { setKhoSave(null); toast(m); }} />}
      {khoOpen && <KhoPicker onClose={() => setKhoOpen(false)} onPick={(h) => { setKhoOpen(false); if (ed.current?.insertAtCursor(KEY, chenText(h))) toast(`Đã chèn hình “${h.title}” vào chỗ con trỏ.`); else toast('Không chèn được: bàn nháp đang chỉ đọc.'); }} />}
      {nameDlg && <NameDialog title={nameDlg.kind === 'new' ? 'Bàn nháp mới' : nameDlg.kind === 'rename' ? 'Đổi tên bàn nháp' : 'Lưu thành đề trong Thư viện'} initial={nameDlg.initial} confirmLabel={nameDlg.kind === 'new' ? 'Tạo' : nameDlg.kind === 'rename' ? 'Đổi tên' : 'Lưu thành đề'} hint={nameDlg.kind === 'exam' ? 'Tạo một đề mới trong mục Đề thi, câu chép nguyên văn. Bàn nháp không bị xoá hay đổi.' : undefined} onOk={(n) => void (nameDlg.kind === 'new' ? createDraft(n) : nameDlg.kind === 'rename' ? renameCurrent(n) : saveAsExam(n))} onCancel={() => setNameDlg(null)} />}
      {askDelete && (
        <ConfirmDialog title={`Xoá “${nameOf(ix, ix.active)}”?`} confirmLabel="Xoá bàn nháp" danger onConfirm={() => void deleteCurrent()} onCancel={() => setAskDelete(false)}>
          <p>Toàn bộ nội dung bàn nháp này bị xoá khỏi máy và không lấy lại được. Các bàn nháp khác và ngân hàng không bị ảnh hưởng. Nếu cần giữ, hãy chọn Công cụ → Lưu ra tệp .tex trước.</p>
        </ConfirmDialog>
      )}
      {fixFor && <FixDialog mode={fixFor} text={latest.current} scope={scope} onApply={applyText} onClose={() => setFixFor(null)} />}
      {claudeOpen && <ScratchClaudeId text={latest.current} scan={scanScratch(latest.current)} scope={scope} tax={tax} toast={toast} onApply={applyText} onClose={() => setClaudeOpen(false)} />}
      {replaceOpen && <ScratchReplace text={latest.current} scan={scanScratch(latest.current)} scope={scope} onApply={applyText} onClose={() => setReplaceOpen(false)} />}
      {askClear && (
        <ConfirmDialog title="Xoá toàn bộ nội dung bàn nháp?" confirmLabel="Xoá nội dung" danger onConfirm={clearAll} onCancel={() => setAskClear(false)}>
          <p>Bản nháp được lưu lại sau khi xoá. Muốn lấy lại, bấm Ctrl+Z trong khung soạn trước khi đóng app.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

/** Hộp "Chuẩn hoá" / "Sắp xếp theo ID": chạy trên bản sao, hiện thay đổi, chỉ ghi khi bấm Áp dụng. */
function FixDialog({ mode, text, scope, onApply, onClose }: { mode: 'fix' | 'sort'; text: string; /** các câu đã chọn (null = cả bàn nháp); chỉ áp cho Chuẩn hoá */ scope: ReadonlySet<number> | null; onApply(next: string, what: string): void; onClose(): void }) {
  const { tax } = useTaxonomy();
  const [on, setOn] = useState<Set<string>>(() => new Set(FIX_RULES.filter((r) => r.on).map((r) => r.id)));
  const pk = useMemo(() => (mode === 'fix' && scope ? pickBlocks(text, scanScratch(text), scope) : null), [mode, text, scope]);
  const fix = useMemo(() => (mode === 'fix' ? planFix(pk ? pk.text : text, on) : null), [mode, text, pk, on]);
  /** kết quả ghi lại: với câu đã chọn thì chuẩn hoá TỪNG khối, phần còn lại giữ nguyên */
  const fixOut = (): string => (pk && scope ? mapBlocks(text, scanScratch(text), scope, (b) => planFix(b, on).out) : fix?.out ?? text);
  const sort = useMemo(() => (mode === 'sort' ? planSort(text, tax) : null), [mode, text, tax]);
  const toggle = (id: string) => setOn((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [onClose]);
  const groups = [['ky-thuat', 'Kỹ thuật — không đổi bản in'], ['cong-thuc', 'Công thức — ĐỔI cách in, chỉ chạy bên trong công thức']] as const;
  return (
    <>
      <div className="cfm-scrim" onClick={onClose} />
      <div className="cfm xl-panel tsx-fix" role="dialog" aria-modal="true" aria-label={mode === 'fix' ? 'Chuẩn hoá' : 'Sắp xếp theo ID'}>
        <h3>{mode === 'fix' ? 'Chuẩn hoá nội dung' : 'Sắp xếp theo ID'}</h3>
        <div className="xl-panel-body">
          {fix && (
            <>
              <p className="xl-meta">{scope ? <>Chỉ <b>{scope.size} câu đã chọn</b>. </> : null}HEdu chạy thử trên bản sao và liệt kê các dòng sẽ đổi. Chỉ khi bấm <b>Áp dụng</b> nội dung mới thay đổi (Ctrl+Z hoặc nút Hoàn tác để lấy lại). Không có luật nào xoá chú thích hay đụng vào hình TikZ.</p>
              {groups.map(([g, title]) => (
                <fieldset key={g} className="tsx-rules">
                  <legend>{title}</legend>
                  {FIX_RULES.filter((r) => r.group === g).map((r) => (
                    <label key={r.id} className="sw" title={r.hint}>
                      <input type="checkbox" checked={on.has(r.id)} onChange={() => toggle(r.id)} />
                      {r.label}{on.has(r.id) && fix.perRule[r.id] ? <b className="tsx-n"> · {fix.perRule[r.id]}</b> : null}
                      <small className="sys-hint">{r.hint}</small>
                    </label>
                  ))}
                </fieldset>
              ))}
              <b>{fix.linesChanged ? `${nf.format(fix.linesChanged)} dòng sẽ đổi` : 'Không có dòng nào đổi'}</b>
              {fix.changes.length > 0 && (
                <ol className="tsx-diff">
                  {fix.changes.map((c) => (
                    <li key={c.line}><span className="tsx-ln">dòng {pk ? pk.orig[c.line - 1] ?? c.line : c.line}</span><del>{c.before || ' '}</del><ins>{c.after || ' '}</ins></li>
                  ))}
                  {fix.linesChanged > fix.changes.length && <li className="sys-hint">… và {nf.format(fix.linesChanged - fix.changes.length)} dòng nữa</li>}
                </ol>
              )}
            </>
          )}
          {sort && (sort.ok
            ? <p>Xếp {nf.format(sort.sorted)} câu theo lớp → chương → bài → dạng → mức độ{sort.noId ? `; ${nf.format(sort.noId)} câu chưa có ID hợp lệ để ở cuối` : ''}. Thêm dòng chú thích tiêu đề từng chương. Nội dung từng câu giữ nguyên.{!sort.moved && ' Các câu đã đúng thứ tự.'}</p>
            : <p className="q-warn">{sort.why}</p>)}
        </div>
        <div className="cfm-acts">
          <button type="button" className="btn btn-outline" onClick={onClose}>Huỷ</button>
          {fix && <button type="button" className="btn btn-accent" disabled={!fix.linesChanged} onClick={() => onApply(fixOut(), 'Chuẩn hoá')}>Áp dụng</button>}
          {sort?.ok && <button type="button" className="btn btn-accent" onClick={() => onApply(sort.out, 'Sắp xếp theo ID')}>Sắp xếp</button>}
        </div>
      </div>
    </>
  );
}

/** Hộp đặt tên bàn nháp. */
function NameDialog({ title, initial, confirmLabel, hint, onOk, onCancel }: { title: string; initial: string; confirmLabel: string; hint?: string; onOk(name: string): void; onCancel(): void }) {
  const [v, setV] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  return (
    <ConfirmDialog title={title} confirmLabel={confirmLabel} onConfirm={() => onOk(v)} onCancel={onCancel}>
      <label className="tsx-rf"><span>Tên</span><input ref={ref} value={v} maxLength={60} placeholder="vd. Đề giữa kì 1 — Lớp 12" onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onOk(v); } }} /></label>
      <p className="sys-hint">{hint ?? 'Mỗi bàn nháp lưu riêng trên máy; đổi qua lại ở ô “Bàn nháp” phía trên.'}</p>
    </ConfirmDialog>
  );
}
