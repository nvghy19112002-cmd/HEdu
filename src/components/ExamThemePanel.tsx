// Cài đặt › Đề thi: mẫu in đang dùng cho tệp đề chỉ có dữ liệu (hiện chỉ Sky Panel) + Thông tin mặc định
// (Sở/Phòng, Trường, Tổ tự điền vào đề mới ở Tạo đề; dòng tên giáo viên và năm học in trên mẫu HyMath).
import { useState } from 'react';
import { ACTIVE_THEMES, EMPTY_INFO, loadDefaultInfo, loadThemeId, saveDefaultInfo, saveThemeId, themeOf, type DefaultInfo } from '../lib/examtheme';
import { SetRow } from './SetRow';

export function ExamThemePanel({ toast }: { toast(m: string): void }) {
  const [theme, setTheme] = useState(loadThemeId);
  const [saved, setSaved] = useState<DefaultInfo>(loadDefaultInfo);
  const [info, setInfo] = useState<DefaultInfo>(saved);
  const t = themeOf(theme);
  const changed = (Object.keys(info) as (keyof DefaultInfo)[]).some((k) => info[k] !== saved[k]);
  const field = (k: keyof DefaultInfo, label: string, ph: string, d: string) => (
    <SetRow t={label} d={d}><input className="inp ht2-in" aria-label={label} value={info[k]} maxLength={120} placeholder={ph} onChange={(e) => setInfo({ ...info, [k]: e.target.value })} /></SetRow>
  );
  return (
    <>
      <section className="panel" aria-label="Mẫu in đề thi">
        <h2>Mẫu in đề thi</h2>
        <span className="sys-hint">Dùng khi biên dịch tệp đề <b>chỉ có dữ liệu</b> (không có \documentclass, vd tệp có \TieuDeDeSo…): HEdu tự ghép phần đầu theo mẫu dưới đây, tệp đề không bị sửa. Mẫu HyMath dịch bằng XeLaTeX và có ba bản: Đề, Đề in trắng đen, Lời giải. Đề có \documentclass riêng và đề tạo từ Ngân hàng giữ cách in của chúng.</span>
        {ACTIVE_THEMES.length > 1 ? (
          <div className="xt-themes" role="radiogroup" aria-label="Mẫu in">
            {ACTIVE_THEMES.map((x) => (
              <label key={x.id} className={`xt-theme${x.id === theme ? ' on' : ''}`}>
                <input type="radio" name="examtheme" checked={x.id === theme} onChange={() => { saveThemeId(x.id); setTheme(x.id); toast(`Tệp đề chỉ có dữ liệu sẽ dịch theo mẫu “${x.name}”.`); }} />
                <span><b>{x.name}</b><br /><span className="xl-meta">{x.desc}</span></span>
              </label>
            ))}
          </div>
        ) : (
          <div className="xt-themes"><div className="xt-theme on"><span><b>{t.name}</b> <small className="xl-meta">mẫu đang dùng</small><br /><span className="xl-meta">{t.desc}</span></span></div></div>
        )}
      </section>
      <section className="panel" aria-label="Thông tin mặc định">
        <h2>Thông tin mặc định</h2>
        <span className="sys-hint">Đề nào đã gõ thông tin riêng thì giữ nguyên.</span>
        <div className="ht2-set">
          {field('teacher', 'Dòng tên giáo viên', 'Giáo viên: Nguyễn Văn A', 'In trên mẫu HyMath')}
          {field('year', 'Năm học mặc định', '2026–2027', 'In trên mẫu HyMath; năm học trong Thông tin đề được ưu tiên')}
          {field('dept', 'Sở / phòng giáo dục', 'SỞ GD&ĐT …', 'Tự điền vào đề mới')}
          {field('school', 'Trường', 'TRƯỜNG THPT …', 'Tự điền vào đề mới')}
          {field('group', 'Tổ / bộ môn', 'TỔ TOÁN – TIN', 'Tự điền vào đề mới')}
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-sm btn-accent" disabled={!changed} onClick={() => { const c = saveDefaultInfo(info); setSaved(c); setInfo(c); toast('Đã lưu thông tin mặc định.'); }}>Lưu</button>
          <button type="button" className="btn btn-sm" disabled={!changed} onClick={() => setInfo(saved)}>Huỷ sửa</button>
          <button type="button" className="btn btn-sm" disabled={!Object.values(saved).some(Boolean)} onClick={() => { saveDefaultInfo(EMPTY_INFO); setSaved(EMPTY_INFO); setInfo(EMPTY_INFO); toast('Đã xoá thông tin mặc định.'); }}>Xoá</button>
        </div>
      </section>
    </>
  );
}
