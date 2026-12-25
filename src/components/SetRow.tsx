import type { ReactNode } from 'react';
import { IcAlert, IcCheckCircle, IcInfo } from './Icons';
import type { SetState } from '../lib/settingsnav';

/** Một khối cài đặt. `label` là tên mà ô Tìm cài đặt và các màn khác dùng để nhảy tới (`requestPane`). */
export function SetGroup({ label, title, hint, children }: { label: string; title: ReactNode; hint?: ReactNode; children?: ReactNode }) {
  return (
    <section className="ht2-g" aria-label={label}>
      <header className="ht2-g-h"><h2>{title}</h2>{hint && <p>{hint}</p>}</header>
      <div className="ht2-g-b">{children}</div>
    </section>
  );
}

/** Một hàng cài đặt, khuôn chung của cả màn: tên và mô tả bên trái, một nút hoặc ô chọn trong cột cố định bên phải.
 *  `s` = dấu tình trạng ở đầu hàng, `more` = các nút phụ nằm dưới mô tả. */
export function SetRow({ t, d, s, more, children }: { t: ReactNode; d?: ReactNode; s?: SetState; more?: ReactNode; children?: ReactNode }) {
  return (
    <div className="ht2-row">
      {s && <i className={`ht2-st is-${s}`} aria-hidden="true">{s === 'can' ? <IcAlert size={18} /> : s === 'on' ? <IcCheckCircle size={18} /> : <IcInfo size={18} />}</i>}
      <div className="ht2-row-t"><b>{t}</b>{d && <span>{d}</span>}{more && <div className="ht2-more">{more}</div>}</div>
      {children && <div className="ht2-row-c">{children}</div>}
    </div>
  );
}

/** Công tắc bật tắt kèm chữ, để biết đang bật hay tắt mà không phải nhìn màu. */
export function SetSwitch({ label, on, set }: { label: string; on: boolean; set(v: boolean): void }) {
  return <label className="ht2-swl"><input type="checkbox" className="ht2-sw" aria-label={label} checked={on} onChange={(e) => set(e.target.checked)} /><span aria-hidden="true">{on ? 'Đang bật' : 'Đang tắt'}</span></label>;
}

/** Đường dẫn trên một dòng: dài quá thì lược khúc giữa, giữ hai đoạn cuối. Rê chuột thấy đủ. */
export function PathText({ path }: { path: string }) {
  const i = path.lastIndexOf('\\', path.replace(/\\+$/, '').lastIndexOf('\\') - 1);
  return <span className="ht2-path" title={path}><span>{i > 0 ? path.slice(0, i) : ''}</span><span>{i > 0 ? path.slice(i) : path}</span></span>;
}
