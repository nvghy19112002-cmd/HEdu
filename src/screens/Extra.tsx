// Màn Nhập liệu: dán hoặc mở file LaTeX, xem trước rồi nhập hàng loạt vào ngân hàng.
import { ask } from '../components/Ask';
import { collectImages, dirOf } from '../lib/qimages';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CompiledView, FailureBox } from '../components/CompiledView';
import { compileBatch, CATEGORY_ORDER, type Category, type Failure } from '../lib/xemchuan';
import { cancelTikz, isTikzReady } from '../lib/tikz';
import { useApp } from '../app-context';
import { PackagePanel } from '../components/PackagePanel';
import { firstLocation, getTaxonomy, grades, useTaxonomy } from '../lib/curriculum';
import { indexOf, shortName } from '../lib/taxonomy';
import { idFromLatex, idStateOf, summarizeImportIds } from '../lib/importid';
import { LATEX_ID_LABEL, placeWithId, readLatexId } from '../lib/idsync';
import { applyEditsToSource, BATCH_MAX, buildRows, defaultBatchName, perFile, planLots, sourceIssues, tagsFor, type BatchInfo, type ImportSource } from '../lib/importbatch';
import { applyKey, chooseWordFile, importWord, loadAnswerKey, toExTest } from '../lib/wordflow';
import type { AnswerKey } from '../lib/wordkey';
import type { WordQ } from '../lib/wordimport';
import { chooseFiles, chooseFolder, describeScan, encodingSample, IMPORT_LIMITS, readAll, scanSources } from '../lib/importfiles';
import { isDesktop, listen } from '../lib/platform';
import { requestPane } from '../lib/settingsnav';
import { BIG_OP, ensureRestorePoint } from '../lib/dbbackup';
import { draftLocation, optionsOf, suggestDrafts, useByDefault, type DraftIdPick } from '../lib/iddraft';
import { examplesFor, mergeAi, type GanIdRun } from '../lib/ai/tasks/ganidrun';
import { AiAskBar } from '../components/AiAskBar';
import { CONFIDENCE_LABEL, IdSuggester } from '../lib/idsuggest';
import { taxRevision } from '../lib/taxpath';
import { idRowsOf, planDrafts, readIds } from '../lib/importplan';
import { commitRecs, effectiveOf, getRec, makeRec, useIdReview } from '../lib/idreview';
import { decide, effectiveDecision, isFresh, summarizeVerify, usableDecision, verificationSig, verifierFor, verifyId, VERDICT_LABEL, type IdChoice, type IdDecision, type IdVerification, type LevelChoice } from '../lib/idverify';
import { checkQuestion, issueLines, LEVEL_TEXT, worstLevel, type Issue } from '../lib/check';
import { DUP_KIND_LABEL, type DupKind } from '../lib/dup2';
import { analyzeDrafts, bankHitSignature, BLOCKING, defaultDecisions, hitsForTrust, summarize, type AnalyzeResult, type Decision, type DraftHit } from '../lib/dupimport';
import { PairCompare } from '../components/PairCompare';
import { QuestionDrawer } from '../components/QuestionDrawer';
import { seqLabel } from '../lib/id';
import { parseExTest, splitExBlocksAt } from '../lib/extest';
import { questionCode } from '../lib/id';
import { emptyFilters } from '../lib/bankfilter';
import { saveSession } from '../lib/banksession';
import { DEFAULT_SORT } from '../lib/qsort';
import { ImportReportView } from '../components/ImportReportView';
import { LevelMark, QSheet } from '../components/QSheet';
import { QuestionView } from '../components/QuestionView';
import { Stem } from '../components/ExamSlots';
import { IcImport } from '../components/Icons';
import { appendLog, buildReport, loadLog, autoName, whenText, type IdPlace, type ImportReport, type ReportRow } from '../lib/importreport';
import { addMany, flushSave, getState, isLastSaveOk, useBank, type Draft } from '../lib/store';
import { clearImportHandoff, peekImportHandoff, peekImportHandoffDir, peekImportHandoffFrom } from '../lib/importhandoff';
import { TRUST_BLOCK_LABEL, trustBlock, trustTag, type TrustBlock } from '../lib/importtrust';
import { LEVEL_LABEL, LEVELS, TYPE_LABEL, type Level, type Location } from '../lib/types';

function readFile(file: File): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsText(file, 'utf-8'); });
}

export function ImportScreen() {
  const { go, toast } = useApp();
  const { questions } = useBank();
  // Cây đổi ⇒ vẽ lại và đọc lại ID theo cây MỚI (ID từng hợp lệ có thể không còn hợp lệ)
  const taxNow = useTaxonomy().tax;
  const taxRevNow = taxRevision(taxNow);
  const reviewVer = useIdReview();
  const taxIx = useMemo(() => indexOf(taxNow), [taxNow]);
  /** Trạng thái xác minh CÓ HIỆU LỰC của câu trong ngân hàng (căn cứ kiểm chứng không lấy câu chưa phân loại / cần xem lại). */
  const effOf = (q: (typeof questions)[number]) => effectiveOf(q, getRec(q.uid), { ix: taxIx, taxRev: taxRevNow });
  // Nội dung chuyển từ bàn nháp Soạn TeX (nếu có): vào ô dán như dán tay, rồi đi đủ các bước nhập như mọi lần.
  const [fromTex] = useState(() => peekImportHandoff());
  const [handoffFrom] = useState(() => peekImportHandoffFrom());
  const [handoffDir] = useState(() => peekImportHandoffDir());
  const [src, setSrc] = useState(fromTex ?? '');
  const [wordRep, setWordRep] = useState<{ name: string; summary: string; notes: string[] } | null>(null);
  const [wordBusy, setWordBusy] = useState(false);
  const [wordQs, setWordQs] = useState<WordQ[]>([]);
  const [wordKey, setWordKey] = useState<{ key: AnswerKey; code: string } | null>(null);
  useEffect(() => { clearImportHandoff(); }, []);
  // Câu không có ID vào mục "Chưa có ID" (không vào Dạng nào). Giáo viên chỉ chọn Lớp nếu biết; vị trí lưu kèm câu chỉ là chỗ giữ, không hiện, không thành ID.
  const [noIdGrade, setNoIdGrade] = useState<number | null>(null);
  const loc = useMemo<Location>(() => firstLocation(noIdGrade ?? undefined), [noIdGrade, taxNow]); // eslint-disable-line react-hooks/exhaustive-deps
  const [level, setLevel] = useState<Level>('TH');
  const file = useRef<HTMLInputElement>(null);

  // Đọc lại sau khi ngừng gõ 250ms: dán một file vài trăm câu mà đọc ngay từng phím thì treo.
  const [text250, setText250] = useState(fromTex ?? '');
  useEffect(() => {
    const t = setTimeout(() => setText250(src), 250);
    return () => clearTimeout(t);
  }, [src]);

  // ---- Nhiều nguồn (PR N2): nhiều tệp / thư mục; không có nguồn nào ⇒ dùng đoạn dán như cũ ----
  const [srcs, setSrcs] = useState<(ImportSource & { bytes: number })[]>([]);
  const [skip, setSkip] = useState<ReadonlySet<number>>(new Set()); // tệp bị bỏ tick (không nhập)
  const [scanInfo, setScanInfo] = useState<string[]>([]);
  const [readFailed, setReadFailed] = useState<{ name: string; rel: string; message: string }[]>([]);
  /** tệp đọc theo Windows-1258 (đoán) CHƯA được giáo viên xác nhận chữ đúng: không được nhập */
  const [encAsk, setEncAsk] = useState<ReadonlySet<number>>(new Set());
  const [loadProg, setLoadProg] = useState<{ done: number; total: number; phase: string } | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const loadStop = useRef(false);
  const [result, setResult] = useState<{ report: ImportReport; logSaved: boolean } | null>(null);
  /** nhập nhiều lô: các nhóm tệp (mỗi nhóm ≤ BATCH_MAX câu, nguyên tệp) và lô đang làm; giữ trong phiên này */
  const [lots, setLots] = useState<{ list: number[][]; idx: number } | null>(null);
  const [fileF, setFileF] = useState<number | 'all'>('all');
  const [info, setInfo] = useState<BatchInfo>(() => ({ name: defaultBatchName(new Date()), tagFile: true, tagBatch: true, tagFolder: false, extra: '' }));
  const multi = srcs.length > 0;
  const allSources = useMemo<ImportSource[]>(() => (srcs.length ? srcs : [{ name: '', rel: '', text: text250 }]), [srcs, text250]);
  const allRows = useMemo(() => buildRows(allSources), [allSources]);
  const usedRows = useMemo(() => (skip.size ? allRows.filter((r) => !skip.has(r.srcIdx)) : allRows), [allRows, skip]);
  /** lô quá lớn: chưa rà trùng/nhập; giáo viên bỏ tick bớt tệp hoặc chia lô */
  const tooBig = usedRows.length > BATCH_MAX;
  const rows = useMemo(() => (tooBig ? [] : usedRows), [tooBig, usedRows]);
  const fileStats = useMemo(() => perFile(allRows, allSources), [allRows, allSources, taxRevNow]); // eslint-disable-line react-hooks/exhaustive-deps
  /** cảnh báo của bước chuẩn hoá .tex (chỉ bốc \begin{ex}…\end{ex}); nguồn sạch không có */
  const fixes = useMemo(() => sourceIssues(allSources), [allSources]);
  /** khoá của lô hiện tại: đổi nguồn/tick tệp ⇒ làm lại rà soát từ đầu */
  const batchKey = useMemo(() => (multi ? `f|${srcs.map((s) => `${s.name}:${s.text.length}`).join('|')}|${[...skip].sort().join(',')}` : `p|${text250}`), [multi, srcs, skip, text250]);
  /** bỏ tick mọi tệp ngoài lô `k` (tệp Windows-1258 chưa xác nhận vẫn bị loại) */
  const showLot = (list: number[][], k: number) => {
    const keep = new Set(list[k]);
    setSkip(new Set(srcs.map((_, i) => i).filter((i) => !keep.has(i) || encAsk.has(i))));
    setLots({ list, idx: k });
  };
  const lotPlan = useMemo(() => planLots(fileStats.filter((f) => !encAsk.has(f.srcIdx))), [fileStats, encAsk]);
  /** Đọc một tệp Word (nút "Mở file Word" hoặc kéo-thả). */
  const readWord = async (path: string) => {
    setLoadErr(null);
    try {
      setWordBusy(true);
      const r = await importWord(path);
      if (!r.conv.questions.length) { setWordRep(null); setLoadErr('Không tìm thấy câu nào dạng “Câu 1.” trong tệp Word này.'); return; }
      setSrcs([]); setSrc(r.tex); setSrcOpen(false); setWordQs(r.conv.questions); setWordKey(null);
      setWordRep({ name: path.split(/[\\/]/).pop() ?? path, summary: r.summary, notes: r.notes });
    } catch (e) { setLoadErr(e instanceof Error ? e.message : String(e)); } finally { setWordBusy(false); }
  };
  const openWord = async () => {
    setLoadErr(null);
    try {
      const path = await chooseWordFile();
      if (path) await readWord(path);
    } catch (e) { setLoadErr(e instanceof Error ? e.message : String(e)); }
  };
  const openKey = async () => {
    setLoadErr(null);
    try {
      const path = await chooseWordFile();
      if (!path) return;
      setWordBusy(true);
      const key = await loadAnswerKey(path);
      const guess = key.codes.find((c) => (wordRep?.name ?? '').includes(c)) ?? key.codes.find((c) => c !== 'gốc') ?? key.codes[0];
      setWordKey({ key, code: guess });
    } catch (e) { setLoadErr(e instanceof Error ? e.message : String(e)); } finally { setWordBusy(false); }
  };
  const applyWordKey = () => {
    if (!wordKey) return;
    const qs = wordQs.map((q) => ({ ...q }));
    const n = applyKey(qs, wordKey.key, wordKey.code);
    setWordQs(qs); setSrc(qs.map(toExTest).join('\n'));
    setWordRep((r) => (r ? { ...r, notes: [`Đã gắn đáp án mã ${wordKey.code} cho ${n} câu.`, ...r.notes.filter((x) => !x.includes('chưa có đáp án') && !x.includes('shortans'))] } : r));
    setWordKey(null);
  };
  const clearAll = () => { setWordRep(null); setWordQs([]); setWordKey(null); setLots(null); setSrc(''); setSrcs([]); setSkip(new Set()); setEncAsk(new Set()); setScanInfo([]); setReadFailed([]); setFileF('all'); setLoadErr(null); };

  // kéo-thả tệp/thư mục từ Explorer vào màn Nhập liệu (sự kiện của cửa sổ Tauri)
  const [dragOver, setDragOver] = useState(false);
  const dropRef = useRef<(paths: string[]) => void>(() => undefined);
  const dropOk = () => !result && !loadProg && !document.querySelector('.qm, .cfm');
  dropRef.current = (paths) => { if (dropOk()) void loadPaths(paths); };
  // kéo-thả tệp Word: đọc như nút "Mở file Word" (mỗi lần một tệp)
  const wordDropRef = useRef<(path: string) => void>(() => undefined);
  wordDropRef.current = (path) => { if (dropOk() && !wordBusy) void readWord(path); };
  /** Tệp vừa kéo thả hoặc vừa chọn: Word đọc riêng từng tệp, còn lại đọc cả lượt. */
  const openRef = useRef<(paths: string[]) => void>(() => undefined);
  openRef.current = (all) => {
    const isWord = (x: string) => /\.docx?$/i.test(x);
    const words = all.filter(isWord), ps = all.filter((x) => !isWord(x));
    if (!words.length) { if (ps.length) dropRef.current(ps); return; }
    wordDropRef.current(words[0]);
    if (words.length > 1 || ps.length) setLoadErr(`Mỗi lần chỉ đọc một tệp Word: đang đọc “${words[0].split(/[\\/]/).pop()}”, các tệp khác chưa đọc.`);
  };
  useEffect(() => {
    if (!isDesktop()) return;
    const offs: Promise<() => void>[] = [
      listen<unknown>('tauri://drag-enter', () => setDragOver(true)),
      listen<unknown>('tauri://drag-leave', () => setDragOver(false)),
      listen<{ paths?: string[] }>('tauri://drag-drop', (p) => { setDragOver(false); openRef.current(p?.paths ?? []); }),
    ];
    return () => { for (const o of offs) void o.then((f) => f()).catch(() => undefined); };
  }, []);

  const loadPaths = async (paths: string[]) => {
    if (!paths.length || loadProg) return;
    setLoadErr(null); setScanInfo([]); setReadFailed([]);
    loadStop.current = false;
    setLoadProg({ done: 0, total: 0, phase: 'Đang quét tệp' });
    try {
      const sc = await scanSources(paths);
      const lines = describeScan(sc);
      setLoadProg({ done: 0, total: sc.files.length, phase: 'Đang đọc tệp' });
      const r = await readAll(sc.files, { onProgress: (done, total) => setLoadProg({ done, total, phase: 'Đang đọc tệp' }), shouldStop: () => loadStop.current });
      if (r.cancelled) lines.push('Đã dừng đọc theo yêu cầu; chỉ lấy các tệp đã đọc xong.');
      if (!r.read.length) { setLoadErr(r.failed.length ? 'Không đọc được tệp nào (xem lý do bên dưới).' : 'Không có tệp .tex/.txt nào để đọc.'); }
      setScanInfo(lines);
      setReadFailed(r.failed.map((x) => ({ name: x.file.name, rel: x.file.rel, message: x.message })));
      if (r.read.length) {
        setWordRep(null); setWordQs([]); setWordKey(null);   // lời báo và đáp án của tệp Word trước không thuộc lô này
        setSrcs(r.read.map((x) => ({ path: x.file.path, name: x.file.name, rel: x.file.rel, text: x.text, bytes: x.file.bytes })));
        const guess = new Set(r.read.flatMap((x, k) => (x.encoding === 'windows-1258' ? [k] : [])));
        const u16 = r.read.filter((x) => x.encoding === 'utf-16').length;
        if (u16) lines.push(`${u16} tệp lưu dạng UTF-16: đã đọc chính xác (không cần làm gì).`);
        setEncAsk(guess); setSkip(new Set(guess)); setFileF('all'); setInfo((i) => ({ ...i, name: defaultBatchName(new Date()) }));
      }
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : String(e));
    }
    setLoadProg(null);
  };

  // ---- Rà soát trùng: câu mới ↔ kho, câu mới ↔ câu mới trong lô ----
  const [edits, setEdits] = useState<Record<number, string>>({});   // câu mới được giáo viên sửa tại chỗ (không ghi ngược vào ô dán)
  const [userDec, setUserDec] = useState<Record<string, Decision>>({});
  const [ana, setAna] = useState<AnalyzeResult | null>(null);
  const [anaProg, setAnaProg] = useState<{ done: number; total: number; phase: string } | null>(null);
  const [statusF, setStatusF] = useState<'all' | 'new' | 'sure' | 'near' | 'conflict' | 'template' | 'unread' | 'hold' | 'import' | 'skip'>('all');
  const [cmpKey, setCmpKey] = useState<string | null>(null);
  const [editRow, setEditRow] = useState<number | null>(null);
  const [openBank, setOpenBank] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [bulkAsk, setBulkAsk] = useState(false);
  // Đổi lô: chỉ bỏ/tick tệp (cùng các tệp đã đọc) ⇒ GIỮ bản sửa, quyết định trùng, quyết định ID, gợi ý ID, kết quả biên dịch thử
  // bằng cách chuyển theo khoá ổn định "tệp:dòng"; nguồn đổi thật (dán khác, đọc tệp khác) ⇒ làm lại từ đầu và báo số bản sửa bị bỏ.
  const prevBatch = useRef<{ srcs: typeof srcs; keys: string[] } | null>(null);
  const editsN = useRef(0);
  editsN.current = Object.keys(edits).length;
  useEffect(() => {
    const keys = rows.map((r) => `${r.srcIdx}:${r.line}`);
    const prev = prevBatch.current;
    prevBatch.current = { srcs, keys };
    setCmpKey(null); setEditRow(null); setConfirm(false); setSaveErr(null); setBulkAsk(false);
    if (prev && multi && prev.srcs === srcs && keys.length) {
      const at = new Map(keys.map((k, i) => [k, i] as const));
      const to = (i: number) => at.get(prev.keys[i]);
      const move = <T,>(m: Record<number, T>): Record<number, T> => { const n: Record<number, T> = {}; for (const [k, v] of Object.entries(m)) { const j = to(+k); if (j !== undefined) n[j] = v; } return n; };
      setEdits(move); setIdDecs(move); setTex(move);
      setUserDec((u) => { const n: Record<string, Decision> = {}; for (const [k, v] of Object.entries(u)) { const j = to(+k.slice(1)); if (j !== undefined) n[`d${j}`] = v; } return n; });
      setIdPicks((m) => (m ? new Map([...m].flatMap(([i, v]) => { const j = to(i); return j === undefined ? [] : [[j, v] as const]; })) : m));
      setVerifs((m) => new Map([...m].flatMap(([i, v]) => { const j = to(i); return j === undefined ? [] : [[j, v] as const]; })));
      return;
    }
    if (editsN.current) toast(`Nguồn nhập đã đổi nên ${editsN.current} bản sửa tại chỗ đã được bỏ.`);
    setEdits({}); setUserDec({}); setIdPicks(null); setIdDecs({}); setOnlyIdBD(false); setTex({});
  }, [batchKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Gán ID tự động cho câu không có %[ID] hợp lệ (chỉ metadata bản nháp; đổi lớp đích ⇒ gợi ý cũ bỏ)
  const [idPicks, setIdPicks] = useState<Map<number, DraftIdPick> | null>(null);
  /** câu mà AI không đủ căn cứ chọn Dạng: cần giáo viên chọn, nếu không sẽ vào vị trí chung (phải xác nhận trước khi nhập) */
  const [refused, setRefused] = useState<ReadonlySet<number>>(new Set());
  useEffect(() => { if (!idPicks) setRefused(new Set()); }, [idPicks]);
  useEffect(() => { setIdPicks(null); }, [noIdGrade, taxRevNow]);
  const pickIx = useMemo(() => (idPicks ? indexOf(getTaxonomy()) : null), [idPicks]);
  /** Hỏi AI cho các câu đang có gợi ý (câu không có ID): AI dẫn đầu, gợi ý ngân hàng làm bằng chứng. */
  const draftAiJobs = () => {
    const bank = new Map(getState().questions.map((q) => [q.uid, q]));
    return [...(idPicks ?? new Map<number, DraftIdPick>()).entries()].filter(([i, p]) => p.latex === latexOf(i)).map(([i, p]) => ({ key: String(i), latex: p.latex, grade: loc.grade, examples: examplesFor(p.suggestion, bank) }));
  };
  const onDraftAi = (run: GanIdRun) => setIdPicks((m) => {
    if (!m) return m;
    const n = new Map(m);
    for (const [i, p] of m) {
      const ai = run.results.get(String(i));
      if (!ai) continue;
      const mg = mergeAi(p.suggestion, ai);
      const merged = mg.suggestion;
      n.set(i, { ...p, suggestion: merged, formId: useByDefault(merged.confidence) ? merged.best?.formId ?? null : null });
      setRefused((r) => { const x = new Set(r); if (mg.verdict === 'ai-khong-chac') x.add(i); else x.delete(i); return x; });
    }
    return n;
  });
  const latexOf = (i: number) => edits[i] ?? rows[i]?.latex ?? '';
  /** Câu có Dạng đề xuất (★) mà chưa được chọn — để giáo viên nhận cả loạt bằng MỘT thao tác chủ động (không tự tick). */
  const pendingPicks = [...(idPicks ?? new Map<number, DraftIdPick>()).entries()].filter(([i, p]) => !p.formId && !!p.suggestion.best && p.latex === latexOf(i)).length;
  const acceptAllPicks = () => setIdPicks((m) => {
    if (!m) return m;
    const n = new Map(m);
    for (const [i, p] of m) if (!p.formId && p.suggestion.best && p.latex === latexOf(i)) n.set(i, { ...p, formId: p.suggestion.best.formId });
    return n;
  });
  const drafts = useMemo(() => rows.map((r, i) => ({ id: `d${i}`, latex: edits[i] ?? r.latex })), [rows, edits]);
  const draftIds = useMemo(() => new Map(drafts.map((d, i) => [d.id, i] as const)), [drafts]);
  useEffect(() => {
    if (!drafts.length) { setAna(null); setAnaProg(null); return; }
    const sig = { aborted: false };
    setAna(null);
    const t = setTimeout(async () => {
      const r = await analyzeDrafts(drafts, questions, { signal: sig, onProgress: (done, total, phase) => { if (!sig.aborted) setAnaProg({ done, total, phase: phase === 'bank' ? 'Đang đọc ngân hàng' : 'Đang so với ngân hàng và trong file' }); } });
      if (sig.aborted) return;
      setAnaProg(null);
      setAna(r);
    }, edits && Object.keys(edits).length ? 350 : 0);
    return () => { sig.aborted = true; clearTimeout(t); };
  }, [drafts, questions]);
  const anaDone = !!ana && ana.complete;
  const defaults = useMemo(() => defaultDecisions(drafts, ana ? ana.rows : drafts.map(() => undefined)), [drafts, ana]);
  const decOf = (i: number): Decision => userDec[`d${i}`] ?? defaults[`d${i}`] ?? 'hold';
  const decisions = useMemo(() => Object.fromEntries(drafts.map((d, i) => [d.id, userDec[d.id] ?? defaults[d.id] ?? 'hold'])) as Record<string, Decision>, [drafts, defaults, userDec]);
  const sum = useMemo(() => summarize(drafts, ana ? ana.rows : drafts.map(() => undefined), decisions), [drafts, ana, decisions]);
  /** forTrust: bỏ qua bản sao y hệt đứng SAU trong lô (bản sau bị bỏ qua, bản đầu coi như câu mới) */
  const statusOf = (i: number, forTrust = false): { key: typeof statusF; label: string } => {
    const a = ana?.rows[i];
    if (!a) return { key: 'hold', label: 'Chưa phân tích' };
    const hits = forTrust ? hitsForTrust(a, i, (id) => Number(id.slice(1))) : a.hits;
    if (!hits) return { key: 'sure', label: 'Trùng chắc' };
    if (hits.some((h) => h.kind === 'conflict')) return { key: 'conflict', label: 'Mâu thuẫn đáp án' };
    if (hits.some((h) => h.kind === 'raw' || h.kind === 'same')) return { key: 'sure', label: 'Trùng chắc' };
    if (hits.some((h) => h.kind === 'near')) return { key: 'near', label: 'Có thể trùng' };
    if (a.unreadable) return { key: 'unread', label: 'Mã chưa đọc đủ' };
    if (hits.some((h) => h.kind === 'template')) return { key: 'template', label: 'Cùng mẫu khác dữ kiện' };
    return { key: 'new', label: 'Mới' };
  };
  const statusCount = useMemo(() => {
    const c: Record<string, number> = {};
    rows.forEach((_, i) => { const k = statusOf(i).key; c[k] = (c[k] ?? 0) + 1; });
    return c;
  }, [rows, ana]); // eslint-disable-line react-hooks/exhaustive-deps

  // Kiểm tra lỗi xem trước theo từng đợt 15 câu, nhường chỗ cho giao diện giữa các đợt.
  const [baseIssues, setIssues] = useState<(Issue[] | undefined)[]>([]);
  useEffect(() => {
    setIssues(new Array(rows.length));
    if (!rows.length) return;
    let stop = false;
    const acc: (Issue[] | undefined)[] = new Array(rows.length);
    let i = 0;
    let shown = Date.now();
    const step = () => {
      if (stop) return;
      const until = Math.min(i + 15, rows.length);
      for (; i < until; i++) acc[i] = checkQuestion(rows[i].p, rows[i].latex, rows[i].line - 1);
      // vẽ lại tối đa ~3 lần/giây (trước đây vẽ lại cả trang sau MỖI 15 câu ⇒ lô nghìn câu giật)
      const now = Date.now();
      if (i >= rows.length || now - shown >= 300) { shown = now; setIssues(acc.slice()); }
      if (i < rows.length) setTimeout(step, 0);
    };
    const t = setTimeout(step, 0);
    return () => { stop = true; clearTimeout(t); };
  }, [rows]);

  // câu đã sửa tại chỗ: kiểm lại theo bản sửa (kết quả của bản gốc không còn đúng)
  // nhớ theo đúng mã đã kiểm: gõ sửa một câu không làm kiểm lại mọi câu đã sửa khác
  const checkMemo = useRef(new Map<string, Issue[]>());
  const checkOnce = (lx: string, line: number): Issue[] => {
    const k = `${line}|${lx}`;
    let v = checkMemo.current.get(k);
    if (!v) { v = checkQuestion(parseExTest(lx), lx, line); if (checkMemo.current.size > 500) checkMemo.current.clear(); checkMemo.current.set(k, v); }
    return v;
  };
  const editIssues = useMemo(() => new Map(Object.entries(edits).map(([k, lx]) => [+k, checkOnce(lx, (rows[+k]?.line ?? 1) - 1)] as const)), [edits, rows]); // eslint-disable-line react-hooks/exhaustive-deps
  const issues = useMemo(() => (editIssues.size ? baseIssues.map((x, i) => editIssues.get(i) ?? x) : baseIssues), [baseIssues, editIssues]);
  const done = issues.filter(Boolean).length;
  const checking = rows.length > 0 && done < rows.length;
  const worstOf = (i: number) => (issues[i] ? worstLevel(issues[i]!) : null);
  const nErr = issues.filter((x) => x && worstLevel(x) === 'loi').length;
  const nWarn = issues.filter((x) => x && worstLevel(x) === 'canh').length;
  const nFig = issues.filter((x) => x?.some((y) => y.level === 'tin')).length;
  const [onlyBad, setOnlyBad] = useState(false);
  const [openRow, setOpenRow] = useState<number | null>(null);
  const [pkgFilter, setPkgFilter] = useState<{ rows: number[]; key: string } | null>(null);
  const [limit, setLimit] = useState(200);
  // Biên dịch thử bằng TeX Live (Xem chuẩn hàng loạt)
  type Tex = ({ ok: true; ms: number; cached: boolean } | { ok: false; fail: Failure }) & { src: string };
  const [tex, setTex] = useState<Record<number, Tex>>({});
  const [texRun, setTexRun] = useState(false);
  const [texSol, setTexSol] = useState(true);
  const [texOnlyBad, setTexOnlyBad] = useState(false);
  const [exactRow, setExactRow] = useState<number | null>(null);
  const stopRef = useRef({ stop: false });
  useEffect(() => { stopRef.current.stop = true; setTexRun(false); setExactRow(null); }, [batchKey]);
  /** kết quả biên dịch thử còn hiệu lực: đúng mã đang nhập (câu sửa sau khi dịch ⇒ chưa dịch) */
  const texOf = (i: number): Tex | undefined => { const t = tex[i]; return t && t.src === latexOf(i) ? t : undefined; };
  const startTex = async () => {
    const sig = { stop: false };
    stopRef.current = sig;
    setTex({});
    setTexRun(true);
    const lx = rows.map((_, i) => latexOf(i));
    await compileBatch(lx, texSol, {
      signal: sig, preambles: rows.map((r) => r.preamble),
      onEach: (i, r) => { if (!sig.stop) setTex((cur) => ({ ...cur, [i]: r.ok ? { ok: true, ms: r.ms, cached: r.cached, src: lx[i] } : { ok: false, fail: r.fail, src: lx[i] } })); },
    });
    if (stopRef.current === sig) setTexRun(false);
  };
  const stopTex = () => { stopRef.current.stop = true; setTexRun(false); void cancelTikz(); };
  const texLive = rows.map((_, i) => texOf(i)).filter((x): x is Tex => !!x);
  const texDone = texLive.length;
  const texFail = texLive.filter((x) => !x.ok) as { ok: false; fail: Failure }[];
  const texByCat = texFail.reduce<Partial<Record<Category, number>>>((a, x) => ({ ...a, [x.fail.category]: (a[x.fail.category] ?? 0) + 1 }), {});
  const blocks = useMemo(() => rows.map((r) => r.latex), [rows]);
  useEffect(() => { setPkgFilter(null); setLimit(200); setFileF('all'); }, [batchKey]);
  // Kiểm chứng ID có sẵn (PR 1B): trạng thái phải khai báo trước danh sách hiển thị
  const [verifs, setVerifs] = useState<ReadonlyMap<number, IdVerification>>(new Map());
  const [idDecs, setIdDecs] = useState<Record<number, IdDecision>>({});
  const [onlyIdBD, setOnlyIdBD] = useState(false);
  const verifOf = (i: number): IdVerification | undefined => { const v = verifs.get(i); return v && isFresh(v, latexOf(i), taxRevNow) ? v : undefined; };
  /** Quyết định của giáo viên còn hiệu lực: đúng câu, đúng kết quả kiểm (gợi ý + cây) đã xem; không thì phải chọn lại. */
  const idDecOf = (i: number): IdDecision | undefined => effectiveDecision(verifOf(i), idDecs[i]);
  const setChoice = (i: number, choice: IdChoice) => setIdDecs((m) => { const n = { ...m }; const v = verifOf(i); if (v) n[i] = decide(v, choice, m[i] && usableDecision(v, m[i]) ? m[i].level : 'giu'); else delete n[i]; return n; });
  const setLevelChoice = (i: number, lv: LevelChoice) => setIdDecs((m) => { const v = verifOf(i); const d = m[i]; if (!v || !d || !usableDecision(v, d)) return m; return { ...m, [i]: { ...d, level: lv } }; });
  const shownRows = rows
    .map((r, i) => ({ r, i }))
    .filter(({ i }) => !onlyBad || worstOf(i) === 'loi' || worstOf(i) === 'canh')
    .filter(({ r }) => fileF === 'all' || r.srcIdx === fileF)
    .filter(({ i }) => !onlyIdBD || verifOf(i)?.verdict === 'bat-dong')
    .filter(({ i }) => !pkgFilter || pkgFilter.rows.includes(i))
    .filter(({ i }) => !texOnlyBad || texOf(i)?.ok === false)
    .filter(({ i }) => statusF === 'all' || (statusF === 'hold' || statusF === 'import' || statusF === 'skip' ? decOf(i) === statusF : statusOf(i).key === statusF));


  const importCount = sum.importN;
  // ID đọc theo cây HIỆN TẠI cho từng câu (không dùng kết quả đọc cũ lưu trong dòng của lô): cây đổi ⇒ đọc lại
  const idInfo = useMemo(() => readIds(rows.map((r, i) => edits[i] ?? r.latex), taxNow), [rows, edits, taxNow]);
  const fromIdOf = (i: number) => idInfo[i] ?? null;
  const noIdRows = rows.map((_, i) => i).filter((i) => !fromIdOf(i));
  // ---- Kiểm chứng ID có sẵn (PR 1B, quy tắc 15a): ID trong tệp chỉ là bằng chứng cần kiểm chứng, đối chiếu với ngân hàng ----
  const idRows = useMemo(() => idRowsOf(idInfo), [idInfo]);
  const suggesterRef = useRef<{ q: typeof questions; tax: ReturnType<typeof getTaxonomy>; rv: number; s: IdSuggester } | null>(null);
  useEffect(() => {
    setVerifs(new Map());
    if (!idRows.length) return;
    let stop = false;
    const acc = new Map<number, IdVerification>();
    let k = 0;
    const step = () => {
      if (stop) return;
      const tax = taxNow;
      const c = suggesterRef.current;
      const sg = c && c.q === questions && c.tax === tax && c.rv === reviewVer ? c.s : verifierFor(tax, questions, effOf);
      suggesterRef.current = { q: questions, tax, rv: reviewVer, s: sg };
      const until = Math.min(k + 20, idRows.length);
      for (; k < until; k++) {
        const i = idRows[k];
        const latex = edits[i] ?? rows[i].latex;
        const id = idInfo[i];
        if (id) acc.set(i, verifyId(latex, id.loc, sg, `d${i}`));
      }
      setVerifs(new Map(acc));
      if (k < idRows.length) setTimeout(step, 0);
    };
    const t = setTimeout(step, 0);
    return () => { stop = true; clearTimeout(t); };
  }, [idRows, questions, taxNow, reviewVer]); // eslint-disable-line react-hooks/exhaustive-deps
  const vsum = summarizeVerify(idRows, verifOf, idDecOf, (i) => decOf(i) === 'import');
  // Duyệt theo lô nguồn tin cậy: chỉ câu đạt đủ điều kiện (importtrust.ts) mới được đánh dấu "Đã duyệt"
  /** câu đủ điều kiện ĐÚNG LÚC giáo viên xác nhận (null = chưa bật). Lúc ghi chỉ duyệt câu nằm trong tập này VÀ vẫn đủ điều kiện: không bao giờ nhiều hơn số đã hiện */
  const [trust, setTrust] = useState<ReadonlySet<number> | null>(null);
  useEffect(() => { setTrust(null); }, [rows]); // đổi lô (nguồn khác) thì phải xác nhận lại
  const trustOf = (i: number): TrustBlock | null => trustBlock({
    status: statusOf(i, true).key, issues: issues[i], p: edits[i] != null ? parseExTest(latexOf(i)) : rows[i].p,
    idOk: idStateOf(latexOf(i)) === 'ok' && verifOf(i)?.verdict !== 'bat-dong',
  });
  /** chỉ tính khi đã kiểm xong (kiểm câu, kiểm chứng ID): đang kiểm thì số đủ điều kiện chưa chắc */
  const trustReady = anaDone && !checking && vsum.unchecked === 0;
  const trustSum = (() => {
    const ok: number[] = []; const by = new Map<TrustBlock, number>();
    if (!trustReady) return { ok, by };
    rows.forEach((_, i) => { if (decOf(i) !== 'import') return; const b = trustOf(i); if (b) by.set(b, (by.get(b) ?? 0) + 1); else ok.push(i); });
    return { ok, by };
  })();
  const askTrust = async (on: boolean) => {
    if (!on) { setTrust(null); return; }
    if (!trustReady) return;
    const tag = trustTag(info.name, new Date());
    if (await ask({ title: 'Lô này lấy từ nguồn đã kiểm?', ok: 'Đúng, đánh dấu đã duyệt', text: `Chỉ chọn khi đề lấy từ nguồn tin được: đề Sở, sách, bộ đề đã rà.\n\nHEdu sẽ đánh dấu “Đã duyệt” cho ${trustSum.ok.length} câu đủ điều kiện: câu mới (không trùng), mã không lỗi, xem trước dựng chuẩn, đọc chắc được đáp án, ID hợp lệ và không bất đồng. Các câu còn lại giữ “Chưa kiểm tra”.\n\nMọi câu được duyệt mang nhãn “${tag}”: lọc theo nhãn này trong Ngân hàng để xem lại hoặc đưa cả lô về “Chưa kiểm tra”.` })) setTrust(new Set(trustSum.ok));
  };
  // ---- Hiển thị: ô mã LaTeX hay danh sách rà soát ----
  const [srcOpen, setSrcOpen] = useState(false); // đang gõ trong ô mã thì ở lại đó; dán cả đề hay mở tệp thì sang rà soát
  const pasting = useRef(false);
  const showSrc = !multi && (!rows.length || srcOpen);
  const [sideOpen, setSideOpen] = useState(false); // cửa sổ hẹp: cột phải mở bằng nút
  const [recent, setRecent] = useState<{ at: number; name: string; imported: number; batchTag?: string }[]>([]);
  useEffect(() => { let off = false; void loadLog().then((l) => { if (!off) setRecent([...l].sort((a, b) => b.at - a.at).slice(0, 8)); }); return () => { off = true; }; }, [result]);
  const showBatch = (tag: string) => { saveSession({ f0: { ...emptyFilters(), tag, all: true }, text: '', wide: false, sort: DEFAULT_SORT, page: 0 }); go({ screen: 'bank' }); };
  /** Lô nào còn câu trong kho thì bấm được để xem lại câu của lô đó. */
  const liveTags = useMemo(() => new Set(questions.flatMap((q) => q.tags ?? [])), [questions]);
  const canImport = anaDone && !checking && sum.holdN === 0 && importCount > 0 && vsum.unchecked === 0;
  /** Câu có ID nhưng không dùng được: "%[2D1H1] — Mã thiếu Dạng" (lý do từ bộ đọc chung). */
  const headIdNote = (latex: string): string | null => {
    const r = readLatexId(latex, getTaxonomy());
    return r.raw && r.state !== 'hop-le' ? `%[${r.raw}] — ${LATEX_ID_LABEL[r.state]}` : null;
  };
  const runIdSuggest = () => {
    if (noIdGrade == null) return;
    const tax = getTaxonomy();
    setIdPicks(suggestDrafts(noIdRows.map((i) => ({ index: i, latex: latexOf(i) })), new IdSuggester(tax, getState().questions), noIdGrade));
  };
  const setPick = (i: number, formId: string | null) => { if (formId) setRefused((r) => { if (!r.has(i)) return r; const x = new Set(r); x.delete(i); return x; }); setIdPicks((m) => { if (!m?.has(i)) return m; const n = new Map(m); n.set(i, { ...m.get(i)!, formId }); return n; }); };
  /** Vị trí của câu không có ID: gợi ý đã chọn (nếu còn hợp lệ) hoặc vị trí chung. */
  const draftLocOf = (i: number) => { const tax = getTaxonomy(); return draftLocation(idPicks?.get(i), latexOf(i), indexOf(tax), taxRevision(tax), loc); };
  /** Dựng bản ghi sẽ lưu theo cây HIỆN TẠI (logic ở importplan.ts, có test). Không ghi được nhất quán ⇒ lỗi, không ghi gì. */
  const buildDrafts = (verOf: (i: number) => IdVerification | undefined) => planDrafts({
    latexes: rows.map((_, i) => latexOf(i)), importing: (i) => decOf(i) === 'import', ids: idInfo, ver: verOf, decision: (i) => idDecs[i],
    noId: (i) => draftLocOf(i), commonLoc: loc, commonLevel: level, tags: (i) => tagsFor(rows[i], info), tax: taxNow, preambles: (i) => rows[i].preamble,
  });
  /** Câu sẽ nhập mà AI từ chối chọn Dạng và giáo viên chưa chọn ⇒ sẽ vào vị trí chung: phải xác nhận rõ */
  const idSum = summarizeImportIds(rows.map((_r, i) => idStateOf(latexOf(i))), (i) => decOf(i) === 'import', (i) => draftLocOf(i).suggested);
  /** Báo cáo của lô vừa nhập (dựng ngay sau addMany, trước khi xoá nội dung đang xem). */
  const pendingReport = useRef<ImportReport | null>(null);
  const makeReport = (added: { uid: string; seq: number }[], restorePoint: boolean): ImportReport => {
    let k = 0;
    const rr: ReportRow[] = rows.map((r, i) => {
      const dec = decOf(i);
      const st = idStateOf(latexOf(i));
      const key = statusOf(i).key;
      const vv = st === 'ok' ? verifOf(i) : undefined;
      const idPlaceOk: IdPlace = vv?.verdict === 'khop' ? 'ma-khop' : vv?.verdict === 'bat-dong' ? (idDecOf(i)?.choice === 'goi-y' ? 'ai' : idDecOf(i)?.choice === 'chung' ? 'vi-tri-chung' : idDecOf(i)?.choice === 'giu' ? 'ma-giu-tay' : 'ma-cho') : 'ma-chua-kiem-chung';
      const place: IdPlace | undefined = dec !== 'import' ? undefined : st === 'ok' ? idPlaceOk : draftLocOf(i).suggested ? 'ai' : 'vi-tri-chung';
      const q = dec === 'import' ? added[k++] : undefined;
      const w = issues[i] ? worstLevel(issues[i]!) : null;
      return {
        file: r.file, rel: r.rel, line: r.line, decision: dec === 'import' ? 'import' : ['sure', 'near', 'conflict'].includes(key) ? 'skip-dup' : 'skip-user',
        reason: dec === 'import' ? (key === 'new' ? 'Mới' : ['sure', 'near', 'conflict'].includes(key) ? statusOf(i).label + ' (bạn giữ lại)' : statusOf(i).label) : statusOf(i).label,
        idState: st, idPlace: place, preview: w === 'loi' || w === 'canh' ? w : '', tex: texOf(i) ? (texOf(i)!.ok ? 'ok' : 'loi') : '', uid: q?.uid, seq: q?.seq,
      };
    });
    const rep = buildReport({ at: Date.now(), name: info.name, batchTag: info.tagBatch && info.name.trim() ? `Lô: ${info.name}` : undefined, paste: !multi, restorePoint, rows: rr, warnings: readFailed.map((f) => `Không đọc được tệp ${f.rel ? f.rel + '/' : ''}${f.name}: ${f.message}`) });
    pendingReport.current = rep;
    return rep;
  };
  const finish = async (report: ImportReport | null) => {
    if (!report) { clearAll(); go({ screen: 'bank' }); return; }
    const logSaved = await appendLog(report);
    // còn lô sau: giữ nguyên các tệp đã đọc, chỉ hiện báo cáo lô vừa xong kèm nút "Tiếp lô sau"
    if (lots && lots.idx < lots.list.length - 1) { setResult({ report, logSaved }); return; }
    clearAll();
    setResult({ report, logSaved });
  };
  /** Bước cuối: rà soát LẠI theo kho hiện hành (chống kho đổi sau lúc xem), rồi mới ghi. */
  const commit = async () => {
    setConfirm(false);
    if (!ana || vsum.unchecked > 0) return;
    if (taxRevision(getTaxonomy()) !== taxRevNow) { toast('Cây chương trình vừa đổi nên HEdu đã đọc lại ID theo cây mới. Xem lại rồi bấm Nhập một lần nữa.'); return; }
    const fresh = await analyzeDrafts(drafts, getState().questions);
    if (!fresh.complete || bankHitSignature(fresh.rows) !== bankHitSignature(ana.rows)) {
      setAna(fresh);
      toast('Ngân hàng vừa có thay đổi nên HEdu đã rà soát lại. Xem lại các câu nghi trùng rồi bấm Nhập một lần nữa.');
      return;
    }
    // Kiểm chứng ID LẠI ngay trước khi ghi (kho, cây hoặc câu có thể đã đổi): dấu kết quả phải trùng với lúc giáo viên xem và quyết định.
    const tax = getTaxonomy();
    const sg = verifierFor(tax, getState().questions, effOf);
    const freshVer = new Map<number, IdVerification>();
    for (const i of idRows) { const lx = latexOf(i); const id = idFromLatex(lx, tax); if (id) freshVer.set(i, verifyId(lx, id.loc, sg, `d${i}`)); }
    const moved = idRows.filter((i) => decOf(i) === 'import' && (!freshVer.get(i) || !verifOf(i) || verificationSig(freshVer.get(i)!) !== verificationSig(verifOf(i)!)));
    if (moved.length) {
      setVerifs(freshVer);
      toast(`Ngân hàng hoặc cây chương trình vừa đổi nên kết quả kiểm chứng ID của ${moved.length} câu đã thay đổi. HEdu đã kiểm lại: xem lại các câu bất đồng (quyết định cũ của bạn cho các câu đó bị bỏ) rồi bấm Nhập một lần nữa.`);
      return;
    }
    const built = buildDrafts((i) => freshVer.get(i));
    if ('error' in built) { toast(`Chưa ghi gì. ${built.error}`); return; }
    // Ảnh tệp (PNG/JPG) cạnh tệp .tex: chép vào kho ảnh và gắn vào từng câu; không tìm thấy thì vẫn nhập câu và báo
    const impIdx = rows.map((_, i) => i).filter((i) => decOf(i) === 'import');
    const imgRes = await collectImages(impIdx.map((i) => ({ latex: latexOf(i), dir: dirOf(allSources[rows[i].srcIdx]?.path) ?? (src === fromTex ? handoffDir : null) }))).catch(() => null);
    if (imgRes) built.drafts.forEach((d, k) => { const im = imgRes.images[k]; if (im) built.drafts[k] = { ...d, images: im }; });
    if (imgRes?.missing.length) toast(`Có ${imgRes.missing.length} ảnh câu nhắc tới mà không thấy cạnh tệp .tex (${imgRes.missing.slice(0, 3).map((m) => m.name).join(', ')}${imgRes.missing.length > 3 ? '…' : ''}). Câu vẫn được nhập; chép ảnh vào cạnh tệp rồi nhập lại nếu cần.`);
    // Duyệt theo lô: thứ tự bản ghi = thứ tự các câu được nhập; kiểm lại điều kiện ngay lúc ghi
    let approvedN = 0;
    if (trust) {
      const tag = trustTag(info.name, new Date());
      let k = 0;
      rows.forEach((_, i) => {
        if (decOf(i) !== 'import') return;
        const d = built.drafts[k];
        if (d && trust.has(i) && trustOf(i) === null) { built.drafts[k] = { ...d, review: 'approved', tags: d.tags.includes(tag) ? d.tags : [...d.tags, tag] }; approvedN++; }
        k++;
      });
    }
    // SQLite: nhập hàng loạt (từ 20 câu) tự chụp điểm khôi phục trước; không chụp được thì KHÔNG nhập
    const rp = await ensureRestorePoint('nhap-hang-loat', sum.importN >= BIG_OP);
    if (!rp.ok) { setSaveErr(null); toast(rp.message); return; }
    const added = addMany(built.drafts);
    // Trạng thái xác minh (tệp phụ). Thiếu/ghi lỗi chỉ làm câu thành "chưa xác minh" (an toàn), không làm sai dữ liệu câu.
    const recsToSave = added.map((qq, k) => [qq.uid, makeRec(qq, { form: built.meta[k].form, src: built.meta[k].src, taxRev: taxRevNow, unclassified: built.meta[k].unclassified, ...(noIdGrade != null ? { lop: noIdGrade } : {}), ...(built.meta[k].why ? { why: built.meta[k].why } : {}), ...(built.meta[k].orig ? { orig: built.meta[k].orig } : {}), ...(built.meta[k].prop ? { prop: built.meta[k].prop } : {}) })] as const);
    const report = makeReport(added, rp.taken);
    await flushSave();
    const reviewSaved = await commitRecs(recsToSave);
    if (!reviewSaved) toast('Đã nhập câu, nhưng chưa lưu được trạng thái xác minh ID: các câu này sẽ hiện là “chưa xác minh”.');
    if (!isLastSaveOk()) {
      setSaveErr(`Đã đưa ${added.length} câu vào ngân hàng trong phiên này nhưng CHƯA ghi được xuống đĩa. Đừng đóng app. Nội dung dán vẫn được giữ lại; các câu đã thêm sẽ hiện là “trùng chắc”, nên thử lại không bị nhân đôi.`);
      return;
    }
    toast(`Đã nhập ${added.length} câu, bỏ qua ${sum.skipN} câu.${approvedN ? ` Đã duyệt theo lô ${approvedN} câu.` : ''}`);
    finish(report);
  };
  /** Chỉ khi nhập bằng ô dán: ghi mọi bản sửa tại chỗ vào chính ô dán (nhập nhiều tệp thì không có ô dán để ghi). */
  const writeEditsBack = () => {
    const list = Object.entries(edits).map(([k, lx]) => ({ line: rows[+k].line, oldLatex: rows[+k].latex, newLatex: lx }));
    if (!list.length) return;
    const r = applyEditsToSource(src, list);
    if (!r.applied) { toast('Không ghi được: ô dán đã đổi so với lúc nạp nên không còn khớp các câu đã sửa.'); return; }
    setSrc(r.text);
    setEdits({});
    toast(r.skipped.length ? `Đã ghi ${r.applied} bản sửa về ô dán; ${r.skipped.length} câu (dòng ${r.skipped.join(', ')}) không còn khớp nên giữ ở dạng sửa tại chỗ.` : `Đã ghi ${r.applied} bản sửa về ô dán.`);
  };
  const retrySave = async () => { await flushSave(); if (isLastSaveOk()) { setSaveErr(null); toast('Đã ghi xuống đĩa.'); finish(pendingReport.current); } };
  const setDec = (i: number, d: Decision) => setUserDec((u) => ({ ...u, [`d${i}`]: d }));
  const sureRows = rows.map((_, i) => i).filter((i) => statusOf(i).key === 'sure' && decOf(i) !== 'skip');
  const hitLabel = (h: DraftHit): string => {
    if (h.with === 'bank') { const q = questions.find((x) => x.uid === h.other); return `Câu ${q ? seqLabel(q.seq) : '(đã xoá)'} trong ngân hàng`; }
    const j = draftIds.get(h.other); return `Câu ${j != null ? j + 1 : '?'} trong ${j != null && multi ? `tệp ${rows[j].file}` : 'file'}${j != null ? ` (dòng ${rows[j].line})` : ''}`;
  };
  /** Mức độ câu sẽ mang khi nhập (theo mã, hoặc ô Mức độ chung). */
  const levelOf = (i: number): Level => { const id = fromIdOf(i); const d = idDecOf(i); return id && !(d && (d.choice === 'goi-y' || d.choice === 'chung') && d.level === 'chung') ? id.level : level; };
  const review = !result && !showSrc;
  const used = srcs.filter((_, k) => !skip.has(k));
  const subName = multi ? (used.length === 1 ? used[0].name : `${used.length} tệp`) : wordRep ? wordRep.name : 'Mã đã dán';
  const isDecTab = statusF === 'import' || statusF === 'hold' || statusF === 'skip';
  const filtering = statusF !== 'all' || onlyBad || onlyIdBD || texOnlyBad || !!pkgFilter || fileF !== 'all';
  const stepNow = result ? 4 : !rows.length ? 0 : confirm ? 3 : anaDone ? 2 : 1;
  const pickFiles = () => { if (isDesktop()) void chooseFiles('Chọn tệp .tex, .txt hoặc .docx').then((ps) => openRef.current(ps)); else file.current?.click(); };
  const drop = (
      <button type="button" className={`nd-drop${dragOver ? ' over' : ''}`} disabled={!!loadProg} onClick={pickFiles}>
        <IcImport size={20} />
        <span><b>{isDesktop() ? 'Kéo thả hoặc bấm để chọn tệp' : 'Mở file .tex'}</b><small>{isDesktop() ? 'Một hay nhiều tệp .tex, .docx hoặc cả thư mục' : 'Tệp .tex hoặc .txt'}</small></span>
      </button>
  );
  const dropZone = (
    <>
      {drop}
      <div className="head-actions nd-pickers">
        {isDesktop() && <button type="button" className="btn btn-sm" disabled={!!loadProg} onClick={() => { void chooseFolder().then((d) => (d ? loadPaths([d]) : undefined)); }}>Chọn thư mục…</button>}
        <button type="button" className="btn btn-sm nd-quiet" disabled={wordBusy || !!loadProg || !isDesktop()} title={isDesktop() ? 'Đọc đề Word (.docx, .doc) kể cả công thức MathType, đổi sang ex_test' : 'Chỉ có trong bản cài trên Windows'} onClick={() => { void openWord(); }}>{wordBusy ? 'Đang đọc Word…' : 'Mở file Word'}</button>
        {multi && <button type="button" className="btn btn-sm btn-danger-soft" disabled={!!loadProg} onClick={clearAll}>Bỏ các tệp, quay lại dán trực tiếp</button>}
      </div>
    </>
  );

  return (
    <div className="nd">
      <header className="page-head te-head dt-head nd-head">
        <div className="te-title"><h1>Nhập đề</h1>{!result && usedRows.length > 0 && <span className="te-sub nd-sub" title={subName}>{subName}, {usedRows.length.toLocaleString('vi-VN')} câu</span>}</div>
        <ol className="nd-steps" aria-label="Các bước nhập">
          {['Chọn tệp', 'Chọn vị trí', 'Rà soát', 'Nhập xong'].map((t, k) => (
            <li key={t} aria-current={k === stepNow ? 'step' : undefined} className={k < stepNow ? 'done' : undefined}><i>{k < stepNow ? '✓' : k + 1}</i>{t}</li>
          ))}
        </ol>
        <div className="head-actions nd-go">
          {!result && <button type="button" className="btn nd-side-b" aria-expanded={sideOpen} onClick={() => setSideOpen((x) => !x)}>{rows.length ? 'Tệp và vị trí' : 'Nhập gần đây'}</button>}
          {!result && rows.length > 0 && (anaDone && !checking && sum.holdN > 0
            ? <button type="button" className="btn btn-accent" onClick={() => { setSrcOpen(false); setStatusF('hold'); }}>Còn {sum.holdN} câu cần bạn xem</button>
            : <button type="button" className="btn btn-accent" disabled={!canImport || !!saveErr} onClick={() => setConfirm(true)}>{checking || !anaDone ? 'Đang kiểm tra…' : vsum.unchecked > 0 ? 'Đang kiểm chứng ID…' : `Nhập ${importCount} câu`}</button>)}
        </div>
      </header>
      {result && (
        <div className="nd-body"><div className="nd-card nd-scroll nd-result">
      {result && lots && lots.idx < lots.list.length - 1 && (
        <div className="note" role="status"><div className="note-body">
          <b>Xong lô {lots.idx + 1} / {lots.list.length}.</b>
          <span>Lô tiếp theo có {lots.list[lots.idx + 1].length} tệp. HEdu sẽ rà soát lại từ đầu (trùng với các câu vừa nhập, ID, xem trước) trước khi nhập. Muốn dừng ở đây thì bấm Đóng; các lô sau không nhập.</span>
          <div className="head-actions"><button type="button" className="btn btn-accent" onClick={() => { showLot(lots.list, lots.idx + 1); setResult(null); }}>Tiếp lô {lots.idx + 2} / {lots.list.length} →</button></div>
        </div></div>
      )}
          <ImportReportView report={result.report} full logSaved={result.logSaved} onBank={() => { setResult(null); go({ screen: 'bank' }); }} onShowBatch={result.report.batchTag ? () => { const t = result.report.batchTag!; setResult(null); showBatch(t); } : undefined} onClose={() => { setResult(null); if (lots) clearAll(); }} />
        </div></div>
      )}
      {!result && <div className="nd-body">
        <section className={`nd-card nd-main${dragOver ? ' over' : ''}`} aria-label={showSrc ? 'Mã LaTeX' : 'Rà soát câu'} onClick={() => setSideOpen(false)}>
          {(rows.length > 0 || multi) && (
            <div className="nd-tabs" role="group" aria-label="Kế hoạch nhập (bấm để lọc)">
              {([['all', 'Tất cả', rows.length], ['import', 'Sẽ thêm', sum.importN], ['hold', 'Cần bạn xem', sum.holdN], ['skip', 'Bỏ qua', sum.skipN]] as const).map(([k, label, n]) => (
                <button key={k} type="button" aria-pressed={review && statusF === k} onClick={() => { setSrcOpen(false); setStatusF(k); }}>{label}{(k === 'all' || anaDone) && <span className={`nd-num nd-${k}${n ? '' : ' zero'}`}>{n.toLocaleString('vi-VN')}</span>}</button>
              ))}
              {!multi && <button type="button" className="nd-src-tab" aria-pressed={showSrc} onClick={() => setSrcOpen(true)}>Mã LaTeX</button>}
            </div>
          )}
          <div className="nd-scroll">
            <div className="nd-notes">
      {fromTex && !multi && !result && src === fromTex && (
        <div className="note" role="status"><div className="note-body nd-from">
          {handoffFrom === 'ocr'
            ? <span>Các câu dưới đây vừa <b>đọc từ PDF/ảnh</b> bằng Gemini. Nhập đủ các bước như mọi lần: rà trùng, kiểm ID, xem lại rồi mới ghi vào ngân hàng; câu còn <b>Cần xác minh</b> sẽ mang nhãn Chưa duyệt.</span>
            : <span>Các câu dưới đây lấy từ bàn nháp <b>Soạn TeX</b> (bàn nháp vẫn còn nguyên, nhập xong không bị xoá). Nhập đủ các bước như mọi lần: rà trùng, kiểm ID, xem lại rồi mới ghi vào ngân hàng.</span>}
          <button type="button" className="btn btn-sm" onClick={() => go({ screen: handoffFrom === 'ocr' ? 'docde' : 'tex' })}>{handoffFrom === 'ocr' ? 'Về Đọc đề' : 'Về Soạn TeX'}</button>
        </div></div>
      )}
            {saveErr && (
              <div className="dup-err" role="alert">
                <b>Chưa ghi được dữ liệu.</b> {saveErr}
                <div className="head-actions"><button type="button" className="btn btn-sm btn-accent" onClick={retrySave}>Thử ghi lại</button></div>
              </div>
            )}
          {wordRep && (
            <div className="note" role="status" style={{ marginTop: 8 }}>
              <div className="note-body">
                <b>Đã đọc “{wordRep.name}”.</b> {wordRep.summary}
                {wordRep.notes.length > 0 && <ul style={{ margin: '6px 0 0 18px' }}>{wordRep.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
                <span>Xem lại bên dưới trước khi nhập vào ngân hàng.</span>
                <div className="head-actions" style={{ marginTop: 6 }}>
                  <button type="button" className="btn btn-sm" disabled={wordBusy} onClick={() => { void openKey(); }}>Gắn đáp án từ tệp Word…</button>
                  {wordKey && <>
                    <label>Mã đề <select className="xl-in" value={wordKey.code} onChange={(e) => setWordKey({ ...wordKey, code: e.target.value })}>{wordKey.key.codes.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
                    <button type="button" className="btn btn-sm btn-accent" onClick={applyWordKey}>Gắn đáp án mã {wordKey.code}</button>
                  </>}
                </div>
              </div>
            </div>
          )}
          {loadProg && (
            <div className="chk-sum">
              <span className="chk-pill" role="status">{loadProg.phase}{loadProg.total ? ` ${loadProg.done}/${loadProg.total}` : ''}…</span>
              <button type="button" className="btn btn-sm btn-outline" onClick={() => { loadStop.current = true; }}>Dừng</button>
            </div>
          )}
          {loadErr && <div className="note bad" role="alert"><div className="note-body"><b>Chưa nạp được tệp</b><span>{loadErr}</span></div></div>}
          {scanInfo.map((t) => <span key={t} className="sys-hint">{t}</span>)}
          {readFailed.length > 0 && (
            <div className="note warn" role="status"><div className="note-body"><b>{readFailed.length} tệp không đọc được (không ảnh hưởng các tệp khác)</b>
              <ul className="imp-fail">{readFailed.slice(0, 8).map((f) => <li key={`${f.rel}/${f.name}`}><span className="mono">{f.rel ? `${f.rel}/` : ''}{f.name}</span>: {f.message}</li>)}{readFailed.length > 8 && <li>… và {readFailed.length - 8} tệp khác.</li>}</ul></div></div>
          )}
          {encAsk.size > 0 && (
            <div className="note warn" role="status"><div className="note-body">
              <b>{encAsk.size} tệp không phải UTF-8: HEdu đã đọc THỬ theo bảng mã Windows-1258</b>
              <span>Xem chữ mẫu. Đúng tiếng Việt thì bấm “Chữ đúng, nhập tệp này”. Chữ lạ (ví dụ “Cho hµm sè”) là tệp TCVN3/VNI: đừng nhập, hãy chuyển sang UTF-8 bằng Unikey (Công cụ chuyển mã) rồi mở lại. Tệp chưa xác nhận sẽ không được nhập.</span>
              <ul className="enc-ask">{[...encAsk].map((k) => (
                <li key={k}>
                  <span className="mono">{srcs[k]?.rel ? `${srcs[k].rel}/` : ''}{srcs[k]?.name}</span>
                  {encodingSample(srcs[k]?.text ?? '').map((t, j) => <q key={j}>{t}</q>)}
                  <button type="button" className="btn btn-sm" onClick={() => { setEncAsk((s) => { const n = new Set(s); n.delete(k); return n; }); setSkip((s) => { const n = new Set(s); n.delete(k); return n; }); }}>Chữ đúng, nhập tệp này</button>
                </li>
              ))}</ul>
            </div></div>
          )}
          {multi && (
            <div className="aid-scroll aid-scroll-sm" aria-label="Theo tệp">
              <table className="aid-table">
                <thead><tr><th>Nhập</th><th>Tệp</th><th>Số câu</th><th>ID đúng</th><th>Thiếu Dạng</th><th>ID sai</th><th>Không ID</th>{anaDone && <th>Nghi trùng</th>}</tr></thead>
                <tbody>
                  {fileStats.map((f) => {
                    const dup = anaDone ? rows.reduce((n, r, i) => (r.srcIdx === f.srcIdx && ['sure', 'near', 'conflict'].includes(statusOf(i).key) ? n + 1 : n), 0) : 0;
                    return (
                      <tr key={f.srcIdx} className={skip.has(f.srcIdx) ? '' : 'is-on'}>
                        <td><input type="checkbox" checked={!skip.has(f.srcIdx)} disabled={encAsk.has(f.srcIdx)} title={encAsk.has(f.srcIdx) ? 'Xác nhận bảng mã ở khung phía trên trước' : undefined} aria-label={`Nhập tệp ${f.name}`} onChange={(e) => setSkip((s) => { const n = new Set(s); if (e.target.checked) n.delete(f.srcIdx); else n.add(f.srcIdx); return n; })} /></td>
                        <td className="aid-q"><span className="mono">{f.rel ? `${f.rel}/` : ''}{f.name}</span>{f.blocks === 0 && <small className="aid-bad">0 câu (không có \begin{'{ex}'}…\end{'{ex}'})</small>}</td>
                        <td>{f.blocks}</td><td>{f.idOk}</td><td>{f.idNoForm}</td><td>{f.idInvalid}</td><td>{f.idMissing}</td>{anaDone && <td>{skip.has(f.srcIdx) ? '—' : dup}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {fixes.length > 0 && (
            <div className="note warn" role="status"><div className="note-body">
              <b>Chuẩn hoá: chỉ nạp các khối \begin{'{ex}'}…\end{'{ex}'} hoàn chỉnh — {fixes.reduce((n, f) => n + f.issues.length, 0)} chỗ đã được bỏ qua</b>
              <ul className="enc-ask">{fixes.slice(0, 8).map((f) => (
                <li key={f.srcIdx}>
                  {f.name && <span className="mono">{f.rel ? `${f.rel}/` : ''}{f.name}</span>}
                  {f.issues.slice(0, 4).map((x, j) => <small key={j} className="aid-bad">{x.line ? `dòng ${x.line}: ` : ''}{x.message}</small>)}
                  {f.issues.length > 4 && <small>… và {f.issues.length - 4} chỗ khác</small>}
                </li>
              ))}</ul>
              {fixes.length > 8 && <span>… và {fixes.length - 8} tệp khác.</span>}
              <span>Khối thiếu \end{'{ex}'} hay nằm trong chú thích % không vào ngân hàng; sửa tệp nguồn rồi mở lại nếu cần những câu đó.</span>
            </div></div>
          )}
          {tooBig && (
            <div className="note bad" role="alert"><div className="note-body"><b>Lô có {usedRows.length.toLocaleString('vi-VN')} câu — vượt giới hạn {BATCH_MAX.toLocaleString('vi-VN')} câu mỗi lô</b>
              <span>HEdu có thể tự chia thành {lotPlan.lots.length} lô (mỗi lô tối đa {BATCH_MAX.toLocaleString('vi-VN')} câu, không tách tệp), nhập lần lượt; mỗi lô vẫn được rà soát và có điểm khôi phục riêng.{lotPlan.tooBig.length > 0 && ` ${lotPlan.tooBig.length} tệp tự nó đã quá ${BATCH_MAX.toLocaleString('vi-VN')} câu nên không chia được: hãy tách tệp đó.`} Hoặc bỏ tick bớt tệp ở bảng trên.</span>
              {lotPlan.lots.length > 1 && <div className="head-actions"><button type="button" className="btn btn-accent" onClick={() => showLot(lotPlan.lots, 0)}>Chia tự động thành {lotPlan.lots.length} lô</button></div>}</div></div>
          )}
          {lots && !tooBig && (
            <div className="note" role="status"><div className="note-body">
              <b>Đang nhập theo lô: lô {lots.idx + 1} / {lots.list.length} ({lots.list[lots.idx].length} tệp)</b>
              <span>Nhập xong lô này, HEdu hiện báo cáo và nút sang lô tiếp theo.</span>
              <div className="head-actions"><button type="button" className="btn btn-sm" onClick={() => { setLots(null); setSkip(new Set(encAsk)); }}>Bỏ chia lô</button></div>
            </div></div>
          )}
            </div>
            <input ref={file} type="file" accept=".tex,.txt" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setSrc(await readFile(f)); setSrcOpen(false); } e.target.value = ''; }} />
            {showSrc && (
              <div className="nd-src">
                {!rows.length && <>{drop}
                  <div className="nd-ways">
                    {isDesktop() && <button type="button" disabled={!!loadProg} onClick={() => { void chooseFolder().then((d) => (d ? loadPaths([d]) : undefined)); }}><b>Cả thư mục…</b><small>Lấy mọi tệp đề trong thư mục</small></button>}
                    <button type="button" disabled={wordBusy || !!loadProg || !isDesktop()} onClick={() => { void openWord(); }}><b>{wordBusy ? 'Đang đọc Word…' : 'Đề Word…'}</b><small>{isDesktop() ? 'Giữ cả công thức MathType' : 'Chỉ có trong bản cài trên Windows'}</small></button>
                    <button type="button" disabled={!!loadProg} onClick={() => go({ screen: 'docde' })}><b>Đề PDF hoặc ảnh</b><small>Chép lại thành câu ở màn Đọc đề</small></button>
                  </div>
                  <h2 className="nd-h">Hoặc dán mã LaTeX</h2></>}
                <textarea value={src} onPaste={(e) => { const t = e.currentTarget; pasting.current = !src.trim() || t.selectionEnd - t.selectionStart >= src.length; }} onChange={(e) => { setSrcOpen(!pasting.current); pasting.current = false; setSrc(e.target.value); }} placeholder={'\\begin{ex}%[2D1N1-1]\n  Đề bài ...\n  \\choice\n  {\\True A}{B}{C}{D}\n\\end{ex}'} aria-label="Mã LaTeX cần nhập" spellCheck={false} />
                <div className="nd-src-foot">
                  <span className="sys-hint">Mỗi câu nằm trong <span className="mono">\begin{'{ex}'} … \end{'{ex}'}</span>. Câu có sẵn mã như <span className="mono">%[2D1H1-1]</span> tự vào đúng bài và mức độ. HEdu so từng câu với ngân hàng và với các câu khác trong tệp, rồi để bạn quyết định câu nào nhập.</span>
                  {rows.length > 0 && <button type="button" className="btn btn-accent" onClick={() => setSrcOpen(false)}>Rà soát {rows.length} câu</button>}
                </div>
              </div>
            )}
            {review && rows.length > 0 && <>
            <div className="nd-tools" role="group" aria-label="Kết quả kiểm tra">
              <div className="chk-sum">
                {anaProg && <span className="chk-pill" role="status">Rà soát trùng: {anaProg.phase} {Math.floor((100 * anaProg.done) / Math.max(1, anaProg.total))}%…</span>}
                {!anaDone && !anaProg && rows.length > 0 && <span className="chk-pill warn" role="status">Chưa rà soát trùng xong — chưa thể nhập</span>}
              {checking && <span className="chk-pill">Đang kiểm tra {done}/{rows.length}…</span>}
              {!checking && <span className={`chk-pill${nErr ? ' bad' : ' ok'}`}>{nErr ? `${nErr} câu lỗi xem trước` : 'Không câu nào lỗi xem trước'}</span>}
              {!checking && nErr > 0 && (() => { const soft = issues.filter((x, k) => x && worstLevel(x) === 'loi' && texOf(k)?.ok === true).length; return soft > 0 ? <span className="chk-pill ok" title="Biên dịch thử bằng TeX Live đã dịch được các câu này; chỉ bản xem trước nhanh chưa dựng được.">{soft} câu trong số đó TeX Live vẫn dịch được</span> : null; })()}
              {nWarn > 0 && <span className="chk-pill warn">{nWarn} câu cần xem lại</span>}
              {nFig > 0 && <span className="chk-pill">{nFig} câu có hình TikZ</span>}
                {sum.keptSuspect > 0 && anaDone && <span className="chk-pill">{sum.keptSuspect} câu nghi trùng được bạn chọn thêm</span>}
              </div>
              <div className="nd-filters">
              {multi && fileStats.length > 1 && (
                <label className="dc-kindsel">Chỉ hiện tệp
                  <select value={String(fileF)} onChange={(e) => setFileF(e.target.value === 'all' ? 'all' : Number(e.target.value))} aria-label="Chỉ hiện câu của một tệp">
                    <option value="all">Tất cả các tệp</option>
                    {fileStats.filter((f) => !skip.has(f.srcIdx)).map((f) => <option key={f.srcIdx} value={f.srcIdx}>{f.name} ({f.blocks})</option>)}
                  </select>
                </label>
              )}
              {anaDone && (
                <label className="dc-kindsel">Kết quả so trùng
                  <select value={isDecTab ? 'all' : statusF} onChange={(e) => setStatusF(e.target.value as typeof statusF)}>
                    {([['all', 'Tất cả', rows.length], ['new', 'Mới', statusCount.new ?? 0], ['sure', 'Trùng chắc', statusCount.sure ?? 0], ['conflict', 'Mâu thuẫn đáp án', statusCount.conflict ?? 0], ['near', 'Có thể trùng', statusCount.near ?? 0], ['template', 'Cùng mẫu khác dữ kiện', statusCount.template ?? 0], ['unread', 'Cần sửa mã', statusCount.unread ?? 0]] as [typeof statusF, string, number][]).map(([k, label, n]) => (
                      <option key={k} value={k}>{label} ({n})</option>
                    ))}
                  </select>
                </label>
              )}
                {(nErr > 0 || nWarn > 0) && <label className="sw"><input type="checkbox" checked={onlyBad} onChange={(e) => setOnlyBad(e.target.checked)} />Chỉ xem câu có vấn đề</label>}
                {vsum.batDong > 0 && <button type="button" className="btn btn-sm" aria-pressed={onlyIdBD} onClick={() => setOnlyIdBD((x) => !x)}>{onlyIdBD ? 'Hiện tất cả câu' : `Xem ${vsum.batDong} câu ID bất đồng`}</button>}
              {anaDone && sureRows.length > 0 && (
                <div className="head-actions">
                  {!bulkAsk
                    ? <button type="button" className="btn btn-sm" onClick={() => { setStatusF('sure'); setBulkAsk(true); }}>Xem {sureRows.length} câu trùng chắc đang để nhập…</button>
                    : <span className="dup-bulk">Bỏ qua {sureRows.length} câu trùng chắc (đang hiện ở danh sách dưới)?
                        <button type="button" className="btn btn-sm btn-accent" onClick={() => { setUserDec((u) => ({ ...u, ...Object.fromEntries(sureRows.map((i) => [`d${i}`, 'skip' as Decision])) })); setBulkAsk(false); }}>Xác nhận bỏ qua {sureRows.length} câu</button>
                        <button type="button" className="btn btn-sm" onClick={() => setBulkAsk(false)}>Huỷ</button></span>}
                </div>
              )}
              </div>
            {pkgFilter && <span className="sys-hint">Đang chỉ hiện {pkgFilter.rows.length} câu liên quan tới một gói. Bấm “Hiện lại mọi câu” ở thẻ gói để bỏ lọc.</span>}
            {!checking && nErr > 0 && (
              <span className="sys-hint">Câu lỗi vẫn nhập được, nhưng phần xem trước sẽ vỡ cho tới khi bạn sửa. Bấm vào câu để xem lỗi ở đâu.</span>
            )}
            {vsum.total > 0 && (
              <p className="sys-hint" role="status">
                ID trong tệp (đối chiếu với ngân hàng, không tin tuyệt đối): {vsum.khop} khớp · {vsum.chua} chưa kiểm chứng{vsum.unchecked > 0 ? ` · ${vsum.unchecked} đang kiểm` : ''} · {vsum.batDong} bất đồng{vsum.queued > 0 ? ` (${vsum.queued} vào hàng đợi xác minh: giữ ID gốc, đánh dấu cần xem lại)` : ''}.
              </p>
            )}
            </div>
            {idPicks && (
              <div className="nd-picks">
                <h2 className="nd-h">Gợi ý Dạng cho câu không có mã</h2>
                <div className="head-actions">
                  {idPicks && <button type="button" className="btn btn-sm" onClick={() => setIdPicks(null)}>Bỏ gợi ý, để vào Chưa có ID</button>}
                  {idPicks && pendingPicks > 0 && <button type="button" className="btn btn-sm" onClick={acceptAllPicks} title="Dùng Dạng đề xuất (★) cho mọi câu đang có đề xuất mà thầy/cô chưa chọn. Câu AI không đủ căn cứ vẫn để trống.">Nhận mọi đề xuất ({pendingPicks} câu)</button>}
                </div>
                {idPicks && <AiAskBar count={draftAiJobs().length} buildJobs={draftAiJobs} onResults={onDraftAi} />}
                {idPicks && (
                  <div className="aid-scroll aid-scroll-sm">
                    <table className="aid-table">
                      <thead><tr><th>Câu</th><th>Vị trí sẽ dùng</th><th>Tin cậy</th></tr></thead>
                      <tbody>
                        {[...idPicks.entries()].map(([i, p]) => {
                          const stale = p.latex !== latexOf(i);
                          return (
                            <tr key={i} className={p.formId ? 'is-on' : ''}>
                              <td className="aid-q"><span className="mono">Câu {i + 1}</span><small>dòng {rows[i]?.line}</small></td>
                              <td>
                                {stale ? <span className="aid-none">Câu đã sửa sau khi gợi ý — bấm “Gợi ý lại”</span> : (
                                  <select className="aid-sel" value={p.formId ?? ''} onChange={(e) => setPick(i, e.target.value || null)} aria-label={`Vị trí cho câu ${i + 1}`}>
                                    {optionsOf(p).map((o, k) => { const pl = pickIx?.get(o.formId); return <option key={o.formId} value={o.formId}>{k === 0 && p.suggestion.best ? '★ ' : ''}{pl && pl.chapter && pl.lesson && pl.form ? `${shortName(pl.chapter.name)} › ${shortName(pl.lesson.name)} › ${shortName(pl.form.name)}` : o.formId}</option>; })}
                                    <option value="">— Để vào Chưa có ID —</option>
                                  </select>
                                )}
                                {p.suggestion.notes.map((t) => <small key={t} className="aid-note">{t}</small>)}
                                {refused.has(i) && !p.formId && <small className="aid-note aid-bad">Chưa chọn Dạng — nếu nhập, câu này vào mục Chưa có ID.</small>}
                              </td>
                              <td><span className={`aid-conf c-${p.suggestion.confidence}`}>{CONFIDENCE_LABEL[p.suggestion.confidence]}</span></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
            <ol className="chk-list">
              {shownRows.slice(0, limit).map(({ r, i }) => (
                <li key={i} className={`chk-row nd-row dec-${decOf(i)}`}>
                  <div className="nd-line">
                  <button type="button" className="nd-pick" aria-expanded={openRow === i} onClick={() => setOpenRow(openRow === i ? null : i)}>
                    <Stem latex={latexOf(i)} />
                    <span className="nd-meta">
                    <span className="chk-n" title={`Bắt đầu ở dòng ${r.line} của ${multi ? `tệp ${r.file}` : 'file'}`}>Câu {i + 1}</span>{multi && <span className="chk-tag tin" title={r.rel ? `${r.rel}/${r.file}` : r.file}>{r.file}</span>}
                    <LevelMark level={levelOf(i)} />
                    <span>{TYPE_LABEL[r.p.type]}</span>
                    <span className={fromIdOf(i) ? 'mono' : 'nd-warn'}>{fromIdOf(i) ? questionCode(fromIdOf(i)!.loc, fromIdOf(i)!.level) : headIdNote(latexOf(i)) ?? (idPicks && draftLocOf(i).suggested ? `${questionCode(draftLocOf(i).loc, level)} (gợi ý)` : 'Chưa có mã ID')}</span>
                    {verifOf(i) && <span className={`chk-tag ${verifOf(i)!.verdict === 'khop' ? 'tin' : verifOf(i)!.verdict === 'bat-dong' ? 'loi' : 'canh'}`} title="Đối chiếu ID trong tệp với câu giống trong ngân hàng">{VERDICT_LABEL[verifOf(i)!.verdict]}</span>}
                    {anaDone && statusOf(i).key !== 'new' && <span className={`chk-tag dup d-${statusOf(i).key}`}>{statusOf(i).label}{(ana!.rows[i]?.hits.length ?? 0) > 0 ? ` · ${ana!.rows[i]!.hits.length}` : ''}</span>}
                    {edits[i] != null && <span className="chk-tag tin">đã sửa tại chỗ</span>}
                    {texOf(i) && <span className={`chk-tag ${texOf(i)!.ok ? 'tin' : 'loi'}`}>{texOf(i)!.ok ? 'TeX đạt' : `TeX: ${(texOf(i) as { fail: Failure }).fail.label}`}</span>}
                    {worstOf(i) && (() => {
                      // xem trước báo lỗi nhưng TeX Live đã biên dịch được: chỉ bản xem trước nhanh của HEdu chưa dựng được ⇒ nhãn vàng, không đỏ
                      const soft = worstOf(i) === 'loi' && texOf(i)?.ok === true;
                      const lv = soft ? 'canh' : worstOf(i)!;
                      return <span className={`chk-tag ${lv}`} title={soft ? 'TeX Live biên dịch được câu này; chỉ bản xem trước nhanh của HEdu chưa dựng được. Nhập vẫn an toàn.' : undefined}>{lv === 'tin' ? 'có hình' : soft ? 'Xem trước chưa dựng được' : LEVEL_TEXT[lv]}</span>;
                    })()}
                    {!isDecTab && anaDone && <span className={`nd-dec nd-${decOf(i)}`}>{decOf(i) === 'import' ? 'Sẽ thêm' : decOf(i) === 'skip' ? 'Bỏ qua' : 'Cần bạn xem'}</span>}
                    </span>
                  </button>
                  <div className="nd-act">
                    {!anaDone && <span className="sys-hint">Chờ rà soát…</span>}
                    {anaDone && decOf(i) !== 'skip' && <button type="button" className="btn btn-sm nd-quiet" aria-label={`Bỏ qua câu ${i + 1}`} onClick={() => setDec(i, 'skip')}>Bỏ qua</button>}
                    {anaDone && decOf(i) !== 'import' && <button type="button" className="btn btn-sm" aria-label={`Vẫn thêm câu ${i + 1}`} onClick={() => setDec(i, 'import')}>Vẫn thêm</button>}
                  </div>
                  </div>
                  {verifOf(i)?.verdict === 'bat-dong' && fromIdOf(i) && (
                    <div className="nd-verif">
                      <label className="dec-sel">
                        <span className="sr-only">Cách xử lý ID bất đồng của câu {i + 1}</span>
                        <select value={idDecOf(i)?.choice ?? 'cho'} onChange={(e) => setChoice(i, e.target.value as IdChoice)} aria-label={`Cách xử lý ID bất đồng của câu ${i + 1}`}>
                          <option value="cho">Chờ xác minh (hàng đợi, mặc định)</option>
                          <option value="giu">Giữ ID trong tệp ({questionCode(fromIdOf(i)!.loc, fromIdOf(i)!.level)})</option>
                          <option value="goi-y" disabled={!verifOf(i)!.suggested}>Theo gợi ý ({verifOf(i)!.suggested ? questionCode(verifOf(i)!.suggested!.location, fromIdOf(i)!.level) : '—'})</option>
                          <option value="chung">Chưa có ID (không ghi ID)</option>
                        </select>
                      </label>
                      {idDecOf(i) && (idDecOf(i)!.choice === 'goi-y' || idDecOf(i)!.choice === 'chung') && (
                        <label className="dec-sel">
                          <span className="sr-only">Mức độ của câu {i + 1} khi đổi vị trí</span>
                          <select value={idDecOf(i)!.level} onChange={(e) => setLevelChoice(i, e.target.value as LevelChoice)} aria-label={`Mức độ của câu ${i + 1} khi đổi vị trí`}>
                            <option value="giu">Giữ mức độ gốc ({LEVEL_LABEL[fromIdOf(i)!.level]})</option>
                            <option value="chung">Đổi theo ô Mức độ chung ({LEVEL_LABEL[level]})</option>
                          </select>
                        </label>
                      )}
                    </div>
                  )}
                  {openRow === i && <div className="nd-full"><QSheet level={levelOf(i)} type={r.p.type}><QuestionView p={edits[i] != null ? parseExTest(latexOf(i)) : r.p} raw={latexOf(i)} /></QSheet></div>}
                  {openRow === i && (
                    <div className="chk-fix">
                      <button type="button" className="btn btn-sm" aria-pressed={editRow === i} onClick={() => setEditRow(editRow === i ? null : i)}>{editRow === i ? 'Xong sửa' : edits[i] != null ? 'Sửa tiếp câu này' : 'Sửa câu này'}</button>
                      {edits[i] != null && editRow !== i && <span className="xl-meta">Đã sửa (chỉ áp dụng cho lần nhập này, ô dán ở trên không đổi)</span>}
                    </div>
                  )}
                  {openRow === i && isTikzReady() && (
                    <div className="chk-tex">
                      {exactRow === i
                        ? <CompiledView latex={r.latex} preamble={r.preamble} images={undefined} solution={texSol} onBack={() => setExactRow(null)} />
                        : <>
                            {texOf(i) && !texOf(i)!.ok && <FailureBox fail={(texOf(i) as { fail: Failure }).fail} />}
                            <button type="button" className="btn btn-sm" onClick={() => setExactRow(i)}>Xem chuẩn câu này</button>
                          </>}
                    </div>
                  )}
                  {openRow === i && anaDone && (ana!.rows[i]?.hits.length ?? 0) > 0 && (
                    <div className="dup-hits">
                      <b>Giống với:</b>
                      <ul>
                        {ana!.rows[i]!.hits.map((h, k) => (
                          <li key={k}>
                            <span className={`dc-kind k-${h.kind}`}>{DUP_KIND_LABEL[h.kind]}</span> {hitLabel(h)} · tương đồng {Math.round(h.result.score * 100)}%
                            <button type="button" className="btn btn-sm" aria-pressed={cmpKey === `${i}:${k}`} onClick={() => setCmpKey(cmpKey === `${i}:${k}` ? null : `${i}:${k}`)}>{cmpKey === `${i}:${k}` ? 'Ẩn so sánh' : 'So sánh'}</button>
                          </li>
                        ))}
                      </ul>
                      {(() => {
                        const m = /^(\d+):(\d+)$/.exec(cmpKey ?? '');
                        if (!m || Number(m[1]) !== i) return null;
                        const h = ana!.rows[i]!.hits[Number(m[2])];
                        if (!h) return null;
                        let other: { title: string; latex: string; actions?: ReactNode } | null = null;
                        if (h.with === 'bank') { const q = questions.find((x) => x.uid === h.other); if (q) other = { title: `Câu ${seqLabel(q.seq)} trong kho`, latex: q.latex, actions: <button type="button" className="btn btn-sm" onClick={() => setOpenBank(q.uid)}>Mở câu trong kho</button> }; }
                        else { const j = draftIds.get(h.other); if (j != null) other = { title: `Câu ${j + 1} trong file`, latex: latexOf(j) }; }
                        if (!other) return <p className="sys-hint">Câu này không còn trong ngân hàng (có thể vừa bị xoá).</p>;
                        return (
                          <PairCompare
                            A={{ title: `Câu mới ${i + 1}`, latex: latexOf(i), actions: <button type="button" className="btn btn-sm" onClick={() => setEditRow(editRow === i ? null : i)}>{editRow === i ? 'Xong sửa' : 'Sửa câu mới'}</button> }}
                            B={other} result={h.result}
                            note={<p className="dc-sc">Chỉ so sánh để bạn quyết định. HEdu không tự sửa hay xoá câu nào.</p>}
                          />
                        );
                      })()}
                    </div>
                  )}
                  {openRow === i && editRow === i && (
                    <div className="dup-edit">
                      <label className="lbl">Sửa câu mới (chỉ áp dụng cho lần nhập này, không đổi ô dán ở trên)
                        <textarea value={latexOf(i)} onChange={(e) => setEdits((c) => ({ ...c, [i]: e.target.value }))} spellCheck={false} aria-label={`Mã LaTeX câu mới ${i + 1}`} />
                      </label>
                      {(() => {
                        const il = issueLines(latexOf(i), issues[i] ?? []);
                        if (!il.length) return null;
                        const goTo = (ln: number) => {
                          const ta = document.querySelector<HTMLTextAreaElement>(`textarea[aria-label="Mã LaTeX câu mới ${i + 1}"]`);
                          if (!ta) return;
                          const parts = ta.value.split('\n');
                          const from = parts.slice(0, ln - 1).reduce((a, l) => a + l.length + 1, 0);
                          ta.focus(); ta.setSelectionRange(from, from + (parts[ln - 1]?.length ?? 0));
                          const lh = parseFloat(getComputedStyle(ta).lineHeight) || 18;
                          ta.scrollTop = Math.max(0, (ln - 3) * lh);
                        };
                        return (
                          <ul className="chk-lines" aria-label="Dòng cần xem trong câu này">
                            {il.map((x) => (
                              <li key={x.line} className={x.level}>
                                <button type="button" className="btn btn-sm" onClick={() => goTo(x.line)} title="Bấm để chọn dòng này trong khung sửa">Dòng {x.line}</button>
                                <code>{x.text.trim() || '(dòng trống)'}</code>
                                <span>{x.message}</span>
                              </li>
                            ))}
                          </ul>
                        );
                      })()}
                      <div className="head-actions">
                        {edits[i] != null && <button type="button" className="btn btn-sm" onClick={() => setEdits((c) => { const n = { ...c }; delete n[i]; return n; })}>Khôi phục bản gốc</button>}
                        {!multi && Object.keys(edits).length > 0 && <button type="button" className="btn btn-sm btn-accent" onClick={writeEditsBack} title="Thay các câu đã sửa vào chính ô dán ở trên (không đụng tệp nào trên máy)">Ghi {Object.keys(edits).length} bản sửa về ô dán</button>}
                      </div>
                    </div>
                  )}
                  {openRow === i && (issues[i]?.length ?? 0) > 0 && (
                    <ul className="chk-why">
                      {issues[i]!.map((it: Issue, k: number) => (
                        <li key={k} className={it.level}>
                          <span>{it.message}</span>
                          {it.detail && <code>{it.detail}</code>}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
            {shownRows.length === 0 && <p className="nd-none">Không có câu nào trong nhóm này. {filtering && <button type="button" className="btn btn-sm" onClick={() => { setStatusF('all'); setOnlyBad(false); setOnlyIdBD(false); setTexOnlyBad(false); setPkgFilter(null); setFileF('all'); }}>Hiện mọi câu</button>}</p>}
            {shownRows.length > limit && (
              <div className="head-actions">
                <span className="sys-hint">Đang hiện {limit} trong {shownRows.length} câu.</span>
                <button type="button" className="btn btn-sm" onClick={() => setLimit(limit + 200)}>Hiện thêm 200 câu</button>
                <button type="button" className="btn btn-sm" onClick={() => setLimit(shownRows.length)}>Hiện hết</button>
              </div>
            )}
            </>}
          </div>
        </section>
        <aside className={`nd-card nd-side${sideOpen ? ' open' : ''}`} aria-label="Tệp, vị trí và nhãn của lô nhập">
          {!(showSrc && !rows.length) && <section><h2 className="nd-h">Chọn tệp khác</h2>{dropZone}</section>}
          {rows.length > 0 && <>
            <section>
              <h2 className="nd-h">Câu chưa có mã</h2>
            <div className="grid2">
              <label className="lbl">Lớp<select className="sel" value={noIdGrade ?? ''} onChange={(e) => setNoIdGrade(e.target.value ? Number(e.target.value) : null)}><option value="">Chưa rõ lớp</option>{grades().map((g) => <option key={g} value={g}>Lớp {g}</option>)}</select></label>
              <label className="lbl">Mức độ<select className="sel" value={level} onChange={(e) => setLevel(e.target.value as Level)}>{LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}</select></label>
            </div>
            <p className="sys-hint">Vào mục <b>Chưa có ID</b> ở Ngân hàng, không vào Chương/Bài/Dạng nào và không bị ghi ID. Chọn Lớp nếu biết (để gợi ý và Gán ID nhờ Claude chỉ tìm Dạng trong lớp đó).</p>
              {noIdRows.length > 0 && <>
                  <button type="button" className="btn btn-sm" disabled={noIdGrade == null} title={noIdGrade == null ? 'Chọn Lớp ở trên để gợi ý Dạng' : undefined} onClick={runIdSuggest}>{idPicks ? 'Gợi ý lại' : `Gán ID tự động cho ${noIdRows.length} câu không có ID`}</button>
                <details className="nd-more"><summary>Gợi ý hoạt động thế nào</summary>
                <span className="sys-hint">Tuỳ chọn. Gợi ý Chương/Bài/Dạng trong <b>{noIdGrade == null ? 'lớp đã chọn (chọn Lớp trước)' : `Lớp ${noIdGrade}`}</b> theo các câu đã có trong ngân hàng — không gửi dữ liệu ra ngoài. Câu có %[ID] hợp lệ giữ nguyên ID; mức độ theo ô Mức độ. HEdu chỉ tự điền gợi ý ngân hàng tin cậy cao; đề xuất của AI thầy/cô tự nhận (từng câu hoặc “Nhận mọi đề xuất”). Câu chưa chọn vào mục Chưa có ID. Khi nhập, ID theo vị trí được ghi vào LaTeX lưu trong ngân hàng.</span>
                </details>
              </>}
            </section>
            {anaDone && importCount > 0 && <section>
              <h2 className="nd-h">Nguồn đã kiểm</h2>
              {anaDone && importCount > 0 && (
                <div className={`trust${trust ? ' on' : ''}`}>
                  <label><input type="checkbox" checked={!!trust} disabled={!trustReady} onChange={(e) => askTrust(e.target.checked)} /> <b>Lô từ nguồn đã kiểm</b>: {trustReady ? <>đánh dấu “Đã duyệt” cho <b>{trust ? trust.size : trustSum.ok.length}</b> / {importCount} câu đủ điều kiện</> : <>đợi kiểm tra xong để đếm câu đủ điều kiện…</>}</label>
                  {trustSum.by.size > 0 && <span className="te-note">Không duyệt: {[...trustSum.by].map(([b, n]) => `${n} câu ${TRUST_BLOCK_LABEL[b]}`).join(' · ')}.</span>}
                </div>
              )}
            </section>}
            <section>
              <h2 className="nd-h">Nhãn của lô</h2>
            <div className="nd-fields">
              <label className="lbl">Tên lô<input className="bd-in" value={info.name} maxLength={60} onChange={(e) => setInfo({ ...info, name: e.target.value })} aria-label="Tên lô nhập" /></label>
              <label className="lbl">Nhãn thêm cho cả lô (cách nhau bằng dấu phẩy)<input className="bd-in" value={info.extra} onChange={(e) => setInfo({ ...info, extra: e.target.value })} placeholder="vd: Sách KNTT 12, Đề 2024" aria-label="Nhãn thêm cho cả lô" /></label>
            </div>
            <div className="head-actions">
              <label className="sw"><input type="checkbox" checked={info.tagFile} onChange={(e) => setInfo({ ...info, tagFile: e.target.checked })} />Gắn tên tệp (Nguồn: …)</label>
              <label className="sw"><input type="checkbox" checked={info.tagBatch} onChange={(e) => setInfo({ ...info, tagBatch: e.target.checked })} />Gắn tên lô (Lô: …)</label>
              {srcs.some((x) => x.rel) && <label className="sw"><input type="checkbox" checked={info.tagFolder} onChange={(e) => setInfo({ ...info, tagFolder: e.target.checked })} />Gắn thư mục con (Thư mục: …)</label>}
            </div>
            <span className="sys-hint">Ví dụ câu đầu tiên sẽ có nhãn: {tagsFor(rows[0], info).map((t) => <span key={t} className="tag" style={{ marginRight: 4 }}>{t}</span>)}{tagsFor(rows[0], info).length === 0 && '(không có nhãn)'}</span>
              <details className="nd-more"><summary>Nhãn dùng để làm gì</summary>
            <span className="sys-hint">Nhãn sau được gắn cho <b>mọi câu được nhập</b> trong lô này để về sau biết câu đến từ đâu (lọc theo nhãn ở Ngân hàng). Không đổi nội dung câu.</span>
              </details>
            </section>
            {isTikzReady() && (
              <div className="tex-batch">
                <div className="tex-batch-h">
                  <b>Biên dịch thử bằng TeX Live</b>
                  <span>Xem trước ở trên là HEdu tự dựng. Chỉ khi TeX Live biên dịch được thì câu mới chắc chắn in ra đúng.</span>
                </div>
                <div className="head-actions">
                  {!texRun
                    ? <button type="button" className="btn btn-sm" disabled={!rows.length || checking} onClick={startTex}>{texDone ? 'Biên dịch lại' : `Biên dịch thử ${rows.length} câu`}</button>
                    : <button type="button" className="btn btn-sm" onClick={stopTex}>Dừng</button>}
                  <label className="sw"><input type="checkbox" checked={texSol} disabled={texRun} onChange={(e) => setTexSol(e.target.checked)} />Gồm đáp án và lời giải</label>
                  {texFail.length > 0 && <label className="sw"><input type="checkbox" checked={texOnlyBad} onChange={(e) => setTexOnlyBad(e.target.checked)} />Chỉ câu biên dịch lỗi</label>}
                </div>
                {texDone > 0 && (
                  <div className="chk-sum">
                    <span className="chk-pill">{texRun ? 'Đang biên dịch' : 'Đã biên dịch'} {texDone}/{rows.length}</span>
                    <span className="chk-pill ok">{texDone - texFail.length} câu đạt</span>
                    {CATEGORY_ORDER.filter((c) => texByCat[c]).map((c) => (
                      <span key={c} className="chk-pill bad">{texByCat[c]} câu: {texFail.find((x) => x.fail.category === c)!.fail.label}</span>
                    ))}
                  </div>
                )}
              </div>
            )}
            <PackagePanel src={multi ? rows.length ? allSources.filter((_, k) => !skip.has(k)).map((x) => x.text).join('\n') : '' : text250} blocks={blocks} activeFilter={pkgFilter?.key ?? null} onFilter={(r, key) => setPkgFilter(r ? { rows: r, key } : null)} />
          </>}
          <section>
            <div className="nd-h-row"><h2 className="nd-h">Nhập gần đây</h2><button type="button" className="btn btn-sm nd-quiet" onClick={() => { requestPane('backup', 'Nhật ký nhập'); go({ screen: 'system' }); }} title="Cài đặt › Sao lưu › Nhật ký nhập">Lịch sử nhập</button></div>
            {recent.length ? <ul className="nd-recent">{recent.map((x) => {
              const n = `${x.imported.toLocaleString('vi-VN')} câu`, body = <><b>{autoName(x.name) ? n : x.name || 'Không đặt tên'}</b><small>{autoName(x.name) ? '' : `${n}, `}{whenText(x.at)}</small></>;
              return <li key={x.at}>{x.batchTag && liveTags.has(x.batchTag) ? <button type="button" title="Xem các câu của lần nhập này" onClick={() => showBatch(x.batchTag!)}>{body}</button> : body}</li>;
            })}</ul> : <p className="sys-hint">Chưa có lần nhập nào.</p>}
          </section>
        </aside>
      </div>}
            {confirm && (
              <div className="qe-confirm qe-modal" role="alertdialog" aria-modal="true" aria-label="Xác nhận nhập">
                <b>Sẽ thêm {sum.importN} câu, bỏ qua {sum.skipN} câu.</b>
                {sum.keptSuspect > 0 && <p>Trong số nhập có {sum.keptSuspect} câu HEdu đánh dấu nghi trùng mà bạn đã chọn giữ{sum.keptPairs > 0 ? `, trong đó ${sum.keptPairs} cặp trùng nhau ngay trong file sẽ được nhập cả hai` : ''}.</p>}
                {idSum.mustConfirm && (
                  <p className="nh-info">
                    {idSum.needTeacher.missing > 0 && <>{idSum.needTeacher.missing} câu không có ID{' '}</>}
                    {idSum.needTeacher.invalid > 0 && <>{idSum.needTeacher.invalid} câu có ID không hợp lệ{' '}</>}
                    {idSum.needTeacher.noForm > 0 && <>{idSum.needTeacher.noForm} câu có ID thiếu mã Dạng{' '}</>}
                    (thầy/cô chưa chọn Dạng{refused.size > 0 ? ', gồm cả câu AI chưa đủ căn cứ' : ''}) sẽ vào mục <b>Chưa có ID</b> ở Ngân hàng.{' '}
                    <>Các câu này không thuộc Chương/Bài/Dạng nào và giữ nguyên mã LaTeX (HEdu không ghi ID giả); câu có ID lỗi giữ nguyên mã để thầy/cô sửa sau. Câu thầy/cô đã nhận gợi ý được ghi ID theo gợi ý (tệp gốc không đổi). </>
                    Thiếu ID không chặn việc nhập.
                  </p>
                )}
                {vsum.chua > 0 && <p>{vsum.chua} câu có ID trong tệp nhưng ngân hàng chưa đủ căn cứ để kiểm chứng: vẫn nhập theo ID đó, báo cáo nhập sẽ ghi “chưa kiểm chứng”.</p>}
                <p>HEdu sẽ rà soát lại với ngân hàng ngay trước khi ghi. Không câu nào trong ngân hàng bị sửa hay xoá.</p>
                <div className="head-actions">
                  <button type="button" className="btn btn-accent" autoFocus onClick={commit}>Thêm {sum.importN} câu</button>
                  <button type="button" className="btn" onClick={() => setConfirm(false)}>Quay lại</button>
                </div>
              </div>
            )}
            {openBank && questions.find((q) => q.uid === openBank) && <QuestionDrawer q={questions.find((q) => q.uid === openBank)!} onClose={() => setOpenBank(null)} onDirty={() => undefined} />}
    </div>
  );
}
