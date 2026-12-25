// Trang chính: đề đang soạn dở, việc cần xử lí, chỗ ngân hàng còn mỏng, đề gần đây, câu vừa thêm. Mọi số lấy từ kho đang mở.
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../app-context';
import { useEffectiveOf } from '../components/IdReviewControl';
import { IcAlert, IcExam, IcImport, IcPlus } from '../components/Icons';
import { Mini, peekExam } from '../components/ExamMini';
import { chapterBranchMap, emptyFilters, taxMaps, type BankFilters } from '../lib/bankfilter';
import { saveSession } from '../lib/banksession';
import { nodeStats } from '../lib/banktree';
import { loadSort } from '../lib/bankview';
import type { TriageKind } from '../lib/banktriage';
import { useTaxonomy } from '../lib/curriculum';
import { draftCount, effectiveRows, isBlank, loadDraft, switchDraft } from '../lib/examdraft';
import { allocate, collect } from '../lib/examgen';
import { examList, STATUS_LABEL, type ExamSummary } from '../lib/examlib';
import { loadTabs, openTab, saveTabs } from '../lib/examtabs';
import { featureOn } from '../lib/features';
import { draftCells, heatRows, THIN, topGrade } from '../lib/home';
import { loadFullDir } from '../lib/fullbackup';
import { getRec } from '../lib/idreview';
import { requestPane } from '../lib/settingsnav';
import { isSqlite } from '../lib/dbbackup';
import { isDesktop } from '../lib/platform';
import { stemSnippet } from '../lib/snippet';
import { shortName } from '../lib/taxonomy';
import { useBank } from '../lib/store';
import { LEVELS, LEVEL_LABEL, REVIEW_LABEL, type Level, type Question } from '../lib/types';
import { useNoIdOf, useTriage } from '../lib/usetriage';

const nf = (n: number) => n.toLocaleString('vi-VN');
const dm = (d: string) => new Date(d).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }).replace('-', '/');

function RecentExams() {
  const { go, toast } = useApp();
  const [list, setList] = useState<ExamSummary[] | null>(null);
  const [err, setErr] = useState('');
  const [peek, setPeek] = useState<Record<string, string[]>>({});
  useEffect(() => {
    if (!isDesktop()) { setList([]); return; }
    let off = false;
    void (async () => {
      try {
        const l = [...await examList()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);
        if (off) return;
        setList(l);
        for (const e of l.slice(0, 2)) {
          const qs = await peekExam(e).catch(() => []); // chỉ là hình nhận diện: không đọc được thì để tờ trắng có tên đề
          if (off) return;
          setPeek((p) => ({ ...p, [e.id]: qs }));
        }
      } catch (e) { if (!off) { setList([]); setErr(String(e)); } }
    })();
    return () => { off = true; };
  }, []);
  const open = (e: ExamSummary) => {
    const n = openTab(loadTabs(), e.id);
    if (n === 'full') toast('Đang mở quá nhiều đề. Đóng bớt một đề trong Thư viện rồi mở lại.');
    else saveTabs(n);
    go({ screen: 'examlib' });
  };
  return (
    <section className="hcard" aria-label="Đề gần đây">
      <h2>Đề gần đây <button type="button" className="btn btn-sm" onClick={() => go({ screen: 'examlib' })}>Thư viện</button></h2>
      {err && <p className="hempty">Chưa đọc được Thư viện đề: {err}</p>}
      {!err && list?.length === 0 && <p className="hempty">Thư viện chưa có đề nào. Đề bạn lưu hoặc nhập vào sẽ hiện ở đây.</p>}
      {!!list?.length && <>
        <div className="hexams">
          {list.slice(0, 2).map((e) => (
            <button key={e.id} type="button" className="hexam" onClick={() => open(e)}>
              <Mini title={e.name} qs={peek[e.id] ?? []} empty={peek[e.id]?.length === 0} />
              <b>{e.name}</b>
              <span className="hexam-i"><span className={`htag ${e.status}`}>{STATUS_LABEL[e.status]}</span>{dm(e.updatedAt)}</span>
            </button>
          ))}
        </div>
        {list.length > 2 && <div className="hlist">
          {list.slice(2).map((e) => (
            <button key={e.id} type="button" className="hjob" onClick={() => open(e)}><IcExam /><span className="grow el">{e.name}</span><small>{dm(e.updatedAt)}</small></button>
          ))}
        </div>}
      </>}
    </section>
  );
}

export function HomeScreen() {
  const { go, toast } = useApp();
  const { questions } = useBank();
  const { tax } = useTaxonomy();
  const effOf = useEffectiveOf();
  const noIdOf = useNoIdOf();
  const tri = useTriage(questions);
  const needFix = useMemo(() => questions.reduce((n, q) => n + (q.review === 'needs_fix' ? 1 : 0), 0), [questions]);

  /** Mở màn Câu hỏi với đúng bộ lọc của ô vừa bấm */
  const openBank = (f: Partial<BankFilters>, triage?: TriageKind) => {
    saveSession({ f0: { ...emptyFilters(), ...f }, text: '', wide: false, sort: loadSort(), page: 0 });
    go({ screen: 'bank', triage });
  };

  // ---- đề đang soạn dở: chọn câu y như màn Soạn đề (cùng hạt giống, cùng ràng buộc) ----
  const [d] = useState(loadDraft);
  const blank = isBlank(d);
  const draft = useMemo(() => {
    if (blank) return null;
    const byUid = new Map(questions.map((q) => [q.uid, q]));
    const keep = new Set(Object.values(d.locked).flat());
    const pool = questions.filter((q) => keep.has(q.uid) || !(getRec(q.uid)?.unclassified && effOf(q).unclassified));
    const rows = effectiveRows(d.rows, tax);
    const used = d.mode === 'manual' ? rows.filter((r) => d.locked[r.id]?.length) : rows;
    const { picks } = allocate(pool, used, { policy: d.policy, eff: effOf, seed: d.seed, locked: d.locked, exclude: new Set(d.rejected), exceptions: new Set(Object.keys(d.exceptions)) });
    const p = collect(used, picks, byUid);
    const qs = [...p.p1, ...p.p2, ...p.p3, ...p.p4];
    return { cells: draftCells(rows, picks, (u) => byUid.get(u)?.level), qs, total: draftCount(d) };
  }, [blank, d, questions, tax, effOf]);
  const newExam = () => {
    try { switchDraft(loadDraft(), null); go({ screen: 'exam' }); }
    catch (e) { toast(`Chưa mở được đề mới: ${String(e)}. Đề đang soạn vẫn nguyên.`); }
  };

  // ---- bảng ngân hàng theo chương × mức độ ----
  const stats = useMemo(() => nodeStats(questions, taxMaps(tax), noIdOf), [questions, tax, noIdOf]);
  const [gradePick, setGrade] = useState<string | null>(null);
  const gradeId = tax.grades.some((g) => g.id === gradePick) ? gradePick! : topGrade(tax, stats);
  const heat = useMemo(() => (gradeId ? heatRows(tax, gradeId, stats) : []), [tax, gradeId, stats]);
  const max = Math.max(1, ...heat.flatMap((r) => r.lv));
  const heatTotal = heat.reduce((a, r) => a + r.total, 0);

  const latest = useMemo(() => {
    // một lượt, không sắp xếp cả kho
    const top: Question[] = [];
    for (const q of questions) { top.push(q); top.sort((a, b) => b.createdAt - a.createdAt || b.seq - a.seq); if (top.length > 4) top.pop(); }
    return top;
  }, [questions]);

  const waiting = useMemo(() => questions.reduce((n, q) => n + ((q.review ?? 'unreviewed') === 'unreviewed' ? 1 : 0), 0), [questions]);
  /** câu lấy vào đề được ngay với mức mặc định "Đã duyệt": có mã và đã duyệt */
  const ready = useMemo(() => questions.reduce((n, q) => n + (q.review === 'approved' && noIdOf(q) === null ? 1 : 0), 0), [questions, noIdOf]);
  // thứ tự là thứ tự nên làm: sửa lỗi, gán mã, bỏ trùng, bổ sung lời giải, rồi mới duyệt
  const jobs = [
    { k: 'fix', n: needFix, tone: 'bad', t: 'Câu cần sửa', s: 'Đã đánh dấu có lỗi', run: () => openBank({ all: true, review: 'needs_fix' }) },
    { k: 'noid', n: tri.count.noid, tone: 'warn', t: 'Câu chưa có mã', s: 'Chưa bốc vào đề được', run: () => openBank({ all: true }, 'noid') },
    { k: 'dup', n: tri.count.dup, tone: 'warn', t: 'Câu trùng nhau', s: 'Nên giữ lại một', run: () => openBank({ all: true }, 'dup') },
    { k: 'nosol', n: tri.count.nosol, tone: 'warn', t: 'Câu thiếu lời giải', s: 'Nên bổ sung trước khi in', run: () => openBank({ all: true }, 'nosol') },
    { k: 'wait', n: waiting, tone: 'warn', t: 'Câu chờ duyệt', s: 'Soạn đề mặc định chỉ lấy câu đã duyệt', run: () => openBank({ all: true, review: 'unreviewed' }) },
  ].filter((j) => j.n > 0);
  const noFull = isDesktop() && isSqlite() && questions.length > 0 && !loadFullDir();
  const today = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' });

  return (
    <div className="hm">
      <header className="hm-top">
        <h1>Trang chính</h1><span className="hm-date">{today}</span>
        <button type="button" className="btn btn-outline" onClick={() => go({ screen: 'import' })}><IcImport size={16} />Nhập đề</button>
        {featureOn('exam') && <button type="button" className="btn btn-accent" onClick={newExam}><IcPlus />Soạn đề mới</button>}
      </header>
      <div className="hm-grid">
        <section className="hcard hero" aria-label="Đề đang soạn">
          {draft ? <>
            <div className="hero-in">
              <span className="hero-s">Đang soạn dở</span>
              <h2>{d.info.title.trim() || 'Đề chưa đặt tên'}</h2>
              <div className="hero-n"><span><b>{draft.qs.length}</b> trên {draft.total} câu</span>{draft.total > draft.qs.length && <span className="hero-s">Còn {draft.total - draft.qs.length} câu</span>}</div>
              <div className="hcells" aria-hidden="true">
                {draft.cells.map((part, i) => <span key={i}>{part.map((c, j) => <i key={j} className={c.filled ? `lv-${c.level}` : 'trong'} />)}</span>)}
              </div>
              <div className="hero-a">
                <button type="button" className="btn hero-p" onClick={() => go({ screen: 'exam' })}>Làm tiếp</button>
                <button type="button" className="btn hero-g" onClick={() => go({ screen: 'examlib' })}>Đề khác</button>
              </div>
            </div>
            <Mini className="b" title={d.info.title} sub={d.info.subject} qs={draft.qs.slice(3, 6).map((q) => q.latex)} />
            <Mini title={d.info.title} sub={d.info.subject} qs={draft.qs.slice(0, 3).map((q) => q.latex)} />
          </> : (
            <div className="hero-in">
              <h2>Chưa có đề nào đang soạn</h2>
              <p className="hero-s">{questions.length ? <>Chọn cấu trúc, HEdu bốc câu từ {nf(questions.length)} câu trong kho, bạn đổi và khoá từng câu.</> : 'Kho đang trống. Đưa vài đề .tex hoặc Word vào trước, rồi HEdu bốc câu soạn đề cho bạn.'}</p>
              <div className="hero-a">
                {questions.length > 0 && <button type="button" className="btn hero-p" onClick={newExam}>Soạn đề mới</button>}
                {!questions.length && <button type="button" className="btn hero-p" onClick={() => go({ screen: 'import' })}>Nhập đề</button>}
                <button type="button" className="btn hero-g" onClick={() => go({ screen: 'examlib' })}>Mở Thư viện đề</button>
              </div>
            </div>
          )}
        </section>

        <section className="hcard" aria-label="Cần xử lí">
          <h2>Cần xử lí <button type="button" className="btn btn-sm" onClick={() => go({ screen: 'health' })}>Xem hết</button></h2>
          {questions.length > 0 && (
            <div className="hready">
              <span><b>{nf(ready)}</b> trên {nf(questions.length)} câu sẵn sàng ra đề</span>
              <progress max={questions.length} value={ready} aria-label="Câu sẵn sàng ra đề: có mã và đã duyệt" />
            </div>
          )}
          {noFull && (
            <button type="button" className="hjob" onClick={() => { requestPane('backup', 'Sao lưu trọn bộ'); go({ screen: 'system' }); }}>
              <span className="hjob-n warn"><IcAlert size={20} /></span><span className="grow"><b>Chưa sao lưu ra ổ khác</b><small>Hỏng ổ đĩa là mất cả bản gốc lẫn bản sao</small></span>
            </button>
          )}
          {jobs.length ? jobs.map((j) => (
            <button key={j.k} type="button" className="hjob" onClick={j.run}>
              <b className={`hjob-n ${j.tone}`}>{nf(j.n)}</b>
              <span className="grow"><b>{j.t}</b><small>{j.s}</small></span>
            </button>
          )) : !tri.pending && <p className="hempty">{questions.length ? 'Kho sạch: không có câu cần sửa, trùng, thiếu mã, thiếu lời giải hay chờ duyệt.' : 'Có câu trong kho thì việc cần làm sẽ hiện ở đây.'}</p>}
          {tri.pending && <p className="hempty" role="status">Đang so câu trùng nhau…</p>}
        </section>

        <section className="hcard hcard-heat" aria-label="Ngân hàng theo chương và mức độ">
          <h2>Ngân hàng
            <select className="hsel" aria-label="Chọn lớp" value={gradeId ?? ''} onChange={(e) => setGrade(e.target.value)}>
              {tax.grades.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
            <span className="hnote">{nf(heatTotal)} câu, ô vàng là chỗ còn dưới {THIN} câu</span>
          </h2>
          {heat.length ? <table className="heat">
            <thead><tr><th scope="col"><span className="sr-only">Chương</span></th>{LEVELS.map((l) => <th key={l} scope="col">{LEVEL_LABEL[l]}</th>)}</tr></thead>
            <tbody>{heat.map((r) => (
              <tr key={r.chapterId}><th scope="row">{shortName(r.name)}</th>{LEVELS.map((l: Level, i) => (
                <td key={l}><button type="button" className={r.lv[i] < THIN ? 'thin' : undefined} style={{ '--h': `${Math.round(6 + (r.lv[i] / max) * 30)}%` } as React.CSSProperties}
                  title={`${r.name}, ${LEVEL_LABEL[l]}: ${nf(r.lv[i])} câu`} aria-label={`${r.name}, ${LEVEL_LABEL[l]}: ${nf(r.lv[i])} câu`}
                  onClick={() => openBank({ gradeId, branchId: chapterBranchMap(tax).get(r.chapterId) ?? r.branchId, chapterId: r.chapterId, levels: new Set([l]) })}>{nf(r.lv[i])}</button></td>
              ))}</tr>
            ))}</tbody>
          </table> : <p className="hempty">Lớp này chưa có chương nào. Thêm ở mục Chương trình.</p>}
        </section>

        <RecentExams />

        <section className="hcard hm-wide" aria-label="Vừa thêm vào ngân hàng">
          <h2>Vừa thêm vào ngân hàng <button type="button" className="btn btn-sm" onClick={() => openBank({ all: true })}>Xem hết</button></h2>
          {latest.length ? latest.map((q) => (
            <button key={q.uid} type="button" className="hjob" onClick={() => go({ screen: 'bank', openUid: q.uid })}>
              <span className="hlv"><i className={`lv-${q.level}`} />{LEVEL_LABEL[q.level]}</span>
              <span className="grow el hq">{stemSnippet(q.latex, 160) || '(đề trống)'}</span>
              <span className={`htag rv-${q.review ?? 'unreviewed'}`}>{REVIEW_LABEL[q.review ?? 'unreviewed']}</span>
            </button>
          )) : <p className="hempty">Kho chưa có câu nào. Bấm Nhập đề để đưa câu vào.</p>}
        </section>
      </div>
    </div>
  );
}
