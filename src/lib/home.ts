// Số liệu cho Trang chính (thuần, có kiểm thử).
import type { NodeStat } from './banktree';
import type { Row } from './examgen';
import { LEVELS, type Level, type QType, type Taxonomy } from './types';

/** Dưới mức này thì ô ở bảng ngân hàng được tô vàng để biết chỗ cần soạn thêm. */
export const THIN = 30;
export interface HeatRow { chapterId: string; branchId: string; name: string; lv: [number, number, number, number]; total: number }

/** Các chương của một lớp kèm số câu theo mức độ; giữ thứ tự trong cây. */
export function heatRows(tax: Taxonomy, gradeId: string, stats: ReadonlyMap<string, NodeStat>): HeatRow[] {
  const g = tax.grades.find((x) => x.id === gradeId);
  return (g?.branches ?? []).flatMap((b) => b.chapters.map((c) => {
    const lv = stats.get(`c:${c.id}`)?.lv ?? [0, 0, 0, 0];
    return { chapterId: c.id, branchId: b.id, name: c.name, lv: [...lv] as HeatRow['lv'], total: lv.reduce((a, n) => a + n, 0) };
  }));
}

/** Mức độ còn dưới `min` câu, viết gọn cho cột "Cần bổ sung"; đủ cả bốn mức thì trả rỗng. */
export function lackText(lv: readonly number[], min: number): string {
  if (!lv.some((n) => n > 0)) return 'Chưa có câu';
  if (lv.every((n) => n > 0 && n < min)) return `Cả ${LEVELS.length} mức dưới ${min}`;
  const none = LEVELS.filter((_, i) => !lv[i]);
  const s = [...LEVELS.flatMap((l, i) => (lv[i] && lv[i] < min ? [`${l} còn ${lv[i]}`] : [])), ...(none.length ? [`chưa có ${none.join(', ')}`] : [])].join(', ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Lớp nhiều câu nhất (mở sẵn); kho trống thì lớp cuối trong cây. */
export function topGrade(tax: Taxonomy, stats: ReadonlyMap<string, NodeStat>): string | null {
  let best: string | null = tax.grades.at(-1)?.id ?? null, n = 0;
  for (const g of tax.grades) { const t = (stats.get(`g:${g.id}`)?.lv ?? []).reduce((a, x) => a + x, 0); if (t > n) { n = t; best = g.id; } }
  return best;
}

/** Việc nên làm trước: việc đầu tiên còn câu. Việc đứng trước còn đang đếm thì chưa chỉ (-1), tránh chỉ xong lại đổi. */
export function firstStep(steps: readonly { n: number; wait?: boolean }[]): number {
  const i = steps.findIndex((s) => s.n > 0 || s.wait);
  return i >= 0 && steps[i].n > 0 ? i : -1;
}

const PART: Record<QType, number> = { tn: 0, ds: 1, tln: 2, tl: 3 };
export interface Cell { level: Level | 'any'; filled: boolean }
/** Dải ô của đề đang soạn: mỗi câu một ô, xếp theo phần; ô chưa có câu thì để trống. */
export function draftCells(rows: readonly Row[], picks: Readonly<Record<string, readonly string[]>>, levelOf: (uid: string) => Level | undefined): Cell[][] {
  const out: Cell[][] = [[], [], [], []];
  for (const r of rows) {
    const got = picks[r.id] ?? [];
    for (let i = 0; i < r.count; i++) out[PART[r.type]].push({ level: (got[i] && levelOf(got[i])) || r.level, filled: i < got.length });
  }
  return out.filter((p) => p.length);
}

/** Vài câu đầu trong một tệp .tex (bỏ dòng chú thích để không lấy câu đã tắt). */
export function firstQuestions(tex: string, n = 3): string[] {
  return (tex.replace(/^\s*%.*$/gm, '').match(/\\begin\{ex\}[\s\S]*?\\end\{ex\}/g) ?? []).slice(0, n);
}
/** Bỏ hình vẽ khỏi mã một câu, chỉ giữ chữ và công thức. */
export const withoutFigures = (latex: string): string => latex.replace(/\\begin\{(tikzpicture|tabvar)\}[\s\S]*?\\end\{\1\}/g, '').replace(/\\includegraphics(\[[^\]]*\])?\{[^}]*\}/g, '');
