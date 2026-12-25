// Tuỳ chọn giao diện của màn Ngân hàng (chỉ giao diện, lưu theo máy; KHÔNG nằm trong dữ liệu ngân hàng).
// Sắp xếp và số câu mỗi trang: tuỳ chọn giao diện theo máy.
import { DEFAULT_SORT, SORT_MODES, type SortMode } from './qsort';
export const PER_PAGE_CHOICES = [20, 50] as const;
export type PerPage = (typeof PER_PAGE_CHOICES)[number];
export const loadSort = (): SortMode => { try { const v = localStorage.getItem('hedu.banksort') as SortMode | null; return v && SORT_MODES.includes(v) ? v : DEFAULT_SORT; } catch { return DEFAULT_SORT; } };
export const saveSort = (s: SortMode): void => { try { if (s === DEFAULT_SORT) localStorage.removeItem('hedu.banksort'); else localStorage.setItem('hedu.banksort', s); } catch { /* bỏ qua */ } };
export const loadPerPage = (): PerPage => { try { return localStorage.getItem('hedu.bankpp') === '50' ? 50 : 20; } catch { return 20; } };
export const savePerPage = (n: PerPage): void => { try { if (n === 20) localStorage.removeItem('hedu.bankpp'); else localStorage.setItem('hedu.bankpp', String(n)); } catch { /* bỏ qua */ } };

/** Cột chọn mục: mục đã ghim (khoá mục) và ẩn mục chưa có câu. Dùng lại khoá lưu của mục lục cũ để không mất các mục đã ghim. */
export interface TocPref { pins: string[]; hideEmpty: boolean }
const PREF_KEY = 'hedu.ctree.pref.v1';
const readPref = (): Record<string, unknown> => { try { const v: unknown = JSON.parse(localStorage.getItem(PREF_KEY) ?? 'null'); return v && typeof v === 'object' ? v as Record<string, unknown> : {}; } catch { return {}; } };
export const loadTocPref = (): TocPref => { const p = readPref(); return { pins: Array.isArray(p.pins) ? p.pins.filter((x): x is string => typeof x === 'string') : [], hideEmpty: p.hideEmpty === true }; };
export const saveTocPref = (p: TocPref): void => { try { localStorage.setItem(PREF_KEY, JSON.stringify({ ...readPref(), ...p })); } catch { /* bỏ qua */ } };

/** Bề rộng cột danh sách do người dùng kéo (px); null = theo cửa sổ. */
export const loadListWidth = (): number | null => { try { const n = Number(localStorage.getItem('hedu.banklistw')); return n > 0 ? n : null; } catch { return null; } };
export const saveListWidth = (n: number | null): void => { try { if (n == null) localStorage.removeItem('hedu.banklistw'); else localStorage.setItem('hedu.banklistw', String(Math.round(n))); } catch { /* bỏ qua */ } };

/** Kiểu xem màn Câu hỏi: bảng gọn (mặc định) hoặc thẻ; lưu theo máy. */
export type ViewMode = 'table' | 'cards';
export const loadViewMode = (): ViewMode => { try { return localStorage.getItem('hedu.bankmode') === 'cards' ? 'cards' : 'table'; } catch { return 'table'; } };
export const saveViewMode = (m: ViewMode): void => { try { if (m === 'table') localStorage.removeItem('hedu.bankmode'); else localStorage.setItem('hedu.bankmode', m); } catch { /* bỏ qua */ } };
