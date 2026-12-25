import assert from 'node:assert/strict';
import { contentFlags, contentNotes } from './bankhealth';
import type { QType } from './types';

const t = (name: string, f: () => void) => { f(); console.log('  ✓ ' + name); };
const mk = (latex: string, type: QType = 'tn') => ({ latex, type });
const GOOD = '\\begin{ex}\n Cho $x=1$. Tính $x+1$.\n \\choice{\\True $2$}{$3$}{$4$}{$5$}\n \\loigiai{Thay vào.}\n\\end{ex}';
const NO_TRUE = '\\begin{ex}\n Cho $x=1$.\n \\choice{$2$}{$3$}{$4$}{$5$}\n\\end{ex}';
const BAD_MATH = '\\begin{ex}\n Cho $\\frac{1}{$ lệch.\n \\choice{\\True $2$}{$3$}{$4$}{$5$}\n \\loigiai{x}\n\\end{ex}';

console.log('Kiểm nội dung câu');
t('câu tốt: không có gì để báo', () => { assert.deepEqual(contentFlags(mk(GOOD)), []); assert.deepEqual(contentNotes(mk(GOOD)), []); });
t('thiếu \\True: không đọc chắc được đáp án', () => { assert.ok(contentFlags(mk(NO_TRUE)).includes('ans')); });
t('công thức hỏng: tính là lỗi và có lời báo', () => { assert.ok(contentFlags(mk(BAD_MATH)).includes('err')); assert.ok(contentNotes(mk(BAD_MATH)).length > 0); });
t('ký tự điều khiển ẩn được báo', () => { assert.ok(contentFlags(mk(GOOD.replace('Tính', 'Tí\u0008nh'))).includes('ctl')); });
t('tự luận không bị đòi đáp án', () => { assert.ok(!contentFlags(mk('\\begin{ex}\n Chứng minh rằng $a>0$.\n \\loigiai{Ta có.}\n\\end{ex}', 'tl')).includes('ans')); });
