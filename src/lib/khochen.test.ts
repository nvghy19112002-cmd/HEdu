import assert from 'node:assert/strict';
import { chenText, defsOf, suggestTitle, tikzBlocks, tikzTai } from './khochen';
import { docCay, layChuaXep, mucKe, tenDu, timMuc } from './khocay';

const t = (name: string, f: () => void) => { f(); console.log('  ✓ ' + name); };
const FIG = '\\begin{tikzpicture}\n\\draw (0,0)--(1,1);\n\\end{tikzpicture}';

console.log('Chèn hình từ Kho / lưu hình vào Kho');
t('văn bản chèn: khai báo kèm hình đứng trước, kết thúc xuống dòng, CRLF về LF', () => {
  assert.equal(chenText({ code: FIG, extra_preamble: '' }), FIG + '\n');
  assert.equal(chenText({ code: '\\draw;\r\n', extra_preamble: '\\def\\a{1}\r\n\\usetikzlibrary{calc}\r\n' }), '\\def\\a{1}\n\\usetikzlibrary{calc}\n\\draw;\n');
});
t('tìm khối tikzpicture, bỏ khối bị comment, ghi số dòng', () => {
  const src = `\\begin{ex}\n Đề\n${FIG}\n% ${FIG.replace(/\n/g, ' ')}\n  \\immini{x}{${FIG}}\n\\end{ex}`;
  const b = tikzBlocks(src);
  assert.equal(b.length, 2);
  assert.equal(b[0].line, 3);
  assert.equal(b[1].line, 7);
  assert.ok(b.every((x) => x.code.startsWith('\\begin{tikzpicture}') && x.code.endsWith('\\end{tikzpicture}')));
  assert.equal(tikzBlocks('không có hình').length, 0);
  assert.deepEqual([2, 3, 5, 6, 8].map((l) => tikzTai(src, l)?.line), [undefined, 3, 3, undefined, 7]);
});
t('khai báo đi kèm hình lấy cùng bộ đọc với xem trước', () => {
  const d = defsOf('\\begin{ex}\n\\def\\r{2}\nĐề\n\\end{ex}');
  assert.match(d, /\\def\\r\{2\}/);
});
t('tên gợi ý: vài chữ đầu của đề bài, bỏ công thức và lệnh', () => {
  assert.equal(suggestTitle('Cho hình chóp $S.ABCD$ có đáy là hình vuông cạnh $a$ và chiều cao bằng một nửa cạnh đáy'), 'Hình: Cho hình chóp có đáy là hình vuông');
  assert.equal(suggestTitle('$x$', 12), 'Hình từ câu hỏi (câu 12)');
});

console.log('Mục lục Kho hình');
const N = (id: string, parent_id: string | null, name: string, dem: number) => ({ id, parent_id, name, sort: 0, dem });
const CAY = docCay([N('r', null, 'Thư viện', 460), N('r-12', 'r', 'Lớp 12', 456), N('r-11', 'r', 'Lớp 11', 4), N('r-12-c1', 'r-12', 'Chương 1. Hàm số', 453), N('r-12-c2', 'r-12', 'Chương 2. Véc-tơ', 3),
  N('b1', 'r-12-c1', 'Bài 1. Đơn điệu', 40), N('b2', 'r-12-c1', 'Bài 2. Cực trị', 0), N('b3', 'r-12-c1', 'Bài 3. Tiệm cận', 410), N('b4', 'r-12-c2', 'Bài 1. Toạ độ', 3), N('b5', 'r-11', 'Bài 1. Giới hạn', 4)]);
t('mục gốc duy nhất không hiện, tên cấp lấy theo tên mục, hình nằm thẳng ở mục còn mục con là chưa xếp', () => {
  assert.deepEqual([CAY.rootId, CAY.goc.map((m) => m.id), CAY.cap], ['r', ['r-12', 'r-11'], ['Lớp', 'Chương', 'Bài']]);
  assert.deepEqual(CAY.chuaXep, [{ id: 'r-12-c1', n: 3 }]);
  const b = CAY.by.get('b1')!;
  assert.deepEqual([b.no, b.ten, tenDu(b)], ['Bài 1', 'Đơn điệu', 'Lớp 12 › Chương 1 › Bài 1. Đơn điệu']);
  assert.deepEqual(docCay([N('x', null, 'Hình của tôi', 2)]).goc.map((m) => m.id), ['x'], 'kho chỉ có một mục thì mục đó phải hiện');
  assert.equal(docCay([]).goc.length, 0);
});
t('mục kế: cùng cấp, qua được chương sau, bỏ mục trống, không sang lớp khác; tìm mục không dấu', () => {
  const g = (id: string, d: 1 | -1) => mucKe(CAY, CAY.by.get(id)!, d)?.id ?? null;
  assert.deepEqual([g('b1', 1), g('b3', 1), g('b4', 1), g('b1', -1), g('r-12', 1)], ['b3', 'b4', null, null, 'r-11']);
  assert.deepEqual(timMuc(CAY, 'don DIEU').map((m) => m.id), ['b1']);
});
const xep = (ma: string, n: number) => Array.from({ length: n }, (_, i) => ({ id: `${ma}:${i}`, node_id: ma }));
const kho = [...xep('b1', 40), ...xep('b3', 410), ...xep('r-12-c1', 3)];
const hinh = await layChuaXep(CAY, async (_n, o, l) => ({ tong: kho.length, muc: kho.slice(o, o + l) as never }));
t('lấy đủ hình chưa xếp dù nằm sau nhiều trang', () => assert.deepEqual(hinh.map((h) => h.id), ['r-12-c1:0', 'r-12-c1:1', 'r-12-c1:2']));
