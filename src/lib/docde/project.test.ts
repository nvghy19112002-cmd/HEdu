import { keoKhung, chiaLo, chiaLoNoi, danhSoHinh, demTheoPhan, gop, loiNhanLo, newProject, noiPhan, nhomTrang, nudge, parseProject, tach, tenDe, type Khung, type Trang } from './project';
let fail = 0;
const ok = (c: boolean, m: string) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };
console.log('Dự án Đọc đề');

const p = newProject('  ', 'gemini-3.6-flash', Date.UTC(2026, 10, 23));
ok(/^p20261123-[a-z0-9]{1,6}$/.test(p.id) && p.name === 'Dự án đọc đề' && p.step === 0, 'tạo dự án: mã hợp lệ cho Rust, tên mặc định');
ok(parseProject(JSON.stringify(p))?.id === p.id && parseProject('{}') === null && parseProject('hỏng') === null, 'đọc state.json; hỏng ⇒ null');

ok(JSON.stringify(nudge([100, 100, 200, 300], 10, -5)) === '[95,110,195,310]', 'mũi tên dịch khung');
ok(JSON.stringify(nudge([950, 0, 1000, 100], 0, 20)) === '[950,0,1000,100]', 'không dịch ra ngoài trang');
ok(JSON.stringify(nudge([100, 100, 200, 300], -500, -500, true)) === '[100,100,110,110]', 'Shift+mũi tên đổi cỡ, tối thiểu 10');

ok(JSON.stringify([keoKhung([100, 100, 200, 300], 'e', 50, 40), keoKhung([100, 100, 200, 300], 'nw', -30, 500), keoKhung([100, 100, 200, 300], 's', -900, 0), keoKhung([100, 100, 200, 300], 'm', 900, 0)]) === '[[100,100,200,340],[70,290,200,300],[100,100,110,300],[900,100,1000,300]]', 'kéo cạnh, góc, cả khung: không lật, không ra ngoài trang');

const k = (id: string, page: number, loai: Khung['loai'], phan: Khung['phan'], cau: string, box: Khung['box'] = [0, 0, 100, 100]): Khung => ({ id, page, loai, phan, cau, box });
const g = gop([k('a', 1, 'cau', 'I', '1', [0, 0, 50, 50]), k('b', 1, 'cau', 'I', '1', [40, 10, 90, 80])]);
ok(g?.id === 'a' && JSON.stringify(g.box) === '[0,0,90,80]' && gop([k('a', 1, 'cau', 'I', '1'), k('b', 2, 'cau', 'I', '1')]) === null, 'gộp khung cùng trang; khác trang ⇒ không gộp');
const [t1, t2] = tach(k('a', 1, 'cau', 'I', '3', [0, 0, 200, 100]), 'z');
ok(t1.box[2] === 100 && t2.box[0] === 100 && t2.id === 'z' && t2.cau === '', 'tách khung làm hai, nửa dưới chưa có số câu');

const d = demTheoPhan([k('1', 1, 'cau', 'I', '1'), k('2', 1, 'cau', 'I', '2'), k('3', 2, 'cau', 'I', '4'), k('4', 3, 'cau', 'I', '4'), k('5', 2, 'hinh', 'I', '4'), k('6', 3, 'cau', 'III', '1')]);
ok(d.length === 2 && d[0].phan === 'I' && d[0].so === 3 && JSON.stringify(d[0].thieu) === '[3]' && d[1].so === 1, 'đếm theo phần: câu vắt trang đếm một, báo thiếu Câu 3');

const pg = (n: number, kieu: Trang['kieu']): Trang => ({ n, file: 'a.pdf', no: n, kieu, trangThai: 'xong' });
ok(JSON.stringify(chiaLo([pg(1, 'bo'), pg(2, 'de'), pg(3, 'de'), pg(4, 'de'), pg(5, 'loigiai'), pg(6, 'dapan')], 3)) === '[[2,3,4]]', 'chia lô: bỏ bìa, lời giải; trang bảng đáp án đọc riêng ở bước Gắn khoá');

p.boCuc.khung = danhSoHinh([k('h', 2, 'hinh', 'I', '3', [10, 600, 300, 900]), k('c', 2, 'cau', 'I', '3', [0, 0, 400, 1000])]);
const m = loiNhanLo(p, [2], 'dong 1\ndong 2');
ok(m.includes('cau phan I cau 3') && m.includes('%%%HINH-1%%%') && m.indexOf('cau phan I cau 3') < m.indexOf('HINH-1') && m.includes('dong 2'), 'lời nhắn lô: bố cục theo thứ tự đọc, mốc hình, đuôi lô trước');

const pages4 = [pg(1, 'de'), pg(2, 'de'), pg(3, 'de'), pg(4, 'de'), pg(5, 'de')];
ok(JSON.stringify(chiaLoNoi(pages4, [{ ...k('v', 3, 'cau', 'I', '6'), vatTrang: true }], 3)) === '[[1,2,3,4],[5]]', 'câu vắt ở cuối lô ⇒ kéo trang sau vào lô');
ok(JSON.stringify(chiaLoNoi(pages4, [], 3)) === '[[1,2,3],[4,5]]', 'không vắt trang ⇒ chia đều');

const T = (n: number, file: string, kieu: Trang['kieu'], moi = false): Trang => ({ n, file, no: n, kieu, trangThai: 'xong', ...(moi ? { moi } : {}) });
const nhieu = [T(1, 'a.pdf', 'de'), T(2, 'a.pdf', 'de'), T(3, 'dap-an.pdf', 'dapan'), T(4, 'b.pdf', 'bo'), T(5, 'b.pdf', 'de'), T(6, 'b.pdf', 'de', true), T(7, 'x.jpg', 'de'), T(8, 'y.jpg', 'de')];
ok(JSON.stringify([...nhomTrang(nhieu).values()]) === '[0,0,0,1,1,2,3,3]', 'chia đề: tệp chỉ có đáp án theo đề trước, đánh dấu đề mới, ảnh chụp liền nhau là một đề');
ok(JSON.stringify(chiaLo(nhieu, 3)) === '[[1,2],[5],[6],[7,8]]', 'một lô không gồm trang của hai đề');
ok(JSON.stringify(chiaLoNoi(nhieu, [{ ...k('v', 2, 'cau', 'I', '6'), vatTrang: true }], 3)) === '[[1,2],[5],[6],[7,8]]', 'câu vắt trang không kéo trang của đề khác');
const pn = { ...newProject('N', 'm'), pages: nhieu };
ok(tenDe(pn, 0) === 'a' && tenDe(pn, 1) === 'b, đề 1' && tenDe(pn, 2) === 'b, đề 2', 'tên từng đề');
const so1 = danhSoHinh([k('h2', 2, 'hinh', 'I', '3'), k('h1', 1, 'bbt', 'I', '1'), k('c', 1, 'cau', 'I', '1')]);
const so2 = danhSoHinh([k('h0', 1, 'hinh', 'I', '1'), ...so1.filter((x) => x.id !== 'h1')]);
ok(so1[1].so === 1 && so1[0].so === 2 && so1[2].so === undefined && so2.find((x) => x.id === 'h2')?.so === 2 && so2[0].so === 3, 'số hình theo thứ tự đọc; đã cấp thì không đổi khi sửa khung');
ok(parseProject(JSON.stringify({ v: 1, id: 'p1234567', pages: [], boCuc: { khung: [] }, chep: { lo: [], cau: [] } }))?.khoa.muc.length === 0, 'dự án lưu từ bản trước mở được');

const np = noiPhan({ ...pn, pages: [pg(1, 'de'), pg(2, 'de'), T(3, 'b.pdf', 'de')], boCuc: { chot: false, khung: [k('a', 1, 'cau', 'I', '6'), k('b', 2, 'cau', '', '7'), k('bh', 2, 'hinh', '', '7'), k('c', 2, 'cau', 'II', '1', [500, 0, 600, 100]), k('d', 3, 'cau', '', '2')] } });
ok(np.map((x) => x.phan).join() === 'I,I,I,II,', 'trang không in lại tiêu đề phần ⇒ theo phần trang trước; sang đề khác thì để trống');
ok(noiPhan({ ...pn, pages: [pg(1, 'de')], boCuc: { chot: false, khung: [k('a', 1, 'cau', 'I', '6'), k('b', 1, 'cau', '', '1', [500, 0, 600, 100])] } })[1].phan === '', 'số câu lùi về 1 mà không có tiêu đề ⇒ không đoán phần');

const vat = (cuoi: string, dau: string) => { const kk = (page: number, cau: string, y: number): Khung => ({ id: page + '-' + y, page, loai: 'cau', phan: 'IV', cau, box: [y, 50, y + 50, 950] }); return JSON.stringify(chiaLoNoi([1, 2, 3, 4].map((n) => ({ n, file: 'a.pdf', no: n, kieu: 'de' as const, trangThai: 'xong' as const })), [kk(3, '9', 100), kk(3, cuoi, 800), kk(4, dau, 30), kk(4, '3', 300)])); };
ok(vat('1', '1') === '[[1,2,3,4]]' && vat('1', '') === '[[1,2,3,4]]' && vat('1', '2') === '[[1,2,3],[4]]', 'AI quên đánh dấu vắt trang: đầu trang sau cùng số câu (hoặc không có số) thì vẫn đi chung lô');
if (fail) process.exit(1);
console.log('docde/project: đạt hết.');
