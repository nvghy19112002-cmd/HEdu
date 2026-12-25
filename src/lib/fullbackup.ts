// Sao lưu trọn bộ ra thư mục khác (Rust: src-tauri/src/saoluu.rs): ngân hàng câu, đề, kho hình, ảnh, Đọc đề, Soạn TeX, bản nháp.
import { invoke } from './platform';
import { flushIdReview } from './idreview';
import { flushTemplates } from './examtemplates';
import { flushSave, isLastSaveOk } from './store';

export interface FullInfo { at: number; appVersion: string; cau: number; de: number; docDe: number; anh: number; khoHinh: boolean; bytes: number }
export interface FullCopy { duongDan: string; so: FullInfo }
export interface FullFill { de: number; docDe: number; anh: number; khoHinh: boolean; nhap: string | null }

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
/** Chỉ điền ô đang trống; ô có sẵn trên máy giữ nguyên. Trả về số ô đã điền. */
export function traNhap(s: Nho, json: string | null): number {
  let n = 0;
  try {
    for (const [k, v] of Object.entries(JSON.parse(json ?? '{}') as Record<string, unknown>)) if (laNhap(k) && typeof v === 'string' && s.getItem(k) == null) { s.setItem(k, v); n++; }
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
