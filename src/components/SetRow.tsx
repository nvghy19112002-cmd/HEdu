import type { ReactNode } from 'react';

/** Một hàng cài đặt: tên + mô tả ngắn bên trái, nút hoặc ô chọn bên phải. Đặt trong khung `.ht2-set`. */
export function SetRow({ t, d, children }: { t: ReactNode; d?: ReactNode; children?: ReactNode }) {
  return (
    <div className="ht2-row">
      <div className="ht2-row-t"><b>{t}</b>{d && <span>{d}</span>}</div>
      {children && <div className="ht2-row-c">{children}</div>}
    </div>
  );
}
