// Tạo đề từ Ngân hàng: ma trận → xem trước (đúng như bản in) → lưu vào Thư viện đề để biên dịch PDF.
// Lõi chọn câu/trộn/đáp án/dựng .tex nằm ở lib/examgen.ts (có kiểm thử); bản nháp ở lib/examdraft.ts.
import { ask } from '../components/Ask';
import { mergeImages } from '../lib/qimages';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app-context';
import { QuestionView } from '../components/QuestionView';
import { ExamTemplatesDialog } from '../components/ExamTemplatesDialog';
import { ExamExportDialog } from '../components/ExamExportDialog';
import { ExamWordDialog } from '../components/ExamWordDialog';
import { ExamUsagePanel, useUsageScan } from '../components/ExamUsagePanel';
import { ExamSummary, SlotRow, type StripCell } from '../components/ExamSlots';
import { ExamMatrixGrid } from '../components/ExamMatrixGrid';
import { SlotMatrix } from '../components/SlotMatrix';
import { applyForm, expandRows, formOf, levelStats, moveSlot, patchSlots, shortages, whyShort, widerSource } from '../lib/examslots';
import { stockIndex } from '../lib/examgrid';
import { useEffectiveOf } from '../components/IdReviewControl';
import { IcAlert, IcCheck, IcInfo, IcRefresh, IcX } from '../components/Icons';
import { useTaxonomy } from '../lib/curriculum';
import { allocate, type AllocOpts, brokenQuestions, candidatesFor, checkVariants, collect, keyStats, verifyAgainstOriginal, countsOf, DS_POINTS_CENTI, eligible, examFiles, fmtScore, hasControlChars, LOST_LABEL, rowMatches, makeVariants, PART_NAME, PARTS, partOf, POLICY_LABEL, reconcile, sourceHashes, specJson, totalCenti, variantFile, verified, type PartKey, type Policy, type Row, type Slot } from '../lib/examgen';
import { subjectFor, effectiveRows, loadDraft, newRowId, rowsFromPick, saveDraft, scopeLabel, draftSig as sigOf, draftTitle, isBlank, isUnsaved, loadShelf, removeParked, switchDraft, type Draft } from '../lib/examdraft';
import { avoidSet, avoidedFor, buildIndex, lockedUsed, scanUsage, traceOf, usageSig, usedAtLabel } from '../lib/examusage';
import { parseExTest } from '../lib/extest';
import { createFromFiles, toSource } from '../lib/examsources';
import { requirementsMd, safeFolderName } from '../lib/texproject';
import { HEDU_THEME_ID, loadDefaultInfo, loadThemeId, themeFiles, themeOf, themeStamp } from '../lib/examtheme';
import { skyExamFiles } from '../lib/examsky';
import { invoke, isDesktop } from '../lib/platform';
import { stemSnippet } from '../lib/snippet';
import { useBank } from '../lib/store';
import { getRec } from '../lib/idreview';
import { busiestGrade, scopeCounts } from '../lib/examscope';
import { LEVEL_LABEL, TYPES, TYPE_LABEL, type Question } from '../lib/types';
import { Down } from '../components/BankDrop';

const PART_HEAD: Record<PartKey, string> = {
  p1: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.',
  p2: 'PHẦN II. Câu trắc nghiệm đúng sai.',
  p3: 'PHẦN III. Câu trắc nghiệm trả lời ngắn.',
  p4: 'PHẦN IV. Tự luận.',
};
const POLICIES: Policy[] = ['duyet', 'xac-minh', 'tat-ca'];
const POLICY_SHORT: Record<Policy, string> = { duyet: 'Đã duyệt', 'xac-minh': 'Đã xác minh', 'tat-ca': 'Mọi câu' };

function PartHead({ text }: { text: string }) {
  const k = text.indexOf('. ');
  return <p className="sheet-part"><b>{text.slice(0, k + 1)}</b>{text.slice(k + 1)}</p>;
}

/** Một câu trên bản in; bấm để chọn câu đó trong danh sách. */
const PrintQ = memo(function PrintQ({ slot, number, active }: { slot: Slot; number: number; active: boolean }) {
  const parsed = useMemo(() => parseExTest(slot.latex), [slot.latex]);
  const order = useMemo(() => parsed.options.map((_, i) => i), [parsed]);
  return <div className={`mk-pq${active ? ' on' : ''}`} data-pq={slot.q.uid}><QuestionView p={parsed} order={order} number={number} variant="exam" showAnswer={false} showSolution={false} /></div>;
});

/** Danh sách đề soạn dở: mở đề khác, tạo đề mới, xoá. Đề đang mở được cất lại trước khi đổi. */
function DraftMenu({ d, onSwitch }: { d: Draft; onSwitch(target: string | null): void }) {
  const { toast } = useApp();
  const [open, setOpen] = useState(false);
  const [shelf, setShelf] = useState(() => loadShelf());
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const drop = async (id: string, name: string) => {
    if (!(await ask({ title: `Xoá đề soạn dở “${name}”?`, ok: 'Xoá đề soạn dở', cancel: 'Giữ lại', danger: true, text: 'Không lấy lại được. Đề đã lưu trong Thư viện đề không bị ảnh hưởng.' }))) return;
    try { removeParked(id); setShelf(loadShelf()); } catch (e) { toast(`Không xoá được (${e instanceof Error ? e.message : String(e)}).`); }
  };
  return (
    <span className="more-wrap te-drafts" ref={box}>
      <button type="button" className="btn btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}>Đề soạn dở{shelf.length > 0 ? ` · ${shelf.length + (isBlank(d) ? 0 : 1)}` : ''} <Down /></button>
      {open && (
        <span className="more-menu xl-pop" role="group" aria-label="Đề soạn dở">
          <span className="te-dr on"><span><b>{draftTitle(d)}</b><small>Đang mở{isBlank(d) ? ' · chưa soạn gì' : isUnsaved(d) ? '' : ' · đã lưu vào Thư viện đề'}</small></span></span>
          {shelf.map((x) => (
            <span key={x.id} className="te-dr">
              <button type="button" onClick={() => onSwitch(x.id)}><b>{draftTitle(x.draft)}</b><small>Cất lúc {new Date(x.at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}{isUnsaved(x.draft) ? '' : ' · đã lưu vào Thư viện đề'}</small></button>
              <button type="button" className="te-dr-x" aria-label={`Xoá đề soạn dở ${draftTitle(x.draft)}`} title="Xoá" onClick={() => drop(x.id, draftTitle(x.draft))}><IcX size={14} /></button>
            </span>
          ))}
          <hr />
          <button type="button" disabled={isBlank(d)} onClick={() => onSwitch(null)}><b>+ Đề mới</b><small>{isBlank(d) ? 'Đề đang mở chưa soạn gì, cứ soạn luôn' : 'Đề đang mở được cất lại'}</small></button>
        </span>
      )}
    </span>
  );
}

export function ExamScreen({ pick }: { pick?: string[] }) {
  const { go, toast } = useApp();
  const [gen, setGen] = useState(0);
  const onSwitch = (cur: Draft, target: string | null) => {
    try { switchDraft(cur, target); } catch (e) { toast(`Chưa đổi được đề (${e instanceof Error ? e.message : String(e)}). Đề đang soạn vẫn còn nguyên.`); return; }
    go({ screen: 'exam' }); // bỏ danh sách câu vừa gửi từ Ngân hàng, để không thêm nhầm vào đề vừa mở
    setGen((n) => n + 1);
  };
  return <ExamEditor key={gen} pick={pick} onSwitch={onSwitch} />;
}

function ExamEditor({ pick, onSwitch }: { pick?: string[]; onSwitch(cur: Draft, target: string | null): void }) {
  const { go, toast, showFile } = useApp();
  const { questions } = useBank();
  const { tax } = useTaxonomy();
  const effOf = useEffectiveOf();
  const [d, setD] = useState<Draft>(() => loadDraft());
  const [shown, setShown] = useState(0);
  const [swap, setSwap] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tplDlg, setTplDlg] = useState(false);
  /** bước Ma trận: xem theo từng câu hay nhập theo bảng Dạng × mức độ */
  const [view, setView] = useState<'cau' | 'bang'>('cau');
  const [usageOpen, setUsageOpen] = useState(false);
  /** bản nháp ngay trước lần áp dụng mẫu gần nhất, để hoàn tác (chỉ trong phiên) */
  const [undoTpl, setUndoTpl] = useState<{ prev: Draft; note: string } | null>(null);
  const [saved, setSaved] = useState<{ id: string; name: string; sig: string } | null>(null);
  const [exportDlg, setExportDlg] = useState(false);
  const [wordDlg, setWordDlg] = useState(false);
  /** bước đang mở: 1 chọn câu · 2 kết quả · 3 cấu hình & xuất */
  const [step, setStep] = useState<1 | 2 | 3>(1);
  /** đổi ma trận, khoá hay loại câu: các câu còn lại đứng yên; bốc lại (đổi seed) thì bỏ giữ */
  const upd = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p, ...(p.seed != null ? { held: undefined } : p.rows || p.locked || p.rejected ? { held: Object.fromEntries(Object.entries(alloc.picks).flatMap(([r, u]) => (u[0] ? [[r, u[0]]] : []))) } : {}) }));
  useEffect(() => { saveDraft(d); }, [d]);

  const asking = useRef('');
  // Câu chọn tay từ Ngân hàng: thành dòng ma trận có câu khóa, chỉ thêm một lần cho mỗi lần chọn.
  useEffect(() => {
    if (!pick?.length) return;
    const sig = [...pick].sort().join(',');
    if (sig === d.pickSig || sig === asking.current) return;
    const all = questions.filter((q) => pick.includes(q.uid));
    if (!all.length) return;
    const refused = all.filter((q) => q.review === 'needs_fix' || hasControlChars(q));
    const okQs = all.filter((q) => !refused.includes(q));
    const off = okQs.filter((q) => !eligible(q, effOf, d.policy));
    const put = (yes: boolean) => {
      const qs = yes ? okQs : okQs.filter((q) => !off.includes(q));
      const exc = Object.fromEntries((yes ? off : []).map((q) => [q.uid, { at: Date.now(), why: 'chon-tay-tu-ngan-hang' }]));
      if (refused.length) toast(`${refused.length} câu không đưa vào đề được (đang “Cần sửa” hoặc có ký tự điều khiển lạ).`);
      const add = rowsFromPick(qs);
      setD((x) => ({ ...x, rows: [...x.rows, ...add.rows], locked: { ...x.locked, ...add.locked }, exceptions: { ...x.exceptions, ...exc }, rejected: x.rejected.filter((u) => !pick.includes(u)), pickSig: sig }));
      if (qs.length) toast(`Đã đưa ${qs.length} câu từ Ngân hàng vào đề (đã khóa).`);
    };
    if (!off.length) { put(true); return; }
    asking.current = sig; // đang chờ trả lời: hiệu ứng chạy lại thì không hỏi lần nữa
    void ask({
      title: `${off.length} trong ${okQs.length} câu chưa đạt mức “${POLICY_SHORT[d.policy]}”`, ok: 'Vẫn đưa vào đề', cancel: 'Chỉ đưa câu đạt',
      text: 'Các câu này chưa duyệt hoặc chưa xác minh. Nếu vẫn đưa vào, HEdu ghi là ngoại lệ trong đề và cảnh báo trên từng câu.',
    }).then((yes) => { put(yes); asking.current = ''; });
  }, [pick, questions, d.pickSig, d.policy, effOf, toast]);

  const byUid = useMemo(() => new Map(questions.map((q) => [q.uid, q])), [questions]);
  const usage = useUsageScan(d.usage.on);
  const idx = useMemo(() => buildIndex(usage.projects, d.usage), [usage.projects, d.usage]);
  const avoid = useMemo(() => avoidSet(idx, d.reuse), [idx, d.reuse]);
  /** đang bật mà chưa có kết quả quét thì KHÔNG được xuất (tránh đề tưởng đã lọc nhưng chưa lọc) */
  const usageBlocked = d.usage.on && (usage.loading || !!usage.error || usage.scannedAt === null);
  const exclude = useMemo(() => new Set(d.rejected), [d.rejected]);
  /** Kho để bốc câu: câu "Chưa có ID" chưa có vị trí thật (vị trí lưu kèm chỉ là chỗ giữ) nên không được bốc theo phạm vi; câu đã khóa vẫn giữ. */
  const pool = useMemo(() => {
    const keep = new Set(Object.values(d.locked).flat());
    return questions.filter((q) => keep.has(q.uid) || !(getRec(q.uid)?.unclassified && effOf(q).unclassified));
  }, [questions, d.locked, effOf]);
  const exceptions = useMemo(() => new Set(Object.keys(d.exceptions)), [d.exceptions]);
  /** Dòng dùng thật: dòng có cờ hoặc có nút phạm vi không còn trong cây KHÔNG khớp câu nào và chặn xuất */
  const rows = useMemo(() => effectiveRows(d.rows, tax), [d.rows, tax]);
  // ma trận theo từng câu: dòng nhiều câu (bản nháp cũ, mẫu, câu đưa từ Ngân hàng) được tách thành từng câu
  useEffect(() => { const e = expandRows(d.rows, d.locked, newRowId); if (e.changed) setD((x) => ({ ...x, rows: e.rows, locked: e.locked })); }, [d.rows, d.locked]);
  // chỉ chạy khi cấu trúc đổi, để không giành với lúc thầy cô đang gõ ô Môn
  useEffect(() => { setD((x) => { const subject = subjectFor(x.info.subject, x.rows, tax); return subject === x.info.subject ? x : { ...x, info: { ...x.info, subject } }; }); }, [d.rows, tax]);
  /** Tự chọn: chỉ các câu giáo viên đã chọn (khóa) vào đề; ô chưa chọn để trống, không để máy điền */
  const allocRows = useMemo(() => (d.mode === 'manual' ? rows.filter((r) => d.locked[r.id]?.length) : rows), [rows, d.mode, d.locked]);
  const unchosen = rows.length - allocRows.length;
  const allocOpts = useMemo<AllocOpts>(() => ({ policy: d.policy, eff: effOf, seed: d.seed, locked: d.locked, prefer: d.held, exclude, exceptions, avoid }), [d.policy, d.seed, d.locked, d.held, exclude, exceptions, avoid, effOf]);
  const alloc = useMemo(() => allocate(pool, allocRows, allocOpts), [pool, allocRows, allocOpts]);
  /** mọi ô nếu để máy điền: ở Tự chọn cho biết trước ô nào nguồn không đủ câu */
  const probe = useMemo(() => (allocRows === rows ? alloc : allocate(pool, rows, allocOpts)), [pool, rows, allocRows, alloc, allocOpts]);
  const picked = useMemo(() => collect(allocRows, alloc.picks, byUid), [allocRows, alloc, byUid]);
  /** mức độ của đề cho bảng thống kê: mức câu đã chọn, ô chưa có câu thì mức yêu cầu */
  const slotLevels = useMemo(() => levelStats(rows.map((r) => { const u = alloc.picks[r.id]?.[0]; return (u && byUid.get(u)?.level) || r.level; })), [rows, alloc, byUid]);
  const counts = countsOf(picked);
  const total = counts.p1 + counts.p2 + counts.p3 + counts.p4;
  const pinSet = useMemo(() => new Set(d.pins), [d.pins]);
  const fixedSet = useMemo(() => new Set(d.fixedOpts), [d.fixedOpts]);
  const variants = useMemo(() => makeVariants(picked, { count: d.count, firstCode: d.firstCode, shuffleQuestions: d.shuffleQuestions, shuffleOptions: d.shuffleOptions, seed: d.seed, keepFirstOriginal: true, groups: d.groups, pinned: pinSet, fixedOptions: fixedSet, balanceKeys: d.balanceKeys }), [picked, d.count, d.firstCode, d.shuffleQuestions, d.shuffleOptions, d.seed, pinSet, fixedSet, d.balanceKeys, d.groups]);
  const stats = useMemo(() => keyStats(variants), [variants]);
  const toggleGroup = (p: PartKey, uid: string) => {
    const list = picked[p];
    const i = list.findIndex((q) => q.uid === uid);
    const g = { ...d.groups };
    if (g[uid]) delete g[uid];
    else if (i > 0) { const prev = list[i - 1].uid; const id = g[prev] ?? `g${Date.now().toString(36)}`; g[prev] = id; g[uid] = id; }
    const size = new Map<string, number>();
    for (const id of Object.values(g)) size.set(id, (size.get(id) ?? 0) + 1);
    for (const [k, id] of Object.entries(g)) if ((size.get(id) ?? 0) < 2) delete g[k];
    upd({ groups: g });
  };
  const variant = variants[Math.min(shown, variants.length - 1)];
  const rowOf = useMemo(() => { const m = new Map<string, string>(); for (const [rid, us] of Object.entries(alloc.picks)) for (const u of us) m.set(u, rid); return m; }, [alloc]);
  const lockedSet = useMemo(() => new Set(Object.values(d.locked).flat()), [d.locked]);
  const missing = allocRows.reduce((a, r) => a + (alloc.deficit[r.id] ?? 0), 0);
  const flaggedN = rows.filter((r) => r.flag).length;
  const issues = useMemo(() => [...checkVariants(variants), ...verifyAgainstOriginal(variants, picked, pinSet, d.groups), ...reconcile(allocRows, alloc, picked, variants, d.scoring).filter((i) => i.kind !== 'thieu-cau')], [variants, allocRows, alloc, picked, d.scoring, pinSet, d.groups]);
  const lostLocks = alloc.lost;
  /** thiếu loại nào, vì sao; câu bị loại do đã dùng (giáo viên tự quyết dùng lại) hoặc do giáo viên đã bấm đổi */
  const lacks = useMemo(() => shortages(rows, probe).map((s) => {
    const r = s.rows[0];
    return {
      ...s,
      reusable: s.avoided > 0 ? avoidedFor(pool, r, avoid, (q, row) => rowMatches(row, q) && eligible(q, effOf, d.policy) && !exclude.has(q.uid)) : [],
      skipped: exclude.size ? pool.filter((q) => exclude.has(q.uid) && rowMatches(r, q) && eligible(q, effOf, d.policy)) : [],
    };
  }), [rows, probe, pool, avoid, effOf, d.policy, exclude]);
  /** nguồn rộng hơn, chỉ khi bù được câu thật */
  const wider = useMemo(() => (lacks.length ? widerSource(rows, d.policy, probe, (policy) => allocate(pool, rows, { ...allocOpts, policy })) : null), [lacks, rows, d.policy, probe, pool, allocOpts]);
  const lockedUsedList = useMemo(() => lockedUsed(idx, d.reuse, Object.values(alloc.picks).flat().filter((u) => lockedSet.has(u))), [idx, d.reuse, alloc, lockedSet]);
  const allowReuse = async (qs: readonly Question[]) => {
    const froms = [...new Set(qs.flatMap((q) => (idx.used.get(q.uid) ?? []).map((p) => p.name)))];
    const label = froms.slice(0, 5).join('; ') + (froms.length > 5 ? '…' : '');
    if (!(await ask({ title: `Cho phép dùng lại ${qs.length} câu?`, ok: 'Cho dùng lại', text: `Các câu này đã dùng ở: ${label}.

HEdu ghi dấu vết việc này vào đề (hedu-de.json) và KHÔNG sửa Ngân hàng. Câu vẫn có thể bị máy chọn ngẫu nhiên cho dòng đang thiếu.` }))) return;
    const at = Date.now();
    upd({ reuse: { ...d.reuse, ...Object.fromEntries(qs.map((q) => [q.uid, { at, from: (idx.used.get(q.uid) ?? []).map((p) => p.id) }])) } });
  };
  const centi = totalCenti(counts, d.scoring);
  const picks = useMemo(() => PARTS.flatMap((p) => picked[p]), [picked]);
  const pimg = useMemo(() => mergeImages(picks), [picks]);
  const unverifiedN = useMemo(() => picks.filter((q) => !verified(effOf(q))).length, [picks, effOf]);
  const unreviewedN = picks.filter((q) => q.review !== 'approved').length;
  const keptN = variant ? PARTS.reduce((a, p) => a + variant.parts[p].filter((s) => s.note).length, 0) : 0;
  const defaultGrade = useMemo(() => busiestGrade(tax, pool), [tax, pool]);
  /** số câu đạt từng mức lấy câu (ghi trên nút), để thấy ngay kho "Đã duyệt" có đủ không */
  const policyN = useMemo(() => Object.fromEntries(POLICIES.map((pl) => [pl, pool.reduce((a, q) => a + (!exclude.has(q.uid) && eligible(q, effOf, pl) ? 1 : 0), 0)])) as Record<Policy, number>, [pool, exclude, effOf]);
  /** số câu phù hợp ghi cạnh từng lựa chọn Lớp/Chương/Bài/Dạng: cùng loại câu, cùng mức độ (khi các ô cùng mức), đạt mức lấy câu */
  const treeStock = (rs: readonly Row[]) => {
    const types = new Set(rs.map((r) => r.type));
    const lv = rs.length && rs.every((r) => r.level === rs[0].level) ? rs[0].level : 'any';
    return scopeCounts(tax, pool.filter((q) => (!types.size || types.has(q.type)) && (lv === 'any' || q.level === lv) && !exclude.has(q.uid) && !avoid.has(q.uid) && eligible(q, effOf, d.policy)));
  };
  const broken = useMemo(() => brokenQuestions(questions), [questions]);

  const gridStock = useMemo(() => stockIndex(pool, (q) => !exclude.has(q.uid) && !avoid.has(q.uid) && eligible(q, effOf, d.policy)), [pool, exclude, avoid, effOf, d.policy]);
  const goStep = (n: 1 | 2 | 3) => { setStep(n); window.scrollTo({ top: 0 }); };
  /** câu khác có thể đặt vào một ô: đúng Dạng bài + loại + mức, đạt mức lấy câu, chưa nằm ở ô khác */
  const candidatesOf = (r: Row): Question[] => {
    const taken = new Set(Object.entries(alloc.picks).filter(([k]) => k !== r.id).flatMap(([, v]) => v));
    return candidatesFor(pool, r, { policy: d.policy, eff: effOf, avoid }, taken).filter((q) => !exclude.has(q.uid));
  };
  const dropLocks = (ids: readonly string[]): Record<string, string[]> => Object.fromEntries(Object.entries(d.locked).filter(([k]) => !ids.includes(k)));
  const stockOf = (r: Row): number => probe.pool[r.id] ?? 0;
  /** lý do chưa lưu/xuất được, hiện ngắn gọn cạnh nút Lưu */
  const blockers = [
    total === 0 && missing === 0 && unchosen === 0 ? 'ma trận chưa có câu' : '',
    unchosen > 0 ? `${unchosen} câu chưa chọn (Tự chọn)` : '',
    missing > 0 ? `thiếu ${missing} câu` : '',
    flaggedN > 0 ? `${flaggedN} dòng cần chọn lại phạm vi` : '',
    lostLocks.length > 0 ? `${lostLocks.length} câu khóa không vào được đề` : '',
    issues.length > 0 ? 'đáp án hoặc tổng số chưa khớp' : '',
    usageBlocked ? 'đang kiểm câu đã dùng' : '',
    pimg.conflicts.length > 0 ? `ảnh trùng tên nhưng khác nội dung (${pimg.conflicts.slice(0, 3).join(', ')})` : '',
  ].filter(Boolean);
  const delRow = (id: string) => { const { [id]: _drop, ...rest } = d.locked; upd({ rows: d.rows.filter((r) => r.id !== id), locked: rest }); };
  const toggleLock = (uid: string) => {
    const rid = rowOf.get(uid);
    if (!rid) return;
    const cur = d.locked[rid] ?? [];
    upd({ locked: { ...d.locked, [rid]: cur.includes(uid) ? cur.filter((u) => u !== uid) : [...cur, uid] } });
  };
  const withoutLock = (uid: string): Record<string, string[]> => { const next: Record<string, string[]> = {}; for (const [k, v] of Object.entries(d.locked)) next[k] = v.filter((u) => u !== uid); return next; };
  const reroll = (uid: string) => { setSwap(null); upd({ rejected: [...d.rejected, uid], locked: withoutLock(uid) }); };
  const replace = (uid: string, to: string) => {
    const rid = rowOf.get(uid);
    if (!rid) return;
    const base = withoutLock(uid);
    setSwap(null);
    upd({ rejected: [...d.rejected, uid], locked: { ...base, [rid]: [...(base[rid] ?? []), to] } });
  };
  const resample = () => upd({ seed: Math.floor(Math.random() * 1e9), rejected: [] });

  const swapRow = swap ? rows.find((r) => r.id === rowOf.get(swap)) : undefined;
  const candidates = useMemo<Question[]>(() => (swapRow ? candidatesFor(pool, swapRow, { policy: d.policy, eff: effOf, avoid }, new Set(picks.map((q) => q.uid))) : []), [swapRow, pool, d.policy, effOf, picks, avoid]);

  const refSheet = useRef<HTMLElement>(null);
  // câu đang chọn: bản in cuộn riêng tới câu đó, không kéo cả trang
  useEffect(() => {
    const box = refSheet.current?.querySelector<HTMLElement>('.mk-print-b');
    const el = active && box?.querySelector<HTMLElement>(`[data-pq="${CSS.escape(active)}"]`);
    if (box && el) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 3;
  }, [active, shown, step]);
  const desktop = isDesktop();
  const draftSig = useMemo(() => sigOf(d), [d]);
  const canExport = !usageBlocked && unchosen === 0 && total > 0 && missing === 0 && variants.length > 0 && issues.length === 0 && lostLocks.length === 0;


  /** Tệp .tex của đề: theo mẫu in đang dùng ở Cài đặt (Sky Panel) nếu dựng được bằng pdfLaTeX, không thì kiểu cũ của HEdu. Mẫu ghi vào hedu-de.json (mauIn). */
  const texSet = (withKeys: boolean): { files: ReturnType<typeof examFiles>; themeId: string; sky: boolean } => {
    const id = loadThemeId();
    const di = loadDefaultInfo();
    const sky = id !== HEDU_THEME_ID ? skyExamFiles(d.info, variants, { withKeys }, id, { schoolYear: di.year, teacher: di.teacher }) : null;
    return sky ? { files: sky, themeId: id, sky: true } : { files: examFiles(d.info, variants, { withKeys }), themeId: HEDU_THEME_ID, sky: false };
  };

  /** Bộ tệp của đề, kèm dấu vân SHA-256 từng tệp nguồn trong hedu-de.json (để về sau biết tệp có bị sửa tay không). */
  const projectFiles = async (name: string) => {
    // tầng xuất: không bao giờ ghi đề khi ma trận còn dòng chưa xử lý (kể cả khi giao diện bị bỏ qua)
    if (rows.some((r) => r.flag)) throw new Error('Ma trận còn dòng chưa xử lý (phạm vi đã xóa hoặc đổi vị trí).');
    // Thư viện có thể đã đổi từ lúc quét: quét lại ngay trước khi ghi; khác kết quả thì làm mới và dừng để giáo viên xem lại
    if (d.usage.on) {
      const fresh = buildIndex((await scanUsage()).projects, d.usage);
      if (usageSig(fresh, d.reuse) !== usageSig(idx, d.reuse)) { usage.refresh(); throw new Error('Thư viện đề đã thay đổi kể từ lần quét trước nên danh sách câu đã dùng được làm mới. Hãy xem lại đề rồi lưu lại'); }
    }
    const { files: tex, themeId: theme, sky } = texSet(d.withKeys);
    const fileHashes = await sourceHashes(tex);
    return [
      ...tex,
      ...(sky ? [] : themeFiles(theme, picks, '')),
      { path: 'hedu-de.json', text: specJson({ info: d.info, rows, policy: d.policy, seed: d.seed, scoring: d.scoring, variants, at: new Date().toISOString(), exceptions: d.exceptions, locked: d.locked, fileHashes, tranhCauDaDung: traceOf(d.usage, idx, d.reuse, new Date().toISOString(), lockedSet), mauIn: themeStamp(theme) }) },
      { path: 'CAN-CO-GI.md', text: requirementsMd(picks, '', name) },
    ];
  };

  const saveToLibrary = async () => {
    if (!canExport || busy) return;
    setBusy(true);
    try {
      const name = `${d.info.title.trim() || 'Đề'} · ${new Date().toLocaleDateString('vi-VN')}`;
      const s = await createFromFiles(name, await projectFiles(name), 'main.tex', variantFile(variants[0].code), picks.map(toSource), pimg.images);
      setSaved({ id: s.id, name: s.name, sig: draftSig });
      upd({ savedSig: draftSig });
      toast(`Đã lưu “${s.name}” vào Thư viện đề. Bấm “Xuất PDF từng mã / ZIP” hoặc mở Thư viện đề để biên dịch.`, { label: 'Mở Thư viện đề', run: () => go({ screen: 'examlib' }) });
    } catch (e) {
      toast(`Không lưu được vào Thư viện đề (${e instanceof Error ? e.message : String(e)}). Đề trên màn hình vẫn còn.`);
    } finally { setBusy(false); }
  };

  const exportFolder = async () => {
    if (!canExport || busy) return;
    const open = window.__TAURI__?.dialog?.open;
    if (!open) { toast('Chỉ xuất được ra thư mục trong bản cài trên Windows.'); return; }
    setBusy(true);
    try {
      const folder = safeFolderName(d.info.title, 'de-hedu');
      const parent = await open({ directory: true, multiple: false, title: 'Chọn nơi tạo thư mục đề' });
      if (!parent || Array.isArray(parent)) return;
      const out = await invoke<string>('export_tex_folder', { parent, name: folder, files: await projectFiles(folder), images: pimg.images });
      toast(`Đã tạo thư mục: ${out}`);
    } catch (e) {
      toast(`Không tạo được thư mục (${e instanceof Error ? e.message : String(e)}).`);
    } finally { setBusy(false); }
  };

  const viewTex = () => {
    if (!variant) return;
    const f = texSet(false).files.find((x) => x.path === variantFile(variant.code));
    if (f) showFile({ title: `Mã LaTeX · mã đề ${variant.code}`, name: f.path, text: f.text, mime: 'application/x-tex' });
  };

  /** đưa một ô của ma trận vào tầm nhìn và đặt con trỏ bàn phím ở đó */
  const showRow = (id: string) => {
    setStep(1); setView('cau');
    setTimeout(() => { const el = document.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`); el?.scrollIntoView({ block: 'center' }); el?.querySelector<HTMLElement>('.sd-q-btn')?.focus({ preventScroll: true }); }, 50);
  };
  const setForm = (f: ReturnType<typeof formOf>) => { const r = applyForm(d.rows, f, { kind: 'grade', id: String(defaultGrade) }, newRowId); upd({ rows: r.rows, locked: dropLocks(r.removed) }); };
  const uidName = (uid: string) => { const q = byUid.get(uid); return q ? `#${q.seq}` : uid; };

  const readyLine = blockers.length > 0
    ? <p className="te-ready bad" role="status"><IcAlert size={14} />Chưa lưu được: {blockers.join(' · ')}.</p>
    : <p className="te-ready ok" role="status"><IcCheck />Sẵn sàng lưu: {total} câu, {d.count} mã đề.</p>;
  const cells: StripCell[] = [...rows].sort((a, b) => TYPES.indexOf(a.type) - TYPES.indexOf(b.type)).map((r) => { const uid = alloc.picks[r.id]?.[0]; return { key: r.id, part: partOf(r.type), level: (uid && byUid.get(uid)?.level) || r.level, uid }; });
  /** chọn một câu từ dải ô: ở Ma trận thì tới hàng của câu, ở Chọn câu thì tới câu trong danh sách và bản in */
  const focusSlot = (uid: string) => {
    const rid = rowOf.get(uid);
    if (step === 1 && rid) { showRow(rid); return; }
    setActive(uid);
    setTimeout(() => document.querySelector(`[data-slot="${CSS.escape(uid)}"]`)?.scrollIntoView({ block: 'center' }), 50);
  };

  const flagged = rows.filter((r) => r.flag);
  /** Việc phải xử lí mới lưu được đề: mỗi dòng nói thiếu gì, vì sao, và nút sửa ngay tại chỗ. */
  const needs = rows.length > 0 && (lacks.length > 0 || unchosen > 0 || flagged.length > 0 || lostLocks.length > 0 || issues.length > 0 || usageBlocked) && (
    <section className="sd-card sd-need" aria-label="Việc cần làm để lưu được đề" role="status">
      {lacks.length > 0 && <>
        <div className="sd-need-h">
          <h2><IcAlert size={16} />{d.mode === 'manual' ? 'Có ô không đủ câu để chọn' : `Đề còn thiếu ${lacks.reduce((a, s) => a + s.lack, 0)} câu`}</h2>
          {wider && <button type="button" className="btn" title={wider.policy === 'tat-ca' ? 'Câu chưa duyệt sẽ có cảnh báo trên đề' : undefined} onClick={() => upd({ policy: wider.policy })}>Lấy từ “{POLICY_SHORT[wider.policy]}”: thêm được {wider.gain} câu</button>}
          <button type="button" className="btn" onClick={() => go({ screen: 'editor' })}>Soạn thêm câu</button>
        </div>
        <ul>{lacks.map((s) => { const r = s.rows[0]; return (
          <li key={r.id}>
            <span><b>{TYPE_LABEL[r.type]}{r.level !== 'any' && `, ${LEVEL_LABEL[r.level]}`}: thiếu {s.lack} câu.</b> {scopeLabel(r.scope, tax) ?? r.label}: {whyShort(s, s.skipped.length)}.</span>
            {s.reusable.length > 0 && <button type="button" className="linkbtn" onClick={() => { void allowReuse(s.reusable); }}>Cho dùng lại {s.reusable.length} câu đã dùng</button>}
            {s.skipped.length > 0 && <button type="button" className="linkbtn" onClick={() => { const back = new Set(s.skipped.map((q) => q.uid)); upd({ rejected: d.rejected.filter((u) => !back.has(u)) }); }}>Lấy lại {s.skipped.length} câu đã đổi</button>}
            <button type="button" className="linkbtn" onClick={() => showRow(s.empty[0].id)}>Sửa ô trống</button>
            <button type="button" className="linkbtn" onClick={() => { const drop = new Set(s.empty.map((x) => x.id)); upd({ rows: d.rows.filter((x) => !drop.has(x.id)), locked: dropLocks([...drop]) }); }}>Bỏ {s.empty.length} ô trống</button>
          </li>); })}</ul>
      </>}
      {unchosen > 0 && <p><IcAlert size={16} /><span>Còn <b>{unchosen} câu chưa chọn</b> (đang ở chế độ Tự chọn).</span><button type="button" className="linkbtn" onClick={() => showRow(rows.find((r) => !d.locked[r.id]?.length)!.id)}>Tới ô đầu tiên</button><button type="button" className="linkbtn" onClick={() => upd({ mode: 'random' })}>Để máy chọn nốt</button></p>}
      {flagged.length > 0 && <p><IcAlert size={16} /><span><b>{flagged.length} câu cần chọn lại phạm vi</b> vì mục trong cây chương trình đã bị xoá hoặc đổi vị trí.</span><button type="button" className="linkbtn" onClick={() => showRow(flagged[0].id)}>Tới ô đầu tiên</button></p>}
      {usageBlocked && <p><IcAlert size={16} /><span>{usage.error ? 'Chưa kiểm tra được câu đã dùng vì không quét được Thư viện đề, nên chưa lưu được.' : 'Đang quét Thư viện đề để tránh câu đã dùng; quét xong mới lưu được.'}</span>{usage.error && <button type="button" className="linkbtn" onClick={usage.refresh}>Quét lại</button>}</p>}
      {lostLocks.length > 0 && <>
        <p><IcAlert size={16} /><span><b>{lostLocks.length} câu đã khoá không còn vào được đề</b>, chỗ đó đang trống hoặc đã thay bằng câu khác.</span><button type="button" className="linkbtn" onClick={() => { const drop = new Set(lostLocks.map((l) => l.uid)); const next: Record<string, string[]> = {}; for (const [k, v] of Object.entries(d.locked)) next[k] = v.filter((u) => !drop.has(u)); upd({ locked: next }); }}>Bỏ khoá các câu này, máy chọn câu khác</button></p>
        <ul>{lostLocks.slice(0, 20).map((l) => <li key={l.uid}>Câu {uidName(l.uid)}: {LOST_LABEL[l.why]}</li>)}</ul>
      </>}
      {issues.length > 0 && <>
        <p><IcAlert size={16} /><b>Đáp án hoặc tổng số chưa khớp ở {issues.length} chỗ:</b></p>
        <ul>{issues.slice(0, 8).map((i, k) => <li key={k}>{i.msg}{i.uid && ` · ${uidName(i.uid)}`}</li>)}{issues.length > 8 && <li>… và {issues.length - 8} chỗ nữa</li>}</ul>
      </>}
    </section>
  );
  /** Điều nên biết nhưng không chặn việc lưu: gói trong một dòng, bấm mới mở chi tiết. */
  const noteList = [
    unreviewedN > 0 && { s: `${unreviewedN} câu chưa duyệt`, t: `${unreviewedN} câu trong đề chưa được duyệt nội dung (vào đề vì bạn đã xác nhận ngoại lệ hoặc đang lấy từ “Mọi câu”).` },
    unverifiedN > 0 && d.policy !== 'xac-minh' && { s: `${unverifiedN} câu chưa xác minh Dạng`, t: `${unverifiedN}/${total} câu chưa được giáo viên xác minh Dạng và mức độ, nên xem lại trước khi ra đề chính thức. “Đã duyệt nội dung” không phải là xác minh phân loại: số câu theo mức độ có thể lệch, và ID hợp lệ vẫn có thể sai lớp. Muốn chỉ lấy câu đã xác minh, chọn nguồn “Đã xác minh”.` },
    keptN > 0 && { s: `${keptN} câu không trộn phương án`, t: `${keptN} câu trong mã đang xem giữ nguyên thứ tự phương án vì không nhận diện chắc (rê vào nhãn “Giữ nguyên phương án” ở bước 2 để xem lý do).` },
    lockedUsedList.length > 0 && { s: `${lockedUsedList.length} câu khoá đã dùng ở đề khác`, t: `Câu bạn đã khoá vẫn được giữ, HEdu ghi dấu vết vào hedu-de.json: ${lockedUsedList.slice(0, 10).map((l) => `${uidName(l.uid)} (${l.from.slice(0, 3).map((p) => p.name).join('; ')})`).join(', ')}.` },
    broken.length > 0 && { s: `${broken.length} câu trong kho không dùng được`, t: `Các câu này có ký tự điều khiển lạ trong LaTeX (làm TeX báo lỗi) nên không được bốc, vẫn còn nguyên trong Ngân hàng: ${broken.slice(0, 50).map((b) => `#${b.seq}`).join(', ')}${broken.length > 50 ? ` và ${broken.length - 50} câu nữa` : ''}.` },
  ].filter((x) => !!x);
  const notes = noteList.length > 0 && (
    <details className="sd-notes"><summary><IcInfo size={15} /><span>Lưu ý: {noteList.map((x) => x.s).join(' · ')}</span></summary><ul>{noteList.map((x) => <li key={x.s}>{x.t}</li>)}</ul></details>
  );

  return (
    <>
      <header className="page-head te-head dt-head sd-head">
        <div className="te-title">
          <h1>Soạn đề</h1>
          <span className="te-sub" title="Đề đang soạn tự lưu nháp">{d.info.title || 'Đề mới'} · tự lưu nháp</span>
        </div>
        <DraftMenu d={d} onSwitch={(t) => onSwitch(d, t)} />
        <nav className="te-steps" role="tablist" aria-label="Các bước">
          {([[1, 'Ma trận'], [2, 'Chọn câu & xem trước'], [3, 'Trộn mã & lưu']] as const).map(([n, l]) => (
            <button key={n} type="button" role="tab" aria-selected={step === n} className={step > n && total > 0 ? 'done' : undefined} onClick={() => goStep(n)}><i>{step > n && total > 0 ? '✓' : n}</i>{l}</button>
          ))}
        </nav>
        <div className="head-actions">
          {step > 1 && <button type="button" className="btn" onClick={() => goStep((step - 1) as 1 | 2)}>‹ {step === 2 ? 'Ma trận' : 'Chọn câu'}</button>}
          {step < 3 && <button type="button" className="btn btn-accent" disabled={step === 1 && total === 0} onClick={() => goStep((step + 1) as 2 | 3)}>Tiếp: {step === 1 ? 'Chọn câu' : 'Trộn mã'} ›</button>}
        </div>
      </header>

      <div className="body-row sd-body">
        {step < 3 && <div className="te-main">
          {(step === 1 || rows.length > 0) && <ExamSummary cells={cells} score={fmtScore(centi)} stats={slotLevels} active={step === 2 ? active : null} onPick={focusSlot} onEmpty={showRow} onCount={step === 1 ? (p, n) => setForm({ ...formOf(d.rows), [p]: n }) : undefined} />}
          {needs}
          {notes}
          {step === 1 && <section className="sd-card" aria-label="Ma trận đề">
            <div className="sd-tools">
              <div className="seg" role="group" aria-label="Kiểu xem ma trận">
                <button type="button" aria-pressed={view === 'cau'} onClick={() => setView('cau')}>Từng câu</button>
                <button type="button" aria-pressed={view === 'bang'} title="Nhập nhanh: gõ số câu cho từng Dạng và mức độ" onClick={() => setView('bang')}>Bảng Dạng</button>
              </div>
              <div className="seg" role="group" aria-label="Cách lấy câu">
                <button type="button" aria-pressed={d.mode === 'random'} title="Máy chọn ngẫu nhiên câu đúng phạm vi và mức độ cho từng ô; khoá được câu ưng ý" onClick={() => upd({ mode: 'random' })}>Máy chọn</button>
                <button type="button" aria-pressed={d.mode === 'manual'} title="Bạn tự chọn câu cho từng ô" onClick={() => upd({ mode: 'manual' })}>Tự chọn</button>
              </div>
              <label className="sd-src" title={POLICY_LABEL[d.policy]}>Nguồn
                <select className="sel" value={d.policy} onChange={(e) => upd({ policy: e.target.value as Policy })}>
                  {POLICIES.map((p) => <option key={p} value={p} title={POLICY_LABEL[p]}>{POLICY_SHORT[p]} ({policyN[p].toLocaleString('vi-VN')} câu)</option>)}
                </select>
              </label>
              <button type="button" className={`btn${d.usage.on ? ' on' : ''}`} aria-expanded={usageOpen} onClick={() => setUsageOpen(!usageOpen)}>Tránh câu đã dùng{d.usage.on && `: ${idx.used.size.toLocaleString('vi-VN')}`} <Down /></button>
              <span className="sd-sp" />
              <button type="button" className="btn" onClick={() => setTplDlg(true)} title="Lưu ma trận vào kho (có tên), hoặc lấy ma trận đã lưu">Kho ma trận…</button>
              {rows.length > 0 && <button type="button" className="btn btn-ghost" title="Xoá ma trận và các câu đã chọn" onClick={() => { void ask({ title: 'Làm lại từ đầu?', ok: 'Xoá ma trận', cancel: 'Giữ lại', danger: true, text: 'Xoá toàn bộ ma trận và các câu đã chọn, đã khoá.' }).then((y) => { if (y) upd({ rows: [], locked: {}, rejected: [] }); }); }}>Làm lại</button>}
            </div>
            {usageOpen && <ExamUsagePanel scope={d.usage} onScope={(u) => upd({ usage: u })} usage={usage} idx={idx} />}
            {undoTpl && <p className="sd-undo" role="status">{undoTpl.note} <button type="button" className="linkbtn" onClick={() => { setD(undoTpl.prev); setUndoTpl(null); toast('Đã hoàn tác áp dụng mẫu.'); }}>Hoàn tác áp dụng mẫu</button></p>}
            {view === 'cau' ? (
              <SlotMatrix rows={rows} tax={tax} defaultGrade={defaultGrade} scoring={d.scoring} mode={d.mode} picks={alloc.picks} locked={d.locked} byUid={byUid}
                stockOf={stockOf} candidatesOf={candidatesOf} treeStock={treeStock} onForm={setForm}
                onPatch={(ids, patch) => { const r = patchSlots(d.rows, ids, patch); upd({ rows: r.rows, locked: dropLocks(r.touched) }); }}
                onDelete={delRow} onMove={(id, dir) => upd({ rows: moveSlot(d.rows, id, dir) })}
                onChoose={(rid, uid) => { const base = withoutLock(uid); upd({ locked: { ...base, [rid]: [uid] }, rejected: d.rejected.filter((u) => u !== uid) }); }}
                onLock={(rid, uid) => upd({ locked: { ...withoutLock(uid), [rid]: [uid] } })}
                onUnlock={(rid) => upd({ locked: dropLocks([rid]) })}
                onReroll={reroll} />
            ) : (
              <ExamMatrixGrid tax={tax} stock={gridStock} rows={d.rows} defaultGrade={defaultGrade} onChange={(next) => upd({ rows: next, locked: Object.fromEntries(Object.entries(d.locked).filter(([k]) => next.some((r) => r.id === k))) })} />
            )}
          </section>}

          {step === 2 && (
          <section className="mk-list" aria-label="Các câu trong đề">
            <div className="mk-bar">
              <button type="button" className="btn" onClick={resample} disabled={total === 0} title="Chọn lại câu ngẫu nhiên, giữ nguyên câu đã khoá"><IcRefresh />Bốc lại câu chưa khoá</button>
              <span className="te-note">{lockedSet.size > 0 ? `Đang khoá ${lockedSet.size} câu` : 'Khoá câu muốn giữ rồi hãy bốc lại'}</span>
            </div>
            {total === 0 && <div className="sd-empty"><b>Chưa có câu nào</b><span>Đặt số câu ở bước Ma trận, hoặc chọn câu trong Ngân hàng rồi bấm “Thêm vào đề”.</span><button type="button" className="btn" onClick={() => goStep(1)}>Về bước Ma trận</button></div>}
            {variant && PARTS.map((p) => variant.parts[p].length > 0 && (
              <div key={p}>
                <h2 className="mk-ph">{PART_NAME[p].replace(' · ', '. ')}<small>{variant.parts[p].length} câu</small></h2>
                {variant.parts[p].map((s, k) => (
                  <SlotRow key={s.q.uid} slot={s} number={k + 1} active={active === s.q.uid} onSelect={() => { setSwap(null); setActive(active === s.q.uid ? null : s.q.uid); }} pinned={pinSet.has(s.q.uid)} fixedOpt={fixedSet.has(s.q.uid)} isChoice={s.q.type === 'tn'} grouped={!!d.groups[s.q.uid]} canJoin={picked[p].findIndex((q) => q.uid === s.q.uid) > 0} onGroup={() => toggleGroup(p, s.q.uid)} onPin={() => upd({ pins: pinSet.has(s.q.uid) ? d.pins.filter((u) => u !== s.q.uid) : [...d.pins, s.q.uid] })} onFixOpt={() => upd({ fixedOpts: fixedSet.has(s.q.uid) ? d.fixedOpts.filter((u) => u !== s.q.uid) : [...d.fixedOpts, s.q.uid] })} locked={lockedSet.has(s.q.uid)} verifiedDa={unverifiedN === total || verified(effOf(s.q))} exception={!!d.exceptions[s.q.uid]}
                        swapping={swap === s.q.uid} onLock={() => toggleLock(s.q.uid)} onSwap={() => setSwap(swap === s.q.uid ? null : s.q.uid)} onReroll={() => reroll(s.q.uid)}>
                      {swap === s.q.uid && (
                        <div className="te-swap" role="region" aria-label="Chọn câu thay thế">
                          <div className="te-swap-h"><b>Thay bằng câu khác cùng dòng ({candidates.length} câu)</b><button type="button" className="btn btn-sm btn-ghost" onClick={() => setSwap(null)}>Đóng</button></div>
                          {candidates.length === 0 ? <p className="te-note">Không còn câu nào khác khớp dòng này ở mức “{POLICY_SHORT[d.policy]}”.</p> : (
                            <ul>
                              {candidates.slice(0, 40).map((c) => (
                                <li key={c.uid}><span className="te-snip">{stemSnippet(c.latex, 140)}{usedAtLabel(idx, c.uid) && <em className="te-note"> · Đã dùng ở: {usedAtLabel(idx, c.uid)} (bạn đã cho phép dùng lại)</em>}</span><button type="button" className="btn btn-sm" onClick={() => replace(s.q.uid, c.uid)}>Dùng câu này</button></li>
                              ))}
                              {candidates.length > 40 && <li className="te-note">Còn {candidates.length - 40} câu nữa; thu hẹp dòng ma trận để xem.</li>}
                            </ul>
                          )}
                        </div>
                      )}
                  </SlotRow>
                ))}
              </div>
            ))}
          </section>
          )}
        </div>}

        {step === 2 && (
          <aside className="mk-print" aria-label="Bản in" ref={refSheet}>
            <div className="mk-print-h">
              <b>Bản in</b>
              <div className="codes" role="group" aria-label="Xem mã đề">
                {variants.map((v, i) => <button key={v.code} type="button" className="code" aria-pressed={i === Math.min(shown, variants.length - 1)} title={i === 0 ? 'Mã gốc: giữ nguyên thứ tự' : undefined} onClick={() => setShown(i)}>{v.code}</button>)}
              </div>
            </div>
            <div className="mk-print-b">
              <div className="sheet">
                <div className="sheet-top">
                  <div><b>{d.info.dept || '[SỞ GD&ĐT]'}</b><b>{d.info.school || '[TÊN TRƯỜNG]'}</b>{d.info.group && <span>{d.info.group}</span>}</div>
                  <div><b>{d.info.title.toUpperCase()}</b><span>{d.info.subject}</span><span>Thời gian làm bài: {d.info.minutes} phút</span>{d.info.note && <span>{d.info.note}</span>}</div>
                </div>
                <div className="sheet-code">Mã đề {variant?.code ?? d.firstCode}</div>
                {variant && PARTS.map((p) => variant.parts[p].length > 0 && (
                  <div key={p} className="te-part">
                    <PartHead text={p === 'p4' ? PART_HEAD[p] : `${PART_HEAD[p]} Thí sinh trả lời từ câu 1 đến câu ${variant.parts[p].length}.`} />
                    {variant.parts[p].map((s, k) => <PrintQ key={s.q.uid} slot={s} number={k + 1} active={active === s.q.uid} />)}
                  </div>
                ))}
              </div>
            </div>
            {readyLine}
          </aside>
        )}

        {step === 3 && <div className="sd-out">
          {needs}
          <section className="sd-card sd-form" aria-label="Thông tin đề">
            <h2>Thông tin đề</h2>
            <label className="lbl">Kỳ thi<input className="inp" type="text" value={d.info.title} onChange={(e) => upd({ info: { ...d.info, title: e.target.value } })} /></label>
            <div className="grid2">
              <label className="lbl">Môn<input className="inp" type="text" value={d.info.subject} onChange={(e) => upd({ info: { ...d.info, subject: e.target.value } })} /></label>
              <label className="lbl">Thời gian (phút)<input className="inp" type="number" min={1} max={600} value={d.info.minutes} onChange={(e) => upd({ info: { ...d.info, minutes: Math.max(1, Math.min(600, Number(e.target.value) || 1)) } })} /></label>
            </div>
            <label className="lbl">Sở / phòng giáo dục<input className="inp" type="text" placeholder="SỞ GD&ĐT …" value={d.info.dept} onChange={(e) => upd({ info: { ...d.info, dept: e.target.value } })} /></label>
            <label className="lbl">Trường<input className="inp" type="text" placeholder="TRƯỜNG THPT …" value={d.info.school} onChange={(e) => upd({ info: { ...d.info, school: e.target.value } })} /></label>
            <label className="lbl">Tổ / bộ môn<input className="inp" type="text" value={d.info.group} onChange={(e) => upd({ info: { ...d.info, group: e.target.value } })} /></label>
            <label className="lbl">Ghi chú dưới thời gian<input className="inp" type="text" placeholder="(Đề thi có … trang)" value={d.info.note} onChange={(e) => upd({ info: { ...d.info, note: e.target.value } })} /></label>
          </section>

          <section className="sd-card sd-form" aria-label="Mã đề và cách trộn">
            <h2>Mã đề và cách trộn</h2>
            <div className="grid2">
              <div className="lbl">Số mã đề
                <span className="sd-count">
                  <button type="button" aria-label="Bớt một mã đề" disabled={d.count <= 1} onClick={() => upd({ count: Math.max(1, d.count - 1) })}>−</button>
                  <output aria-live="polite">{d.count}</output>
                  <button type="button" aria-label="Thêm một mã đề" disabled={d.count >= 24} onClick={() => upd({ count: Math.min(24, d.count + 1) })}>+</button>
                </span>
              </div>
              <label className="lbl">Mã đề đầu tiên<input className="inp" type="number" min={1} max={9999} value={d.firstCode} onChange={(e) => upd({ firstCode: Math.max(1, Math.min(9999, Number(e.target.value) || 101)) })} /></label>
            </div>
            <div className="sd-sws">
              <label><input type="checkbox" checked={d.shuffleQuestions} onChange={(e) => upd({ shuffleQuestions: e.target.checked })} /><span>Trộn thứ tự câu trong từng phần{d.pins.length > 0 && <small>Đang ghim vị trí {d.pins.length} câu</small>}</span></label>
              <label><input type="checkbox" checked={d.shuffleOptions} onChange={(e) => upd({ shuffleOptions: e.target.checked })} /><span>Trộn phương án A, B, C, D{d.fixedOpts.length > 0 && <small>Đang giữ phương án {d.fixedOpts.length} câu</small>}</span></label>
              <label><input type="checkbox" checked={d.balanceKeys} disabled={!d.shuffleOptions} onChange={(e) => upd({ balanceKeys: e.target.checked })} /><span>Cân bằng đáp án A–D giữa các mã<small>Số đáp án A, B, C, D gần đều nhau, hạn chế trùng đáp án giữa các mã</small></span></label>
              <label><input type="checkbox" checked={d.withKeys} onChange={(e) => upd({ withKeys: e.target.checked })} /><span>Tạo tệp đáp án cho giáo viên<small>Tệp riêng, không nằm trong PDF đề</small></span></label>
            </div>
            <p className="te-note">Mã đầu giữ nguyên thứ tự gốc, các mã sau được trộn. Ghim vị trí hoặc giữ phương án từng câu ở bước 2.</p>
            <details className="sd-score" open={counts.p4 > 0 || undefined}>
              <summary>Thang điểm mỗi câu: {fmtScore(d.scoring.p1)} · {fmtScore(d.scoring.p2)} · {fmtScore(d.scoring.p3)}{counts.p4 > 0 && ` · ${fmtScore(d.scoring.p4)}`}</summary>
              <label className="lbl">Điểm tối đa mỗi câu tự luận<input className="inp" type="number" min={0} max={10} step={0.25} value={d.scoring.p4 / 100} onChange={(e) => upd({ scoring: { ...d.scoring, p4: Math.max(0, Math.min(1000, Math.round((Number(e.target.value) || 0) * 100))) } })} /></label>
              <p className="te-note">Phần I {fmtScore(d.scoring.p1)}, Phần II {fmtScore(d.scoring.p2)}, Phần III {fmtScore(d.scoring.p3)} điểm mỗi câu. Câu Đúng/Sai tính theo số ý đúng: 1 ý {fmtScore(DS_POINTS_CENTI[1])}, 2 ý {fmtScore(DS_POINTS_CENTI[2])}, 3 ý {fmtScore(DS_POINTS_CENTI[3])}, 4 ý {fmtScore(DS_POINTS_CENTI[4])}.</p>
            </details>
          </section>

          <section className="sd-card sd-form sd-save" aria-label="Lưu và xuất đề">
            <h2>Lưu và xuất</h2>
            <p className="sd-tot"><b>{total}</b> câu <b>{fmtScore(centi)}</b> điểm <b>{d.count}</b> mã đề</p>
            <p className="te-note">{PARTS.filter((p) => counts[p] > 0).map((p) => `${counts[p]} ${PART_NAME[p].split(' · ')[1].toLowerCase()}`).join(', ')}</p>
            {readyLine}
            <button type="button" className="btn btn-accent" disabled={!canExport || busy || !desktop} onClick={() => { void saveToLibrary(); }}>{busy ? 'Đang lưu…' : 'Lưu vào Thư viện đề'}</button>
            <button type="button" className="btn" disabled={!saved || saved.sig !== draftSig || busy || !desktop} title={saved && saved.sig === draftSig ? 'PDF từng mã đề và gói ZIP giáo viên/học sinh' : 'Lưu vào Thư viện đề trước (đề đã đổi sau lần lưu gần nhất)'} onClick={() => setExportDlg(true)}>Xuất PDF từng mã / ZIP…</button>
            <div className="grid2">
              <button type="button" className="btn" disabled={!canExport || busy || !desktop} title={desktop ? 'Xuất từng mã đề ra Word (.docx), không cần lưu trước' : 'Xuất Word chỉ có trong bản cài trên Windows'} onClick={() => setWordDlg(true)}>Xuất Word…</button>
              <button type="button" className="btn" disabled={!canExport || busy} onClick={desktop ? () => { void exportFolder(); } : viewTex}>{desktop ? 'Thư mục .tex' : 'Xem mã .tex'}</button>
            </div>
            {desktop && canExport && !(saved && saved.sig === draftSig) && <p className="te-note">Lưu vào Thư viện đề trước rồi mới xuất được PDF, ZIP. Word và .tex thì xuất ngay được.</p>}
            {!desktop && <p className="te-note">Lưu vào Thư viện đề và biên dịch PDF chỉ có trong bản cài trên Windows. Ở đây xem được mã .tex.</p>}
          </section>

          {variants.length > 0 && total > 0 && (d.withKeys || stats.perCode.some((c) => c.counts.some(Boolean))) && (
            <section className="sd-card sd-form sd-keys" aria-label="Bảng đáp án">
              <h2>Đáp án các mã đề</h2>
              {stats.perCode.some((c) => c.counts.some(Boolean)) && <p className={issues.length === 0 ? 'te-note' : 'te-bad'} role="status">{issues.length === 0 ? '✓ Đối chiếu câu gốc: mọi mã khớp.' : `${issues.length} chỗ chưa khớp câu gốc (xem cảnh báo).`}{stats.sameEverywhere.length > 0 ? ` ${stats.sameEverywhere.length} câu có cùng một đáp án ở mọi mã.` : ' Không câu nào trùng đáp án ở mọi mã.'}</p>}
              <div className="sd-keys-t" tabIndex={0} role="group" aria-label="Bảng đáp án, cuộn ngang được">
                <table className="keytbl">
                  <thead>
                    <tr>
                      <th>Mã đề</th>
                      {'ABCD'.split('').map((x) => <th key={x} className="n" title={`Số câu Phần I có đáp án ${x}`}>Số {x}</th>)}
                      {d.withKeys && <>
                      {variants[0].parts.p1.map((_, i) => <th key={'a' + i}>I.{i + 1}</th>)}
                      {variants[0].parts.p2.map((_, i) => <th key={'b' + i}>II.{i + 1}</th>)}
                      {variants[0].parts.p3.map((_, i) => <th key={'c' + i}>III.{i + 1}</th>)}</>}
                    </tr>
                  </thead>
                  <tbody>
                    {variants.map((v, k) => (
                      <tr key={v.code}>
                        <td>{v.code}</td>
                        {[0, 1, 2, 3].map((i) => <td key={'n' + i} className="n">{stats.perCode[k]?.counts[i] ?? 0}</td>)}
                        {d.withKeys && [...v.parts.p1, ...v.parts.p2, ...v.parts.p3].map((s, i) => <td key={i}>{s.key.replace(/^\$([^$]*)\$$/, '$1').replace('{,}', ',')}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>}
      </div>
      {tplDlg && <ExamTemplatesDialog draft={d} onToast={toast} onClose={() => setTplDlg(false)} onApply={(next, prev, note) => { setUndoTpl({ prev, note }); setD(next); setSwap(null); }} />}
      {wordDlg && (() => {
        const t = texSet(false);
        const codes = variants.map((v) => ({ code: v.code, text: t.files.find((f) => f.path === variantFile(v.code))?.text ?? '' })).filter((c) => c.text);
        const di = loadDefaultInfo();
        return <ExamWordDialog codes={codes} images={pimg.images} themed={t.sky ? { themeId: t.themeId, themeName: themeOf(t.themeId).name, info: { schoolYear: di.year, teacher: di.teacher } } : undefined} onToast={toast} onClose={() => setWordDlg(false)} />;
      })()}
      {exportDlg && saved && <ExamExportDialog id={saved.id} name={saved.name} onToast={toast} onClose={() => setExportDlg(false)} />}
    </>
  );
}
