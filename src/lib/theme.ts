// Nền sáng / tối / theo Windows và màu app. Chỉ là tuỳ chọn hiển thị, lưu theo máy (localStorage), không nằm trong dữ liệu ngân hàng.
export type ThemeMode = 'light' | 'dark' | 'system';
export type Tone = 'muc' | 'bang' | 'tim';
export const THEME_LABEL: Record<ThemeMode, string> = { light: 'Sáng', dark: 'Tối', system: 'Theo Windows' };
export const TONE_LABEL: Record<Tone, string> = { muc: 'Xanh mực', bang: 'Xanh bảng', tim: 'Tím mực' };
export interface Look { mode: ThemeMode; tone: Tone }
export const DEFAULT_LOOK: Look = { mode: 'light', tone: 'muc' };
const KEY = 'hedu.look.v1';

/** Đọc tuỳ chọn đã lưu; giá trị lạ hoặc hỏng thì về mặc định. */
export function parseLook(raw: string | null): Look {
  try {
    const j = JSON.parse(raw ?? '{}') as Partial<Look> | null;
    return {
      mode: j?.mode && Object.hasOwn(THEME_LABEL, j.mode) ? j.mode : DEFAULT_LOOK.mode,
      tone: j?.tone && Object.hasOwn(TONE_LABEL, j.tone) ? j.tone : DEFAULT_LOOK.tone,
    };
  } catch { return DEFAULT_LOOK; }
}
export const isDark = (mode: ThemeMode, systemDark: boolean): boolean => mode === 'dark' || (mode === 'system' && systemDark);

let look: Look = DEFAULT_LOOK;
const subs = new Set<() => void>();
const sysDark = () => window.matchMedia('(prefers-color-scheme: dark)');
function paint(): void {
  const el = document.documentElement;
  el.dataset.theme = darkNow() ? 'dark' : 'light';
  el.dataset.tone = look.tone;
}
/** nền đang hiện là nền tối (đã tính cả Theo Windows) */
export const darkNow = (): boolean => isDark(look.mode, sysDark().matches);
export const getLook = (): Look => look;
export function setLook(p: Partial<Look>): void {
  look = { ...look, ...p };
  try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* chỉ mất tuỳ chọn hiển thị */ }
  paint();
  subs.forEach((f) => f());
}
export function subscribeLook(cb: () => void): () => void { subs.add(cb); return () => { subs.delete(cb); }; }
/** Gọi một lần trước khi vẽ để app không chớp nền trắng. */
export function startTheme(): void {
  try { look = parseLook(localStorage.getItem(KEY)); } catch { /* dùng mặc định */ }
  paint();
  sysDark().addEventListener('change', () => { paint(); subs.forEach((f) => f()); });
}
