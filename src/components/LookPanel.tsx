import { useSyncExternalStore } from 'react';
import { SetGroup } from './SetRow';
import { getLook, setLook, subscribeLook, THEME_LABEL, TONE_LABEL, type ThemeMode, type Tone } from '../lib/theme';

/** Cài đặt › Giao diện: nền và màu app. Đổi là thấy ngay, không cần lưu. */
export function LookPanel() {
  const look = useSyncExternalStore(subscribeLook, getLook, getLook);
  return (
    <>
    <SetGroup label="Nền và màu app" title="Nền" hint="Hình TikZ, ảnh và PDF luôn giữ giấy trắng để giống bản in.">
      <div className="ht2-looks" role="group" aria-label="Nền">
        {(Object.keys(THEME_LABEL) as ThemeMode[]).map((m) => (
          <button key={m} type="button" aria-pressed={look.mode === m} onClick={() => setLook({ mode: m })}>
            <span className={`ht2-pv is-${m}`} aria-hidden="true"><i /><i /><i /><i /></span>
            {THEME_LABEL[m]}
          </button>
        ))}
      </div>
    </SetGroup>
    <SetGroup label="Màu app" title="Màu app">
      <div className="tones" role="group" aria-label="Màu app">
        {(Object.keys(TONE_LABEL) as Tone[]).map((t) => <button key={t} type="button" aria-pressed={look.tone === t} onClick={() => setLook({ tone: t })}><i className={`tone-${t}`} />{TONE_LABEL[t]}</button>)}
      </div>
    </SetGroup>
    </>
  );
}
