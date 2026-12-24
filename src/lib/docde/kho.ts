// Dự án Đọc đề đang mở. Để ngoài màn hình: sang màn khác khi AI đang chạy thì kết quả vẫn vào đúng dự án, quay lại thấy ngay.
import { useSyncExternalStore } from 'react';
import { invoke } from '../platform';
import type { Project } from './project';

export interface Chay { id: string; text: string; dung: boolean }
interface Kho { p: Project | null; chay: Chay | null; loiLuu: string }
let kho: Kho = { p: null, chay: null, loiLuu: '' };
const subs = new Set<() => void>();
const dat = (k: Partial<Kho>) => { kho = { ...kho, ...k }; subs.forEach((f) => f()); };
export const layKho = (): Kho => kho;
export const useKho = (): Kho => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, layKho, layKho);

let hen: ReturnType<typeof setTimeout> | undefined, dangLuu: Promise<void> = Promise.resolve();
/** Ghi ngay phần chưa lưu; các lần ghi nối đuôi nhau nên bản mới luôn ghi sau. */
export function luuNgay(): Promise<void> {
  clearTimeout(hen);
  const p = kho.p;
  if (!p) return dangLuu;
  return (dangLuu = dangLuu.then(() => invoke<void>('ocr_proj_save', { id: p.id, json: JSON.stringify(p) })).then(() => { if (kho.loiLuu) dat({ loiLuu: '' }); }, (e) => dat({ loiLuu: e instanceof Error ? e.message : String(e) })));
}
export function sua(f: (p: Project) => Project): void {
  if (!kho.p) return;
  dat({ p: { ...f(kho.p), updatedAt: Date.now() } });
  clearTimeout(hen); hen = setTimeout(() => void luuNgay(), 500);
}
export const mo = (p: Project): void => dat({ p, chay: null, loiLuu: '' });
export async function dong(): Promise<void> { await luuNgay(); if (!kho.loiLuu) dat({ p: null, chay: null }); }
export const datChay = (c: Chay | null): void => dat({ chay: c });
export const chuChay = (text: string): void => { if (kho.chay) dat({ chay: { ...kho.chay, text } }); };
export function dungChay(): void { const c = kho.chay; if (!c) return; dat({ chay: { ...c, dung: true, text: 'Đang dừng…' } }); void invoke('ocr_cancel', { jobId: c.id }).catch(() => undefined); }
