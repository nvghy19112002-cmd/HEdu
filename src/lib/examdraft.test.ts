// Bản nháp Tạo đề: đọc dữ liệu hỏng không làm sập, câu chọn tay thành dòng khóa, mẫu đề 2025, tên phạm vi.
import { applyForm, FORM_THPT } from './examslots';
import { subjectFor, draftSig, isBlank, isUnsaved, KEY, loadShelf, removeParked, SHELF_KEY, switchDraft, lastGrade, newDraft, parseDraft, rowsFromPick, scopeLabel, scopeParts, template2025 } from './examdraft';
import { allocate, totalCenti, SCORING_2025, countsOf, collect } from './examgen';
import { buildDefault } from './taxonomy';
import type { Question } from './types';
let fail = 0;
const ok = (c: boolean, m: string) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };

console.log('Đọc bản nháp');
{
  ok(parseDraft(null).rows.length === 0 && parseDraft('{hỏng').rows.length === 0 && parseDraft('{"v":2}').rows.length === 0, 'rỗng, JSON hỏng, khác phiên bản ⇒ bản nháp mới');
  const d = newDraft(5);
  d.rows = template2025(12);
  d.policy = 'tat-ca'; d.count = 3; d.info.title = 'Thi thử';
  const back = parseDraft(JSON.stringify(d));
  ok(back.rows.length === 5 && back.policy === 'tat-ca' && back.count === 3 && back.info.title === 'Thi thử' && back.seed === 5, 'lưu rồi đọc lại giữ nguyên');
  const bad = parseDraft(JSON.stringify({ v: 1, rows: [{ id: 'a', scope: { kind: 'sai', id: 'x' }, type: 'tn', level: 'NB', count: 2 }, { id: 'b', scope: { kind: 'chapter', id: 'c' }, type: 'xx', level: 'NB', count: 2 }, { id: 'c', scope: { kind: 'chapter', id: 'c' }, type: 'tn', level: 'NB', count: 99999 }], policy: 'lạ', count: 999, info: { minutes: -4, title: 5 } }));
  ok(bad.rows.length === 1 && bad.rows[0].count === 200, 'dòng sai kiểu bị bỏ; số lượng bị chặn trong giới hạn');
  const ex = parseDraft(JSON.stringify({ v: 1, exceptions: { u1: { at: 5, why: 'chon-tay' }, u2: 'sai', u3: { at: 'x' } } }));
  ok(Object.keys(ex.exceptions).join() === 'u1' && ex.exceptions.u1.at === 5, 'ngoại lệ do giáo viên xác nhận được lưu lại; bản ghi hỏng bị bỏ');
  ok(bad.policy === 'duyet' && bad.count === 24 && bad.info.minutes === 1 && typeof bad.info.title === 'string', 'giá trị lạ về mặc định hoặc bị chặn');
}

console.log('Dòng Môn theo lớp');
{
  const tx = buildDefault(), r10 = template2025(10);
  ok(subjectFor('Môn: Toán 12', r10, tx) === 'Môn: Toán 10', 'đề lớp 10 ghi Toán 10');
  ok(subjectFor('Môn: Toán nâng cao', r10, tx) === 'Môn: Toán nâng cao', 'thầy cô tự ghi thì giữ nguyên');
  ok(subjectFor('Môn: Toán 12', [...r10, ...template2025(11)], tx) === 'Môn: Toán 12' && subjectFor('Môn: Toán 12', [], tx) === 'Môn: Toán 12', 'nhiều lớp hoặc chưa có câu: không đổi');
}

console.log('Mẫu đề 2025 và câu chọn tay');
{
  const rows = template2025(12);
  const cnt = { p1: 0, p2: 0, p3: 0, p4: 0 };
  rows.forEach((r) => { cnt[r.type === 'tn' ? 'p1' : r.type === 'ds' ? 'p2' : r.type === 'tln' ? 'p3' : 'p4'] += r.count; });
  ok(cnt.p1 === 12 && cnt.p2 === 4 && cnt.p3 === 6 && totalCenti(cnt, SCORING_2025) === 1000, 'mẫu 2025 = 12 + 4 + 6 câu = 10 điểm');
  ok(new Set(rows.map((r) => r.id)).size === rows.length, 'mã dòng không trùng');
  const q = (uid: string, formId: string, level: Question['level'], type: Question['type']): Question => ({ uid, seq: 1, latex: '\\begin{ex}\nx\n\\choice{\\True 1}{2}{3}{4}\n\\end{ex}', type, level, tags: [], createdAt: 0, updatedAt: 0, grade: 12, chapterId: 'c', lessonId: 'l', formId, review: undefined });
  const qs = [q('a', 'f1', 'NB', 'tn'), q('b', 'f1', 'NB', 'tn'), q('c', 'f2', 'TH', 'tn')];
  const p = rowsFromPick(qs);
  ok(p.rows.length === 2 && p.rows[0].count === 2 && p.locked[p.rows[0].id].join() === 'a,b', 'gộp câu chọn tay theo Dạng, loại, mức độ và khóa chúng');
  const a = allocate(qs, p.rows, { policy: 'duyet', eff: () => ({ form: 'chua', level: 'chua', unclassified: false }), seed: 1, locked: p.locked });
  ok(countsOf(collect(p.rows, a.picks, new Map(qs.map((x) => [x.uid, x])))).p1 === 0 && a.lost.length === 3, 'câu chưa duyệt chọn tay mà chưa xác nhận ngoại lệ KHÔNG vào đề, và được báo là câu khóa bị loại');
  const a2 = allocate(qs, p.rows, { policy: 'duyet', eff: () => ({ form: 'chua', level: 'chua', unclassified: false }), seed: 1, locked: p.locked, exceptions: new Set(['a', 'b', 'c']) });
  const pk = collect(p.rows, a2.picks, new Map(qs.map((x) => [x.uid, x])));
  ok(countsOf(pk).p1 === 3 && a2.lost.length === 0 && Object.values(a2.deficit).every((x) => x === 0), 'sau khi giáo viên xác nhận ngoại lệ, các câu vào đề');
}

console.log('Tên phạm vi');
{
  const tax = buildDefault();
  const g = tax.grades[0], c = g.branches[0].chapters[0], l = c.lessons[0], f = l.forms[0];
  ok(scopeLabel({ kind: 'grade', id: '12' }, tax) === 'Cả lớp 12', 'cả lớp');
  ok(scopeLabel({ kind: 'chapter', id: c.id }, tax)?.includes(c.name) === true && scopeLabel({ kind: 'lesson', id: l.id }, tax)?.includes(l.name) === true, 'chương, bài');
  ok(scopeLabel({ kind: 'form', id: f.id }, tax)?.includes(f.name) === true, 'dạng');
  ok(scopeLabel({ kind: 'form', id: 'khong-co' }, tax) === null, 'mục đã xóa khỏi cây ⇒ null (giao diện báo, không sập)');
  const pf = scopeParts({ kind: 'form', id: f.id }, tax);
  ok(pf?.main === f.name && pf.path.length === 3 && pf.path[1] === c.name && pf.path[2] === l.name, 'tên hai tầng: Dạng, kèm Lớp › Chương › Bài');
  const pg = scopeParts({ kind: 'grade', id: '12' }, tax);
  ok(pg?.main === 'Cả lớp 12' && pg.path.length === 0 && pg.grade === 12, 'tên hai tầng: cả lớp');
  ok(scopeParts({ kind: 'lesson', id: 'khong-co' }, tax) === null, 'mục không còn trong cây ⇒ null');
  ok(lastGrade([{ id: 'a', scope: { kind: 'grade', id: '12' }, type: 'tn', level: 'NB', count: 1 }, { id: 'b', scope: { kind: 'form', id: 'khong-co' }, type: 'tn', level: 'NB', count: 1 }], tax, 10) === 12, 'lớp mặc định khi thêm dòng = lớp của dòng cuối còn hợp lệ');
  ok(lastGrade([], tax, 10) === 10, 'ma trận trống ⇒ lớp mặc định');
}

if (fail) process.exit(1);
{
  // nhiều đề soạn dở
  const m = new Map<string, string>(); let full = false;
  const st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error('đầy'); m.set(k, v); } };
  const mk = (title: string) => { const d = newDraft(1); d.rows = [{ id: title, scope: { kind: 'grade', id: '12' }, type: 'tn', level: 'NB', count: 3 }]; d.info.title = title; return d; };
  const cur = () => parseDraft(m.get(KEY) ?? null);
  switchDraft(mk('A'), null, st, 1);
  ok(cur().rows.length === 0 && loadShelf(st).length === 1 && loadShelf(st)[0].draft.info.title === 'A', 'đề mới: đề đang mở được cất');
  switchDraft(newDraft(2), null, st, 2);
  ok(loadShelf(st).length === 1, 'đề trống không cất');
  switchDraft(mk('B'), loadShelf(st)[0].id, st, 3);
  ok(cur().info.title === 'A' && loadShelf(st).map((x) => x.draft.info.title).join() === 'B', 'đổi qua lại: đúng một bản mỗi đề');
  full = true; const before = JSON.stringify([...m]);
  let threw = false; try { switchDraft(mk('C'), null, st, 4); } catch { threw = true; }
  ok(threw && JSON.stringify([...m]) === before, 'bộ nhớ đầy: báo lỗi, không đổi gì');
  full = false; removeParked(loadShelf(st)[0].id, st); ok(loadShelf(st).length === 0, 'xoá đề cất');
  m.set(SHELF_KEY, '{hỏng'); ok(loadShelf(st).length === 0 && m.get(SHELF_KEY + '.hong') === '{hỏng', 'danh sách hỏng: giữ bản gốc');
  const s = mk('S'); ok(isUnsaved(s) && !isUnsaved({ ...s, savedSig: draftSig(s) }) && !isUnsaved(newDraft(3)), 'chưa lưu / đã lưu / trống');
  const dflt = newDraft(4); dflt.rows = applyForm([], FORM_THPT, { kind: 'grade', id: '12' }, () => 'x').rows;
  ok(isBlank(dflt) && !isBlank({ ...dflt, rows: dflt.rows.slice(1) }) && !isBlank({ ...dflt, locked: { x: ['u'] } }) && !isBlank({ ...dflt, info: { ...dflt.info, title: 'Đề của tôi' } }), '22 ô tự điền là chưa soạn; đổi ô, khoá câu hay đổi tên là đã soạn');
  ok(!isUnsaved(parseDraft(JSON.stringify({ ...s, savedSig: draftSig(s) }))), 'dấu đã lưu còn sau khi đọc lại');
}
console.log('examdraft: đạt hết.');
