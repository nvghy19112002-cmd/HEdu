// Đọc đề, bước 3 Chép chữ và bước 6 Soát: trang gốc | mã ex_test | xem trước, từng câu một.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { checkCau } from '../../lib/ai/tasks/ocrtrang';
import { bienDichThu } from '../../lib/docde/chay';
import { dauMa, khacCua, nhanCau, texCuoi, type Muc } from '../../lib/docde/ghep';
import { sua } from '../../lib/docde/kho';
import { deCuaCau, nhomTrang, soDe, tenDe, type Cau, type Project } from '../../lib/docde/project';
import { layBanHai } from '../../lib/docde/sosanh';
import { parseExTest } from '../../lib/extest';
import { normalizeOcr } from '../../lib/ocrnorm';
import { LatexEditor } from '../LatexEditor';
import { QuestionView } from '../QuestionView';

type Loc = 'all' | 'cxm' | 'loi' | 'hai';
const doc = (tex: string) => { try { return parseExTest(tex); } catch { return null; } };

export function Chep({ p, urls, busy, canRun, soat, muc, toi, modelHai, onRun, onHai, onNext, toast }: { p: Project; urls: Record<number, string>; busy: boolean; canRun: boolean; soat: boolean; muc: readonly Muc[]; toi: Muc | null; modelHai: string; onRun(lo?: number): void; onHai(): void; onNext(): void; toast(s: string): void }) {
  const items = p.chep.cau, los = p.chep.lo;
  const [id, setId] = useState(items[0]?.id ?? '');
  const [loc, setLoc] = useState<Loc>('all');
  const [caDe, setCaDe] = useState(false);
  const goc = useRef<HTMLDivElement>(null);
  const can = useMemo(() => new Set(muc.filter((m) => m.cau).map((m) => m.cau!)), [muc]);
  const hop = (c: Cau, l: Loc) => l === 'all' || (l === 'cxm' ? can.has(c.id) : l === 'loi' ? c.loi.length > 0 : khacCua(c).length > 0);
  const order = items.filter((c) => hop(c, loc)).map((c) => c.id);
  const cur = items.find((c) => c.id === id) ?? items[0];
  const step = useCallback((d: 1 | -1) => setId((s) => { const i = order.indexOf(s); return order[i < 0 ? 0 : i + d] ?? s; }), [order.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const chonLoc = (l: Loc) => { setLoc(l); const c = items.find((x) => hop(x, l)); if (c && cur && !hop(cur, l)) setId(c.id); };
  useEffect(() => { if (toi?.cau) { setLoc('all'); setId(toi.cau); } }, [toi]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement)?.closest('input,textarea,select,.cm-editor,[role="alertdialog"]')) return; if (e.key.toLowerCase() === 'j') step(1); if (e.key.toLowerCase() === 'k') step(-1); };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [step]);

  const suaCau = (cid: string, f: (c: Cau) => Cau) => sua((q) => ({ ...q, chep: { ...q.chep, cau: q.chep.cau.map((c) => (c.id === cid ? f(c) : c)) } }));
  const setTex = (tex: string) => { if (cur && tex !== cur.tex) suaCau(cur.id, (c) => ({ ...c, tex, loi: checkCau(tex, c.dang) })); };
  const lo = cur ? los[cur.lo] : undefined, nh = nhomTrang(p.pages);
  const khung = cur ? p.boCuc.khung.filter((k) => k.loai === 'cau' && lo?.pages.includes(k.page) && k.cau === cur.soNguon && (k.phan === cur.phan || !k.phan || !cur.phan)) : [];
  const trang = khung.length ? [...new Set(khung.map((k) => k.page))].sort((a, b) => a - b) : lo?.pages ?? [];
  useEffect(() => { goc.current?.querySelector('.dd-ok')?.scrollIntoView({ block: 'nearest' }); }, [cur?.id]);
  const tex = useMemo(() => (cur ? texCuoi(p, cur) : ''), [p.hinh, p.boCuc.khung, cur]); // eslint-disable-line react-hooks/exhaustive-deps
  const parsed = useMemo(() => doc(tex), [tex]);
  const chuan = useMemo(() => (cur ? normalizeOcr(cur.orig).changes : []), [cur?.orig]); // eslint-disable-line react-hooks/exhaustive-deps
  const khac = cur ? khacCua(cur) : [], cua = muc.filter((m) => m.cau === cur?.id && !m.id.startsWith('hai:') && !m.id.startsWith('khuon:'));
  const bd = cur?.bd && cur.bd.dau === dauMa(tex) ? cur.bd : undefined;
  const dem = (l: Loc) => items.filter((c) => hop(c, l)).length;

  return (
    <section className="dd-body" aria-label={soat ? 'Soát' : 'Chép chữ'}>
      <div className="ocr-bar">
        <button type="button" className="chip" aria-pressed={loc === 'all'} onClick={() => chonLoc('all')}>Tất cả <b>{items.length}</b></button>
        <button type="button" className="chip y" aria-pressed={loc === 'cxm'} onClick={() => chonLoc('cxm')}>Cần xác minh <b>{dem('cxm')}</b></button>
        <button type="button" className="chip r" aria-pressed={loc === 'loi'} onClick={() => chonLoc('loi')}>Lỗi khuôn <b>{dem('loi')}</b></button>
        {items.some((c) => c.hai) && <button type="button" className="chip y" aria-pressed={loc === 'hai'} onClick={() => chonLoc('hai')}>Lượt hai khác <b>{dem('hai')}</b></button>}
        {!soat && <span className="dd-los">{los.map((l, i) => <button type="button" key={i} className={`st-${l.trangThai}`} title={l.loi ?? `Chép lại riêng trang ${l.pages.join(', ')}`} disabled={busy || !canRun} onClick={() => onRun(i)}>Tr. {l.pages[0]}{l.pages.length > 1 ? `-${l.pages[l.pages.length - 1]}` : ''}{l.trangThai === 'loi' ? ' lỗi' : l.trangThai === 'doc' ? '…' : ''}</button>)}</span>}
        <span className="sp" />
        {soat ? <>
          <button type="button" className="btn btn-sm" disabled={busy || !items.length} title="Dịch từng câu bằng TeX Live trên máy, không gửi đi đâu" onClick={() => void bienDichThu().then((t) => t && toast(t))}>Biên dịch thử</button>
          <button type="button" className="btn btn-sm" disabled={busy || !canRun || !items.length} title={`${modelHai} chép lại từ đầu mà không xem bản một; hai bản khác nhau chỗ nào thì hiện ra để chọn`} onClick={onHai}>Đọc lượt hai</button>
          <button type="button" className="btn btn-sm btn-accent" disabled={busy || !items.length} onClick={onNext}>Sang Xuất</button>
        </> : <>
          <button type="button" className="btn btn-sm" disabled={busy || !canRun} onClick={() => onRun()}>{items.length ? 'Chép lại tất cả' : 'Bắt đầu chép'}</button>
          <button type="button" className="btn btn-sm btn-accent" disabled={busy || !items.length} onClick={onNext}>Sang Gắn khoá</button>
        </>}
      </div>
      {!items.length || !cur ? <p className="ocr-empty">{busy ? 'Đang chép các trang đầu…' : 'Chưa chép. Mỗi lượt gửi 3 trang, câu nằm trên hai trang được chép liền. Hình để trống chỗ, dựng ở bước Dựng hình.'}</p> : (
        <div className="ocr3 dd3">
          <section aria-label="Trang gốc">
            <div className="och"><b>Trang gốc</b><span className="muted">tr. {trang.join(', ')}{khung.length ? '' : ', chưa rõ chỗ của câu'}</span></div>
            <div className="ocr-page" ref={goc}>{trang.map((n) => urls[n] && <div key={n} className="dd-lopg"><img src={urls[n]} alt={`Trang ${n}`} />{khung.filter((k) => k.page === n).map((k) => <i key={k.id} className="dd-ok" style={{ top: `${k.box[0] / 10}%`, left: `${k.box[1] / 10}%`, height: `${(k.box[2] - k.box[0]) / 10}%`, width: `${(k.box[3] - k.box[1]) / 10}%` }} />)}</div>)}</div>
          </section>
          <section aria-label="Mã ex_test">
            <div className="och"><b>Mã ex_test</b><span className="sp" />{cur.loi.length ? <span className="ocr-tag err">{cur.loi.length} lỗi khuôn</span> : bd ? <span className={`ocr-tag ${bd.loi ? 'err' : 'ok'}`}>{bd.loi ? 'Biên dịch lỗi' : 'Biên dịch được'}</span> : <span className="ocr-tag ok">Đúng khuôn</span>}</div>
            <LatexEditor key={cur.id} value={cur.tex} onChange={setTex} label={`Mã ex_test ${nhanCau(cur)}`} />
            {(cur.loi.length > 0 || chuan.length > 0 || cur.tex !== cur.orig) && <div className="ocr-fixes">
              {cur.loi.map((l) => <span key={l} className="err">{l}</span>)}
              {cur.tex !== cur.orig && chuan.length > 0 && <><b>Tự chuẩn hoá</b>{chuan.map((x) => <span key={x.rule}>{x.label} ×{x.count}</span>)}</>}
              {cur.tex !== cur.orig && <button type="button" className="btn btn-sm" title="Bỏ chuẩn hoá, đáp án đã gắn và chỗ sửa tay của câu này" onClick={() => suaCau(cur.id, (c) => ({ ...c, tex: c.orig, loi: checkCau(c.orig, c.dang), datKhoa: undefined, khoaCu: undefined }))}>Về bản AI chép</button>}
            </div>}
          </section>
          <section aria-label="Xem trước">
            <div className="och"><span className="seg dd-seg"><button type="button" aria-pressed={!caDe} onClick={() => setCaDe(false)}>Câu</button><button type="button" aria-pressed={caDe} onClick={() => setCaDe(true)}>Cả đề</button></span><span className="sp" />
              <span className="pager"><button type="button" className="btn btn-sm" aria-label="Câu trước (phím K)" title="Phím K" onClick={() => step(-1)}>‹</button> {nhanCau(cur)} <button type="button" className="btn btn-sm" aria-label="Câu sau (phím J)" title="Phím J" onClick={() => step(1)}>›</button></span></div>
            {soDe(p) > 1 && <p className="dd-ten">{tenDe(p, deCuaCau(p, cur))}</p>}
            <div className="ocr-pv">{caDe
              ? items.filter((c) => nh.get(los[c.lo]?.pages[0]) === nh.get(lo?.pages[0] ?? -1)).map((c) => { const t = texCuoi(p, c), d = doc(t); return d && <button type="button" key={c.id} className={`dd-cd${c.id === cur.id ? ' on' : ''}`} onClick={() => setId(c.id)}><b>{nhanCau(c)}</b><QuestionView p={d} number={Number(c.soNguon) || 0} raw={t} showSolution={false} /></button>; })
              : parsed ? <QuestionView p={parsed} number={Number(cur.soNguon) || 0} raw={tex} showSolution={false} /> : <p className="ocr-empty">Chưa xem trước được. Sửa mã ở cột giữa.</p>}</div>
            {cua.length + khac.length > 0 && <div className="ocr-cxm"><b>Cần xác minh ({cua.length + khac.length})</b>
              {khac.map((x) => <div key={x.khoa + x.a} className="dd-hai"><span>…{x.truoc}<mark>{x.mot || '(trống)'}</mark> Lượt hai đọc <mark>{x.hai || '(trống)'}</mark></span>
                <button type="button" className="btn btn-sm" onClick={() => suaCau(cur.id, (c) => ({ ...c, hai: { ...c.hai!, giu: [...c.hai!.giu, x.khoa] } }))}>Giữ {x.mot.length && x.mot.length < 14 ? x.mot : 'bản một'}</button>
                <button type="button" className="btn btn-sm" onClick={() => { const t = layBanHai(cur.tex, x); if (t === null) toast('Đổi chỗ này sẽ làm lệch ngoặc. Hãy sửa tay ở cột giữa.'); else setTex(t); }}>Lấy {x.hai.length && x.hai.length < 14 ? x.hai : 'bản hai'}</button></div>)}
              {cua.map((m) => <div key={m.id}><span>{m.loi}</span>{m.qua && <button type="button" className="btn btn-sm" onClick={() => sua((q) => ({ ...q, boQua: [...q.boQua, m.id] }))}>Đã xem</button>}</div>)}
            </div>}
          </section>
        </div>
      )}
    </section>
  );
}
