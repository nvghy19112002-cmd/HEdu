// Trình chiếu câu hỏi: hộp chọn (chiếu ngay / lưu thành bộ / thêm vào bộ / các bộ đã lưu), một slide (SlideCard) và màn chiếu toàn màn hình.
// Phím: ← → chuyển câu · Space/Enter hiện đáp án · G lời giải · T bấm giờ · F toàn màn hình · + − cỡ chữ · Shift ↑ ↓ cuộn câu dài · Esc thoát.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { parseExTest, type ParsedQuestion } from '../lib/extest';
import { addToDeck, createDeck, deleteDeck, loadDecks, renameDeck, useDecks, type DeckItem } from '../lib/slidedeck';
import { answerText, bestFit, clampZoom, clock, closeSlides, DEFAULT_PLAY, loadPlayOpts, shuffled, useSlideRequest, ZOOM_DEFAULT, ZOOM_MAX, ZOOM_MIN, ZOOM_STEP, type PlayOpts } from '../lib/slideshow';
import { QuestionView } from './QuestionView';

const ZKEY = 'hedu.slides.zoom';
const readZoom = () => { try { const v = Number(localStorage.getItem(ZKEY)); return v ? clampZoom(v) : ZOOM_DEFAULT; } catch { return ZOOM_DEFAULT; } };
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Bề rộng quy ước của một slide (px). Slide luôn dựng ở cỡ này rồi phóng/thu theo khung, nên lúc xem trước và lúc chiếu giống hệt nhau. */
const SLIDE_W = 1000;
/** Chỗ chừa sẵn cho ô đáp án của câu trả lời ngắn, để lúc hiện ra không phải cuộn. */
const SHORT_H = 100;
/**
 * Chọn cỡ chữ to nhất để đề và phương án nằm trọn trong khung, đo thật trên màn hình; hình vẽ được thu tới 70% trước khi thu chữ,
 * chữ đã ở mức nhỏ nhất mà vẫn dài thì hình thu tiếp tới 45%, còn dài nữa thì cuộn. Đáp án ngắn và lời giải không làm chữ của đề đổi cỡ.
 */
function fitCard(card: HTMLElement, inner: HTMLElement, k: number, short: boolean) {
  const frame = card.closest('.tc-scene, .tc-slide'), pad = card.parentElement;
  if (!frame || !pad || !card.clientWidth) return;
  const cs = getComputedStyle(pad), px = card.getBoundingClientRect().width / card.clientWidth, base = card.clientWidth / SLIDE_W;
  const room = frame.getBoundingClientRect().height - (parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)) * px;
  const extra = [...card.querySelectorAll<HTMLElement>('.ans-box, .sol')];
  const fig = (s: number) => card.style.setProperty('--tc-fig', String(s));
  const zoom = (z: number) => { inner.style.zoom = String(base * z); };
  const fits = (z: number) => inner.getBoundingClientRect().height + (short ? SHORT_H * base * z * px : 0) <= room + 1;
  extra.forEach((x) => { x.style.display = 'none'; });
  fig(0.7);
  const z = bestFit((v) => { zoom(v); return fits(v); });
  zoom(z);
  if (card.querySelector('.fig-svg')) for (let s = 100; s >= 45; s -= 5) { fig(s / 100); if (fits(z)) break; }
  extra.forEach((x) => { x.style.display = ''; });
  zoom(z * k);
}
/** Một slide: "Câu n", đề, đáp án, lời giải. `k` là hệ số cỡ chữ (nút A−/A+). Màu lấy từ lớp .tc-nen bao ngoài. */
export function SlideCard({ p, n, raw, ans = false, sol = false, k = 1 }: { p: ParsedQuestion; n: number; raw: string; ans?: boolean; sol?: boolean; k?: number }) {
  const box = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current, x = inner.current;
    if (!el || !x) return;
    const fit = () => fitCard(el, x, k, p.type === 'tln');
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el); // hình dịch xong hay phông chữ nạp xong đều làm khung đổi chiều cao
    const frame = el.closest('.tc-scene, .tc-slide');
    if (frame) ro.observe(frame);
    return () => ro.disconnect();
  }, [p, k]);
  return (
    <div className="tc-card" ref={box}>
      <div ref={inner}>
        <div className="tc-no">Câu {n}</div>
        <QuestionView p={p} raw={raw} showAnswer={ans} showSolution={sol} />
      </div>
    </div>
  );
}

export function SlideShow({ title, items: items0, onClose, opts, start }: { title: string; items: DeckItem[]; /** `last`: câu đang chiếu lúc thoát, tính theo thứ tự trong bộ */ onClose(last: number): void; /** bắt đầu từ câu thứ mấy (từ 0) */ start?: number; /** cách chiếu (đếm ngược, trộn, cho xem lời giải) */ opts?: PlayOpts }) {
  const o = opts ?? DEFAULT_PLAY;
  // trộn một lần lúc bắt đầu chiếu; bộ đã lưu không đổi. Có câu đang chọn thì câu đó chiếu đầu, các câu còn lại trộn.
  const items = useMemo(() => {
    if (!o.shuffle) return items0;
    const first = start === undefined ? undefined : items0[start];
    return first ? [first, ...shuffled(items0.filter((x) => x !== first))] : shuffled(items0);
  }, [items0]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(() => (o.shuffle ? 0 : Math.max(0, Math.min(start ?? 0, items0.length - 1))));
  const [slideAt, setSlideAt] = useState(() => Date.now());
  const [ans, setAns] = useState(false);
  const [sol, setSol] = useState(false);
  const [zoom, setZoom] = useState(readZoom);
  const [timer, setTimer] = useState<number | null>(null); // mốc bắt đầu (ms) hoặc tắt
  const [now, setNow] = useState(Date.now());
  const root = useRef<HTMLDivElement>(null);
  // thanh điều khiển tự ẩn khi không rê chuột 2,5 giây
  const [idle, setIdle] = useState(false);
  const idleT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wake = () => { setIdle(false); if (idleT.current) clearTimeout(idleT.current); idleT.current = setTimeout(() => setIdle(true), 2500); };
  useEffect(() => { wake(); return () => { if (idleT.current) clearTimeout(idleT.current); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const n = items.length;
  const p = useMemo(() => (items[i] ? parseExTest(items[i].latex) : null), [items, i]);

  const hasAns = !!p && !!answerText(p), hasSol = !!p?.solution;
  const scene = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false); // câu dài: phía dưới còn chữ chưa thấy
  const [isFull, setIsFull] = useState(false);
  useEffect(() => { const f = () => setIsFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  const seeMore = () => { const s = scene.current; if (s) setMore(s.scrollHeight - s.clientHeight - s.scrollTop > s.clientHeight * 0.04); };
  useEffect(() => {
    const s = scene.current, card = s?.querySelector('.tc-card');
    if (!s || !card) { setMore(false); return; }
    const ro = new ResizeObserver(seeMore);
    ro.observe(s); ro.observe(card);
    return () => ro.disconnect();
  }, [i, p]);
  const scroll = (d: 1 | -1) => scene.current?.scrollBy({ top: d * scene.current.clientHeight * 0.7, behavior: 'smooth' });
  // hiện đáp án hoặc lời giải mà nằm khuất phía dưới thì cuộn tới
  useEffect(() => {
    if (ans) scene.current?.querySelector('.ans-box, .opt.right, .tf li:last-child')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [ans]);
  useEffect(() => { if (sol) scene.current?.querySelector('.sol')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [sol]);

  const go = (k: number) => { const j = Math.min(n - 1, Math.max(0, k)); if (j !== i) { setI(j); setAns(false); setSol(false); setSlideAt(Date.now()); setNow(Date.now()); } };
  const limit = o.countdown && p ? o.secs[p.type] : null;
  const left = limit === null ? null : Math.max(0, Math.ceil(limit - (now - slideAt) / 1000));
  const setZ = (z: number) => { const v = clampZoom(z); setZoom(v); try { localStorage.setItem(ZKEY, String(v)); } catch { /* tiện lợi */ } };
  const full = () => { const el = root.current; if (!document.fullscreenElement) void el?.requestFullscreen?.().catch(() => undefined); else void document.exitFullscreen().catch(() => undefined); };
  const close = () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); onClose(Math.max(0, items0.indexOf(items[i]))); };

  useEffect(() => { root.current?.focus(); }, []);
  const watch = () => { setTimer((x) => (x === null ? Date.now() : null)); setNow(Date.now()); };
  useEffect(() => { if (timer === null && !o.countdown) return; const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, [timer, o.countdown]);
  // hết giờ: tự hiện đáp án (nếu bật)
  useEffect(() => { if (left === 0 && o.autoAnswer && !ans) setAns(true); }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const key = e.key;
      const map: Record<string, () => void> = {
        ArrowRight: () => go(i + 1), PageDown: () => go(i + 1), ArrowDown: () => go(i + 1),
        ArrowLeft: () => go(i - 1), PageUp: () => go(i - 1), ArrowUp: () => go(i - 1),
        Home: () => go(0), End: () => go(n - 1),
        ' ': () => setAns((a) => !a), Enter: () => setAns((a) => !a),
        g: () => { if (o.allowSolution) setSol((s) => !s); }, G: () => { if (o.allowSolution) setSol((s) => !s); },
        t: watch, T: watch,
        f: full, F: full,
        '+': () => setZ(zoom + ZOOM_STEP), '=': () => setZ(zoom + ZOOM_STEP), '-': () => setZ(zoom - ZOOM_STEP),
        Escape: close,
      };
      const f = e.shiftKey && key === 'ArrowDown' ? () => scroll(1) : e.shiftKey && key === 'ArrowUp' ? () => scroll(-1) : map[key];
      if (!f || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); e.stopPropagation(); f();
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });

  return (
    <div className={`tc-full tc-nen ${o.theme}${idle ? ' idle' : ''}`} ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Trình chiếu: ${title}`} onMouseMove={wake}>
      {limit !== null && left !== null && <div className="tc-time" aria-hidden="true"><i className={left <= 10 ? 'warn' : undefined} style={{ width: `${(left / limit) * 100}%` }} /></div>}
      <div className="tc-scene" key={i} ref={scene} onScroll={seeMore} onClick={(e) => { if ((e.target as HTMLElement).closest('button, a, input')) return; go(i + 1); }}>
        <div className="tc-fw">
          {p ? <SlideCard p={p} n={i + 1} raw={items[i].latex} ans={ans} sol={sol} k={zoom / ZOOM_DEFAULT} /> : <p>Bộ này chưa có câu nào.</p>}
        </div>
      </div>
      <div className="tc-bar">
        <span className="tc-pos" aria-live="polite">Câu {n ? i + 1 : 0} / {n}</span>
        {left !== null && <span className={`tc-clock${left <= 10 ? ' warn' : ''}`} role="timer" title="Thời gian còn lại của câu này">{left ? clock(left) : 'Hết giờ'}</span>}
        {timer !== null && <span className="tc-clock up" role="timer" title="Bấm giờ, bắt đầu từ lúc bấm T"><small>Đã qua</small>{clock((now - timer) / 1000)}</span>}
        {more && <button type="button" className="tc-more" title="Cuộn xuống (Shift ↓)" onClick={() => scroll(1)}>Còn nữa ↓</button>}
        <span className="tc-acts">
          <span className="tc-g">
            <button type="button" onClick={() => go(i - 1)} disabled={i === 0} title="Câu trước (←)">‹ Trước</button>
            <button type="button" onClick={() => go(i + 1)} disabled={i >= n - 1} title="Câu sau (→)">Sau ›</button>
          </span>
          <span className="tc-g">
            <button type="button" aria-pressed={ans} disabled={!hasAns} title={hasAns ? 'Hiện hoặc ẩn đáp án (Space)' : 'Câu này không có đáp án'} onClick={() => setAns((a) => !a)}>Đáp án <kbd>Space</kbd></button>
            {o.allowSolution && <button type="button" aria-pressed={sol} disabled={!hasSol} title={hasSol ? 'Hiện hoặc ẩn lời giải (G)' : 'Câu này chưa có lời giải'} onClick={() => setSol((s) => !s)}>Lời giải <kbd>G</kbd></button>}
          </span>
          <span className="tc-g">
            <button type="button" aria-pressed={timer !== null} title="Bật hoặc tắt bấm giờ (T)" onClick={watch}>Bấm giờ <kbd>T</kbd></button>
            <button type="button" onClick={() => setZ(zoom - ZOOM_STEP)} disabled={zoom <= ZOOM_MIN} title="Chữ nhỏ hơn (−)" aria-label="Chữ nhỏ hơn">A−</button>
            <button type="button" onClick={() => setZ(zoom + ZOOM_STEP)} disabled={zoom >= ZOOM_MAX} title="Chữ to hơn (+)" aria-label="Chữ to hơn">A+</button>
            <button type="button" aria-pressed={isFull} title="Bật hoặc tắt toàn màn hình (F)" onClick={full}>Toàn màn hình <kbd>F</kbd></button>
          </span>
          <button type="button" onClick={close} title="Thoát (Esc)">Thoát <kbd>Esc</kbd></button>
        </span>
      </div>
    </div>
  );
}

/** Hộp "Trình chiếu": chiếu ngay các câu vừa chọn, lưu thành bộ, thêm vào bộ có sẵn, hoặc mở một bộ đã lưu. */
function SlideDialog({ source, items, onPlay }: { source: string; items: DeckItem[]; onPlay(title: string, items: DeckItem[]): void }) {
  const decks = useDecks();
  const [name, setName] = useState(source);
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ren, setRen] = useState<{ id: string; name: string } | null>(null);
  const [askDel, setAskDel] = useState<string | null>(null);
  useEffect(() => { void loadDecks(); }, []);
  useEffect(() => { if (!target && decks[0]) setTarget(decks[0].id); }, [decks, target]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); closeSlides(); } };
    document.addEventListener('keydown', k, true);
    return () => document.removeEventListener('keydown', k, true);
  }, []);
  const run = async (f: () => Promise<string>) => { setBusy(true); setErr(null); setNote(null); try { setNote(await f()); } catch (e) { setErr(msg(e)); } finally { setBusy(false); } };

  return (
    <>
      <div className="cfm-scrim" onClick={() => { if (!busy) closeSlides(); }} />
      <div className="cfm sld-dlg" role="dialog" aria-modal="true" aria-label="Trình chiếu câu hỏi">
        <h3>Trình chiếu câu hỏi</h3>
        <div className="cfm-body">
          {items.length > 0 && (
            <div className="fb-rowbox">
              <b>{items.length} câu từ {source}</b>
              <div className="sld-row"><button type="button" className="btn btn-dark" autoFocus onClick={() => onPlay(source, items)}>Chiếu ngay</button></div>
              <div className="sld-row">
                <input className="xl-in" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} aria-label="Tên bộ mới" placeholder="Tên bộ trình chiếu" />
                <button type="button" className="btn btn-sm" disabled={busy || !name.trim()} onClick={() => void run(async () => { const d = await createDeck(name, items); return `Đã lưu bộ “${d.name}” (${d.items.length} câu).`; })}>Lưu thành bộ mới</button>
              </div>
              {decks.length > 0 && (
                <div className="sld-row">
                  <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Bộ có sẵn">{decks.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.items.length} câu)</option>)}</select>
                  <button type="button" className="btn btn-sm" disabled={busy || !target} onClick={() => void run(async () => { const r = await addToDeck(target, items); return `Đã thêm ${r.added} câu${r.skipped ? `, bỏ qua ${r.skipped} câu đã có (hoặc quá 300 câu)` : ''}.`; })}>Thêm vào bộ này</button>
                </div>
              )}
            </div>
          )}
          {note && <p className="okmark" role="status">{note}</p>}
          {err && <p className="te-bad" role="alert">{err}</p>}
          <b className="sld-h">Bộ đã lưu</b>
          {decks.length === 0 ? <p className="sys-hint">Chưa có bộ nào. Chọn câu ở Ngân hàng, Thư viện đề hoặc Soạn TeX rồi bấm Trình chiếu để lưu.</p> : (
            <ul className="sld-list">
              {decks.map((d) => (
                <li key={d.id}>
                  {ren?.id === d.id ? (
                    <span className="sld-row">
                      <input className="xl-in" value={ren.name} autoFocus maxLength={120} onChange={(e) => setRen({ id: d.id, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') void run(async () => { await renameDeck(d.id, ren.name); setRen(null); return 'Đã đổi tên.'; }); }} aria-label="Tên mới" />
                      <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void run(async () => { await renameDeck(d.id, ren.name); setRen(null); return 'Đã đổi tên.'; })}>Lưu</button>
                      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setRen(null)}>Huỷ</button>
                    </span>
                  ) : (
                    <>
                      <span className="sld-name"><b>{d.name}</b> <small>{d.items.length} câu · {new Date(d.updatedAt).toLocaleDateString('vi-VN')}</small></span>
                      <button type="button" className="btn btn-sm btn-dark" disabled={!d.items.length} onClick={() => onPlay(d.name, d.items)}>Chiếu</button>
                      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setRen({ id: d.id, name: d.name })}>Đổi tên</button>
                      {askDel === d.id
                        ? <><button type="button" className="btn btn-sm danger" disabled={busy} onClick={() => void run(async () => { await deleteDeck(d.id); setAskDel(null); return `Đã xoá bộ “${d.name}”.`; })}>Xoá hẳn</button><button type="button" className="btn btn-sm btn-ghost" onClick={() => setAskDel(null)}>Không</button></>
                        : <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAskDel(d.id)}>Xoá…</button>}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="sys-hint">Bộ trình chiếu chụp lại nội dung câu lúc lưu; sửa câu ở ngân hàng sau đó không làm đổi bộ. Xoá bộ không xoá câu nào trong ngân hàng.</p>
        </div>
        <div className="cfm-acts"><button type="button" className="btn" onClick={closeSlides} disabled={busy}>Đóng</button></div>
      </div>
    </>
  );
}

/** Gắn một lần ở App: hiện hộp Trình chiếu khi có màn gọi openSlides(). */
export function SlideHost() {
  const req = useSlideRequest();
  const [play, setPlay] = useState<{ title: string; items: DeckItem[] } | null>(null);
  useEffect(() => { if (!req) setPlay(null); }, [req]);
  if (!req) return null;
  if (play) return <SlideShow title={play.title} items={play.items} opts={loadPlayOpts()} onClose={() => setPlay(null)} />;
  return <SlideDialog source={req.source} items={req.items} onPlay={(title, items) => setPlay({ title, items })} />;
}
