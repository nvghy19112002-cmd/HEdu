// "Cần xử lí", đếm trên TOÀN kho. Trang chính lấy ba loại nhẹ; màn Câu hỏi (deep) thêm Cần sửa và phần kiểm nội dung từng câu.
import { useEffect, useMemo, useReducer } from 'react';
import { useEffectiveOf } from '../components/IdReviewControl';
import { NOID_UNKNOWN } from './bankfilter';
import { hasSolution } from './banktree';
import { contentFlags, type ContentFlag } from './bankhealth';
import { triage, type TriageResult } from './banktriage';
import { fingerprintOnce } from './dup2';
import { decisionsLoaded, loadDecisions, statusOf, useDecisions } from './dupdecisions';
import { useTaxonomy } from './curriculum';
import { getRec, useIdReview } from './idreview';
import type { Question } from './types';

/** Câu thuộc mục "Chưa có ID" ⇒ lớp chọn khi nhập (NOID_UNKNOWN = chưa rõ); câu khác ⇒ null. Lọc nhanh theo bản ghi trước khi tính hiệu lực. */
export function useNoIdOf(): (q: Question) => number | null {
  const effOf = useEffectiveOf();
  return useMemo(() => (q: Question): number | null => {
    if (!getRec(q.uid)?.unclassified) return null;
    const e = effOf(q);
    return e.unclassified ? e.rec?.lop ?? NOID_UNKNOWN : null;
  }, [effOf]);
}

// Khoá so trùng của từng câu, tính một lần cho mỗi bản của câu. Đọc kĩ một câu mất ~0,1 ms nên kho lớn phải tính dần,
// nếu không app đứng hình lúc mở (100.000 câu: hơn 13 giây).
const dupKeys = new WeakMap<Question, { k: string | null }>();
function dupKeyOf(q: Question): string | null {
  let e = dupKeys.get(q);
  if (!e) { const fp = fingerprintOnce(q.latex); e = { k: fp.stemKey ? `${fp.type}|${fp.stemKey}|${fp.optSet}|${fp.ansKey}|${fp.figKey}` : null }; dupKeys.set(q, e); }
  return e.k;
}
// Kiểm nội dung cũng nhớ theo từng bản của câu: sửa một câu thì chỉ kiểm lại câu đó.
const flags = new WeakMap<Question, readonly ContentFlag[]>();
function flagsOf(q: Question): readonly ContentFlag[] {
  let f = flags.get(q);
  if (!f) { f = contentFlags(q); flags.set(q, f); }
  return f;
}
/** Từng này câu trở xuống thì tính ngay (vài chục ms). */
const AT_ONCE = 300;
/** Tính dần cho mọi câu chưa có trong `have`, mỗi lượt tối đa ~12 ms. Trả về true khi còn dở. Rời màn giữa chừng thì lần sau làm tiếp, không làm lại. */
function useWarm(questions: readonly Question[], have: WeakMap<Question, unknown>, compute: (q: Question) => unknown): boolean {
  const [, done] = useReducer((n: number) => n + 1, 0);
  const missing = useMemo(() => questions.filter((q) => !have.has(q)), [questions, have]);
  const pending = missing.length > AT_ONCE && missing.some((q) => !have.has(q));
  useEffect(() => {
    if (!pending) return;
    let i = 0;
    let timer = setTimeout(function step() {
      const t = performance.now();
      while (i < missing.length && performance.now() - t < 12) compute(missing[i++]);
      if (i < missing.length) timer = setTimeout(step, 0); else done();
    }, 0);
    return () => clearTimeout(timer);
  }, [missing, pending, compute]);
  return pending;
}

// nhớ kết quả gần nhất: Trang chính và Câu hỏi hỏi cùng một thứ, kho lớn không phải tính hai lần khi chuyển màn
let last: { key: unknown[]; r: TriageResult } | null = null;
const NONE: readonly Question[] = [];
export function useTriage(questions: readonly Question[], deep = false): TriageResult {
  const noIdOf = useNoIdOf();
  const { tax } = useTaxonomy();
  const idVer = useIdReview();
  const decVer = useDecisions();
  useEffect(() => { if (!decisionsLoaded()) void loadDecisions(); }, []);
  const pending = useWarm(questions, dupKeys, dupKeyOf);
  const checking = useWarm(deep && !pending ? questions : NONE, flags, flagsOf) || (deep && pending); // so trùng xong mới kiểm nội dung, hai việc không giành nhau
  return useMemo(() => {
    const key = [questions, tax, idVer, decVer, pending, deep, checking];
    if (last?.key.every((x, i) => x === key[i])) return last.r;
    const r: TriageResult = { ...triage(questions, {
      noId: (q) => noIdOf(q) !== null,
      dupKey: pending ? () => null : dupKeyOf,
      decided: (a, b) => { const s = statusOf(a, b); return s.status === 'valid' && s.rec?.d !== 'review_later'; },
      hasSolution,
      more: deep ? (q) => [...(q.review === 'needs_fix' ? ['fix' as const] : []), ...(checking ? [] : flagsOf(q))] : undefined,
    }), pending, checking };
    last = { key, r };
    return r;
  }, [questions, tax, idVer, noIdOf, decVer, pending, deep, checking]);
}
