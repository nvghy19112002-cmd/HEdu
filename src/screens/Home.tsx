// Trang chính: làm tiếp đề nào, việc nào nên làm trước, chương nào còn mỏng, đề gần đây, câu vừa thêm. Mọi số lấy từ kho đang mở.
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../app-context';
import { useEffectiveOf } from '../components/IdReviewControl';
import { IcAlert, IcBackup, IcCheck, IcCompass, IcExam, IcImport, IcPlus, IcScan } from '../components/Icons';
import { Mini } from '../components/ExamMini';
import { chapterBranchMap, emptyFilters, taxMaps, type BankFilters } from '../lib/bankfilter';
import { saveSession } from '../lib/banksession';
import { nodeStats } from '../lib/banktree';
import { loadSort } from '../lib/bankview';
import type { TriageKind } from '../lib/banktriage';
import { useTaxonomy } from '../lib/curriculum';
import { draftCount, effectiveRows, isBlank, loadDraft, switchDraft } from '../lib/examdraft';
import { allocate, collect, hasControlChars } from '../lib/examgen';
import { examList, STATUS_LABEL, type ExamSummary } from '../lib/examlib';
import { loadTabs, openTab, saveTabs } from '../lib/examtabs';
import { featureOn } from '../lib/features';
import { draftCells, firstStep, heatRows, THIN, topGrade } from '../lib/home';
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

/** Đề trong Thư viện, mới sửa xếp trước; null = đang đọc */
function useRecentExams() {
  const [list, setList] = useState<ExamSummary[] | null>(() => (isDesktop() ? null : []));
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!isDesktop()) return;
    let off = false;
    examList().then(
      (l) => { if (!off) setList([...l].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3)); },
      (e) => { if (!off) { setList([]); setErr(String(e)); } },
    );
    return () => { off = true; };
  }, []);
  return { list, err };
}

/** Tên cột ngắn cho vừa bảng; tên đủ nằm ở title và nhãn đọc màn hình */
const LV_SHORT: Record<Level, string> = { NB: 'Nhận biết', TH: 'Th. hiểu', VD: 'V. dụng', VDC: 'VD cao' };

export function HomeScreen() {
  const { go, toast } = useApp();
  const { questions } = useBank();
  const { tax } = useTaxonomy();
  const effOf = useEffectiveOf();
  const noIdOf = useNoIdOf();
  const tri = useTriage(questions);
  const recent = useRecentExams();
  const needFix = useMemo(() => questions.reduce((n, q) => n + (q.review === 'needs_fix' ? 1 : 0), 0), [questions]);

  /** Mở màn Câu hỏi với đúng bộ lọc của ô vừa bấm */
  const openBank = (f: Partial<BankFilters>, triage?: TriageKind | 'all') => {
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
  const openExam = (e: ExamSummary) => {
    const n = openTab(loadTabs(), e.id);
    if (n === 'full') toast('Đang mở quá nhiều đề. Đóng bớt một đề trong Thư viện rồi mở lại.');
    else saveTabs(n);
    go({ screen: 'examlib' });
  };
  const newExam = () => {
    try { switchDraft(loadDraft(), null); go({ screen: 'exam' }); }
    catch (e) { toast(`Chưa mở được đề mới: ${String(e)}. Đề đang soạn vẫn nguyên.`); }
  };

  // ---- bảng ngân hàng theo chương × mức độ ----
  const stats = useMemo(() => nodeStats(questions, taxMaps(tax), noIdOf), [questions, tax, noIdOf]);
  const [gradePick, setGrade] = useState<string | null>(null);
  const gradeId = tax.grades.some((g) => g.id === gradePick) ? gradePick! : topGrade(tax, stats);
  const heat = useMemo(() => (gradeId ? heatRows(tax, gradeId, stats) : []), [tax, gradeId, stats]);
  const max = Math.max(1, ...heat.map((r) => r.total));
  const branchOf = useMemo(() => chapterBranchMap(tax), [tax]);
  const heatTotal = heat.reduce((a, r) => a + r.total, 0);

  const latest = useMemo(() => {
    // một lượt, không sắp xếp cả kho
    const top: Question[] = [];
    for (const q of questions) { top.push(q); top.sort((a, b) => b.createdAt - a.createdAt || b.seq - a.seq); if (top.length > 4) top.pop(); }
    return top;
  }, [questions]);

  const waiting = useMemo(() => questions.reduce((n, q) => n + ((q.review ?? 'unreviewed') === 'unreviewed' ? 1 : 0), 0), [questions]);
  /** câu lấy vào đề được ngay với mức mặc định "Đã duyệt": có mã, đã duyệt, không vướng ký tự ẩn (Soạn đề loại câu có ký tự ẩn) */
  const ready = useMemo(() => questions.reduce((n, q) => n + (q.review === 'approved' && noIdOf(q) === null && !hasControlChars(q) ? 1 : 0), 0), [questions, noIdOf]);
  // thứ tự là thứ tự nên làm: sửa lỗi, gán mã, bỏ trùng, bổ sung lời giải, rồi mới duyệt
  const steps = [
    { k: 'fix', n: needFix, t: 'Sửa câu lỗi', s: 'Đã đánh dấu có lỗi', run: () => openBank({ all: true, review: 'needs_fix' }) },
    { k: 'noid', n: tri.count.noid, t: 'Gán mã', s: 'Chưa lấy vào đề được', run: () => openBank({ all: true }, 'noid') },
    { k: 'dup', n: tri.count.dup, wait: !!tri.pending, t: 'Bỏ câu trùng', s: 'Giữ lại một câu', run: () => openBank({ all: true }, 'dup') },
    { k: 'nosol', n: tri.count.nosol, t: 'Thêm lời giải', s: 'Nên có trước khi in', run: () => openBank({ all: true }, 'nosol') },
    { k: 'wait', n: waiting, t: 'Duyệt câu', s: 'Soạn đề chỉ lấy câu đã duyệt', run: () => openBank({ all: true, review: 'unreviewed' }) },
  ];
  const first = firstStep(steps);
  const noFull = isDesktop() && isSqlite() && questions.length > 0 && !loadFullDir();
  const today = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' });

  const last = recent.list?.[0];
  const backup = (block: string) => { requestPane('backup', block); go({ screen: 'system' }); };

  return (
    <div className="hm tch">
      <header className="hm-top">
        <h1>Trang chính</h1><span className="hm-date">{today}</span>
        <button type="button" className="btn btn-outline" onClick={() => go({ screen: 'vehinh' })}><IcCompass size={16} />Vẽ hình</button>
        <button type="button" className="btn btn-outline" onClick={() => go({ screen: 'docde' })}><IcScan size={16} />Đọc đề PDF</button>
        <button type="button" className="btn btn-outline" onClick={() => go({ screen: 'import' })}><IcImport size={16} />Nhập đề</button>
        {featureOn('exam') && questions.length > 0 && <button type="button" className="btn btn-accent" onClick={newExam}><IcPlus />Soạn đề mới</button>}
      </header>
      <div className="tch-grid">
        {!questions.length && (
          <section className="hcard tch-het tch-moi" aria-label="Bắt đầu">
            <h2>Kho đang trống, đưa đề đầu tiên vào</h2>
            <p>Có câu rồi, HEdu xếp chúng theo chương và mức độ, sau đó lấy câu soạn đề cho bạn.</p>
            <div className="tch-loi">
              <button type="button" onClick={() => go({ screen: 'import' })}><IcImport /><b>Nhập tệp .tex hoặc Word</b><small>Nhanh nhất nếu đề đã có trên máy</small></button>
              <button type="button" onClick={() => go({ screen: 'docde' })}><IcScan /><b>Đọc đề từ PDF hoặc ảnh</b><small>HEdu chép lại thành câu, bạn soát rồi lưu</small></button>
              <button type="button" onClick={() => backup(isSqlite() ? 'Sao lưu trọn bộ' : 'Sao lưu thủ công')}><IcBackup /><b>Lấy lại từ bản sao lưu</b><small>Khi vừa đổi máy hoặc cài lại</small></button>
            </div>
          </section>
        )}

        {draft ? (
          <section className="hcard hero" aria-label="Đề đang soạn">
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
            {draft.qs.length > 0 && <Mini title={d.info.title} sub={d.info.subject} qs={draft.qs.slice(0, 3).map((q) => q.latex)} />}
          </section>
        ) : questions.length > 0 && (
          <section className="hcard tch-khong" aria-label="Đề đang soạn">
            <h2>Không có đề nào đang soạn dở</h2>
            {last ? <p>Đề sửa gần nhất: <b>{last.name}</b>{last.status === 'needs_review' && ', còn cần rà soát'}.</p>
              : <p>Chọn cấu trúc, HEdu lấy câu từ {nf(questions.length)} câu trong kho, bạn đổi và khoá từng câu.</p>}
            <div>
              {last ? <button type="button" className="btn btn-outline" onClick={() => openExam(last)}>Mở lại đề này</button>
                : featureOn('exam') && <button type="button" className="btn btn-outline" onClick={newExam}>Chọn cấu trúc đề</button>}
              <button type="button" className="btn btn-outline" onClick={() => go({ screen: 'examlib' })}>Thư viện đề</button>
            </div>
          </section>
        )}

        <section className={`hcard${!draft && !questions.length ? ' tch-het' : ''}`} aria-label="Đề gần đây">
          <h2>Đề gần đây <button type="button" className="btn btn-sm" onClick={() => go({ screen: 'examlib' })}>Thư viện</button></h2>
          {recent.err && <p className="hempty">Chưa đọc được Thư viện đề: {recent.err}</p>}
          {!recent.err && recent.list?.length === 0 && <p className="hempty">Đề bạn lưu hoặc nhập vào sẽ hiện ở đây.</p>}
          {recent.list?.map((e) => (
            <button key={e.id} type="button" className="tch-row" title={e.name} onClick={() => openExam(e)}>
              <IcExam size={16} /><span className="grow el">{e.name}</span>
              {e.status !== 'finalized' && <span className={`htag ${e.status}`}>{STATUS_LABEL[e.status]}</span>}
              <small>{dm(e.updatedAt)}</small>
            </button>
          ))}
        </section>

        {questions.length > 0 && <>
          <section className="hcard tch-het" aria-label="Việc nên làm">
            <h2>Việc nên làm, theo thứ tự
              {noFull && <button type="button" className="tch-luu" title="Hỏng ổ đĩa là mất cả bản gốc lẫn bản sao" onClick={() => backup('Sao lưu trọn bộ')}><IcAlert size={16} />Chưa sao lưu ra ổ khác</button>}
              <button type="button" className="btn btn-sm" onClick={() => openBank({ all: true }, 'all')}>Xem hết</button>
            </h2>
            <ol className="tch-chuoi">
              {steps.map((j, i) => (
                <li key={j.k}>
                  {j.n > 0 ? (
                    <button type="button" className={`tch-b${i === first ? ' dau' : ''}`} onClick={j.run}>
                      <span className="tch-so">{nf(j.n)}</span><b>{j.t}</b><small>{i === first ? 'Nên làm trước' : j.wait ? 'Đang so tiếp…' : j.s}</small>
                    </button>
                  ) : j.wait ? <div className="tch-b" role="status"><span className="tch-so">…</span><b>{j.t}</b><small>Đang so câu trùng nhau</small></div>
                    : <div className="tch-b xong"><span className="tch-so"><IcCheck size={20} /></span><b>{j.t}</b><small>Không còn câu nào</small></div>}
                </li>
              ))}
              <li>
                <div className="tch-b dich">
                  <span className="tch-so">{nf(ready)} <small>trên {nf(questions.length)} câu</small></span>
                  <progress max={questions.length} value={ready} aria-label="Câu sẵn sàng ra đề: có mã và đã duyệt" />
                  <b>Sẵn sàng ra đề</b>
                </div>
              </li>
            </ol>
          </section>

          <section className="hcard" aria-label="Ngân hàng theo chương và mức độ">
            <h2>Ngân hàng <span className="hnote">{nf(heatTotal)} câu, số vàng là dưới {THIN} câu</span>
              {tax.grades.length <= 4 ? (
                <span className="tch-lop" role="group" aria-label="Chọn lớp">
                  {tax.grades.map((g) => <button key={g.id} type="button" aria-pressed={g.id === gradeId} onClick={() => setGrade(g.id)}>{g.name}</button>)}
                </span>
              ) : (
                <select className="hsel tch-chon" aria-label="Chọn lớp" value={gradeId ?? ''} onChange={(e) => setGrade(e.target.value)}>
                  {tax.grades.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              )}
            </h2>
            {heat.length ? <table className="tch-bang">
              <colgroup><col />{LEVELS.map((l) => <col key={l} className="s" />)}<col className="t" /></colgroup>
              <thead><tr><th scope="col">Chương</th>{LEVELS.map((l) => <th key={l} scope="col" title={LEVEL_LABEL[l]} aria-label={LEVEL_LABEL[l]}>{LV_SHORT[l]}</th>)}<th scope="col" className="ct">Tổng</th></tr></thead>
              <tbody>{heat.map((r) => {
                const name = shortName(r.name);
                return r.total ? (
                  <tr key={r.chapterId}><th scope="row"><span className="el" title={name}>{name}</span></th>{LEVELS.map((l, i) => (
                    <td key={l}><button type="button" className={r.lv[i] < THIN ? 'thieu' : undefined} aria-label={`${name}, ${LEVEL_LABEL[l]}: ${nf(r.lv[i])} câu`}
                      onClick={() => openBank({ gradeId, branchId: branchOf.get(r.chapterId) ?? r.branchId, chapterId: r.chapterId, levels: new Set([l]) })}>{nf(r.lv[i])}</button></td>
                  ))}<td className="ct"><span className="tch-t"><i style={{ width: Math.max(3, (r.total / max) * 48) }} />{nf(r.total)}</span></td></tr>
                ) : <tr key={r.chapterId} className="rong"><th scope="row"><span className="el" title={name}>{name}</span></th><td colSpan={5}>Chưa có câu</td></tr>;
              })}</tbody>
            </table> : <p className="hempty">Lớp này chưa có chương nào. Thêm ở mục Chương trình.</p>}
          </section>

          <section className="hcard" aria-label="Câu vừa thêm">
            <h2>Câu vừa thêm <button type="button" className="btn btn-sm" onClick={() => openBank({ all: true })}>Xem hết</button></h2>
            {latest.map((q) => (
              <button key={q.uid} type="button" className="tch-row tch-2" onClick={() => go({ screen: 'bank', openUid: q.uid })}>
                <span className="tch-q el" title={stemSnippet(q.latex, 400)}>{stemSnippet(q.latex, 160) || '(đề trống)'}</span>
                <small><i className={`lv-${q.level}`} />{LEVEL_LABEL[q.level]}<span className={`rv-${q.review ?? 'unreviewed'}`}>{REVIEW_LABEL[q.review ?? 'unreviewed']}</span></small>
              </button>
            ))}
          </section>
        </>}
      </div>
    </div>
  );
}
