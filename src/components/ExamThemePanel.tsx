// Cài đặt › Đề thi: mẫu in đang dùng cho tệp đề chỉ có dữ liệu (ACTIVE_THEMES) + Thông tin mặc định
// (Sở/Phòng, Trường, Tổ tự điền vào đề mới ở Tạo đề; dòng tên giáo viên và năm học in trên mẫu HyMath).
import { useState } from 'react';
import { ACTIVE_THEMES, EMPTY_INFO, loadDefaultInfo, loadThemeId, saveDefaultInfo, saveThemeId, themeOf, type DefaultInfo } from '../lib/examtheme';
import { SetGroup, SetRow } from './SetRow';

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
      <SetGroup label="Mẫu in đề thi" title="Mẫu in đề thi" hint={<>Dùng cho đề dựng ở Soạn đề và tệp đề <b>chỉ có dữ liệu</b> (không có \documentclass). Mỗi mẫu có ba bản: Đề, Đề in trắng đen, Lời giải. Đề có \documentclass riêng và đề đã lưu giữ cách in của chúng.</>}>
        {ACTIVE_THEMES.length > 1 ? (
          <div role="radiogroup" aria-label="Mẫu in">
            {ACTIVE_THEMES.map((x) => (
              <SetRow key={x.id} t={x.name} d={x.desc}>
                <label className="ht2-pick">
                  <input type="radio" name="examtheme" aria-label={x.name} checked={x.id === theme} onChange={() => { saveThemeId(x.id); setTheme(x.id); toast(`Đề mới sẽ in theo mẫu “${x.name}”.`); }} />
                  <span aria-hidden="true">{x.id === theme ? 'Đang dùng' : 'Dùng mẫu này'}</span>
                </label>
              </SetRow>
            ))}
          </div>
        ) : <SetRow t={t.name} d={t.desc}><span className="ht2-ok">Đang dùng</span></SetRow>}
      </SetGroup>
      <SetGroup label="Thông tin mặc định" title="Thông tin mặc định" hint="Đề nào đã gõ thông tin riêng thì giữ nguyên.">
          {field('teacher', 'Dòng tên giáo viên', 'Giáo viên: Nguyễn Văn A', 'In trên mẫu HyMath')}
          {field('year', 'Năm học mặc định', '2026–2027', 'In trên mẫu HyMath; năm học ghi trong đề được ưu tiên')}
          {field('dept', 'Sở / phòng giáo dục', 'SỞ GD&ĐT …', 'Tự điền vào đề mới')}
          {field('school', 'Trường', 'TRƯỜNG THPT …', 'Tự điền vào đề mới')}
          {field('group', 'Tổ / bộ môn', 'TỔ TOÁN – TIN', 'Tự điền vào đề mới')}
        <SetRow t="Lưu thông tin" d={changed ? 'Có thay đổi chưa lưu.' : 'Đang dùng thông tin ở trên cho đề mới.'}>
          <button type="button" className="btn btn-sm btn-accent" disabled={!changed} onClick={() => { const c = saveDefaultInfo(info); setSaved(c); setInfo(c); toast('Đã lưu thông tin mặc định.'); }}>Lưu</button>
          <button type="button" className="btn btn-sm" disabled={!changed} onClick={() => setInfo(saved)}>Huỷ sửa</button>
          <button type="button" className="btn btn-sm" disabled={!Object.values(saved).some(Boolean)} onClick={() => { saveDefaultInfo(EMPTY_INFO); setSaved(EMPTY_INFO); setInfo(EMPTY_INFO); toast('Đã xoá thông tin mặc định.'); }}>Xoá</button>
        </SetRow>
      </SetGroup>
    </>
  );
}
