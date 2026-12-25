import assert from 'node:assert/strict';
import { buildPack, choiceOf, counts, locate, markOf, merge, nextBase, parsePack, plan, type Choice, type SharePack } from './bankshare';
import { _resetReview, commitRecs, effectiveOf, getRec, loadIdReview, makeRec } from './idreview';
import { loadQHistory, versionsOf } from './qhistory';
import { parseBase } from './sharebase';
import { receivePack } from './sharerun';
import { getState, initStore, type Persistence } from './store';
import { indexOf } from './taxonomy';
import { taxRevision } from './taxpath';
import type { Question, Taxonomy } from './types';

const t = async (name: string, f: () => void | Promise<void>) => { await f(); console.log('  ✓ ' + name); };
const tax: Taxonomy = { name: 'x', grades: [{ id: 'g12', code: '2', name: 'Lớp 12', grade: 12, branches: [{ id: 'b', code: 'D', name: 'Đại số', chapters: [{ id: 'c1', code: '1', name: 'Hàm số', lessons: [{ id: 'l1', code: '1', name: 'Đơn điệu', forms: [{ id: 'f1', code: '1', name: 'Tìm khoảng' }] }] }] }] }] };
const ex = (s: string, id = '2D1N1-1') => `\\begin{ex}%[${id}]\n${s}\n\\loigiai{x}\n\\end{ex}`;
const q = (uid: string, s: string, o: Partial<Question> = {}): Question => ({ uid, seq: 1, latex: ex(s), type: 'tl', level: 'NB', tags: [], createdAt: 1, updatedAt: 2, grade: 12, chapterId: 'c1', lessonId: 'l1', formId: 'f1', ...o });
const opt = { nextSeq: 50, now: 999, newUid: () => 'moi' };
const none = new Map<string, Choice>();
const read = (p: unknown): SharePack => { const r = parsePack(typeof p === 'string' ? p : JSON.stringify(p)); if ('error' in r) throw new Error(r.error); return r.pack; };
const reject = (p: unknown, why: RegExp) => { const r = parsePack(typeof p === 'string' ? p : JSON.stringify(p)); assert.ok('error' in r, 'phải từ chối'); assert.match(r.error, why); };
const IMG = 'a'.repeat(32) + '.png';

console.log('Chia sẻ ngân hàng');

await t('gói xuất ra đọc lại được, giữ ảnh, định nghĩa riêng, đường dẫn tên; không kèm trạng thái duyệt', () => {
  const src = q('a', 'A', { review: 'approved', preamble: '\\def\\x{1}', images: [{ name: 'h/1.png', file: IMG }, { name: 'mat.png', file: 'b'.repeat(32) + '.png' }] });
  const p = read(buildPack([src], tax, 'Cô Lan', { images: { [IMG]: 'iVBO' } }));
  assert.equal(p.from, 'Cô Lan'); assert.equal(p.questions[0].path[1], 'Hàm số'); assert.equal(p.questions[0].preamble, '\\def\\x{1}');
  assert.deepEqual(p.questions[0].images, [{ name: 'h/1.png', file: IMG }], 'ảnh không đọc được thì không nhắc tới');
  assert.ok(!('review' in p.questions[0]));
});

await t('gói hỏng hoặc sai bị từ chối cả gói, có lời dễ hiểu', () => {
  const good = () => buildPack([q('a', 'A'), q('b', 'B', { images: [{ name: '1.png', file: IMG }] })], tax, 'x', { images: { [IMG]: 'iVBO' } }) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
  const bad = (why: RegExp, f: (p: any) => void) => { const p = JSON.parse(JSON.stringify(good())); f(p); reject(p, why); }; // eslint-disable-line @typescript-eslint/no-explicit-any
  read(good());
  reject(JSON.stringify(good()).slice(0, -40), /hỏng hoặc tải chưa hết/);
  for (const x of ['null', '[]', '"a"', '{"app":"HEdu","questions":[]}']) reject(x, /không phải gói chia sẻ/);
  bad(/cập nhật HEdu/, (p) => { p.v = 2; });
  bad(/không có câu nào/, (p) => { p.questions = []; });
  bad(/Câu thứ 2 .*mã nhận diện/, (p) => { p.questions[1].uid = '../x'; });
  bad(/mã nhận diện/, (p) => { p.questions[0].uid = 5; });
  bad(/lặp mã/, (p) => { p.questions[1].uid = 'a'; });
  bad(/nội dung trống/, (p) => { p.questions[0].latex = ' '; });
  bad(/quá dài/, (p) => { p.questions[0].latex = 'x'.repeat(200_001); });
  bad(/loại câu/, (p) => { p.questions[0].level = 'constructor'; });
  bad(/vị trí/, (p) => { p.questions[0].loc = { grade: '12' }; });
  bad(/không phải một câu/, (p) => { p.questions[0] = null; });
  for (const n of ['../a.png', '/a.png', 'C:\\a.png', 'a/../../b.png', '..\\a.png', 'a//b.png', '', 3]) bad(/đường dẫn ảnh/, (p) => { p.questions[1].images[0].name = n; });
  bad(/tên ảnh/, (p) => { p.questions[1].images[0].file = '../hedu.db'; });
  bad(/thiếu ảnh/, (p) => { p.images = {}; });
  bad(/ảnh hỏng/, (p) => { p.images[IMG] = '<svg>'; });
  bad(/ảnh hỏng/, (p) => { p.images['../a.png'] = 'iVBO'; });
});

await t('định vị: theo mã, rồi theo tên khi mã khác; không có thì null', () => {
  const s = buildPack([q('a', 'A')], tax, 'x').questions[0];
  assert.deepEqual(locate(tax, s), { grade: 12, chapterId: 'c1', lessonId: 'l1', formId: 'f1' });
  const tax2: Taxonomy = JSON.parse(JSON.stringify(tax).replace(/"c1"/g, '"cX"').replace(/"l1"/g, '"lX"').replace(/"f1"/g, '"fX"').replace('"code":"D"', '"code":"G"'));
  assert.deepEqual(locate(tax2, s), { grade: 12, chapterId: 'cX', lessonId: 'lX', formId: 'fX' });
  const p2 = buildPack([q('a', 'A')], tax, 'x');
  assert.ok(merge(plan(p2, [], tax2, new Map()), none, tax2, opt).adds[0].latex.includes('%[2G1N1-1]'), 'mã ID viết lại theo cây của người nhận');
  assert.equal(locate(tax, { ...s, loc: { ...s.loc, grade: 10 } }), null);
  assert.equal(locate(tax, { ...s, path: [], loc: { ...s.loc, formId: 'khac' } }), null);
});

const base = new Map([['upd', markOf(q('', 'U0'))], ['kept', markOf(q('', 'K0'))], ['conf', markOf(q('', 'C0'))]]);
const mine = [q('same', 'S'), q('upd', 'U0', { seq: 7, review: 'approved' }), q('kept', 'K1'), q('conf', 'C1'), q('own', 'trung noi dung')];
const theirs = buildPack([q('same', 'S', { latex: ex('S', '2D1V1-1') }), q('upd', 'U1'), q('kept', 'K0'), q('conf', 'C2'), q('new1', 'N'), q('new2', 'N'), q('dupx', 'trung   noi dung'), q('far', 'F', { grade: 10 }), q('bin', 'B')], tax, 'x');

await t('kế hoạch ghép đủ các trường hợp', () => {
  const rows = plan(theirs, mine, tax, base, new Set(['bin']));
  assert.deepEqual(rows.map((r) => r.verdict), ['same', 'update', 'keep-mine', 'conflict', 'new', 'dup', 'dup', 'no-place', 'trashed']);
  assert.equal(counts(rows).dup, 2);
  const m = merge(rows, none, tax, opt);
  assert.deepEqual(m.adds.map((x) => [x.uid, x.seq]), [['new1', 50]]);
  assert.deepEqual(m.updates.map((u) => [u.now.uid, u.now.seq, u.now.review, u.now.latex]), [['upd', 7, undefined, ex('U1')]]);
  const pick = new Map<string, Choice>([['conf', 'both'], ['kept', 'theirs'], ['upd', 'mine']]);
  const m2 = merge(rows, pick, tax, opt);
  assert.deepEqual(m2.adds.map((x) => x.uid), ['moi', 'new1']); assert.deepEqual(m2.updates.map((u) => u.now.uid), ['kept']);
});

await t('lần đầu mà khác nhau ⇒ xung đột, chưa chọn thì giữ của bạn và lần sau hỏi lại', () => {
  const p = buildPack([q('a', 'X2')], tax, 'x'), me = [q('a', 'X1')];
  const rows = plan(p, me, tax, new Map());
  assert.equal(rows[0].verdict, 'conflict'); assert.equal(choiceOf(rows[0], none), 'mine');
  assert.equal(plan(p, me, tax, nextBase(new Map(), rows, none))[0].verdict, 'conflict');
  assert.equal(plan(p, me, tax, nextBase(new Map(), rows, new Map([['a', 'mine']])))[0].verdict, 'keep-mine');
});

await t('gửi đi, đồng nghiệp sửa, gửi lại: người gửi đầu thấy "có cập nhật", không phải xung đột', () => {
  const a = [q('a', 'v1')];
  const rowsB = plan(buildPack(a, tax, 'A'), [], tax, new Map());
  const baseB = nextBase(new Map(), rowsB, none);
  const back = read(buildPack([q('a', 'v2')], tax, 'B', { base: baseB }));
  assert.equal(plan(back, a, tax, new Map())[0].verdict, 'update');
  assert.equal(plan(back, [q('a', 'v1 sửa')], tax, new Map())[0].verdict, 'conflict');
});

await t('uid trùng tên thuộc tính của đối tượng không gây nhầm', () => {
  const p = read(JSON.stringify(buildPack([q('constructor', 'A'), q('__proto__', 'B')], tax, 'x')));
  const rows = plan(p, [], tax, parseBase(null));
  assert.deepEqual(rows.map((r) => r.verdict), ['new', 'new']);
  const b = nextBase(new Map(), rows, none);
  assert.deepEqual([...parseBase(JSON.stringify({ v: 1, b: Object.fromEntries(b) })).keys()], ['constructor', '__proto__']);
});

// ---- chạy trọn luồng nhận trên kho giả
Object.assign(globalThis, { window: globalThis, dispatchEvent: () => true });
const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } }; // eslint-disable-line @typescript-eslint/no-explicit-any
let failSave = false;
let disk = '';
const open = async (qs: Question[]) => {
  failSave = false; disk = JSON.stringify({ schema: 3, questions: qs, nextSeq: 50, taxonomy: null });
  const p: Persistence = { load: async () => ({ json: disk }), save: async (j) => { if (failSave) throw new Error('đầy đĩa'); disk = j; } };
  assert.ok((await initStore(p)).ok);
};
_resetReview(null);
await loadQHistory('web');

await t('nhận gói: ghi đủ, bản cũ vào Lịch sử, nhận lại lần hai không còn gì mới', async () => {
  await open(mine);
  mem.set('hedu.sharebase.v1', JSON.stringify({ v: 1, b: Object.fromEntries(base) }));
  const pack = read(theirs);
  pack.questions.push({ ...pack.questions[4], uid: 'chuaid', latex: '\\begin{ex}\nChưa ID\n\\end{ex}', noId: true, lop: 11 });
  const rows = plan(pack, getState().questions, tax, base);
  let points = 0;
  const r = await receivePack(pack, rows, none, tax, async () => { points++; return { ok: true, taken: true }; });
  assert.deepEqual(r, { ok: true, added: 3, updated: 1, warn: '' }); assert.equal(points, 1);
  assert.equal(versionsOf('upd')[0].latex, ex('U0'));
  assert.equal(JSON.parse(disk).questions.length, mine.length + 3);
  assert.ok(getRec('chuaid')?.unclassified && getRec('chuaid')?.lop === 11, 'câu chưa có ID vẫn là chưa có ID');
  const again = counts(plan(pack, getState().questions, tax, parseBase(mem.get('hedu.sharebase.v1')!)));
  assert.deepEqual([again.new, again.update], [0, 0]);
});

await t('câu đang ở mục "Chưa có ID" được cập nhật thì vẫn ở mục đó, giữ lớp đã chọn; nội dung mới coi như chưa xác minh', async () => {
  await loadIdReview();
  const old = q('cho', 'C0', { latex: '\\begin{ex}\nC0\n\\end{ex}' }), taxRev = taxRevision(tax), eff = (uid: string) => effectiveOf(getState().questions.find((x) => x.uid === uid)!, getRec(uid), { ix: indexOf(tax), taxRev });
  await open([old, q('co', 'D0')]);
  assert.ok(await commitRecs([
    ['cho', makeRec(old, { form: 'xem-lai', level: 'gv', src: 'tep', taxRev, unclassified: true, lop: 11, orig: '1D1N1-1' })],
    ['co', makeRec(q('co', 'D0'), { form: 'gv', level: 'gv', src: 'tay', taxRev })],
  ]));
  const pack = read(buildPack([{ ...old, latex: '\\begin{ex}\nC1\n\\end{ex}' }, q('co', 'D1')], tax, 'x'));
  const rows = plan(pack, getState().questions, tax, new Map([['cho', markOf(old)], ['co', markOf(q('', 'D0'))]]));
  assert.deepEqual(await receivePack(pack, rows, none, tax, async () => ({ ok: true, taken: true })), { ok: true, added: 0, updated: 2, warn: '' });
  const e = eff('cho');
  assert.match(getState().questions[0].latex, /C1/);
  assert.deepEqual([e.unclassified, e.rec?.lop, e.rec?.orig, e.form, e.level], [true, 11, '1D1N1-1', 'xem-lai', 'chua']);
  assert.deepEqual([eff('co').unclassified, eff('co').form], [false, 'chua'], 'câu đã có ID không bị đẩy vào mục Chưa có ID');
});

await t('không tạo được điểm khôi phục, ghi lỗi, hoặc kho vừa đổi ⇒ kho không đổi', async () => {
  await open(mine);
  const pack = read(theirs), rows = plan(pack, getState().questions, tax, base);
  const ok = async () => ({ ok: true as const, taken: true });
  const before = getState().questions, was = disk, b0 = mem.get('hedu.sharebase.v1');
  assert.deepEqual(await receivePack(pack, rows, none, tax, async () => ({ ok: false, message: 'hết chỗ' })), { ok: false, message: 'hết chỗ' });
  assert.equal(getState().questions, before);
  failSave = true;
  const e = console.error; console.error = () => undefined;
  const r = await receivePack(pack, rows, none, tax, ok);
  console.error = e; failSave = false;
  assert.ok(!r.ok); assert.deepEqual(getState().questions, before); assert.equal(disk, was);
  await open(mine.map((x) => ({ ...x })));
  assert.match(((await receivePack(pack, rows, none, tax, ok)) as { message: string }).message, /vừa thay đổi/);
  assert.equal(mem.get('hedu.sharebase.v1'), b0, 'bản gốc cũng không đổi');
});
