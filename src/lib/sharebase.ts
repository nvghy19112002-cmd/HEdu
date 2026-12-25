// "Bản gốc" của chia sẻ ngân hàng (xem bankshare.ts): uid → dấu nội dung ở lần nhận gói gần nhất.
// Nằm trong bảng tệp phụ có sẵn của kho (như lịch sử phiên bản), không đổi cấu trúc dữ liệu; bản chụp .db và điểm khôi phục mang theo cả phần này.
import { invoke, isDesktop } from './platform';

const KEY = 'share-base';
const WEB = 'hedu.sharebase.v1';

export function parseBase(raw: string | null): Map<string, string> {
  try {
    const o = JSON.parse(raw ?? 'null') as { v?: number; b?: Record<string, unknown> } | null;
    if (o?.v === 1 && o.b) return new Map(Object.entries(o.b).filter((e): e is [string, string] => typeof e[1] === 'string'));
  } catch { /* hỏng thì coi như chưa nhận gói nào: câu khác nhau sẽ được hỏi, không tự thay */ }
  return new Map();
}

/** Lỗi đọc kho thì ném lỗi (không coi là trống, kẻo lần ghi sau xoá mất phần đã nhớ). */
export const loadShareBase = async (): Promise<Map<string, string>> => parseBase(isDesktop() ? await invoke<string | null>('db_sidecar_get', { key: KEY }) : localStorage.getItem(WEB));

export async function saveShareBase(base: ReadonlyMap<string, string>): Promise<void> {
  const json = JSON.stringify({ v: 1, b: Object.fromEntries(base) });
  if (isDesktop()) await invoke<void>('db_apply', { upserts: [], deletes: [], meta: [], sidecar: [[KEY, json]] });
  else localStorage.setItem(WEB, json);
}
