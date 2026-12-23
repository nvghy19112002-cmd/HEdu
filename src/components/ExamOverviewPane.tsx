// Hai tab "Thống kê" và "Ma trận" ở ngăn bên phải Thư viện đề. Ma trận vẽ từ đúng bảng dùng để xuất Excel (matrixBook) nên hai nơi luôn khớp.
import { useEffect, useMemo, useState } from 'react';
import { matrixBook, parseMatrixSpec, type MatrixSpec } from '../lib/exammatrix';
import type { ExamSummary } from '../lib/examlib';
import { overviewFromSpec, overviewFromTex, type LevelKey } from '../lib/examoverview';
import { examSlideItems } from '../lib/examslides';
import { difficultyLabel, levelStats } from '../lib/examslots';
import { getRec } from '../lib/idreview';
import { invoke } from '../lib/platform';
import { getState } from '../lib/store';
import { TYPE_LABEL, TYPES, type Question, type Taxonomy } from '../lib/types';
import type { XSheet } from '../lib/xlsxbook';
import { useEffectiveOf } from './IdReviewControl';

const LV: { k: LevelKey; label: string }[] = [
  { k: 'NB', label: 'Nhận biết' }, { k: 'TH', label: 'Thông hiểu' }, { k: 'VD', label: 'Vận dụng' }, { k: 'VDC', label: 'Vận dụng cao' }, { k: 'any', label: 'Chưa rõ mức' },
];
type Data = { id: string; spec: MatrixSpec | null; blocks: string[] } | { id: string; error: string };

/** Bảng của một trang Excel, bắt đầu từ hàng đầu bảng (ô "STT"). */
function SheetTable({ sheet }: { sheet: XSheet }) {
  const from = Math.max(0, sheet.rows.findIndex((r) => r[0]?.v === 'STT'));
  const span = new Map<string, [number, number]>(), hidden = new Set<string>();
  for (const [r0, c0, r1, c1] of sheet.merges ?? []) {
    span.set(`${r0},${c0}`, [r1 - r0 + 1, c1 - c0 + 1]);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (r !== r0 || c !== c0) hidden.add(`${r},${c}`);
  }
  const rows = sheet.rows.slice(from).map((cells, i) => ({ r: from + i, cells })).filter((x) => x.cells.length > 1);
  return (
    <div className="eo-mx" tabIndex={0} role="region" aria-label="Ma trận đề, cuộn ngang để xem hết">
      <table><tbody>
        {rows.map(({ r, cells }) => (
          <tr key={r}>{cells.map((x, c) => {
            if (hidden.has(`${r},${c}`)) return null;
            const s = span.get(`${r},${c}`), T = x.s === 3 ? 'th' : 'td';
            return <T key={c} rowSpan={s?.[0]} colSpan={s?.[1]} className={`xs${x.s ?? 0}`}>{x.v ?? (x.n === undefined ? '' : x.n.toLocaleString('vi-VN'))}</T>;
          })}</tr>
        ))}
      </tbody></table>
    </div>
  );
}

export function ExamOverviewPane({ exam, tab, tax, question }: { exam: ExamSummary; tab: 'stats' | 'matrix'; tax: Taxonomy; question: (uid: string) => Question | undefined }) {
  const effOf = useEffectiveOf();
  const [data, setData] = useState<Data | null>(null);
  const { id, updatedAt } = exam;
  useEffect(() => {
    let dead = false;
    setData(null);
    void (async () => {
      const text = await invoke<string | null>('exam_spec_text', { id });
      const spec = text ? parseMatrixSpec(text) : null;
      const blocks = spec ? [] : (await examSlideItems(id, getState().questions)).map((x) => x.latex);
      if (!dead) setData({ id, spec, blocks });
    })().catch((e) => { if (!dead) setData({ id, error: e instanceof Error ? e.message : String(e) }); });
    return () => { dead = true; };
  }, [id, updatedAt]);
  const ok = data && data.id === id && !('error' in data) ? data : null;
  const o = useMemo(() => (ok ? (ok.spec ? overviewFromSpec(ok.spec, tax, question, (q) => !!getRec(q.uid)?.unclassified && !!effOf(q).unclassified) : overviewFromTex(ok.blocks, tax)) : null), [ok, tax, question, effOf]);
  const sheet = useMemo(() => (ok?.spec && tab === 'matrix' ? matrixBook(ok.spec, { name: exam.name }, tax, question).sheets[0] : null), [ok, tab, exam.name, tax, question]);

  if (data && data.id === id && 'error' in data) return <p className="xl-meta" role="alert">Không đọc được đề: {data.error}</p>;
  if (!ok || !o) return <p className="xl-meta" role="status">Đang đọc đề…</p>;
  if (tab === 'matrix') return sheet ? <SheetTable sheet={sheet} /> : <p className="xl-meta">Đề này không tạo từ ngân hàng nên không có ma trận.</p>;
  if (!o.n) return <p className="xl-meta">Không đọc được câu nào trong đề (chỉ đếm các câu viết bằng <code>{'\\begin{ex}…\\end{ex}'}</code>).</p>;

  const lvs = LV.filter((x) => x.k !== 'any' || o.levels.any > 0);
  const st = levelStats(LV.flatMap((x) => Array.from({ length: o.levels[x.k] }, () => x.k)));
  const known = o.n - o.levels.any;
  return (
    <div className="eo">
      <div className="eo-nums">
        <span><b>{o.n}</b> câu</span>
        {o.codes > 0 && <span><b>{o.codes}</b> mã đề</span>}
        {o.points !== null && <span><b>{o.points.toLocaleString('vi-VN')}</b> điểm</span>}
        {o.withFigure !== null && <span><b>{o.withFigure}</b> có hình</span>}
        {o.withSolution !== null && <span><b>{o.withSolution}/{o.n}</b> có lời giải</span>}
      </div>
      <div className="xl-meta">{TYPES.filter((t) => o.types[t]).map((t) => `${TYPE_LABEL[t]} ${o.types[t]}`).join(' · ')}</div>
      <div className="eo-h"><b>Mức độ từng câu</b>{known > 0 && <span title={o.levels.any > 0 ? `Tính theo ${known} câu rõ mức` : undefined}>{difficultyLabel(st.difficulty)}, {Math.round(((o.levels.VD + o.levels.VDC) / known) * 100)}% vận dụng trở lên</span>}</div>
      <div className="eo-cells" aria-hidden="true">{TYPES.filter((t) => o.types[t]).map((t) => <span key={t}>{o.cells.filter((c) => c.type === t).map((c, i) => <i key={i} className={`lvm-${c.level}`} />)}</span>)}</div>
      <ul className="eo-lg">{lvs.map((x) => <li key={x.k} className={`lvm-${x.k}`}><i aria-hidden="true" />{x.label}<b>{o.levels[x.k]}</b></li>)}</ul>
      <table className="eo-tb">
        <thead><tr><th scope="col">Theo bài</th>{lvs.map((x) => <th key={x.k} scope="col" title={x.label}>{x.k === 'any' ? '?' : x.k}</th>)}<th scope="col">Câu</th></tr></thead>
        <tbody>{o.places.map((p) => <tr key={`${p.chapter}|${p.lesson}`}><th scope="row" title={p.chapter}>{p.lesson}</th>{lvs.map((x) => <td key={x.k}>{p.lv[x.k] || ''}</td>)}<td><b>{p.n}</b></td></tr>)}</tbody>
      </table>
      {o.source === 'ma-tran' && o.lost > 0 && <p className="xl-meta">{o.lost} câu của đề không còn trong ngân hàng, nên số liệu lấy theo ma trận lúc tạo đề.</p>}
      {o.source === 'tex' && <p className="xl-meta">Đề không tạo từ ngân hàng: đếm các câu đọc được trong tệp .tex{o.levels.any > 0 ? `; ${o.levels.any} câu chưa có ID nên chưa rõ mức và bài` : ''}.</p>}
    </div>
  );
}
