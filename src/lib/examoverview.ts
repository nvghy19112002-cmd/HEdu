// Thống kê nhanh của một đề cho ngăn bên phải Thư viện đề (hàm thuần): số câu, mức độ, loại câu, theo bài, có hình, có lời giải.
// Đề tạo từ ngân hàng: đếm trên mã đề đầu tiên; có câu không còn trong ngân hàng thì đếm theo ma trận. Đề .tex ngoài: chỉ đếm phần đọc được, thiếu ID thì báo thiếu.
import { hasSolution } from './banktree';
import { PARTS } from './examgen';
import type { MatrixSpec } from './exammatrix';
import { rowPlace } from './exammatrix';
import { parseExTest } from './extest';
import { resolveCode } from './idsync';
import { readHead } from './idtex';
import { indexOf } from './taxonomy';
import type { Level, QType, Question, Taxonomy } from './types';

export type LevelKey = Level | 'any';
export interface PlaceStat { chapter: string; lesson: string; n: number; lv: Record<LevelKey, number> }
export interface ExamOverview {
  source: 'de' | 'ma-tran' | 'tex';
  n: number; codes: number;
  levels: Record<LevelKey, number>; types: Record<QType, number>; places: PlaceStat[];
  /** từng câu theo thứ tự đề, cho dải ô mức độ */
  cells: { type: QType; level: LevelKey }[];
  /** null: không đếm được (thiếu nội dung câu) */
  withFigure: number | null; withSolution: number | null;
  /** tổng điểm (đơn vị điểm); null: đề không ghi thang điểm */
  points: number | null;
  /** câu của đề không còn trong ngân hàng */
  lost: number;
}

interface Item { latex: string | null; type: QType; level: LevelKey; chapter: string; lesson: string; n: number }
const NO_PLACE = 'Chưa có ID';
const zeroLv = (): Record<LevelKey, number> => ({ NB: 0, TH: 0, VD: 0, VDC: 0, any: 0 });
/** Hình nằm trong phần đề (không tính hình trong lời giải). */
export const hasFigure = (latex: string): boolean => /\\begin\{tikzpicture\}|\\includegraphics|\\begin\{tabvar\}/.test(latex.replace(/(^|[^\\])%[^\n]*/g, '$1').split(/\\loigiai\s*\{/)[0]);

function build(items: readonly Item[], tax: Taxonomy, rest: Pick<ExamOverview, 'source' | 'codes' | 'points' | 'lost'>): ExamOverview {
  const levels = zeroLv(), types: Record<QType, number> = { tn: 0, ds: 0, tln: 0, tl: 0 };
  const places = new Map<string, PlaceStat>();
  let n = 0, fig = 0, sol = 0;
  for (const it of items) {
    n += it.n; levels[it.level] += it.n; types[it.type] += it.n;
    const k = `${it.chapter}\u0000${it.lesson}`;
    let p = places.get(k);
    if (!p) places.set(k, (p = { chapter: it.chapter, lesson: it.lesson, n: 0, lv: zeroLv() }));
    p.n += it.n; p.lv[it.level] += it.n;
    if (it.latex !== null) { if (hasFigure(it.latex)) fig++; if (hasSolution(it.latex)) sol++; }
  }
  // xếp bài theo thứ tự chương trình; mục không có trong cây (cả chương, chưa có ID) đứng cuối
  const ord = new Map<string, number>();
  for (const p of indexOf(tax).values()) if (p.kind === 'lesson') { const k = `${p.chapter!.name}\u0000${p.lesson!.name}`; if (!ord.has(k)) ord.set(k, ord.size); }
  const at = (p: PlaceStat) => ord.get(`${p.chapter}\u0000${p.lesson}`) ?? Infinity;
  const list = [...places.values()].sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b)));
  const known = items.every((i) => i.latex !== null);
  return { ...rest, n, cells: items.flatMap((i) => Array.from({ length: i.n }, () => ({ type: i.type, level: i.level }))), levels, types, places: list, withFigure: known ? fig : null, withSolution: known ? sol : null };
}

/** `unplaced`: câu đang "Chưa có ID" (vị trí lưu kèm chỉ là chỗ giữ, không được tính vào bài nào). */
export function overviewFromSpec(spec: MatrixSpec, tax: Taxonomy, question: (uid: string) => Question | undefined, unplaced: (q: Question) => boolean = () => false): ExamOverview {
  const uids = spec.firstCode ? PARTS.flatMap((p) => spec.firstCode!.parts[p].map((x) => x.uid)) : [];
  const qs = uids.map(question);
  const lost = qs.filter((q) => !q).length;
  const points = Math.round(spec.rows.reduce((a, r) => a + r.count * spec.scoring[r.type === 'tn' ? 'p1' : r.type === 'ds' ? 'p2' : r.type === 'tln' ? 'p3' : 'p4'], 0)) / 100;
  const rest = { codes: spec.codes, points, lost };
  if (qs.length && !lost) {
    const ix = indexOf(tax);
    return build((qs as Question[]).map((q) => {
      const p = unplaced(q) ? undefined : ix.get(q.lessonId);
      return { latex: q.latex, type: q.type, level: q.level, chapter: p?.chapter?.name ?? '', lesson: p?.lesson?.name ?? NO_PLACE, n: 1 };
    }), tax, { source: 'de', ...rest });
  }
  return build(spec.rows.map((r) => { const p = rowPlace(r, tax); return { latex: null, type: r.type, level: r.level, chapter: p.chapter, lesson: p.item.split(' › ')[0], n: r.count }; }), tax, { source: 'ma-tran', ...rest });
}

/** Đề .tex ngoài: các khối ex đọc được; mức độ và bài chỉ lấy khi khối có đúng một ID có trong cây. */
export function overviewFromTex(blocks: readonly string[], tax: Taxonomy): ExamOverview {
  const ix = indexOf(tax);
  return build(blocks.map((latex) => {
    const ids = readHead(latex).ids;
    const r = ids.length === 1 ? resolveCode(ids[0].code, tax) : null;
    const p = r?.ok ? ix.get(r.loc.lessonId) : undefined;
    return { latex, type: parseExTest(latex).type, level: r?.ok ? r.level : 'any', chapter: p?.chapter?.name ?? '', lesson: p?.lesson?.name ?? NO_PLACE, n: 1 };
  }), tax, { source: 'tex', codes: 0, points: null, lost: 0 });
}
