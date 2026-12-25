// Sao lưu trọn bộ ra thư mục khác (Rust: src-tauri/src/saoluu.rs): ngân hàng câu, đề, kho hình, ảnh, Đọc đề, Soạn TeX, bản nháp.
import { invoke } from './platform';
import { flushIdReview } from './idreview';
import { flushTemplates } from './examtemplates';
import { flushSave, isLastSaveOk } from './store';
import { draftSig, isBlank, KEY as DE, loadShelf, parseDraft, SHELF_KEY as KE, type Parked } from './examdraft';

export interface FullInfo { at: number; appVersion: string; cau: number; de: number; docDe: number; anh: number; khoHinh: boolean; bytes: number }
export interface FullCopy { duongDan: string; so: FullInfo }
export interface FullFill { de: number; docDe: number; anh: number; /** hình thêm vào Kho hình */ hinh: number; /** bàn nháp Soạn TeX */ banTex: number; nhap: string | null }

const DIR = 'hedu.fullbackup.dir';
export const loadFullDir = (): string => { try { return localStorage.getItem(DIR) ?? ''; } catch { return ''; } };
export const saveFullDir = (d: string): void => { try { if (d) localStorage.setItem(DIR, d); else localStorage.removeItem(DIR); } catch { /* chỉ là tiện lợi */ } };

/** Chỉ việc soạn dở của giáo viên; cài đặt riêng của máy và mọi thứ về AI không đi theo. */
const NHAP = new Set(['hedu.examdraft.v1', 'hedu.examdrafts.v1', 'hedu.slidedecks.v1', 'hedu.draft.v1', 'hedu.vehinh', 'hedu.vehinh.mau']);
export const laNhap = (k: string): boolean => NHAP.has(k) || k.startsWith('hedu.vehinh.h.');
type Nho = Pick<Storage, 'getItem' | 'setItem' | 'key' | 'length'>;

export function gomNhap(s: Nho): string {
  const o: Record<string, string> = {};
  for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && laNhap(k)) o[k] = s.getItem(k) ?? ''; }
  return JSON.stringify(Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1))));
}
/** Đề soạn dở: máy chưa soạn gì (kể cả đã mở màn Soạn đề nên có sẵn đề trắng) thì mở luôn đề của bản sao lưu; đang soạn đề khác thì xếp vào "Đề soạn dở". */
function traDe(s: Nho, o: Record<string, unknown>): number {
  const cu = { getItem: (k: string) => (typeof o[k] === 'string' ? (o[k] as string) : null), setItem() { /* chỉ đọc */ } };
  const dang = parseDraft(s.getItem(DE)), ke = loadShelf(s), at = Date.now();
  const co = new Set([dang, ...ke.map((x) => x.draft)].map(draftSig));
  const them: Parked[] = [];
  for (const x of [{ id: `sl${at.toString(36)}`, at, draft: parseDraft(cu.getItem(DE)) }, ...loadShelf(cu)]) {
    const sig = draftSig(x.draft);
    if (!isBlank(x.draft) && !co.has(sig)) { co.add(sig); them.push(x); }
  }
  const mo = isBlank(dang) ? them[0] : undefined, xep = mo ? them.slice(1) : them;
  if (xep.length) s.setItem(KE, JSON.stringify([...ke, ...xep]));
  if (mo) s.setItem(DE, JSON.stringify(mo.draft));
  return them.length;
}
/** Chỉ thêm thứ máy đang thiếu; việc đang làm trên máy giữ nguyên. Trả về số bản nháp đã thêm. */
export function traNhap(s: Nho, json: string | null): number {
  let n = 0;
  try {
    const o = JSON.parse(json ?? '{}') as Record<string, unknown>;
    n += traDe(s, o);
    for (const [k, v] of Object.entries(o)) if (k !== DE && k !== KE && laNhap(k) && typeof v === 'string' && s.getItem(k) == null) { s.setItem(k, v); n++; }
  } catch { /* bản nháp hỏng hay hết chỗ: phần đã điền vẫn dùng được */ }
  return n;
}

/** Trả về `null` khi không có gì đổi. Ghi nốt dữ liệu đang chờ trước khi chép. */
export async function fullBackup(force = false): Promise<FullCopy | null> {
  await flushSave();
  if (!isLastSaveOk() || !(await flushIdReview())) throw new Error('Chưa ghi được dữ liệu hiện tại xuống đĩa nên chưa sao lưu');
  await flushTemplates();
  return invoke<FullCopy | null>('tron_bo_tao', { path: loadFullDir(), nhap: gomNhap(localStorage), ep: force });
}
export const findFull = (path: string): Promise<FullCopy> => invoke<FullCopy>('tron_bo_tim', { path });
/** Thêm lại đề, Đọc đề, ảnh, Kho hình và bản nháp mà máy này đang thiếu; không ghi đè gì. */
export async function fillFromFull(path: string): Promise<FullFill & { banNhap: number }> {
  const r = await invoke<FullFill>('tron_bo_bu', { path });
  return { ...r, banNhap: traNhap(localStorage, r.nhap) };
}
