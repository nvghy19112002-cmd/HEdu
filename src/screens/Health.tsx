// Màn "Cần xử lí": quét mọi câu theo từng đợt nhỏ (không treo giao diện), bên trái là các nhóm việc, bên phải là câu của nhóm đang chọn.
// Bảng quét CHỈ ĐỌC; chỉ "Duyệt hàng loạt" (sau khi xác nhận) và các hộp nhờ Claude / xác minh mới ghi.
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useApp } from '../app-context';
import { ClaudeIdDialog } from '../components/ClaudeIdDialog';
import { ClaudeReviewDialog } from '../components/ClaudeReviewDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { IcCheck, IcEdit, IcRefresh } from '../components/Icons';
import { LevelMark } from '../components/QSheet';
import { VerifyQueue } from '../components/VerifyQueue';
import { approveRun } from '../lib/approverun';
import { planApprove } from '../lib/approveids';
import { emptyFilters, type BankFilters } from '../lib/bankfilter';
import { addToReport, emptyReport, HEALTH, healthFlags, type HealthKey, type HealthReport } from '../lib/bankhealth';
import { saveSession } from '../lib/banksession';
import type { TriageKind } from '../lib/banktriage';
import { loadSort } from '../lib/bankview';
import { useTaxonomy } from '../lib/curriculum';
import { seqLabel } from '../lib/id';
import { effectiveOf, getRec, useIdReview } from '../lib/idreview';
import { stemHtml } from '../lib/snippet';
import { useBank } from '../lib/store';
import { indexOf } from '../lib/taxonomy';
import { taxRevision } from '../lib/taxpath';
import { TYPE_LABEL, type Question } from '../lib/types';
import { useTriage } from '../lib/usetriage';

const nf = new Intl.NumberFormat('vi-VN');
const PAGE = 50;
/** Kết quả lần quét gần nhất: vào lại màn mà ngân hàng, cây và phần xác minh chưa đổi thì dùng luôn, khỏi quét lại. */
let last: { questions: readonly Question[]; tax: unknown; ver: unknown; rep: HealthReport; at: Date } | null = null;
type Key = HealthKey | 'dup';
interface Group { key: Key; tone: 'loi' | 'canh' | 'tin'; label: string; hint: string; uids: readonly string[] }
/** Nhóm nào có bộ lọc tương ứng ở màn Câu hỏi thì mở được cả nhóm ở đó. */
const IN_BANK: Partial<Record<Key, { f?: Partial<BankFilters>; triage?: TriageKind }>> = {
  'can-sua': { f: { review: 'needs_fix' } }, 'chua-kiem': { f: { review: 'unreviewed' } },
  dup: { triage: 'dup' }, 'chua-id': { triage: 'noid' }, 'thieu-loi-giai': { triage: 'nosol' },
};

const Row = memo(function Row({ q, onOpen, onEdit }: { q: Question; onOpen(uid: string): void; onEdit(uid: string): void }) {
  const html = useMemo(() => stemHtml(q.latex), [q.latex]);
  return (
    <li className="vc-q">
      <div className="vc-q-b">
        {html ? <div className="vc-stem" dangerouslySetInnerHTML={{ __html: html }} /> : <div className="vc-stem">(đề bài trống)</div>}
        <div className="vc-meta"><LevelMark level={q.level} /><span>{TYPE_LABEL[q.type]}</span><span>{seqLabel(q.seq)}</span></div>
      </div>
      <button type="button" className="btn vc-quiet" aria-label={`Xem câu ${seqLabel(q.seq)}`} onClick={() => onOpen(q.uid)}>Xem</button>
      <button type="button" className="btn btn-outline" aria-label={`Sửa câu ${seqLabel(q.seq)}`} onClick={() => onEdit(q.uid)}><IcEdit size={15} />Sửa</button>
    </li>
  );
});

export function HealthScreen() {
  const { go, toast } = useApp();
  const { questions } = useBank();
  const { tax } = useTaxonomy();
  const ix = useMemo(() => indexOf(tax), [tax]);
  const rev = taxRevision(tax);
  const reviewVer = useIdReview();
  const tri = useTriage(questions);
  const effOf = useMemo(() => (q: Question) => effectiveOf(q, getRec(q.uid), { ix, taxRev: rev }), [ix, rev, reviewVer]); // eslint-disable-line react-hooks/exhaustive-deps
  const kept = last && last.questions === questions && last.tax === tax && last.ver === reviewVer ? last : null;
  const [rep, setRep] = useState<HealthReport>(() => kept?.rep ?? emptyReport(questions.length));
  const [scanned, setScanned] = useState(kept ? questions.length : 0);
  const everDone = useRef(!!kept);
  const [running, setRunning] = useState(!kept && questions.length > 0);
  const [doneAt, setDoneAt] = useState<Date | null>(kept?.at ?? null);
  const [again, setAgain] = useState(0);
  const [pick, setPick] = useState<Key | 'duyet' | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [inclFix, setInclFix] = useState(false);
  const [ask, setAsk] = useState(false);
  const [apBusy, setApBusy] = useState(false);
  const [apMsg, setApMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dlg, setDlg] = useState<{ kind: 'id' | 'review' | 'queue'; uids: string[] } | null>(null); // chụp danh sách lúc mở: quét lại không làm hụt lô

  const plan = useMemo(() => planApprove(questions, effOf, { includeNeedsFix: inclFix }), [questions, effOf, inclFix]);
  const planN = useMemo(() => new Set([...plan.review, ...plan.verify]).size, [plan]);
  const doApprove = async () => {
    setAsk(false); setApBusy(true); setApMsg(null);
    try { setApMsg(await approveRun(plan, rev, effOf)); } catch (e) { setApMsg({ ok: false, text: `Chưa duyệt xong: ${e instanceof Error ? e.message : String(e)}. Bấm lại để làm nốt.` }); } finally { setApBusy(false); }
  };
  const byUid = useMemo(() => new Map(questions.map((q) => [q.uid, q] as const)), [questions]);

  // quét theo đợt 60 câu, nhường chỗ cho giao diện giữa các đợt; đổi ngân hàng/cây/xác minh ⇒ quét lại
  const dlgOpen = !!dlg;
  useEffect(() => {
    if (dlgOpen) return; // đang mở hộp nhờ Claude / xác minh thì đợi đóng rồi quét một lần
    if (again === 0 && last && last.questions === questions && last.tax === tax && last.ver === reviewVer) {
      setRep(last.rep); setScanned(questions.length); setRunning(false); setDoneAt(last.at); everDone.current = true;
      return;
    }
    let stop = false;
    const r = emptyReport(questions.length);
    // quét lại thì giữ kết quả cũ trên màn tới khi xong, để danh sách đang xem không biến mất rồi hiện lại
    if (!everDone.current) setRep(r);
    setScanned(0); setRunning(questions.length > 0);
    let i = 0;
    const step = () => {
      if (stop) return;
      const until = Math.min(i + 60, questions.length);
      for (; i < until; i++) {
        const q = questions[i];
        let flags: HealthKey[];
        // một câu hỏng tới mức không đọc nổi thì xếp vào nhóm lỗi, không để cả lượt quét dừng giữa chừng
        try { flags = healthFlags(q, effOf(q)); } catch { flags = ['loi-xem-truoc']; }
        addToReport(r, q.uid, flags);
      }
      const end = i >= questions.length;
      setScanned(i);
      if (end || !everDone.current) setRep({ ...r, counts: { ...r.counts } });
      if (!end) setTimeout(step, 0); else { const at = new Date(); last = { questions, tax, ver: reviewVer, rep: { ...r, counts: { ...r.counts } }, at }; everDone.current = true; setRunning(false); setDoneAt(at); }
    };
    const t = setTimeout(step, 0);
    return () => { stop = true; clearTimeout(t); };
  }, [questions, effOf, again, dlgOpen]); // eslint-disable-line react-hooks/exhaustive-deps -- effOf đổi mỗi khi tax hoặc reviewVer đổi

  const groups = useMemo(() => {
    const out: Group[] = HEALTH.map((h) => ({ ...h, uids: rep.uids[h.key] }));
    const dup = [...tri.kinds].filter(([, k]) => k.includes('dup')).map(([uid]) => uid);
    out.splice(out.findIndex((g) => g.key === 'chua-id'), 0, { key: 'dup', tone: 'canh', label: 'Trùng nội dung', hint: 'Giống nhau nguyên văn, nên giữ lại một', uids: dup });
    return out;
  }, [rep, tri]);
  const has = groups.filter((g) => g.uids.length > 0);
  const digits = Math.max(1, ...has.map((g) => nf.format(g.uids.length).length));
  const first = running && !doneAt; // lượt quét đầu: chưa có kết quả để hiện
  const none = groups.filter((g) => !g.uids.length && !(g.key === 'dup' && tri.pending));
  // chưa bấm nhóm nào thì mở nhóm nặng nhất, nhưng đợi quét xong để khung bên phải không nhảy
  const cur = pick === 'duyet' ? null : groups.find((g) => g.key === pick) ?? (first ? null : has[0] ?? null);
  const curQs = useMemo(() => (cur?.uids ?? []).flatMap((u) => byUid.get(u) ?? []), [cur?.uids, cur?.uids.length, byUid]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (k: Key | 'duyet') => { setPick(k); setShown(PAGE); };

  const openDlg = (kind: 'id' | 'review' | 'queue') => { if (cur) { setPick(cur.key); setDlg({ kind, uids: [...cur.uids] }); } };
  // đóng hộp thì trả con trỏ về nhóm đang chọn (nút vừa bấm đang tắt trong lúc quét lại)
  const left = useRef<HTMLElement>(null);
  const refocus = () => { window.setTimeout(() => left.current?.querySelector<HTMLElement>('[aria-current]')?.focus(), 0); };
  const closeDlg = () => { setDlg(null); refocus(); };
  const dlgQs = useMemo(() => (dlg?.uids ?? []).flatMap((u) => byUid.get(u) ?? []), [dlg?.uids, byUid]);

  const pctDone = questions.length ? Math.round((scanned / questions.length) * 100) : 100;
  // làm tròn xuống: còn dù một câu cần xem cũng không ghi 100%
  const score = rep.total ? Math.floor((rep.clean / rep.total) * 100) : 0;
  const view = useMemo(() => (uid: string) => go({ screen: 'bank', openUid: uid }), [go]);
  const editQ = useMemo(() => (uid: string) => go({ screen: 'editor', editUid: uid, fromBank: true }), [go]);
  const openBank = (k: Key) => {
    const t = IN_BANK[k];
    saveSession({ f0: { ...emptyFilters(), all: true, ...t?.f }, text: '', wide: false, sort: loadSort(), page: 0 });
    go({ screen: 'bank', triage: t?.triage });
  };
  const whereOf = (q: Question) => { const p = ix.get(q.formId) ?? ix.get(q.lessonId) ?? ix.get(q.chapterId); return p ? [p.chapter?.name, p.lesson?.name, p.form?.name].filter(Boolean).join(' › ') : ''; };
  const unverified = cur?.key === 'dang-chua-xm' || cur?.key === 'muc-chua-xm';

  return (
    <div className="vc">
      <header className="vc-top">
        <h1>Cần xử lí</h1>
        <span className="vc-sub" role="status">
          {running ? `Đang kiểm ${nf.format(scanned)} trên ${nf.format(questions.length)} câu (${pctDone}%)` : doneAt && rep.total > 0 ? `Kiểm lúc ${doneAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : ''}
        </span>
        <button type="button" className="btn btn-outline" disabled={running || !questions.length} onClick={() => setAgain((n) => n + 1)}><IcRefresh />Kiểm tra lại</button>
      </header>
      <div className="vc-body">
        <section ref={left} className="vc-card vc-left" style={{ '--n': digits } as CSSProperties} aria-label="Các nhóm việc">
          <div className="vc-score">
            <div><b>{first ? '…' : nf.format(rep.clean)}</b><span title="Đã có mã ID, đọc được đáp án, không có lỗi hay cảnh báo nào">câu sẵn sàng ra đề</span>{!first && rep.total > 0 && <strong>{score}%</strong>}</div>
            <div className="vc-bar" aria-hidden="true"><i style={{ width: `${first ? pctDone : score}%` }} className={first ? 'run' : undefined} /></div>
          </div>
          <div className="vc-groups">
            {has.map((g) => (
              <button key={g.key} type="button" className={`vc-g ${g.tone}`} aria-current={cur?.key === g.key ? 'true' : undefined} onClick={() => choose(g.key)}>
                <b>{nf.format(g.uids.length)}</b><span><strong>{g.label}</strong><small>{g.hint}</small></span><i aria-hidden="true">›</i>
              </button>
            ))}
            {!first && tri.pending && <p className="vc-note" role="status">Đang so câu trùng nhau…</p>}
            {!first && !tri.pending && rep.total > 0 && !has.length && <p className="vc-note">Kho sạch: không có câu nào cần xem lại.</p>}
            {!first && rep.total > 0 && has.length > 0 && none.length > 0 && <p className="vc-note">Không có câu nào: {none.map((g) => g.label[0].toLowerCase() + g.label.slice(1)).join(', ')}.</p>}
          </div>
          <button type="button" className="vc-g vc-g-ap" aria-current={pick === 'duyet' ? 'true' : undefined} onClick={() => choose('duyet')}>
            <IcCheck size={20} /><span><strong>Duyệt hàng loạt</strong><small>{planN ? `${nf.format(planN)} câu đã có ID đang chờ duyệt hoặc xác minh` : !plan.eligible.length ? 'Chưa có câu nào đủ điều kiện' : 'Mọi câu đã có ID đều duyệt xong'}</small></span><i aria-hidden="true">›</i>
          </button>
        </section>

        {pick === 'duyet' ? (
          <section className="vc-card vc-right" aria-label="Duyệt hàng loạt">
            <div className="vc-rh"><h2>Duyệt hàng loạt các câu đã có ID</h2></div>
            <div className="vc-ap">
              <p>Đặt “Đã duyệt” và xác minh Dạng, mức độ cho mọi câu đã có ID. HEdu tạo điểm khôi phục trước khi ghi.</p>
              <dl>
                <div><dt>Cần đặt “Đã duyệt”</dt><dd>{nf.format(plan.review.length)}</dd></div>
                <div><dt>Cần xác minh Dạng, mức độ</dt><dd>{nf.format(plan.verify.length)}</dd></div>
                <div><dt>Đã đủ cả hai</dt><dd>{nf.format(plan.already)}</dd></div>
                <div><dt>Bỏ qua: chưa có ID</dt><dd>{nf.format(plan.skippedNoId)}</dd></div>
                <div><dt>Bỏ qua: Dạng “cần xem lại”</dt><dd>{nf.format(plan.skippedXemLai)}</dd></div>
                {!inclFix && <div><dt>Bỏ qua: bạn đã đánh “Cần sửa”</dt><dd>{nf.format(plan.skippedNeedsFix)}</dd></div>}
              </dl>
              <label className="vc-ck"><input type="checkbox" checked={inclFix} disabled={apBusy} onChange={(e) => setInclFix(e.target.checked)} />Gồm cả câu đang “Cần sửa”</label>
              <button type="button" className="btn btn-accent" disabled={apBusy || running || !planN} onClick={() => setAsk(true)}>{apBusy ? 'Đang ghi…' : planN ? `Duyệt ${nf.format(planN)} câu…` : 'Không còn câu nào cần duyệt'}</button>
              {apMsg && <p role="status" className={`vc-msg ${apMsg.ok ? 'ok' : 'bad'}`}>{apMsg.text}</p>}
            </div>
          </section>
        ) : (
          <section className="vc-card vc-right" aria-label={cur?.label ?? 'Câu cần xử lí'}>
            {cur ? <>
              <div className="vc-rh">
                <h2>{cur.label}</h2>
                {IN_BANK[cur.key] && <button type="button" className="btn btn-outline" onClick={() => openBank(cur.key)}>Mở ở Câu hỏi</button>}
                {(unverified || cur.key === 'chua-kiem') && <button type="button" className="btn btn-outline" onClick={() => choose('duyet')}>Duyệt hàng loạt</button>}
                {unverified && <button type="button" className="btn btn-outline" disabled={running} onClick={() => openDlg('id')}>Gán ID nhờ Claude</button>}
                {unverified && <button type="button" className="btn btn-accent" disabled={running} onClick={() => openDlg('queue')}>Xác minh từng câu</button>}
                {cur.key === 'chua-id' && <button type="button" className="btn btn-accent" disabled={running} onClick={() => openDlg('id')}>Gán ID nhờ Claude</button>}
                {cur.key === 'chua-kiem' && <button type="button" className="btn btn-accent" disabled={running} onClick={() => openDlg('review')}>Duyệt nhờ Claude</button>}
              </div>
              <div className="vc-scroll" key={cur.key}>
                {curQs.length ? <ol className="vc-qs">{curQs.slice(0, shown).map((q) => <Row key={q.uid} q={q} onOpen={view} onEdit={editQ} />)}</ol>
                  : <p className="vc-empty">{first ? 'Đang kiểm…' : 'Nhóm này không còn câu nào. Chọn nhóm khác ở bên trái.'}</p>}
                {curQs.length > shown && <div className="vc-more"><button type="button" className="btn btn-outline" onClick={() => setShown((n) => n + PAGE)}>Hiện thêm</button><span>Đang hiện {nf.format(shown)} trên {nf.format(curQs.length)} câu</span></div>}
              </div>
            </> : <div className="vc-empty">{first ? 'Đang kiểm từng câu, xong sẽ hiện danh sách ở đây.' : questions.length ? <><b>Không có câu nào cần xem lại</b>Mọi câu trong kho đều sẵn sàng ra đề.</> : <><b>Ngân hàng chưa có câu nào</b>Đưa đề vào rồi quay lại đây để kiểm.<button type="button" className="btn btn-accent" onClick={() => go({ screen: 'import' })}>Nhập đề</button></>}</div>}
          </section>
        )}
      </div>

      {ask && (
        <ConfirmDialog title={`Duyệt ${nf.format(planN)} câu đã có ID?`} confirmLabel="Duyệt" onCancel={() => { setAsk(false); refocus(); }} onConfirm={() => { void doApprove(); }}>
          Sẽ đặt “Đã duyệt” cho {nf.format(plan.review.length)} câu và xác minh Dạng, mức độ cho {nf.format(plan.verify.length)} câu. HEdu tạo điểm khôi phục trước khi ghi.
        </ConfirmDialog>
      )}
      {dlg?.kind === 'id' && <ClaudeIdDialog pool={dlgQs} all={questions} tax={tax} effOf={effOf} toast={toast} onClose={closeDlg} onOpenQueue={() => setDlg({ kind: 'queue', uids: dlg.uids })} />}
      {dlg?.kind === 'review' && <ClaudeReviewDialog pool={dlgQs} whereOf={whereOf} toast={toast} onOpen={view} onClose={closeDlg} />}
      {dlg?.kind === 'queue' && <VerifyQueue pool={dlgQs} onClose={closeDlg} />}
    </div>
  );
}
