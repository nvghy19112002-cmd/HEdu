// Tờ câu dùng chung cho khung chi tiết Câu hỏi và khung xem trước khi sửa: viền trên mang màu mức độ, đầu tờ ghi số câu, mức độ, loại, bài.
import type { CSSProperties, ReactNode } from 'react';
import { LEVELS, LEVEL_LABEL, TYPE_LABEL, type Level, type QType } from '../lib/types';

/** Bốn vạch cao dần, tô tới mức độ của câu (đọc được cả khi không phân biệt màu). */
export function LevelMark({ level }: { level: Level }) {
  const n = LEVELS.indexOf(level);
  return <span className={`lvm lvm-${level}`}><i aria-hidden="true">{LEVELS.map((l, i) => <u key={l} className={i <= n ? 'on' : undefined} />)}</i>{LEVEL_LABEL[level]}</span>;
}

export function QSheet({ seq, level, type, where, size, children }: { seq?: number; level: Level; type: QType; where?: string; size?: number; children: ReactNode }) {
  return (
    <article className={`qsheet lvm-${level}`} style={size ? ({ '--q-fs': `${size}px` } as CSSProperties) : undefined}>
      <header>
        <b>{seq != null ? `Câu ${seq}` : 'Câu mới'}</b>
        <LevelMark level={level} />
        <span>{TYPE_LABEL[type]}</span>
        {where && <span className="qsheet-w" title={where}>{where}</span>}
      </header>
      {children}
    </article>
  );
}
