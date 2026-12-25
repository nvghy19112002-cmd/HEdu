// Kiểm nội dung MỘT câu cho nút "Cần xử lí" ở màn Câu hỏi (thuần, không ghi gì).
import { checkQuestion, worstLevel } from './check';
import { parseExTest } from './extest';
import { answerReadable } from './importtrust';
import { hasControlChars } from './examgen';
import type { Question } from './types';

/** Trạng thái xác minh có hiệu lực của câu (lấy từ idreview.effectiveOf; truyền vào để các hàm thuần khỏi đọc kho). */
export interface EffState { form: 'chua' | 'may' | 'gv' | 'xem-lai'; level: 'chua' | 'may' | 'gv'; unclassified: boolean }

/** err = công thức không hiện được, ctl = có ký tự ẩn, ans = không đọc chắc đáp án, warn = có cảnh báo khác */
export type ContentFlag = 'err' | 'ctl' | 'ans' | 'warn';

/** Chỉ phụ thuộc loại câu và mã LaTeX nên nhớ được theo từng câu. Câu hỏng tới mức không đọc nổi thì tính là lỗi. */
export function contentFlags(q: Pick<Question, 'type' | 'latex'>): ContentFlag[] {
  const out: ContentFlag[] = [];
  try {
    const p = parseExTest(q.latex), w = worstLevel(checkQuestion(p, q.latex, 0));
    if (w === 'loi') out.push('err');
    if (hasControlChars(q)) out.push('ctl');
    if (q.type !== 'tl' && !answerReadable(p)) out.push('ans');
    if (w === 'canh') out.push('warn');
  } catch { return ['err']; }
  return out;
}

/** Lời báo cụ thể của câu (lỗi trước, cảnh báo sau) để hiện ở khung chi tiết. */
export function contentNotes(q: Pick<Question, 'latex'>): string[] {
  try {
    const is = checkQuestion(parseExTest(q.latex), q.latex, 0);
    return [...is.filter((x) => x.level === 'loi'), ...is.filter((x) => x.level === 'canh')].map((x) => x.message);
  } catch { return []; }
}
