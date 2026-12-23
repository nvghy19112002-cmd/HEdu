// "Cần xử lí": trùng nội dung + Chưa có ID + thiếu lời giải, đếm trên TOÀN kho. Dùng chung cho Trang chính và màn Câu hỏi.
import { useEffect, useMemo, useReducer } from 'react';
import { useEffectiveOf } from '../components/IdReviewControl';
import { NOID_UNKNOWN } from './bankfilter';
import { hasSolution } from './banktree';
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
/** Từng này câu trở xuống thì tính ngay (vài chục ms). */
const AT_ONCE = 300;
/** Tính dần khoá so trùng, mỗi lượt tối đa ~12 ms. Trả về true khi còn dở. Rời màn giữa chừng thì lần sau làm tiếp, không làm lại. */
function useDupKeys(questions: readonly Question[]): boolean {
  const [, done] = useReducer((n: number) => n + 1, 0);
  const missing = useMemo(() => questions.filter((q) => !dupKeys.has(q)), [questions]);
  const pending = missing.length > AT_ONCE && missing.some((q) => !dupKeys.has(q));
  useEffect(() => {
    if (!pending) return;
    let i = 0;
    let timer = setTimeout(function step() {
      const t = performance.now();
      while (i < missing.length && performance.now() - t < 12) dupKeyOf(missing[i++]);
      if (i < missing.length) timer = setTimeout(step, 0); else done();
    }, 0);
    return () => clearTimeout(timer);
  }, [missing, pending]);
  return pending;
}

// nhớ kết quả gần nhất: Trang chính và Câu hỏi hỏi cùng một thứ, kho lớn không phải tính hai lần khi chuyển màn
let last: { key: unknown[]; r: TriageResult } | null = null;
export function useTriage(questions: readonly Question[]): TriageResult {
  const noIdOf = useNoIdOf();
  const { tax } = useTaxonomy();
  const idVer = useIdReview();
  const decVer = useDecisions();
  useEffect(() => { if (!decisionsLoaded()) void loadDecisions(); }, []);
  const pending = useDupKeys(questions);
  return useMemo(() => {
    const key = [questions, tax, idVer, decVer, pending];
    if (last?.key.every((x, i) => x === key[i])) return last.r;
    const r: TriageResult = { ...triage(questions, {
      noId: (q) => noIdOf(q) !== null,
      dupKey: pending ? () => null : dupKeyOf,
      decided: (a, b) => { const s = statusOf(a, b); return s.status === 'valid' && s.rec?.d !== 'review_later'; },
      hasSolution,
    }), pending };
    last = { key, r };
    return r;
  }, [questions, tax, idVer, noIdOf, decVer, pending]);
}
