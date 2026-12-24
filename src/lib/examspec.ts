// Hai trang nộp tổ chuyên môn theo bố cục Phụ lục Công văn 7991/BGDĐT-GDTrH (17/12/2024), hàm thuần:
// "Ma trận 7991" (số câu) và "Bản đặc tả 7991" (Yêu cầu cần đạt + câu số mấy). Lấy từ câu THẬT của mã đề đầu tiên.
// Công văn chỉ có 3 mức Biết/Hiểu/Vận dụng nên Vận dụng cao gộp vào Vận dụng (có ghi chú số câu).
// Yêu cầu cần đạt lấy từ `yccd-toan.ts`; bài chưa có dữ liệu thì để trống cho thầy cô tự điền.
import { PARTS, partOf, type PartKey } from './examgen';
import type { MatrixMeta, MatrixSpec } from './exammatrix';
import type { Level, Question, Taxonomy } from './types';
import { cellNum, cellText, S_BODY, S_BOLD, S_HEAD, S_LEFT, S_SUM, S_TITLE, type XCell, type XSheet } from './xlsxbook';
import { YCCD_TOAN, type Yccd } from './yccd-toan';

type Muc = 'N' | 'H' | 'V';
const MUC: Muc[] = ['N', 'H', 'V'];
const MUC_NAME: Record<Muc, string> = { N: 'Biết', H: 'Hiểu', V: 'Vận dụng' };
const MUC_OF: Record<Level, Muc> = { NB: 'N', TH: 'H', VD: 'V', VDC: 'V' };
const PART_HEAD: Record<PartKey, string> = { p1: 'Nhiều lựa chọn', p2: 'Đúng - Sai', p3: 'Trả lời ngắn', p4: 'Tự luận' };

export interface SpecLesson { chapter: string; lesson: string; yccd: Yccd | null; order: number }

/** Bài (và chương) chứa dạng `formId`; khoá yêu cầu cần đạt là "mã lớp/mã phân môn/mã chương/mã bài", tên bài cũng phải khớp. */
export function lessonOfForm(tax: Taxonomy, formId: string): SpecLesson | null {
  let order = 0;
  for (const g of tax.grades) for (const b of g.branches) for (const c of b.chapters) for (const l of c.lessons) {
    order++;
    if (l.forms.some((f) => f.id === formId)) {
      const y = YCCD_TOAN[`${g.code}/${b.code}/${c.code}/${l.code}`];
      return { chapter: c.name, lesson: l.name, yccd: y && y.ten.trim().toLowerCase() === l.name.trim().toLowerCase() ? y : null, order };
    }
  }
  return null;
}

const r2 = (n: number): number => Math.round(n * 100) / 100;
const fmt = (n: number): string => r2(n).toString().replace('.', ',');

/** Văn bản "Yêu cầu cần đạt" của một bài, chỉ ghi các mức độ có câu trong đề. */
export function yccdText(y: Yccd | null, levels: readonly Muc[]): string {
  if (!y) return '';
  return levels.filter((m) => y[m].length).map((m) => `${MUC_NAME[m]}:\n${y[m].map((s) => `- ${s}`).join('\n')}`).join('\n');
}

interface Item { no: number; part: PartKey; muc: Muc | null; vdc: boolean; pts: number }
interface Row { info: SpecLesson; items: Item[] }
const NONE: SpecLesson = { chapter: '(chưa phân loại)', lesson: '(chưa phân loại)', yccd: null, order: 1e9 };

/** Hai trang theo CV 7991; mảng rỗng nếu đề chưa có mã đề nào để lấy câu. */
export function specSheets(spec: MatrixSpec, meta: MatrixMeta, tax: Taxonomy, question: (uid: string) => Question | undefined): XSheet[] {
  if (!spec.firstCode) return [];
  const byLesson = new Map<number, Row>();
  const all: Item[] = [];
  for (const p of PARTS) spec.firstCode.parts[p].forEach((it, k) => {
    const q = question(it.uid);
    const info = (q && lessonOfForm(tax, q.formId)) || NONE;
    // mức độ lạ (dữ liệu nhập tay) ⇒ null, không đoán
    const item: Item = { no: k + 1, part: q ? partOf(q.type) : p, muc: (q && MUC_OF[q.level]) || null, vdc: q?.level === 'VDC', pts: spec.scoring[p] / 100 };
    all.push(item);
    const row = byLesson.get(info.order);
    if (row) row.items.push(item); else byLesson.set(info.order, { info, items: [item] });
  });
  if (!all.length) return [];
  const rows = [...byLesson.values()].sort((a, b) => a.info.order - b.info.order);
  const total = all.reduce((a, i) => a + i.pts, 0);
  const pick = (items: Item[], p: PartKey | null, m: Muc | null) => items.filter((i) => (!p || i.part === p) && (!m || i.muc === m));
  const pts = (items: Item[]) => items.reduce((a, i) => a + i.pts, 0);

  const notes = [
    `Tổng ${all.length} câu · ${fmt(total)} điểm, lấy từ mã đề ${spec.firstCode.code || 'đầu tiên'}. Bố cục theo Phụ lục Công văn 7991/BGDĐT-GDTrH.`,
    ...(all.some((i) => i.part === 'p2') ? ['Đúng - Sai: mỗi câu có 4 ý, đếm theo câu và xếp vào mức độ của cả câu.'] : []),
    ...(all.some((i) => i.vdc) ? [`Cột Vận dụng gồm cả ${all.filter((i) => i.vdc).length} câu Vận dụng cao.`] : []),
    ...(all.some((i) => !i.muc) ? [`${all.filter((i) => !i.muc).length} câu chưa có mức độ hoặc không còn trong ngân hàng nên không nằm trong cột nào; tổng điểm vẫn tính.`] : []),
  ];
  const noY = rows.filter((r) => r.info !== NONE && !r.info.yccd).map((r) => r.info.lesson);

  const sheet = (name: string, title: string, dt: boolean): XSheet => {
    const lead = ['TT', 'Chủ đề/Chương', 'Nội dung/đơn vị kiến thức', ...(dt ? ['Yêu cầu cần đạt'] : [])];
    const L = lead.length, nCols = L + 12 + (dt ? 0 : 4);
    const out: XCell[][] = [[{ v: title, s: S_TITLE }], [{ v: meta.name || spec.title, s: S_BOLD }],
      [{ v: [spec.sub || (meta.grade ? `Lớp ${meta.grade}` : null), meta.schoolYear, meta.examType].filter(Boolean).join(' · ') }], []];
    const merges: NonNullable<XSheet['merges']> = [];
    const H = out.length;
    const head: XCell[][] = [0, 1, 2, 3].map(() => Array.from({ length: nCols }, () => cellText('', S_HEAD)));
    const put = (r0: number, c0: number, r1: number, c1: number, v: string) => { head[r0][c0] = cellText(v, S_HEAD); if (r0 !== r1 || c0 !== c1) merges.push([H + r0, c0, H + r1, c1]); };
    lead.forEach((v, c) => put(0, c, 3, c, v));
    put(0, L, 0, L + 11, dt ? 'Số câu hỏi ở các mức độ đánh giá' : 'Mức độ đánh giá');
    put(1, L, 1, L + 8, 'TNKQ');
    PARTS.forEach((p, i) => { put(p === 'p4' ? 1 : 2, L + i * 3, 2, L + i * 3 + 2, PART_HEAD[p]); MUC.forEach((m, k) => put(3, L + i * 3 + k, 3, L + i * 3 + k, MUC_NAME[m])); });
    if (!dt) { put(0, L + 12, 2, L + 14, 'Tổng'); MUC.forEach((m, k) => put(3, L + 12 + k, 3, L + 12 + k, MUC_NAME[m])); put(0, L + 15, 3, L + 15, 'Tỉ lệ % điểm'); }
    out.push(...head);

    let tt = 0;
    rows.forEach((r, i) => {
      const first = i === 0 || rows[i - 1].info.chapter !== r.info.chapter;
      if (first) {
        tt++;
        let j = i; while (j + 1 < rows.length && rows[j + 1].info.chapter === r.info.chapter) j++;
        if (j > i) for (const c of [0, 1]) merges.push([out.length, c, out.length + j - i, c]);
      }
      const cells: XCell[] = [first ? cellNum(tt) : cellText(''), cellText(first ? r.info.chapter : '', S_LEFT), cellText(r.info.lesson, S_LEFT)];
      if (dt) cells.push(cellText(yccdText(r.info.yccd, MUC.filter((m) => pick(r.items, null, m).length)), S_LEFT));
      for (const p of PARTS) for (const m of MUC) {
        const x = pick(r.items, p, m);
        cells.push(!x.length ? cellText('', S_BODY) : dt ? cellText(x.map((k) => `C${k.no}`).join(', ')) : cellNum(x.length));
      }
      if (!dt) { for (const m of MUC) cells.push(cellNum(pick(r.items, null, m).length || null)); cells.push(cellNum(total ? Math.round((pts(r.items) / total) * 1000) / 10 : 0)); }
      out.push(cells);
    });

    const foot = (label: string) => { merges.push([out.length, 0, out.length, L - 1]); return [cellText(label, S_SUM), ...Array.from({ length: L - 1 }, () => cellText('', S_SUM))]; };
    const cnt = foot('Tổng số câu');
    for (const p of PARTS) for (const m of MUC) cnt.push(cellNum(pick(all, p, m).length || null, S_SUM));
    if (!dt) { for (const m of MUC) cnt.push(cellNum(pick(all, null, m).length || null, S_SUM)); cnt.push(cellNum(all.length, S_SUM)); }
    out.push(cnt);
    for (const pct of [false, true]) {
      const val = (n: number) => (pct ? (total ? Math.round((n / total) * 1000) / 10 : 0) : r2(n));
      const row = foot(pct ? 'Tỉ lệ %' : 'Tổng số điểm');
      PARTS.forEach((p, i) => { merges.push([out.length, L + i * 3, out.length, L + i * 3 + 2]); row.push(cellNum(val(pts(pick(all, p, null))), S_SUM), cellText('', S_SUM), cellText('', S_SUM)); });
      if (!dt) { for (const m of MUC) row.push(cellNum(val(pts(pick(all, null, m))), S_SUM)); row.push(cellNum(val(total), S_SUM)); }
      out.push(row);
    }
    out.push([]);
    for (const n of notes) out.push([{ v: n }]);
    if (dt) {
      out.push([{ v: 'Ô trong bảng ghi câu số mấy của phần đó (C1 = câu 1). Yêu cầu cần đạt lấy theo Chương trình GDPT 2018 của cả bài; thầy cô bỏ bớt ý không hỏi trong đề.' }]);
      if (noY.length) out.push([{ v: `Chưa có yêu cầu cần đạt cho ${noY.length} bài (${noY.join('; ')}): cột ấy để trống cho thầy cô tự điền.` }]);
    }
    return { name, rows: out, merges, widths: [5, 24, 28, ...(dt ? [62] : []), ...Array.from({ length: 12 }, () => (dt ? 7.5 : 7)), ...(dt ? [] : [7, 7, 7, 9])], freeze: [H + 4, 3], landscape: true, titleRows: [H, H + 3] };
  };
  return [sheet('Ma trận 7991', 'MA TRẬN ĐỀ KIỂM TRA ĐỊNH KÌ', false), sheet('Bản đặc tả 7991', 'BẢN ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ', true)];
}
