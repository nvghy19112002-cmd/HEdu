import { draftCells, firstQuestions, firstStep, heatRows, lackText, topGrade, withoutFigures } from './home';
import type { Row } from './examgen';
import type { Taxonomy } from './types';
let fail = 0;
const ok = (c: boolean, m: string) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };
const tax = { name: 't', grades: [
  { id: 'g0', code: '0', name: 'Lớp 10', grade: 10, branches: [] },
  { id: 'g2', code: '2', name: 'Lớp 12', grade: 12, branches: [{ id: 'b', code: 'D', name: 'Đại số', chapters: [{ id: 'c1', code: '1', name: 'Đạo hàm', lessons: [] }, { id: 'c2', code: '2', name: 'Tích phân', lessons: [] }] }] },
] } as Taxonomy;
const S = (lv: [number, number, number, number]) => ({ lv, noSol: 0, approved: 0 });
console.log('Trang chính');
const st = new Map([['g:g0', S([1, 0, 0, 0])], ['g:g2', S([5, 3, 0, 1])], ['c:c1', S([5, 3, 0, 1])]]);
const h = heatRows(tax, 'g2', st);
ok(h.length === 2 && h[0].total === 9 && h[0].lv.join() === '5,3,0,1', 'đếm đúng theo chương và mức độ');
ok(h[1].total === 0, 'chương chưa có câu vẫn hiện với số 0');
ok(heatRows(tax, 'khong-co', st).length === 0, 'lớp không còn trong cây thì không lỗi');
ok(topGrade(tax, st) === 'g2' && topGrade(tax, new Map()) === 'g2', 'mở sẵn lớp nhiều câu nhất');
ok(lackText([40, 30, 5, 0], 30) === 'VD còn 5, chưa có VDC' && lackText([0, 40, 40, 0], 30) === 'Chưa có NB, VDC' && lackText([1, 2, 3, 29], 30) === 'Cả 4 mức dưới 30' && lackText([30, 30, 30, 30], 30) === '' && lackText([0, 0, 0, 0], 30) === 'Chưa có câu', 'cột Cần bổ sung nêu đúng mức còn mỏng');
const row = (id: string, type: Row['type'], level: Row['level'], count: number): Row => ({ id, type, level, count, scope: { kind: 'grade', id: '12' } });
const c = draftCells([row('a', 'tln', 'VD', 1), row('b', 'tn', 'any', 2)], { b: ['u1'] }, () => 'NB');
ok(c.length === 2 && c[0].length === 2, 'xếp theo phần: trắc nghiệm trước, bỏ phần trống');
ok(c[0][0].filled && c[0][0].level === 'NB' && !c[0][1].filled && !c[1][0].filled, 'ô có câu lấy mức của câu, ô thiếu để trống');
const ex = (s: string) => `\\begin{ex}${s}\\end{ex}`;
ok(firstQuestions(`a ${ex('1')}\n%${ex('tắt')}\n${ex('2')}${ex('3')}${ex('4')}`).join() === [ex('1'), ex('2'), ex('3')].join(), 'tờ đề nhỏ lấy ba câu đầu, bỏ câu đã tắt');
ok(withoutFigures('Cho \\begin{tikzpicture}[x=1]\n\\draw (0,0);\n\\end{tikzpicture}$x^2$ và \\includegraphics[width=2cm]{a.png}.') === 'Cho $x^2$ và .', 'tờ đề nhỏ bỏ hình, giữ chữ và công thức');
ok(firstQuestions('không có câu').length === 0, 'tệp không có câu thì trả rỗng');
ok(firstStep([{ n: 0 }, { n: 3 }, { n: 5 }]) === 1 && firstStep([{ n: 0 }]) === -1, 'việc nên làm trước là việc đầu tiên còn câu');
ok(firstStep([{ n: 0 }, { n: 0, wait: true }, { n: 5 }]) === -1 && firstStep([{ n: 2 }, { n: 0, wait: true }]) === 0, 'việc đứng trước còn đang đếm thì chưa chỉ việc sau');
if (fail) { console.error(`${fail} lỗi`); process.exit(1); }
