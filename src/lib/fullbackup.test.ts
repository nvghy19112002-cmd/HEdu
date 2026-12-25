import assert from 'node:assert/strict';
import { gomNhap, laNhap, traNhap } from './fullbackup';
import { loadShelf, newDraft, parseDraft, switchDraft, type Draft } from './examdraft';
const kho = (o: Record<string, string>) => { const m = new Map(Object.entries(o)); return { m, get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
console.log('Sao lưu trọn bộ: bản nháp');
const a = kho({ 'hedu.vehinh.h.x1': 'hình', 'hedu.examdraft.v1': 'đề dở', 'hedu.ai.consent': 'yes', 'hedu.claudeid.dir': 'D:\\', khac: '1' });
assert.deepEqual(JSON.parse(gomNhap(a)), { 'hedu.examdraft.v1': 'đề dở', 'hedu.vehinh.h.x1': 'hình' }, 'chỉ gom bản nháp, không gom cài đặt AI hay đường dẫn máy');
assert.equal(gomNhap(a), gomNhap(kho({ 'hedu.examdraft.v1': 'đề dở', 'hedu.vehinh.h.x1': 'hình' })), 'thứ tự ô không làm đổi kết quả');
const b = kho({ 'hedu.draft.v1': 'đang soạn' });
assert.equal(traNhap(b, JSON.stringify({ 'hedu.draft.v1': 'cũ', 'hedu.vehinh.h.x1': 'hình', 'hedu.ai.consent': 'yes', 'hedu.vehinh.h.x2': 5 })), 1);
assert.deepEqual([...b.m], [['hedu.draft.v1', 'đang soạn'], ['hedu.vehinh.h.x1', 'hình']], 'không ghi đè, không nhận ô lạ');
// đề soạn dở
const de = (title: string): Draft => ({ ...newDraft(1), rows: [{ id: 'r1', scope: { kind: 'grade', id: '12' }, type: 'tn', level: 'NB', count: 3 }], info: { ...newDraft().info, title } });
const saoLuu = JSON.stringify({ 'hedu.examdraft.v1': JSON.stringify(de('A')), 'hedu.examdrafts.v1': JSON.stringify([{ id: 'k1', at: 5, draft: de('B') }]) });
const mo = (s: ReturnType<typeof kho>) => parseDraft(s.getItem('hedu.examdraft.v1')).info.title, ke = (s: ReturnType<typeof kho>) => loadShelf(s).map((x) => x.draft.info.title);
for (const [ten, dau] of [['máy trống', {}], ['đã mở Soạn đề nhưng chưa soạn gì', { 'hedu.examdraft.v1': JSON.stringify(newDraft()), 'hedu.examdrafts.v1': '[]' }]] as [string, Record<string, string>][]) {
  const m = kho(dau);
  assert.equal(traNhap(m, saoLuu), 2, ten); assert.equal(mo(m), 'A', ten); assert.deepEqual(ke(m), ['B'], ten);
  assert.equal(traNhap(m, saoLuu), 0, `${ten}: lấy lại lần hai không nhân đôi`);
}
const ban = kho({ 'hedu.examdraft.v1': JSON.stringify(de('Mới')), 'hedu.examdrafts.v1': JSON.stringify([{ id: 'k9', at: 9, draft: de('Kệ mới') }]) });
assert.equal(traNhap(ban, saoLuu), 2); assert.equal(mo(ban), 'Mới', 'đề đang soạn trên máy vẫn mở'); assert.deepEqual(ke(ban), ['Kệ mới', 'A', 'B'], 'đề của bản sao lưu nằm ở Đề soạn dở');
const idA = loadShelf(ban).find((x) => x.draft.info.title === 'A')!.id; switchDraft(parseDraft(ban.getItem('hedu.examdraft.v1')), idA, ban); assert.equal(mo(ban), 'A', 'mở lại được đề vừa lấy về');
assert.equal(traNhap(b, 'hỏng'), 0); assert.equal(traNhap(b, null), 0);
assert.ok(!laNhap('hedu.vehinh.phim'));
console.log('  ✓ gom, trả, không ghi đè');
