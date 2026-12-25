// Màn "Đọc đề": PDF hoặc ảnh ⇒ câu ex_test, bảy bước, lưu thành dự án trên máy.
// Bước 1 Nguồn nằm ở danh sách dự án; các bước sau ở components/docde. Gọi AI ở lib/docde/chay.ts, lần nào cũng hỏi trước.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app-context';
import { AiConsentDialog, type AiSendPlan } from '../components/AiConsentDialog';
import { ask } from '../components/Ask';
import { BoCuc } from '../components/docde/BoCuc';
import { Chep } from '../components/docde/Chep';
import { DungHinh } from '../components/docde/DungHinh';
import { Khoa } from '../components/docde/Khoa';
import { Xuat } from '../components/docde/Xuat';
import { aiKeyStatus } from '../lib/ai/client';
import { DOC_DE_MODEL, loadAiPrefs } from '../lib/ai/prefs';
import { initProfiles } from '../lib/ai/profiles';
import { parsePageRange } from '../lib/ai/tasks/ocrtrang';
import { useCtxHidden } from '../lib/ctxcol';
import { anhJpeg, docTrang, trangPdf } from '../lib/docde/anh';
import { cacLo, chayBoCuc, chayChep, chayHinh, chayKhoa, chayLuotHai, loDaDoi, modelHai, nguonKhoa } from '../lib/docde/chay';
import { canXem, type Muc } from '../lib/docde/ghep';
import { dong, dungChay, mo, sua, useKho } from '../lib/docde/kho';
import { newProject, parseProject, STEPS, type Project } from '../lib/docde/project';
import { invoke, isDesktop, listen } from '../lib/platform';

const chu = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function DocDeScreen() {
  const { p } = useKho();
  return p ? <DuAn key={p.id} p={p} /> : <DanhSach />;
}

// ---------------- danh sách dự án, bước 1 Nguồn ----------------
type Tep = { name: string; lay(): Promise<ArrayBuffer> };
const LOAI = /\.(pdf|png|jpe?g|webp)$/i;

function DanhSach() {
  const { toast } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [list, setList] = useState<Project[] | null>(null);
  const [busy, setBusy] = useState(''), [range, setRange] = useState(''), [over, setOver] = useState(false);
  const reload = useCallback(() => {
    if (!isDesktop()) { setList([]); return; }
    invoke<{ id: string; state: string }[]>('ocr_proj_list').then((l) => setList(l.map((x) => parseProject(x.state)).filter((x): x is Project => !!x)), (e) => { setList([]); toast(chu(e)); });
  }, [toast]);
  useEffect(reload, [reload]);

  async function tao(tep: Tep[]) {
    const ds = tep.filter((f) => LOAI.test(f.name));
    if (busy) return;
    if (!isDesktop()) { toast('Chỉ có trong bản cài trên Windows.'); return; }
    if (!ds.length) { toast('Không thấy tệp PDF hoặc ảnh (PNG, JPG, WebP) nào.'); return; }
    const p = newProject(ds[0].name.replace(/\.[^.]+$/, ''), DOC_DE_MODEL);
    const them = async (file: string, no: number, b64: string) => { const n = p.pages.length + 1; await invoke('ocr_proj_save_page', { id: p.id, page: String(n), b64 }); p.pages.push({ n, file, no, kieu: 'de', trangThai: 'cho' }); };
    try {
      for (const f of ds) {
        let name = f.name;
        for (let i = 2; p.files.some((x) => x.name === name); i++) name = f.name.replace(/(\.[^.]+)$/, ` (${i})$1`);
        setBusy(`Đang mở ${name}…`);
        const buf = await f.lay(), truoc = p.pages.length;
        if (/\.pdf$/i.test(name)) await trangPdf(buf, (total) => {
          const nos = parsePageRange(ds.length === 1 ? range : '', total);
          if (!nos) throw new Error(`Ô Trang ghi "${range}" không hợp với tệp có ${total} trang. Ví dụ đúng: 1-3, 5.`);
          return nos;
        }, async (no, b64, i, n) => { setBusy(`${name}: trang ${i + 1}/${n}`); await them(name, no, b64); });
        else await them(name, 1, await anhJpeg(new Blob([buf])));
        p.files.push({ name, pages: p.pages.length - truoc });
      }
      p.step = p.xa = 1;
      await invoke('ocr_proj_save', { id: p.id, json: JSON.stringify(p) });
      mo(p);
    } catch (e) { void invoke('ocr_proj_delete', { id: p.id }).catch(() => undefined); toast(`Không tạo được dự án: ${chu(e)}`); } finally { setBusy(''); }
  }
  const tuDuong = async (paths: string[]) => { try { const l = await invoke<string[]>('ocr_src_list', { paths }); await tao(l.map((x) => ({ name: x.split(/[\\/]/).pop()!, lay: () => invoke<ArrayBuffer>('ocr_src_read', { path: x }) }))); } catch (e) { toast(chu(e)); } };
  const thuMuc = async () => { const d = await window.__TAURI__?.dialog?.open?.({ title: 'Chọn thư mục có tệp PDF hoặc ảnh đề', directory: true, multiple: false }); if (typeof d === 'string') await tuDuong([d]); };
  const tuFile = (fs: File[]) => tao(fs.map((f, i) => ({ name: LOAI.test(f.name) ? f.name : `anh-dan-${i + 1}.png`, lay: () => f.arrayBuffer() })));
  const nhan = useRef(tuDuong); nhan.current = tuDuong;
  useEffect(() => { // cửa sổ Tauri nhận tệp kéo thả thay cho trang, nên phải nghe sự kiện của nó
    if (!isDesktop()) return;
    const offs = [listen('tauri://drag-enter', () => setOver(true)), listen('tauri://drag-leave', () => setOver(false)), listen<{ paths?: string[] }>('tauri://drag-drop', (x) => { setOver(false); if (x?.paths?.length) void nhan.current(x.paths); })];
    return () => { for (const o of offs) void o.then((f) => f()).catch(() => undefined); };
  }, []);
  useEffect(() => {
    const h = (e: ClipboardEvent) => { const fs = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/')); if (fs.length) { e.preventDefault(); void tuFile(fs); } };
    window.addEventListener('paste', h); return () => window.removeEventListener('paste', h);
  });
  const xoa = async (x: Project) => { if (await ask({ title: `Xoá dự án “${x.name}”?`, text: 'Ảnh trang, bố cục và các câu đã chép của dự án này sẽ mất hẳn. Câu đã nhập vào Ngân hàng và đề đã lưu ở Thư viện không bị ảnh hưởng.', ok: 'Xoá dự án', danger: true })) invoke('ocr_proj_delete', { id: x.id }).then(reload, (e) => toast(chu(e))); };

  return (
    <div className="dd-wrap">
      <header className="page-head te-head dt-head"><div className="te-title"><h1>Đọc đề</h1></div></header>
      <div className="dd-list">
        <div className={`ocr-drop${over ? ' over' : ''}`}>
          <div><b>{busy || 'Kéo thả PDF, ảnh hoặc cả thư mục đề vào đây, hoặc bấm Ctrl+V để dán ảnh chụp'}</b><span>Mỗi lần thả là một dự án lưu trên máy, tắt app vẫn làm tiếp được. Thả nhiều tệp thì mỗi PDF là một đề.</span></div>
          <label className="dd-range"><span>Trang (khi chọn một PDF)</span><input value={range} onChange={(e) => setRange(e.target.value)} placeholder="Tất cả, hoặc 1-3, 5" /></label>
          <button type="button" className="btn" disabled={!!busy} onClick={() => void thuMuc()}>Chọn thư mục…</button>
          <button type="button" className="btn btn-accent" disabled={!!busy} onClick={() => input.current?.click()}>Chọn tệp…</button>
          <input ref={input} type="file" hidden multiple accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={(e) => { void tuFile([...(e.target.files ?? [])]); e.target.value = ''; }} />
        </div>
        {list === null ? <p className="ocr-empty">Đang tải…</p> : list.length > 0 && (
          <table className="dd-table"><thead><tr><th>Dự án</th><th>Tệp, trang</th><th>Tiến độ</th><th>Cần xác minh</th><th>Sửa lần cuối</th><th aria-label="Thao tác" /></tr></thead><tbody>
            {list.map((x) => { const n = canXem(x).length; return (
              <tr key={x.id}>
                <td><b>{x.name}</b></td><td>{x.files.length} tệp, {x.pages.length} trang</td>
                <td><span className="dd-mini" aria-hidden="true">{STEPS.map((s, i) => <i key={s} className={i < x.xa || x.xuat.length ? 'ok' : i === x.xa ? 'run' : ''} />)}</span> {x.xuat.length ? `Đã xuất (${x.chep.cau.length} câu)` : STEPS[x.xa]}</td>
                <td>{n > 0 ? <span className="dd-so">{n}</span> : 0}</td><td>{new Date(x.updatedAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}</td>
                <td className="dd-act"><button type="button" className="btn btn-sm" onClick={() => mo(x)}>Mở</button><button type="button" className="btn btn-sm" aria-label={`Xoá dự án ${x.name}`} onClick={() => void xoa(x)}>Xoá</button></td>
              </tr>); })}
          </tbody></table>
        )}
        <p className="dd-tip">HEdu chỉ chép đúng những gì in trên đề. Đề có bảng đáp án thì gắn theo bảng; không có thì để trống và nhắc ở Cần xác minh, không tự giải.</p>
      </div>
    </div>
  );
}

// ---------------- một dự án ----------------
const CXM_KEY = 'hedu.docde.cxm';
function DuAn({ p }: { p: Project }) {
  const { toast, go } = useApp();
  const { chay, loiLuu } = useKho();
  const [urls, setUrls] = useState<Record<number, string>>({});
  const [plan, setPlan] = useState<{ ai: AiSendPlan; run(): Promise<string> } | null>(null);
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [toi, setToi] = useState<Muc | null>(null);
  const [cxm, setCxm] = useState(() => { try { return (localStorage.getItem(CXM_KEY) ?? (window.innerWidth >= 1500 ? 'mo' : '')) === 'mo'; } catch { return false; } });
  const anRail = useCtxHidden(), prefs = useMemo(() => loadAiPrefs(), []);
  const [modelHinh, setModelHinh] = useState(prefs.proModel), hai = modelHai(p.model);
  const muc = useMemo(() => canXem(p), [p]);

  useEffect(() => { // nạp hồ sơ khoá ở đây: mở app rồi vào thẳng màn này thì chưa màn nào nạp hộ
    void initProfiles().then((s) => (s.active ? aiKeyStatus(s.active) : { hasKey: false })).then((s) => setHasKey(s.hasKey), () => setHasKey(false));
  }, []);
  useEffect(() => {
    let live = true; const made: string[] = [];
    void (async () => { for (const pg of p.pages) { const buf = await docTrang(p.id, pg.n); if (!live) return; const u = URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' })); made.push(u); setUrls((m) => ({ ...m, [pg.n]: u })); } })().catch((e) => toast(`Không đọc được ảnh trang: ${chu(e)}`));
    return () => { live = false; made.forEach((u) => URL.revokeObjectURL(u)); };
  }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const busy = !!chay, canRun = hasKey === true && prefs.consent && !busy;
  const why = hasKey === false ? 'Chưa có khoá Gemini.' : hasKey && !prefs.consent ? 'Chưa bật cho phép gửi tới AI.' : '';
  const buoc = (i: number) => sua((q) => ({ ...q, step: i, xa: Math.max(q.xa, i) }));
  const den = (m: Muc) => { buoc(m.buoc); setToi({ ...m }); };
  const datCxm = (v: boolean) => { setCxm(v); try { localStorage.setItem(CXM_KEY, v ? 'mo' : 'an'); } catch { /* chỉ mất cách nhìn */ } };
  const hoi = (task: string, model: string, calls: number, gui: string, run: () => Promise<string>) => setPlan({ run, ai: { task, model, questions: 0, calls, hoi: `Gửi ${gui} tới AI?`, nut: 'Gửi', sends: [`${gui} của dự án “${p.name}”`, 'Hướng dẫn chép theo quy tắc ex_test của HEdu'] } });
  const khoanh = async (only?: number) => {
    const co = p.boCuc.khung.filter((k) => only == null || k.page === only).length, n = only ? 1 : p.pages.length;
    if (co && !(await ask({ title: only ? `Khoanh lại trang ${only}?` : 'Khoanh lại tất cả các trang?', text: `${co} khung đang có, kể cả khung đã kéo tay, sẽ được thay bằng khung mới.${p.hinh.length ? ' Hình đã dựng cho các khung đó phải dựng lại.' : ''}`, ok: 'Khoanh lại' }))) return;
    hoi('Khoanh bố cục trang đề', p.model, n, `${n} ảnh trang đề`, () => chayBoCuc(only));
  };
  const chep = async (i?: number) => {
    const doi = loDaDoi(p), ca = i == null || doi, so = ca ? p.chep.cau.length : p.chep.cau.filter((c) => c.lo === i).length;
    if (so && !(await ask({ title: ca ? 'Chép lại tất cả các câu?' : `Chép lại trang ${p.chep.lo[i!].pages.join(', ')}?`, text: `${doi ? 'Bố cục đã đổi nên phải chép lại từ đầu. ' : ''}${so} câu đang có, kể cả chỗ đã sửa tay, sẽ được thay bằng bản mới.`, ok: 'Chép lại' }))) return;
    const l = ca ? cacLo(p) : [p.chep.lo[i!].pages];
    if (!l.length) { toast('Không có trang nào mang loại "Có câu hỏi".'); return; }
    hoi('Chép đề, không giải', p.model, l.length, `${l.flat().length} ảnh trang đề`, () => chayChep(ca ? undefined : i));
  };

  const chung = { p, urls, busy, canRun, toi };
  return (
    <div className="dd-wrap">
      <header className="page-head te-head dt-head dd-top">
        <button type="button" className="btn btn-sm" disabled={busy} title={busy ? 'Đang chạy, bấm Dừng trước' : undefined} onClick={() => void dong()}>‹ Các dự án</button>
        <div className="te-title"><h1>{p.name}</h1></div>
        {chay && <><span className="ocr-run" role="status">{chay.text}</span><button type="button" className="btn btn-sm" disabled={chay.dung} onClick={dungChay}>Dừng</button></>}
        {!busy && why && <span className="dd-why">{why} <button type="button" className="linkbtn" onClick={() => go({ screen: 'system' })}>Mở Cài đặt</button></span>}
        {loiLuu && <span className="dd-why" role="alert">Chưa lưu được dự án: {loiLuu}</span>}
        <button type="button" className="btn btn-sm" aria-pressed={cxm} aria-expanded={cxm} onClick={() => datCxm(!cxm)}>Cần xác minh <b className={muc.length ? 'dd-so' : undefined}>{muc.length}</b></button>
      </header>
      <div className={`dd-split${anRail ? ' an-rail' : ''}${cxm ? ' co-cxm' : ''}${p.step === 1 ? ' b-bocuc' : ''}`}>
        {!anRail && <aside className="dd-rail" aria-label="Dự án và các bước">
          <label className="dd-proj">Tên dự án<input key={p.name} defaultValue={p.name} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== p.name) sua((q) => ({ ...q, name: v })); else e.target.value = p.name; }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
          <div className="dd-files">{p.files.map((f) => <div key={f.name} className="dd-file"><b className={/\.pdf$/i.test(f.name) ? 'pdf' : 'img'}>{/\.pdf$/i.test(f.name) ? 'PDF' : 'ẢNH'}</b><span title={f.name}>{f.name}<small>{f.pages} trang</small></span></div>)}</div>
          <ol className="dd-steps">{STEPS.map((s, i) => { const n = i ? muc.filter((m) => m.buoc === i).length : 0; return (
            <li key={s} className={i === p.step ? 'cur' : i < p.xa || (i === 6 && p.xuat.length) ? 'ok' : i > p.xa ? 'later' : ''}>
              <button type="button" disabled={i === 0 || i > p.xa} aria-current={i === p.step ? 'step' : undefined} onClick={() => buoc(i)}><b>{i !== p.step && (i < p.xa || (i === 6 && p.xuat.length > 0)) ? '✓' : i + 1}</b>{s}{n > 0 && i <= p.xa && <small className="dd-so" title={`${n} chỗ Cần xác minh`}>{n}</small>}</button>
            </li>); })}</ol>
          <div className="dd-cost"><label>Model đọc chữ<input value={p.model} spellCheck={false} onChange={(e) => sua((q) => ({ ...q, model: e.target.value.trim() }))} /></label><span>Token đã dùng <b>{p.token.toLocaleString('vi-VN')}</b></span></div>
        </aside>}
        {p.step === 1 && <BoCuc {...chung} onRun={(only) => void khoanh(only)} onNext={() => buoc(2)} />}
        {(p.step === 2 || p.step === 5) && <Chep key={p.step} {...chung} soat={p.step === 5} muc={muc} modelHai={hai} toast={toast} onRun={(i) => void chep(i)}
          onHai={() => { const l = p.chep.lo.filter((_, i) => p.chep.cau.some((c) => c.lo === i)); hoi('Đọc lượt hai để đối chiếu', hai, l.length, `${l.flatMap((x) => x.pages).length} ảnh trang đề`, () => chayLuotHai(hai)); }} onNext={() => buoc(p.step === 2 ? 3 : 6)} />}
        {p.step === 3 && <Khoa {...chung} onRun={() => { const n = nguonKhoa(p).length; hoi('Đọc bảng đáp án in', p.model, n, `${n} ảnh bảng đáp án`, chayKhoa); }} onNext={() => buoc(4)} />}
        {p.step === 4 && <DungHinh {...chung} model={modelHinh} onModel={setModelHinh} toast={toast} onRun={(ids) => hoi('Dựng hình, tự sửa lỗi (tối đa 2 vòng), so với ảnh gốc', modelHinh, ids.length * 2, `${ids.length} ảnh hình cắt từ đề kèm lời đề`, () => chayHinh(ids, modelHinh))} onNext={() => buoc(5)} />}
        {p.step === 6 && <Xuat p={p} muc={muc} onXem={() => datCxm(true)} />}
        {cxm && <aside className="dd-cxm" aria-label="Cần xác minh của cả dự án">
          <h5>Cần xác minh ({muc.length})</h5>
          {muc.length ? <ul>{muc.map((m) => <li key={m.id} className={toi?.id === m.id ? 'on' : undefined}><button type="button" onClick={() => den(m)}><b>{m.nhan}</b><span>{m.loi}</span></button>{m.qua && <button type="button" className="btn btn-sm" aria-label={`Đã xem: ${m.nhan}`} onClick={() => sua((q) => ({ ...q, boQua: [...q.boQua, m.id] }))}>Đã xem</button>}</li>)}</ul> : <p className="muted">Không còn chỗ nào.</p>}
          {p.boQua.length > 0 && <button type="button" className="linkbtn" onClick={() => sua((q) => ({ ...q, boQua: [] }))}>Hiện lại {p.boQua.length} chỗ đã xem</button>}
        </aside>}
      </div>
      {plan && <AiConsentDialog plan={plan.ai} onSend={() => { const r = plan.run; setPlan(null); void r().then((t) => { if (t) toast(t); }); }} onCancel={() => setPlan(null)} />}
    </div>
  );
}
