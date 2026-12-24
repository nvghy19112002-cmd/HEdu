// Đọc đề, bước 7 Xuất: Ngân hàng (qua màn Nhập đề), bàn nháp Soạn TeX mới, Thư viện đề; thêm tệp .tex.
import { useState } from 'react';
import { useApp } from '../../app-context';
import { cauXuat, noiDungDe, type Muc } from '../../lib/docde/ghep';
import { luuNgay, sua } from '../../lib/docde/kho';
import { deCuaCau, soDe, tenDe, type Project } from '../../lib/docde/project';
import { createFromFiles } from '../../lib/examsources';
import { setImportHandoff, setScratchHandoff } from '../../lib/importhandoff';
import { invoke } from '../../lib/platform';
import { collectImages, imageNames, type QImg } from '../../lib/qimages';
import { saveTextFile } from '../../lib/savefile';
import { buildScratchExam } from '../../lib/scratchexam';

type Noi = 'bank' | 'tex' | 'lib' | 'file';
const TEN: Record<Noi, string> = { bank: 'đã chuyển sang Nhập đề', tex: 'đã mở ở Soạn TeX', lib: 'đã lưu vào Thư viện đề', file: 'đã lưu tệp .tex' };

export function Xuat({ p, muc, onXem }: { p: Project; muc: readonly Muc[]; onXem(): void }) {
  const { go, toast } = useApp();
  const [ban, setBan] = useState('');
  const des = Array.from({ length: soDe(p) }, (_, g) => g).filter((g) => p.chep.cau.some((c) => deCuaCau(p, c) === g));
  const ghi = (gs: number[], noi: Noi) => sua((q) => ({ ...q, xuat: [...new Set([...q.xuat, ...gs.map((g) => `${g}:${noi}`)])] }));
  const thuMuc = () => invoke<string>('ocr_proj_fig_dir', { id: p.id });
  const anhCua = async (tex: string): Promise<QImg[]> => {
    if (!imageNames(tex).length) return [];
    const r = await collectImages([{ latex: tex, dir: await thuMuc() }]);
    if (r.missing.length) throw new Error(`Thiếu ảnh ${r.missing.map((m) => m.name).join(', ')}. Vào Dựng hình bấm Dùng ảnh cắt lại.`);
    return r.images[0] ?? [];
  };
  const viec = async (ten: string, f: () => Promise<void>) => { setBan(ten); try { await f(); } catch (e) { toast(e instanceof Error ? e.message : String(e)); } finally { setBan(''); } };

  const bank = (gs: number[]) => viec('bank', async () => { setImportHandoff(gs.map((g) => noiDungDe(p, g, false)).join('\n'), 'ocr', await thuMuc()); ghi(gs, 'bank'); await luuNgay(); go({ screen: 'import' }); });
  const tex = (g: number) => viec('tex', async () => { setScratchHandoff(tenDe(p, g), noiDungDe(p, g, true)); ghi([g], 'tex'); await luuNgay(); go({ screen: 'tex' }); });
  const lib = (gs: number[]) => viec('lib', async () => {
    const shared = await invoke<string>('tikz_default_preamble').catch(() => '');
    const xong: string[] = [];
    for (const g of gs) {
      const t = noiDungDe(p, g, true), im = await anhCua(t);
      xong.push((await createFromFiles(tenDe(p, g), buildScratchExam(t, cauXuat(p, g).map((x) => x.tex), shared), 'main.tex', 'cauhoi.tex', [], im)).name);
      ghi([g], 'lib');
    }
    toast(`Đã lưu ${xong.length === 1 ? `đề “${xong[0]}”` : `${xong.length} đề`} vào Thư viện đề.`, { label: 'Mở Thư viện đề', run: () => go({ screen: 'examlib' }) });
  });
  const tep = (g: number) => viec('file', async () => {
    const t = noiDungDe(p, g, true), r = await saveTextFile(`${tenDe(p, g).replace(/[\\/:*?"<>|]/g, '-')}.tex`, t, () => undefined);
    if (r.kind === 'error') throw new Error(`Không lưu được tệp: ${r.message}`);
    if (r.kind === 'saved') { ghi([g], 'file'); toast(`Đã lưu ${r.path}.${imageNames(t).length ? ' Tệp .tex không kèm ảnh cắt; cần cả ảnh thì lưu vào Thư viện đề.' : ''}`); }
  });

  return (
    <section className="dd-body" aria-label="Xuất">
      <div className="dd-xuat">
        {muc.length > 0 && <div className="dd-xcan" role="status"><span>Còn <b>{muc.length} chỗ Cần xác minh</b>. Vẫn xuất được: chỗ thuộc câu nào thì ghi chú CAN_XAC_MINH nằm trong mã câu đó.</span><button type="button" className="btn btn-sm" onClick={onXem}>Xem các chỗ này</button></div>}
        {des.length > 1 && <div className="dd-xall"><b>Cả {des.length} đề</b><span className="sp" /><button type="button" className="btn btn-sm" disabled={!!ban} onClick={() => void bank(des)}>Nhập tất cả vào Ngân hàng</button><button type="button" className="btn btn-sm" disabled={!!ban} onClick={() => void lib(des)}>{ban === 'lib' ? 'Đang lưu…' : 'Lưu tất cả vào Thư viện đề'}</button></div>}
        {des.map((g) => {
          const cs = p.chep.cau.filter((c) => deCuaCau(p, c) === g), phan = [...new Set(cs.map((c) => c.phan))].map((ph) => `${ph ? `Phần ${ph}` : 'Không chia phần'}: ${cs.filter((c) => c.phan === ph).length} câu`);
          const con = muc.filter((m) => m.de === g).length, da = p.xuat.filter((x) => x.startsWith(`${g}:`)).map((x) => TEN[x.split(':')[1] as Noi]);
          return (
            <article key={g} className="dd-xde">
              <header><b>{tenDe(p, g)}</b><span>{phan.join(', ')}</span>{con > 0 && <em>{con} chỗ Cần xác minh</em>}</header>
              <div className="dd-xnoi">
                <button type="button" disabled={!!ban} onClick={() => void bank([g])}><b>Ngân hàng câu hỏi</b><span>Qua màn Nhập đề: rà trùng, gán ID rồi mới ghi</span></button>
                <button type="button" disabled={!!ban} onClick={() => void tex(g)}><b>Soạn TeX</b><span>Mở thành bàn nháp mới, bàn nháp cũ giữ nguyên</span></button>
                <button type="button" disabled={!!ban} onClick={() => void lib([g])}><b>Thư viện đề</b><span>Thành một đề mới, có tiêu đề từng phần</span></button>
              </div>
              <footer><button type="button" className="btn btn-sm" disabled={!!ban} onClick={() => void tep(g)}>Lưu tệp .tex…</button>{da.length > 0 && <span>Đề này {da.join(', ')}.</span>}</footer>
            </article>);
        })}
      </div>
    </section>
  );
}
