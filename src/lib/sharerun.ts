// Phần chạy thật của Chia sẻ ngân hàng: xuất gói (kèm ảnh) và nhận gói theo đúng thứ tự an toàn. Luật ghép nằm ở bankshare.ts.
import { buildPack, MAX_PACK_BYTES, merge, nextBase, type Choices, type PlanRow, type SharePack } from './bankshare';
import { ensureRestorePoint, isSqlite } from './dbbackup';
import { commitRecs, effectiveOf, getRec, idReviewLoaded, keepNoId, loadIdReview, makeRec, type ReviewRec } from './idreview';
import { invoke, isDesktop } from './platform';
import { flushQHistory, recordVersion } from './qhistory';
import { loadShareBase, saveShareBase } from './sharebase';
import { applyMerge, getState } from './store';
import { indexOf } from './taxonomy';
import { taxRevision } from './taxpath';
import type { Question, Taxonomy } from './types';

/** Kiểu lưu JSON cũ không có điểm khôi phục lẫn chỗ nhớ bản gốc ⇒ không dùng chia sẻ. */
export const shareReady = (): boolean => !isDesktop() || isSqlite();
const noIdOf = (uid: string) => { const r = getRec(uid); return r?.unclassified ? { ...(r.lop != null ? { lop: r.lop } : {}) } : null; };
/** Khối của câu; câu chưa có ID thì theo lớp thầy/cô đã chọn khi nhập (null = chưa rõ). */
export const shareGrade = (q: Question): number | null => { const n = noIdOf(q.uid); return n ? n.lop ?? null : q.grade; };

export async function exportPack(qs: readonly Question[], tax: Taxonomy, from: string): Promise<{ text: string; missing: number }> {
  if (!idReviewLoaded()) await loadIdReview();
  const files = [...new Set(qs.flatMap((q) => (q.images ?? []).map((i) => i.file)))];
  const images: Record<string, string> = {};
  let size = 0;
  if (isDesktop()) for (const f of files) {
    const b = await invoke<string | null>('qimg_read', { file: f });
    if (b) { images[f] = b; size += b.length; }
    if (size > MAX_PACK_BYTES) break;
  }
  const text = JSON.stringify(buildPack(qs, tax, from, { images, base: await loadShareBase(), noId: noIdOf }));
  if (new Blob([text]).size > MAX_PACK_BYTES) throw new Error('Gói quá lớn (trên 200 MB). Hãy chọn từng khối để chia nhỏ.');
  return { text, missing: files.length - Object.keys(images).length };
}

export type ReceiveResult = { ok: true; added: number; updated: number; warn: string } | { ok: false; message: string };

/** Nhận gói: điểm khôi phục → ảnh → ghi câu (một lần, trọn gói) → Lịch sử, bản gốc. Lỗi ở ba bước đầu ⇒ câu hỏi trong kho không đổi. */
export async function receivePack(pack: SharePack, rows: readonly PlanRow[], chosen: Choices, tax: Taxonomy, point: typeof ensureRestorePoint = ensureRestorePoint): Promise<ReceiveResult> {
  if (!shareReady()) return { ok: false, message: 'Kho đang dùng cách lưu cũ, không tạo được điểm khôi phục nên chưa nhận.' };
  const base = await loadShareBase();
  if (!idReviewLoaded()) await loadIdReview();
  const rp = await point('nhap-hang-loat');
  if (!rp.ok) return { ok: false, message: rp.message };
  const m = merge(rows, chosen, tax, { nextSeq: getState().nextSeq, now: Date.now(), newUid: () => crypto.randomUUID(), noId: (u) => !!noIdOf(u) });
  const need = new Set([...m.adds, ...m.updates.map((u) => u.now)].flatMap((q) => (q.images ?? []).map((i) => i.file)));
  for (const f of need) {
    try { await invoke<void>('qimg_put', { file: f, b64: pack.images[f] }); } catch (e) { return { ok: false, message: `Chưa nhận câu nào vì không lưu được ảnh trong gói: ${e instanceof Error ? e.message : String(e)}` }; }
  }
  const w = await applyMerge(m.adds, m.updates);
  if (w === 'changed') return { ok: false, message: 'Chưa nhận câu nào vì kho vừa thay đổi trong lúc xem gói. Hãy chọn lại gói.' };
  if (w === 'failed') return { ok: false, message: 'Chưa nhận câu nào vì không ghi được xuống đĩa. Hãy kiểm tra ổ đĩa rồi thử lại.' };
  const warn: string[] = [];
  for (const u of m.updates) recordVersion(u.old.uid, u.old.latex);
  if (m.updates.length && !(await flushQHistory())) warn.push('chưa ghi được bản cũ vào Lịch sử (vẫn còn trong điểm khôi phục)');
  const rev = taxRevision(tax), no = new Map(m.noId.map((n) => [n.uid, n]));
  const recs: (readonly [string, ReviewRec])[] = m.adds.flatMap((q) => { const n = no.get(q.uid); return n ? [[q.uid, makeRec(q, { form: 'chua', src: 'tep', taxRev: rev, unclassified: true, ...(n.lop != null ? { lop: n.lop } : {}) })] as const] : []; });
  // Câu cập nhật đang ở mục "Chưa có ID": dấu cũ gắn với nội dung cũ, không ghi lại thì câu bị hiểu là đã nằm đúng Dạng ở vị trí giữ chỗ (như Sửa câu trong QuestionEditor)
  const ctx = { ix: indexOf(tax), taxRev: rev };
  for (const { old, now } of m.updates) {
    const r = getRec(old.uid), e = effectiveOf(old, r, ctx);
    if (r && e.unclassified) recs.push([now.uid, makeRec(now, { form: e.form, src: r.src, taxRev: rev, ...keepNoId(e), ...(r.why ? { why: r.why } : {}), ...(r.orig ? { orig: r.orig } : {}), ...(r.prop ? { prop: r.prop } : {}) })]);
  }
  if (recs.length && !(await commitRecs(recs))) warn.push(`chưa đánh dấu được ${recs.length} câu chưa có ID`);
  try { await saveShareBase(nextBase(base, rows, chosen)); } catch { warn.push('chưa nhớ được bản gốc nên lần sau có thể bị hỏi lại'); }
  return { ok: true, added: m.adds.length, updated: m.updates.length, warn: warn.join('; ') };
}
