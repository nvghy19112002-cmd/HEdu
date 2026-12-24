import assert from 'node:assert/strict';
import { parseMatrixSpec } from './exammatrix';
import { lessonOfForm, specSheets, yccdText } from './examspec';
import { buildDefault } from './taxonomy';
import type { Question } from './types';
import { YCCD_TOAN } from './yccd-toan';

const t = (name: string, f: () => void) => { f(); console.log('  ✓ ' + name); };
const tax = buildDefault();
const text = (c: { v?: string; n?: number } | undefined) => (c?.v ?? (c?.n === undefined ? '' : String(c.n)));

// bài có yêu cầu cần đạt (Lớp 10 · Đại số · Chương 1 · Bài 1) và bài không có dữ liệu
const g10 = tax.grades.find((g) => g.code === '0')!;
const lesA = g10.branches.find((b) => b.code === 'D')!.chapters.find((c) => c.code === '1')!.lessons.find((l) => l.code === '1')!;
const chA = g10.branches.find((b) => b.code === 'D')!.chapters.find((c) => c.code === '1')!;
const fA = lesA.forms[0];
const noY = tax.grades.flatMap((g) => g.branches.flatMap((b) => b.chapters.flatMap((c) => c.lessons.map((l) => ({ g, b, c, l }))))).find((x) => !YCCD_TOAN[`${x.g.code}/${x.b.code}/${x.c.code}/${x.l.code}`])!;

const Q = (uid: string, type: Question['type'], level: Question['level'], formId: string): Question => ({ uid, seq: 1, type, level, formId, chapterId: '', lessonId: '', grade: 10, latex: '', tags: [], createdAt: 0, updatedAt: 0 });
const bank: Record<string, Question> = {
  a1: Q('a1', 'tn', 'NB', fA.id), a2: Q('a2', 'tn', 'TH', fA.id), a3: Q('a3', 'tn', 'NB', fA.id),
  b1: Q('b1', 'ds', 'VD', noY.l.forms[0].id), x1: Q('x1', 'tln', 'VDC', 'khong-co'),
};
const spec = parseMatrixSpec(JSON.stringify({
  v: 1, thongTin: { title: 'Đề thử', subject: 'Môn: Toán 10', minutes: 45 }, diemToiDaMoiCau: { p1: 25, p2: 100, p3: 50, p4: 100 }, matran: [],
  maDe: [{ ma: '101', phan: { p1: [{ uid: 'a1', dapAn: 'A' }, { uid: 'a2', dapAn: 'B' }, { uid: 'a3', dapAn: 'C' }], p2: [{ uid: 'b1', dapAn: 'ĐSĐS' }], p3: [{ uid: 'x1', dapAn: '3' }], p4: [] } }],
}))!;

console.log('Bản đặc tả kĩ thuật');
t('dữ liệu yêu cầu cần đạt khớp tên bài trong khung', () => {
  assert.equal(Object.keys(YCCD_TOAN).length, 97);
  assert.equal(lessonOfForm(tax, fA.id)!.yccd?.ten, lesA.name);
  assert.equal(lessonOfForm(tax, noY.l.forms[0].id)!.yccd, null);
  assert.equal(lessonOfForm(tax, 'khong-co'), null);
});
t('yêu cầu cần đạt chỉ ghi mức độ có câu', () => {
  const y = YCCD_TOAN['0/D/1/1'];
  const s = yccdText(y, ['N']);
  assert.ok(s.startsWith('Biết:\n- ') && !s.includes('Hiểu:'));
  assert.ok(yccdText(y, ['V']).startsWith('Vận dụng:'));
  assert.equal(yccdText(null, ['N']), '');
});
const NUM = (c: { n?: number } | undefined) => c?.n ?? 0;
t('ma trận và đặc tả theo CV 7991: câu vào đúng ô, tổng khớp nhau', () => {
  const [mt, dt] = specSheets(spec, { name: 'Đề thử', grade: 10 }, tax, (u) => bank[u]);
  assert.deepEqual([mt.name, dt.name], ['Ma trận 7991', 'Bản đặc tả 7991']);
  const body = (sh: typeof mt) => { const h = sh.rows.findIndex((r) => text(r[0]) === 'TT'); return sh.rows.slice(h + 4, sh.rows.findIndex((r) => text(r[0]) === 'Tổng số câu')); };
  const m = body(mt), d = body(dt);
  assert.equal(m.length, 3, 'bài A, bài không dữ liệu, chưa phân loại');
  // ma trận: 3 cột đầu, rồi 12 cột mức độ (nlc, đs, tln, tl), 3 cột tổng, tỉ lệ
  assert.deepEqual(m[0].slice(3, 6).map(NUM), [2, 1, 0]);
  assert.equal(NUM(m[1][3 + 3 + 2]), 1, 'đúng/sai vận dụng');
  assert.equal(NUM(m[2][3 + 6 + 2]), 1, 'vận dụng cao gộp vào vận dụng');
  // đặc tả: thêm cột Yêu cầu cần đạt
  assert.ok(text(d[0][3]).includes('Biết:') && text(d[0][3]).includes('Hiểu:'));
  assert.equal(text(d[0][4]), 'C1, C3');
  assert.equal(text(d[1][3]), '', 'bài không có dữ liệu: để trống');
  assert.equal(text(d[2][2]), '(chưa phân loại)');
  assert.equal(text(mt.rows[2][0]), 'Môn: Toán 10 · Thời gian: 45 phút');
  assert.deepEqual(dt.titleRows, [4, 7], 'in sang trang sau vẫn có đầu bảng');
  const row = (sh: typeof mt, k: string) => sh.rows.find((r) => text(r[0]) === k)!;
  const cm = row(mt, 'Tổng số câu'), cd = row(dt, 'Tổng số câu');
  assert.deepEqual(cm.slice(3, 15).map(NUM), cd.slice(4, 16).map(NUM), 'hai trang cùng số câu');
  assert.deepEqual(cm.slice(15).map(NUM), [2, 1, 2, 5]);
  const pm = row(mt, 'Tổng số điểm');
  assert.deepEqual([3, 6, 9, 12, 15, 16, 17, 18].map((c) => NUM(pm[c])), [0.75, 1, 0.5, 0, 0.5, 0.25, 1.5, 2.25]);
  assert.equal(NUM(row(mt, 'Tỉ lệ %')[18]), 100);
  assert.ok(dt.rows.some((r) => text(r[0]).includes('Chưa có yêu cầu cần đạt cho 1 bài')));
  assert.ok(mt.rows.some((r) => text(r[0]).includes('cả 1 câu Vận dụng cao')));
  for (const sh of [mt, dt]) { // mọi hàng của bảng đủ cột, ô gộp không chồng nhau
    const h = sh.rows.findIndex((r) => text(r[0]) === 'TT'), e = sh.rows.findIndex((r) => text(r[0]) === 'Tỉ lệ %');
    for (let i = h; i <= e; i++) assert.equal(sh.rows[i].length, sh.widths!.length, sh.name + ' hàng ' + i);
    const seen = new Set<string>();
    for (const [r0, c0, r1, c1] of sh.merges!) for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { assert.ok(!seen.has(r + ',' + c)); seen.add(r + ',' + c); }
  }
});
t('câu không còn trong ngân hàng: không đoán mức độ, vẫn tính điểm và ghi chú', () => {
  const [mt] = specSheets(spec, { name: 'x' }, tax, (u) => (u === 'a1' ? undefined : bank[u]));
  assert.ok(mt.rows.some((r) => text(r[0]).startsWith('1 câu chưa có mức độ')));
  assert.equal(NUM(mt.rows.find((r) => text(r[0]) === 'Tổng số điểm')![18]), 2.25);
});
t('đề chưa có mã đề: không có hai trang này', () => {
  const s0 = parseMatrixSpec(JSON.stringify({ v: 1, matran: [], maDe: [] }))!;
  assert.deepEqual(specSheets(s0, { name: 'x' }, tax, () => undefined), []);
});
