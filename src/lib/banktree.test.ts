// Cây mục lục kiểu thư mục của màn Ngân hàng: số đếm theo mục, ẩn mục 0 câu, tìm thư mục không dấu, chọn mục.
import { computeFacets, emptyFilters, facetCtx, type BankFilters } from './bankfilter';
import { findToc, fullTree, hasSolution, nodeKey, nodeStats, pathKeys, pickPath, selectedKey, splitNo, statN, THIN, thinCounts, tocNo, tocOf, tocPath, tocSibling, tocTitle, visibleTree, type TreeNode } from './banktree';
import { buildDefault } from './taxonomy';
import type { Question } from './types';
let fail = 0;
const ok = (c: boolean, m: string) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };

const tax = buildDefault();
const g = tax.grades.find((x) => x.grade === 12) ?? tax.grades[0];
const br = g.branches.find((b) => b.chapters.length)!;
const ch = br.chapters[0], ls = ch.lessons[0], fm = ls.forms[0];
const ch2 = br.chapters[1] ?? ch;
let n = 0;
const q = (o: Partial<Question>): Question => { n++; return { uid: `u${n}`, seq: n, latex: `\\begin{ex} Câu ${n}. \\end{ex}`, type: 'tn', level: 'NB', tags: [], createdAt: n, updatedAt: n, grade: g.grade, chapterId: ch.id, lessonId: ls.id, formId: fm.id, review: 'approved', ...o }; };
const qs = [q({}), q({}), q({ level: 'TH' }), q({ chapterId: ch2.id, lessonId: ch2.lessons[0]?.id ?? '', formId: '' })];
const F = (p: Partial<BankFilters> = {}): BankFilters => ({ ...emptyFilters(), ...p });
const ctx = () => facetCtx(tax, () => true, false);

console.log('Số đếm mọi mục, không phụ thuộc mục đang chọn');
{
  const r = computeFacets(qs, F({ gradeId: g.id, chapterId: ch.id, lessonId: ls.id, formId: fm.id }), ctx());
  ok(r.node.get(nodeKey('grade', g.id)) === 4 && r.node.get(nodeKey('form', fm.id)) === 3, 'đếm lớp và dạng');
  if (ch2 !== ch) ok(r.node.get(nodeKey('chapter', ch2.id)) === 1, 'chương KHÁC mục đang chọn vẫn có số đếm (cây cần)');
  const r2 = computeFacets(qs, F({ levels: new Set(['TH']) }), ctx());
  ok(r2.node.get(nodeKey('form', fm.id)) === 1, 'số đếm theo bộ lọc thuộc tính (mức độ)');
}

console.log('Cây hiển thị: ẩn mục 0 câu, tìm không dấu');
{
  const r = computeFacets(qs, F(), ctx());
  const tree = fullTree(tax, r.node);
  const flat = (ns: readonly TreeNode[]): TreeNode[] => ns.flatMap((x) => [x, ...flat(x.children)]);
  const all = flat(tree);
  ok(all.some((x) => x.kind === 'form' && x.key === nodeKey('form', fm.id) && x.count === 3), 'cây đủ tới cấp Dạng, có số câu');
  const shown = flat(visibleTree(tree, { query: '', showEmpty: false, selected: null, selectedPath: new Set() }));
  ok(shown.every((x) => x.count > 0), 'mặc định ẩn mục chưa có câu');
  ok(flat(visibleTree(tree, { query: '', showEmpty: true, selected: null, selectedPath: new Set() })).length === all.length, 'bật "hiện cả mục chưa có câu" thì hiện đủ');
  const emptyForm = all.find((x) => x.kind === 'form' && x.count === 0);
  if (emptyForm) {
    const keep = flat(visibleTree(tree, { query: '', showEmpty: false, selected: emptyForm.key, selectedPath: pathKeys(emptyForm.path) }));
    ok(keep.some((x) => x.key === emptyForm.key), 'mục đang chọn không bị ẩn dù 0 câu');
  }
  const word = fm.name.split(/\s+/).filter((w) => w.length > 3).pop() ?? fm.name;
  const noAccent = word.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  const hit = flat(visibleTree(tree, { query: noAccent, showEmpty: false, selected: null, selectedPath: new Set() }));
  ok(hit.some((x) => x.key === nodeKey('form', fm.id)) && hit.some((x) => x.key === nodeKey('chapter', ch.id)), 'tìm không dấu ra Dạng kèm các mục cha');
  ok(visibleTree(tree, { query: 'khongcomucnaonhuthe', showEmpty: true, selected: null, selectedPath: new Set() }).length === 0, 'không khớp thì rỗng');
}

console.log('Chọn mục');
{
  const node = fullTree(tax, new Map()).flatMap(function f(x: TreeNode): TreeNode[] { return [x, ...x.children.flatMap(f)]; }).find((x) => x.key === nodeKey('form', fm.id))!;
  const f = pickPath(F({ levels: new Set(['VD']), tag: 'x' }), node.path);
  ok(f.formId === fm.id && f.lessonId === ls.id && f.chapterId === ch.id && f.gradeId === g.id, 'chọn Dạng điền đủ đường dẫn');
  ok(f.levels.has('VD') && f.tag === 'x', 'giữ nguyên bộ lọc thuộc tính');
  ok(selectedKey(f) === nodeKey('form', fm.id) && selectedKey(F()) === null, 'mục đang chọn = mục sâu nhất; trống = Tất cả');
  const r = computeFacets(qs, pickPath(F(), node.path), ctx());
  ok(r.list.length === 3, 'danh sách đúng theo mục đã chọn');
}

console.log('Thống kê từng mục cho mục lục mới');
{
  ok(hasSolution(String.raw`\begin{ex} A \loigiai{ Ta có $x=1$. } \end{ex}`), 'có lời giải');
  ok(!hasSolution(String.raw`\begin{ex} A \loigiai{ % chưa có` + '\n' + String.raw` } \end{ex}`), 'lời giải rỗng/chỉ chú thích = thiếu');
  ok(!hasSolution(String.raw`\begin{ex} A \end{ex}`), 'không có \\loigiai = thiếu');
  const st = nodeStats(qs, facetCtx(tax, () => true, false));
  const c = st.get(nodeKey('chapter', ch.id))!;
  ok(c.lv[0] === 2 && c.lv[1] === 1, 'đếm mức độ theo chương (2 NB, 1 TH)');
  ok(c.noSol === 3 && c.approved === 3, 'đếm thiếu lời giải và đã duyệt');
  ok(st.get(nodeKey('form', fm.id))!.lv.reduce((a, b) => a + b, 0) === 3, 'cộng xuống tới Dạng');
  const st2 = nodeStats(qs, facetCtx(tax, () => true, false), ((x: Question) => (x.uid === 'u1' ? 0 : null)) as never);
  ok(st2.get(nodeKey('chapter', ch.id))!.lv[0] === 1, 'câu Chưa có ID không cộng vào mục nào');
}

console.log('Mục lục đánh số (màn Câu hỏi)');
{
  const toc = tocOf(tax);
  ok(tocOf(tax) === toc, 'cùng một cây thì dùng lại, không dựng lại');
  const by = (kind: 'chapter' | 'lesson' | 'form' | 'branch' | 'grade', id: string) => toc.by.get(nodeKey(kind, id))!;
  const c1 = by('chapter', ch.id), l1 = by('lesson', ls.id), f1 = by('form', fm.id);
  ok(c1.no === '1' && l1.no === '1.1' && f1.no === '1.1.1', 'số mục ghép theo cấp: 1, 1.1, 1.1.1');
  ok(tocNo(c1) === 'Chương 1' && tocNo(l1) === 'Bài 1.1' && tocNo(f1) === 'Dạng 1.1.1' && tocNo(by('branch', br.id)) === '', 'tên gọi kèm số');
  ok(!/^(Chương|Bài|Dạng)\s*\d/.test(c1.name + l1.name + f1.name) && tocTitle(l1) === `1.1 ${l1.name}`, 'tên đã bỏ tiền tố');
  ok(tocPath(f1).map((x) => x.kind).join() === 'grade,branch,chapter,lesson,form' && f1.grade.num === g.grade, 'đường dẫn đủ năm cấp, biết lớp của mục');
  const f = pickPath(F(), f1.path);
  ok(f.gradeId === g.id && f.branchId === br.id && f.chapterId === ch.id && f.lessonId === ls.id && f.formId === fm.id, 'chọn mục điền đủ vị trí');
  const cd = tax.grades.flatMap((x) => x.branches).flatMap((b) => b.chapters).find((c) => /^Chuyên đề 1\./.test(c.name))!;
  ok(by('chapter', cd.id).no === 'CĐ1' && tocNo(by('chapter', cd.id)) === 'Chuyên đề 1' && by('lesson', cd.lessons[0].id).no === 'CĐ1.1', 'chuyên đề không trùng số với chương');
  ok(splitNo('Dạng 5')[0] === '5' && splitNo('Dạng 5')[1] === 'Dạng 5' && splitNo('Ôn tập')[0] === '', 'tên chỉ có số, tên không có số');

  const l2 = ch.lessons[1], l3 = ch.lessons[2];
  const cnt = new Map([[nodeKey('lesson', ls.id), 3], [nodeKey('lesson', l3.id), 2]]);
  ok(tocSibling(toc, l1, 1, cnt)?.key === nodeKey('lesson', l3.id), 'mục kế bỏ qua bài chưa có câu');
  ok(tocSibling(toc, by('lesson', l2.id), -1, cnt) === l1 && tocSibling(toc, l1, -1, cnt) === null && tocSibling(toc, by('grade', g.id), 1, cnt) === null, 'mục trước; đầu lớp thì hết; Lớp không có mục kế');

  const st = nodeStats([...qs, q({}), q({})], facetCtx(tax, () => true, false));
  const thin = thinCounts(toc, st);
  ok(statN(st.get(f1.key)) === 5 && THIN === 5 && thin.get(f1.key) === 0 && thin.get(l1.key) === ls.forms.length - 1, 'Dạng đủ 5 câu thì hết mỏng; bài cộng số dạng mỏng của mình');

  const word = 'tiem can', r = findToc(toc, word, by('grade', g.id).key);
  ok(r.length > 0 && r.every((n) => n.find.includes(word)) && r[0].grade.key === nodeKey('grade', g.id), 'tìm mục theo tên không dấu, lớp đang xem đứng trước');
  ok(findToc(toc, '#12', null).length === 0 && findToc(toc, 'a', null).length === 0, 'gõ #số hoặc một chữ thì không tìm mục');
}

console.log('Sắp theo mục lục');
{
  const last = ls.forms[1] ?? fm;
  const mix = [q({ formId: last.id, level: 'NB' }), q({ level: 'VD' }), q({ level: 'NB' }), q({ chapterId: ch2.id, lessonId: '', formId: '' }), q({ level: 'NB' })];
  const noId = (x: Question) => (x === mix[4] ? 0 : null);
  const r = computeFacets(mix, F({ all: true }), facetCtx(tax, () => true, false, 'toc', noId));
  ok(r.list.map((x) => mix.indexOf(x)).join() === '2,1,0,3,4', 'theo Dạng, rồi mức độ; câu chưa phân loại đứng cuối');
  ok(r.node.get(nodeKey('form', fm.id)) === 2 && r.nodeWait.get(nodeKey('form', fm.id)) === 0 && r.inScope === 5 && r.okInScope === 5, 'đếm câu chờ duyệt theo mục và câu đã duyệt trong mục đang xem');
  const w = computeFacets(mix.map((x, i) => (i === 1 ? { ...x, review: undefined } : x)), F({ all: true }), facetCtx(tax, () => true, false, 'toc', noId));
  ok(r.waitAll === 0 && w.waitAll === 1 && w.nodeWait.get(nodeKey('form', fm.id)) === 1 && w.okInScope === 4, 'một câu chưa duyệt thì số chờ duyệt tăng đúng một ở cả kho và ở Dạng của nó');
}

if (fail) process.exit(1);
console.log('banktree: đạt hết.');
