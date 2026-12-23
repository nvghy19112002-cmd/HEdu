// "Cần xử lí": trùng nội dung + Chưa có ID + thiếu lời giải, đếm trên TOÀN kho. Dùng chung cho Trang chính và màn Câu hỏi.
import { useEffect, useMemo } from 'react';
import { useEffectiveOf } from '../components/IdReviewControl';
import { NOID_UNKNOWN } from './bankfilter';
import { hasSolution } from './banktree';
import { triage, type TriageResult } from './banktriage';
import { fingerprint } from './dup2';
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

// nhớ kết quả gần nhất: Trang chính và Câu hỏi hỏi cùng một thứ, kho lớn không phải tính hai lần khi chuyển màn
let last: { key: unknown[]; r: TriageResult } | null = null;
export function useTriage(questions: readonly Question[]): TriageResult {
  const noIdOf = useNoIdOf();
  const { tax } = useTaxonomy();
  const idVer = useIdReview();
  const decVer = useDecisions();
  useEffect(() => { if (!decisionsLoaded()) void loadDecisions(); }, []);
  return useMemo(() => {
    const key = [questions, tax, idVer, decVer];
    if (last?.key.every((x, i) => x === key[i])) return last.r;
    const r = triage(questions, {
      noId: (q) => noIdOf(q) !== null,
      dupKey: (q) => { const fp = fingerprint(q.latex); return fp.stemKey ? `${fp.type}|${fp.stemKey}|${fp.optSet}|${fp.ansKey}|${fp.figKey}` : null; },
      decided: (a, b) => { const s = statusOf(a, b); return s.status === 'valid' && s.rec?.d !== 'review_later'; },
      hasSolution,
    });
    last = { key, r };
    return r;
  }, [questions, tax, idVer, noIdOf, decVer]);
}
