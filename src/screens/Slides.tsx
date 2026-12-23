// Màn "Trình chiếu": giống phần mềm trình chiếu.
//  - Đầu trang: chọn bộ, Thêm câu, ⋯ (đổi tên, xuất PDF, xoá bộ…), Chiếu (F5).
//  - Trái: các slide thu nhỏ; bấm để chọn, bấm đúp để chiếu từ câu đó.
//  - Giữa: slide lớn đúng như khi chiếu, ghi chú cho giáo viên (đáp án, lời giải), thanh chuyển câu / đổi chỗ / cách chiếu.
// Thêm câu: hộp "Thêm câu" (dán LaTeX, mở tệp .tex, hoặc chọn ở Ngân hàng). Bộ chụp nội dung câu lúc lưu; sửa/xoá bộ không đụng ngân hàng.
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app-context';
import { IcPlus } from '../components/Icons';
import { Tex } from '../components/QuestionView';
import { SlideCard, SlideShow } from '../components/SlideShow';
import { parseExTest, splitExBlocks } from '../lib/extest';
import { withoutFigures } from '../lib/home';
import { addToDeck, createDeck, deleteDeck, loadDecks, moveItem, removeItem, renameDeck, useDecks, type Deck, type DeckItem } from '../lib/slidedeck';
import { answerText, estimateSecs, loadPlayOpts, savePlayOpts, type PlayOpts } from '../lib/slideshow';
import { exportSlidesPdf } from '../lib/slidepdf';
import { chooseProjectFolder } from '../lib/examlib';
import { isDesktop } from '../lib/platform';
import type { QType } from '../lib/types';

const LAST_KEY = 'hedu.slides.last';
const TYPE_SHORT: Record<QType, string> = { tn: 'Trắc nghiệm', ds: 'Đúng/Sai', tln: 'Trả lời ngắn', tl: 'Tự luận' };
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const readLast = () => { try { return localStorage.getItem(LAST_KEY) ?? ''; } catch { return ''; } };
const dateVi = (ms: number) => { const d = new Date(ms); return `${d.getDate()}/${d.getMonth() + 1}`; };

/** Slide thu nhỏ: chỉ vài dòng đề, không dựng hình (bộ có thể tới 300 câu). */
const Thumb = memo(function Thumb({ item, k, on, theme, onPick, onPlay }: { item: DeckItem; k: number; on: boolean; theme: PlayOpts['theme']; onPick(k: number): void; onPlay(k: number): void }) {
  const p = useMemo(() => parseExTest(withoutFigures(item.latex)), [item.latex]);
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => { if (on) ref.current?.scrollIntoView({ block: 'nearest' }); }, [on]);
  return (
    <li ref={ref}>
      <button type="button" className="tc-th" aria-current={on ? 'true' : undefined} aria-label={`Câu ${k + 1}`} title="Bấm để chọn, bấm đúp để chiếu từ câu này" onClick={() => onPick(k)} onDoubleClick={() => onPlay(k)}>
        <span>{k + 1}</span>
        <span className={`tc-nen ${theme}`}><Tex src={p.stem} defs={p.defs} className="tc-th-q" /></span>
      </button>
    </li>
  );
});

function Switch({ on, label, hint, disabled, className = '', onChange }: { on: boolean; label: string; hint?: string; disabled?: boolean; className?: string; onChange(v: boolean): void }) {
  return (
    <label className={`sl-sw${disabled ? ' is-off' : ''} ${className}`}>
      <span className="sl-sw-t"><b>{label}</b>{hint && <small>{hint}</small>}</span>
      <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <i aria-hidden="true" />
    </label>
  );
}

export function SlidesScreen() {
  const { toast, go } = useApp();
  const decks = useDecks();
  const [sel, setSel] = useState(readLast);
  const [curRaw, setCur] = useState(0);
  const [opts, setOptsState] = useState<PlayOpts>(loadPlayOpts);
  const [playing, setPlaying] = useState<number | null>(null);
  const [ren, setRen] = useState<string | null>(null);
  const [menu, setMenu] = useState<null | 'deck' | 'more' | 'opts'>(null);
  const [askDel, setAskDel] = useState(false);
  const [adding, setAdding] = useState<null | { forNew: boolean }>(null);
  const busy = useRef(false);
  useEffect(() => { void loadDecks().catch((e) => toast(`Không đọc được bộ trình chiếu: ${msg(e)}`)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const deck: Deck | undefined = decks.find((d) => d.id === sel) ?? decks[0];
  useEffect(() => { if (deck && deck.id !== sel) setSel(deck.id); }, [deck, sel]);
  useEffect(() => { try { if (deck) localStorage.setItem(LAST_KEY, deck.id); } catch { /* tiện lợi */ } }, [deck]);
  const pickDeck = (id: string) => { setSel(id); setCur(0); setAskDel(false); setRen(null); setMenu(null); };
  const setOpts = (o: PlayOpts) => { setOptsState(o); savePlayOpts(o); };

  const n = deck?.items.length ?? 0;
  const cur = Math.max(0, Math.min(curRaw, n - 1));
  const item = deck?.items[cur];
  const p = useMemo(() => (item ? parseExTest(item.latex) : null), [item]);
  const ans = p && answerText(p);
  const secs = useMemo(() => (menu === 'opts' && deck ? estimateSecs(deck.items.map((it) => parseExTest(it.latex).type), opts) : 0), [menu, deck, opts]);
  const run = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); if (ok) toast(ok); } catch (e) { toast(msg(e)); } };
  /** đổi bộ đang mở; bấm liên tiếp thì chờ lần ghi trước xong */
  const change = async (f: () => Promise<unknown>) => { if (busy.current) return; busy.current = true; await run(f); busy.current = false; };
  const move = (d: 1 | -1) => { if (deck && cur + d >= 0 && cur + d < n) void change(async () => { await moveItem(deck.id, cur, cur + d); setCur(cur + d); }); };
  /** Xuất bộ ra PDF khổ 16:9 (mỗi câu một trang), dịch bằng TeX Live trên máy. */
  const pdfOut = async (d: Deck, solution: boolean) => {
    const dir = await chooseProjectFolder();
    if (!dir) return;
    toast(`Đang dịch PDF “${d.name}” (${d.items.length} câu)…`);
    try { toast(`Đã xuất PDF: ${await exportSlidesPdf(d.name, d.items, solution, dir)}`); } catch (e) { toast(`Không xuất được PDF: ${msg(e)}`); }
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (playing !== null || !n || document.querySelector('[role="dialog"]')) return;
      if (e.key === 'F5') { e.preventDefault(); setMenu(null); setPlaying(cur); return; }
      const t = e.target as HTMLElement;
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d || menu || e.ctrlKey || e.metaKey || e.altKey || t.closest?.('input:not([type="checkbox"]), textarea, select, [contenteditable="true"], .rail')) return;
      e.preventDefault(); setCur(Math.max(0, Math.min(n - 1, cur + d)));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [playing, n, cur, menu]);
  // bấm ra ngoài hoặc Esc thì đóng danh sách đang mở
  useEffect(() => {
    if (!menu) return;
    const off = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest?.('.tc-pop')) setMenu(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null); };
    window.addEventListener('click', off); window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('click', off); window.removeEventListener('keydown', esc); };
  }, [menu]);
  const toggle = (m: 'deck' | 'more' | 'opts') => setMenu(menu === m ? null : m);
  const set2 = <>
    <Switch on={opts.countdown} label="Đếm giờ" onChange={(v) => setOpts({ ...opts, countdown: v })} />
    <Switch on={opts.allowSolution} label="Cho xem lời giải" onChange={(v) => setOpts({ ...opts, allowSolution: v })} />
  </>;

  return (
    <div className="tc">
      <header className="page-head dt-head elb-head">
        <div className="te-title">
          <h1>Trình chiếu</h1>
          {deck && (ren !== null
            ? <input className="xl-in tc-ren" value={ren} autoFocus maxLength={120} aria-label="Tên bộ" onChange={(e) => setRen(e.target.value)} onBlur={() => { const v = ren; setRen(null); if (v.trim() && v !== deck.name) void run(() => renameDeck(deck.id, v)); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setRen(null); }} />
            : <span className="tc-pop tc-decks">
              <button type="button" className="tc-pick" aria-haspopup="menu" aria-expanded={menu === 'deck'} title="Chọn bộ trình chiếu" onClick={() => toggle('deck')}><b>{deck.name}</b><span>, {n} câu ▾</span></button>
              {menu === 'deck' && (
                <span className="more-menu xl-pop" role="menu">
                  {decks.map((d) => <button key={d.id} type="button" role="menuitemradio" aria-checked={d.id === deck.id} onClick={() => pickDeck(d.id)}><b>{d.name}</b><small>{d.items.length} câu, sửa {dateVi(d.updatedAt)}</small></button>)}
                  <hr />
                  <button type="button" role="menuitem" onClick={() => { setMenu(null); setAdding({ forNew: true }); }}><b>Bộ mới…</b></button>
                </span>
              )}
            </span>)}
        </div>
        <span className="fx-sp" />
        {!deck ? <button type="button" className="btn btn-accent" onClick={() => setAdding({ forNew: true })}><IcPlus />Bộ mới</button> : <>
          <button type="button" className="btn" onClick={() => setAdding({ forNew: false })}><IcPlus />Thêm câu</button>
          <span className="tc-pop">
            <button type="button" className="btn" aria-haspopup="menu" aria-expanded={menu === 'more'} aria-label="Thao tác khác với bộ này" onClick={() => toggle('more')}>⋯</button>
            {menu === 'more' && (
              <span className="more-menu" role="menu">
                <button type="button" role="menuitem" onClick={() => { setMenu(null); setRen(deck.name); }}>Đổi tên bộ</button>
                <button type="button" role="menuitem" onClick={() => { setMenu(null); go({ screen: 'bank' }); }}>Thêm câu từ Ngân hàng</button>
                {isDesktop() && n > 0 && <>
                  <button type="button" role="menuitem" onClick={() => { setMenu(null); void pdfOut(deck, false); }}>Xuất PDF trình chiếu…</button>
                  <button type="button" role="menuitem" onClick={() => { setMenu(null); void pdfOut(deck, true); }}>Xuất PDF kèm lời giải…</button>
                </>}
                <button type="button" role="menuitem" className="danger" onClick={() => { setMenu(null); setAskDel(true); }}>Xoá bộ này…</button>
              </span>
            )}
          </span>
          <button type="button" className="btn btn-accent" disabled={!n} onClick={() => setPlaying(cur)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M6 4v16l14-8Z" /></svg>Chiếu <kbd>F5</kbd>
          </button>
        </>}
      </header>

      {askDel && deck && (
        <div className="note warn sl2-del tc-del" role="alert"><div className="note-body">
          <span>Xoá hẳn bộ “{deck.name}”? Các câu trong ngân hàng không bị ảnh hưởng.</span>
          <span className="head-actions"><button type="button" className="btn btn-sm btn-ghost" onClick={() => setAskDel(false)}>Không</button><button type="button" className="btn btn-sm danger" onClick={() => { setAskDel(false); setCur(0); void run(() => deleteDeck(deck.id), `Đã xoá bộ “${deck.name}”.`); }}>Xoá bộ</button></span>
        </div></div>
      )}

      {!deck ? (
        <main className="tc-empty dt-sl"><div className="sl2-hero">
          <h2>Tạo bộ trình chiếu đầu tiên</h2>
          <p>Chọn cách đưa câu hỏi vào. Câu hiện theo đúng thứ tự, chiếu toàn màn hình bằng phím F5.</p>
          <div className="sl2-ways">
            <button type="button" onClick={() => setAdding({ forNew: true })}><b>Dán mã LaTeX</b><span>Các khối \begin&#123;ex&#125;…\end&#123;ex&#125;</span></button>
            <button type="button" onClick={() => setAdding({ forNew: true })}><b>Mở tệp .tex</b><span>Một hoặc nhiều tệp đề</span></button>
            <button type="button" onClick={() => go({ screen: 'bank' })}><b>Chọn ở Ngân hàng</b><span>Tick câu rồi bấm Trình chiếu</span></button>
          </div>
        </div></main>
      ) : !item || !p ? (
        <main className="tc-empty dt-sl"><div className="sl2-hero">
          <h2>Bộ này chưa có câu nào</h2>
          <div className="sl2-ways">
            <button type="button" onClick={() => setAdding({ forNew: false })}><b>Dán LaTeX hoặc mở .tex</b><span>Câu vào theo đúng thứ tự</span></button>
            <button type="button" onClick={() => go({ screen: 'bank' })}><b>Chọn ở Ngân hàng</b><span>Tick câu → Trình chiếu → Thêm vào bộ</span></button>
          </div>
        </div></main>
      ) : (
        <div className="tc-body">
          <ol className="tc-list" aria-label="Các slide">
            {deck.items.map((it, k) => <Thumb key={`${deck.id}-${k}-${it.latex.length}-${it.uid ?? ''}`} item={it} k={k} on={k === cur} theme={opts.theme} onPick={setCur} onPlay={setPlaying} />)}
          </ol>
          <section className="tc-stage" aria-label={`Câu ${cur + 1}`}>
            <div className="tc-area">
              <div className={`tc-slide tc-nen ${opts.theme}`} key={`${deck.id}-${cur}`} tabIndex={0} role="group" aria-label="Slide xem trước" onDoubleClick={() => setPlaying(cur)}><SlideCard p={p} n={cur + 1} raw={item.latex} /></div>
            </div>
            <div className="tc-note">
              <div className="tc-note-h"><b>Ghi chú cho giáo viên</b><span>Chỉ hiện ở đây, không chiếu lên</span></div>
              <div className="tc-note-b">
                {ans && <span className="tc-ans">Đáp án <Tex src={ans} defs={p.defs} /></span>}
                {p.solution ? <Tex as="div" className="q" src={p.solution} defs={p.defs} /> : <span className="tc-none">Câu này chưa có lời giải</span>}
              </div>
            </div>
            <div className="tc-ctl">
              <button type="button" className="tc-ic" disabled={cur === 0} onClick={() => setCur(cur - 1)} aria-label="Câu trước" title="Câu trước (←)">‹</button>
              <b>{cur + 1} / {n}</b>
              <button type="button" className="tc-ic" disabled={cur === n - 1} onClick={() => setCur(cur + 1)} aria-label="Câu sau" title="Câu sau (→)">›</button>
              <span className="tc-sep" />
              <button type="button" className="tc-ic" disabled={cur === 0} onClick={() => move(-1)} aria-label="Đưa câu này lên trước" title="Đưa lên trước">↑</button>
              <button type="button" className="tc-ic" disabled={cur === n - 1} onClick={() => move(1)} aria-label="Đưa câu này ra sau" title="Đưa ra sau">↓</button>
              <button type="button" className="tc-ic danger" onClick={() => void change(() => removeItem(deck.id, cur))} aria-label="Bỏ câu này khỏi bộ" title="Bỏ khỏi bộ (câu trong ngân hàng không bị xoá)">✕</button>
              <span className="fx-sp" />
              <span className="tc-wide">{set2}</span>
              <span className="seg" role="group" aria-label="Nền khi chiếu">
                <button type="button" aria-pressed={opts.theme === 'dark'} title="Cho phòng tối, TV" onClick={() => setOpts({ ...opts, theme: 'dark' })}>Tối</button>
                <button type="button" aria-pressed={opts.theme === 'light'} title="Cho máy chiếu ở phòng sáng" onClick={() => setOpts({ ...opts, theme: 'light' })}>Sáng</button>
              </span>
              <span className="tc-pop">
                <button type="button" className="btn btn-sm" aria-expanded={menu === 'opts'} onClick={() => toggle('opts')}>Tuỳ chọn</button>
                {menu === 'opts' && (
                  <div className="more-menu tc-opts">
                    <span className="tc-narrow">{set2}</span>
                    <Switch on={opts.autoAnswer} disabled={!opts.countdown} label="Hết giờ tự hiện đáp án" hint={opts.countdown ? undefined : 'Cần bật Đếm giờ'} onChange={(v) => setOpts({ ...opts, autoAnswer: v })} />
                    <Switch on={opts.shuffle} label="Trộn thứ tự câu" hint="Câu đang chọn chiếu đầu, bộ đã lưu không đổi" onChange={(v) => setOpts({ ...opts, shuffle: v })} />
                    <b className="tc-h">Thời gian mỗi câu</b>
                    <div className="sl2-secs">
                      {(['tn', 'ds', 'tln', 'tl'] as const).map((t) => (
                        <label key={t}><span>{TYPE_SHORT[t]}</span><input className="xl-in" type="number" min={5} max={3600} step={5} value={opts.secs[t]} onChange={(e) => setOpts({ ...opts, secs: { ...opts.secs, [t]: Math.max(5, Math.min(3600, Number(e.target.value) || 5)) } })} /><small>giây</small></label>
                      ))}
                    </div>
                    <small className="tc-sum">Cả bộ khoảng {Math.max(1, Math.round(secs / 60))} phút</small>
                    <div className="sl2-keys">
                      <b className="tc-h">Phím tắt khi chiếu</b>
                      <dl>
                        <div><dt><kbd>←</kbd> <kbd>→</kbd></dt><dd>Chuyển câu</dd></div>
                        <div><dt><kbd>Space</kbd></dt><dd>Hiện / ẩn đáp án</dd></div>
                        <div><dt><kbd>G</kbd></dt><dd>Lời giải</dd></div>
                        <div><dt><kbd>T</kbd></dt><dd>Đồng hồ</dd></div>
                        <div><dt><kbd>F</kbd></dt><dd>Toàn màn hình</dd></div>
                        <div><dt><kbd>+</kbd> <kbd>−</kbd></dt><dd>Cỡ chữ</dd></div>
                        <div><dt><kbd>Esc</kbd></dt><dd>Thoát</dd></div>
                      </dl>
                    </div>
                  </div>
                )}
              </span>
            </div>
          </section>
        </div>
      )}

      {adding && <AddDialog deck={adding.forNew ? null : deck ?? null} onClose={() => setAdding(null)} onDone={(id, m) => { setAdding(null); if (id) pickDeck(id); toast(m); }} onBank={() => { setAdding(null); go({ screen: 'bank' }); }} />}
      {playing !== null && deck && <SlideShow title={deck.name} items={deck.items} opts={opts} start={playing} onClose={(last) => { setPlaying(null); setCur(last); }} />}
    </div>
  );
}

/** Hộp "Thêm câu": dán LaTeX hoặc mở tệp .tex; tách các khối \begin{ex}…\end{ex} theo đúng thứ tự. */
function AddDialog({ deck, onClose, onDone, onBank }: { deck: Deck | null; onClose(): void; onDone(id: string | null, m: string): void; onBank(): void }) {
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fileIn = useRef<HTMLInputElement>(null);
  const found = useMemo(() => splitExBlocks(text), [text]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }; window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true); }, [onClose]);
  const openTex = async (files: FileList | null) => {
    if (!files?.length) return;
    const texts = await Promise.all([...files].map((f) => f.text()));
    setText((p) => [p, ...texts].filter((x) => x.trim()).join('\n\n'));
    if (!name) setName(files[0].name.replace(/\.[^.]+$/, ''));
  };
  const save = async () => {
    if (!found.length) return;
    setBusy(true); setErr(null);
    try {
      const items = found.map((latex) => ({ latex }));
      if (deck) { const r = await addToDeck(deck.id, items); onDone(null, `Đã thêm ${r.added} câu vào “${deck.name}”${r.skipped ? `; bỏ qua ${r.skipped} câu đã có (hoặc quá 300 câu)` : ''}.`); }
      else { const d = await createDeck(name.trim() || `Bộ mới ${dateVi(Date.now())}`, items); onDone(d.id, `Đã tạo bộ “${d.name}” với ${d.items.length} câu.`); }
    } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <div className="cfm-scrim" onClick={() => { if (!busy) onClose(); }} />
      <div className="cfm sl2-add" role="dialog" aria-modal="true" aria-label={deck ? `Thêm câu vào “${deck.name}”` : 'Bộ trình chiếu mới'}>
        <h3>{deck ? <>Thêm câu vào “{deck.name}”</> : 'Bộ trình chiếu mới'}</h3>
        <div className="cfm-body">
          {!deck && <label className="sl2-name">Tên bộ<input className="xl-in" value={name} maxLength={120} placeholder="vd: Ôn tập Cực trị · 12A3" onChange={(e) => setName(e.target.value)} autoFocus /></label>}
          <textarea className="xl-in" value={text} spellCheck={false} rows={10} aria-label="Mã LaTeX các câu" autoFocus={!!deck}
            placeholder={'Dán các khối câu hỏi vào đây, ví dụ:\n\\begin{ex}\n  Hàm số y = x^3 - 3x đạt cực đại tại\n  \\choice{x=1}{\\True x=-1}{x=3}{x=0}\n\\end{ex}'}
            onChange={(e) => setText(e.target.value)} />
          <div className="sl2-add-r">
            <input ref={fileIn} type="file" accept=".tex,.txt" multiple hidden onChange={(e) => { void openTex(e.target.files); e.target.value = ''; }} />
            <button type="button" className="btn btn-sm" onClick={() => fileIn.current?.click()}>Mở tệp .tex…</button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={onBank}>Chọn ở Ngân hàng →</button>
            <span className={`sl2-found${text.trim() && !found.length ? ' bad' : ''}`}>{!text.trim() ? '' : found.length ? `Tìm thấy ${found.length} câu` : 'Chưa thấy khối \\begin{ex}…\\end{ex}'}</span>
          </div>
          {err && <p className="te-bad" role="alert">{err}</p>}
        </div>
        <div className="cfm-acts">
          <button type="button" className="btn" disabled={busy} onClick={onClose}>Huỷ</button>
          <button type="button" className="btn btn-accent" disabled={busy || !found.length} onClick={() => void save()}>{deck ? `Thêm ${found.length || ''} câu` : `Tạo bộ${found.length ? ` (${found.length} câu)` : ''}`}</button>
        </div>
      </div>
    </>
  );
}
