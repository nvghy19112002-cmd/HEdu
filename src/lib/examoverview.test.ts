import assert from 'node:assert/strict';
import { parseMatrixSpec } from './exammatrix';
import { hasFigure, overviewFromSpec, overviewFromTex } from './examoverview';
import { buildDefault } from './taxonomy';
import type { Question } from './types';

const t = (name: string, f: () => void) => { f(); console.log('  ✓ ' + name); };
const tax = buildDefault();
const g = tax.grades.find((x) => x.grade === 12)!, b = g.branches[0], c = b.chapters[0], l = c.lessons[0], f = l.forms[0];
const q = (uid: string, level: Question['level'], latex: string, type: Question['type'] = 'tn'): Question => ({ uid, seq: 1, latex, type, level, tags: [], createdAt: 0, updatedAt: 0, grade: 12, chapterId: c.id, lessonId: l.id, formId: f.id });
const SOL = String.raw`\begin{ex}Câu\choice{\True 1}{2}{3}{4}\loigiai{Vì vậy \begin{tikzpicture}\end{tikzpicture}}\end{ex}`;
const FIG = String.raw`\begin{ex}Câu\begin{tikzpicture}\end{tikzpicture}\end{ex}`;
const spec = parseMatrixSpec(JSON.stringify({ v: 1, diemToiDaMoiCau: { p1: 25, p2: 100, p3: 50, p4: 100 },
  matran: [{ scope: { kind: 'form', id: f.id }, type: 'tn', level: 'any', count: 2 }, { scope: { kind: 'lesson', id: l.id }, type: 'ds', level: 'VD', count: 1 }],
  maDe: [{ ma: '101', phan: { p1: [{ uid: 'a', dapAn: 'A' }, { uid: 'b', dapAn: 'B' }], p2: [{ uid: 'c', dapAn: 'ĐĐSS' }] } }, { ma: '102', phan: {} }] }))!;
const bank = new Map([q('a', 'NB', SOL), q('b', 'TH', FIG), q('c', 'VD', SOL, 'ds')].map((x) => [x.uid, x]));

console.log('Thống kê đề');
t('đủ câu trong ngân hàng: đếm theo câu thật, hình chỉ tính trong phần đề', () => {
  const o = overviewFromSpec(spec, tax, (u) => bank.get(u));
  assert.deepEqual([o.source, o.n, o.codes, o.points, o.lost], ['de', 3, 2, 1.5, 0]);
  assert.deepEqual(o.levels, { NB: 1, TH: 1, VD: 1, VDC: 0, any: 0 });
  assert.equal(o.cells.length, o.n);
  assert.equal(o.cells.filter((c) => c.type === 'ds').length, o.types.ds);
  assert.deepEqual([o.withFigure, o.withSolution, o.types.ds], [1, 2, 1]);
  assert.equal(o.places.length, 1); assert.equal(o.places[0].lesson, l.name);
});
t('thiếu câu: quay về ma trận, không đoán số hình và lời giải', () => {
  const o = overviewFromSpec(spec, tax, (u) => (u === 'a' ? undefined : bank.get(u)));
  assert.deepEqual([o.source, o.n, o.lost, o.withFigure, o.withSolution, o.levels.any], ['ma-tran', 3, 1, null, null, 2]);
  assert.equal(o.places.length, 1, 'gom Dạng về Bài');
});
t('câu chưa có ID không bị tính vào bài giữ chỗ', () => {
  assert.equal(overviewFromSpec(spec, tax, (u) => bank.get(u), (x) => x.uid === 'a').places.find((p) => p.lesson === 'Chưa có ID')?.n, 1);
});
t('đề .tex ngoài: có ID thì ra mức và bài, thiếu ID thì để chung', () => {
  const code = `${g.code}${b.code}${c.code}N${l.code}-${f.code}`;
  const o = overviewFromTex([`\\begin{ex}%[${code}]\nA\\choice{\\True 1}{2}{3}{4}\\end{ex}`, SOL], tax);
  assert.deepEqual([o.source, o.n, o.levels.NB, o.levels.any, o.points], ['tex', 2, 1, 1, null]);
  assert.equal(overviewFromTex([], tax).n, 0);
});
t('bài xếp theo thứ tự chương trình, câu chưa có ID đứng cuối', () => {
  const l2 = c.lessons[1]; const two = new Map([...bank, ['a', { ...bank.get('a')!, lessonId: l2.id }]]);
  assert.deepEqual(overviewFromSpec(spec, tax, (u) => two.get(u), (x) => x.uid === 'c').places.map((p) => p.lesson), [l.name, l2.name, 'Chưa có ID']);
});
t('hình trong chú thích không tính', () => assert.equal(hasFigure('Câu 50\\% %\\includegraphics{a}\n x'), false));
