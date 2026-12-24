// Tờ đề thu nhỏ dùng chung cho Trang chính và Thư viện đề: vài câu đầu, đúng chữ và công thức như bản in.
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { fileList, fileRead } from '../lib/examfiles';
import type { ExamSummary } from '../lib/examlib';
import { parseExTest } from '../lib/extest';
import { firstQuestions, withoutFigures } from '../lib/home';
import { QuestionView } from './QuestionView';

/** Chỉ để nhận ra đề nên ẩn với trình đọc màn hình. */
export const Mini = memo(function Mini({ title, sub, qs, empty = false, className = '' }: { title: string; sub?: string; qs: readonly string[]; /** đã đọc xong và đề chưa có câu nào */ empty?: boolean; className?: string }) {
  const ps = useMemo(() => qs.map((x) => parseExTest(x)), [qs]);
  return (
    <span className={`mini ${className}`} aria-hidden="true">
      <span className="mini-in">
        <span className="mini-t"><b>{title}</b>{sub && <span>{sub}</span>}</span>
        {ps.map((p, i) => <QuestionView key={i} p={p} number={i + 1} variant="exam" showAnswer={false} showSolution={false} />)}
        {empty && <span className="mini-0">Chưa có câu hỏi</span>}
      </span>
    </span>
  );
});

/** Vài câu đầu của một đề trong Thư viện: đọc tệp chính, không có câu thì tìm tiếp trong các tệp .tex khác. */
export async function peekExam(e: Pick<ExamSummary, 'id' | 'mainFile'>): Promise<string[]> {
  const { files } = await fileList(e.id);
  const tex = files.map((f) => f.rel).filter((r) => /\.tex$/i.test(r));
  for (const rel of [...new Set([...(e.mainFile ? [e.mainFile] : []), ...tex])].slice(0, 6)) {
    const qs = await fileRead(e.id, rel).then((f) => firstQuestions(f.text), () => [] as string[]);
    if (qs.length) return qs;
  }
  return [];
}

const NONE: readonly string[] = [];
/** đề → {lần sửa, câu}: đổi đề thì đọc lại, cuộn qua cuộn lại thì không */
const seen = new Map<string, { at: string; qs: Promise<readonly string[] | null> }>();
function peekCached(e: ExamSummary): Promise<readonly string[] | null> {
  const at = `${e.updatedAt}|${e.mainFile ?? ''}`;
  const c = seen.get(e.id);
  if (c?.at === at) return c.qs;
  // tờ thu nhỏ không vẽ hình TikZ: mở thư viện mà dịch hình của mấy chục đề thì máy ì
  const qs = peekExam(e).then((x) => x.map(withoutFigures), () => null);
  seen.set(e.id, { at, qs });
  return qs;
}

/** Tờ đề của Thư viện: chỉ đọc tệp khi thẻ sắp hiện ra màn hình. */
export function ExamMini({ exam }: { exam: ExamSummary }) {
  const box = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  const [qs, setQs] = useState<readonly string[] | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver((x) => { if (x.some((y) => y.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    let off = false;
    void peekCached(exam).then((x) => { if (!off) setQs(x); });
    return () => { off = true; };
  }, [near, exam]);
  return <span ref={box} className="elb-mini"><Mini title={exam.name} qs={qs ?? NONE} empty={qs?.length === 0} /></span>;
}
