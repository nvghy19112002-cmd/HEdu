import { useSyncExternalStore } from 'react';
import { getLook, setLook, subscribeLook, THEME_LABEL, TONE_LABEL, type ThemeMode, type Tone } from '../lib/theme';

/** Cài đặt › Giao diện: nền và màu app. Đổi là thấy ngay, không cần lưu. */
export function LookPanel() {
  const look = useSyncExternalStore(subscribeLook, getLook, getLook);
  return (
    <section className="panel" aria-label="Nền và màu app">
      <h2>Nền và màu app</h2>
      <div className="seg" role="group" aria-label="Nền">
        {(Object.keys(THEME_LABEL) as ThemeMode[]).map((m) => <button key={m} type="button" aria-pressed={look.mode === m} onClick={() => setLook({ mode: m })}>{THEME_LABEL[m]}</button>)}
      </div>
      <div className="tones" role="group" aria-label="Màu app">
        {(Object.keys(TONE_LABEL) as Tone[]).map((t) => <button key={t} type="button" aria-pressed={look.tone === t} onClick={() => setLook({ tone: t })}><i className={`tone-${t}`} />{TONE_LABEL[t]}</button>)}
      </div>
      <span className="sys-hint">Hình TikZ, ảnh và PDF luôn giữ giấy trắng để giống bản in.</span>
    </section>
  );
}
