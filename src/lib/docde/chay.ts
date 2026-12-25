// Các lượt gọi AI của màn Đọc đề. Người dùng đã đồng ý trước (AiConsentDialog) thì màn hình mới gọi tới đây.
// Khoá Gemini không đi qua lớp này: Rust tự lấy từ kho mật khẩu Windows (lệnh ocr_run).
import { getCurrentProfile } from '../ai/client';
import { AI_MODELS, thinkingFor } from '../ai/prefs';
import { BO_CUC_SCHEMA, BO_CUC_SYSTEM, BO_CUC_USER, parseBoCuc } from '../ai/tasks/bocuc';
import { DOC_KHOA_SCHEMA, DOC_KHOA_SYSTEM, DOC_KHOA_USER, parseDocKhoa } from '../ai/tasks/dapan';
import { DUNG_HINH_SCHEMA, DUNG_HINH_SYSTEM, loiNhanHinh, loiNhanVeLai, SO_HINH_SCHEMA, SO_HINH_SYSTEM, SO_HINH_USER } from '../ai/tasks/hinh';
import { checkCau, OCR_LO_SYSTEM, OCR_TRANG_SCHEMA, parseTrang } from '../ai/tasks/ocrtrang';
import { svgToPng } from '../examword';
import { normalizeOcr } from '../ocrnorm';
import { channel, invoke } from '../platform';
import { collectImages } from '../qimages';
import { asTikzErr, renderTikz } from '../tikz';
import { compileBatch } from '../xemchuan';
import { anhJpeg, catKhung, docTrang, toB64 } from './anh';
import { dungHinh, type LuotHinh } from './dunghinh';
import { cacMoc, dauMa, nhanCau, texCuoi } from './ghep';
import { ganKhoa } from './khoa';
import { chuChay, datChay, layKho, sua } from './kho';
import { chiaLoNoi, laHinh, loiNhanLo, noiPhan, type Cau, type Hinh, type Khung, type Project } from './project';

type Ev = { type: 'started' | 'waiting' | 'done' | 'failed' | 'finished'; pageId?: string; secs?: number; reply?: { text: string; promptTokens?: number; outputTokens?: number }; error?: { message: string }; done?: number; failed?: number; cancelled?: boolean; stoppedReason?: string | null };
interface Luot { id: string; anh: string[]; user?: string }
interface Kq { xong: number; loi: number; dung: string }

export const uid = (): string => Math.random().toString(36).slice(2, 9);
/** Model cho lượt đọc thứ hai: khác model lượt một, có gói miễn phí. */
export const modelHai = (mot: string): string => AI_MODELS.map((m) => m.id).find((m) => m !== mot) ?? mot;
const chu = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Một loạt lượt gọi. Mỗi lượt xong gọi `xong` (chữ) hoặc `loi`. */
async function goiLoat(model: string, system: string, schema: object, user: string, luot: Luot[], ten: string, h: { bat?(id: string): void; xong(id: string, text: string): void; loi(id: string, m: string): void }): Promise<Kq> {
  if (layKho().chay?.dung) return { xong: 0, loi: 0, dung: '' };
  const jobId = `dd-${Date.now()}-${uid()}`;
  datChay({ id: jobId, text: `${ten}: 0/${luot.length}`, dung: false });
  const anh = (d: string) => ({ mime: 'image/jpeg', dataB64: d });
  const job = { jobId, model, system, user, schema, thinkingLevel: thinkingFor(model), profileId: getCurrentProfile() ?? undefined, parallel: 2, minGapMs: 4000, pages: luot.map((l) => ({ id: l.id, ...anh(l.anh[0]), more: l.anh.slice(1).map(anh), user: l.user })) };
  let n = 0;
  return new Promise((resolve, reject) => {
    const ch = channel<Ev>((e) => {
      const id = e.pageId ?? '';
      if (e.type === 'started') h.bat?.(id);
      if (e.type === 'waiting') chuChay(`${ten}: Google báo chậm lại, thử lại sau ${e.secs} giây`);
      if (e.type === 'failed') { n++; h.loi(id, e.error?.message ?? 'Không gọi được AI.'); }
      if (e.type === 'done' && e.reply) {
        n++; const r = e.reply;
        sua((p) => ({ ...p, token: p.token + (r.promptTokens ?? 0) + (r.outputTokens ?? 0) }));
        h.xong(id, r.text);
      }
      if (e.type === 'failed' || e.type === 'done') chuChay(`${ten}: ${n}/${luot.length}`);
      if (e.type === 'finished') resolve({ xong: e.done ?? 0, loi: e.failed ?? 0, dung: e.stoppedReason ?? (e.cancelled ? 'Đã dừng theo yêu cầu.' : '') });
    });
    invoke('ocr_run', { job, onEvent: ch }).catch(reject);
  });
}
/** Chạy một việc: giữ trạng thái "đang chạy", trả câu báo kết quả. Không để lỗi làm kẹt màn. */
async function viec(f: (p: Project) => Promise<string>): Promise<string> {
  const p = layKho().p;
  if (!p || layKho().chay) return '';
  datChay({ id: 'cho', text: 'Đang chuẩn bị ảnh…', dung: false });
  try { return await f(p); } catch (e) { return chu(e); } finally { datChay(null); }
}
const bao = (k: Kq, dv: string, them = '') => `${k.dung ? `${k.dung} ` : ''}Xong ${k.xong} ${dv}${k.loi ? `, ${k.loi} ${dv} lỗi` : ''}.${them}`;
const b64Trang = async (p: Project, n: number) => toB64(await docTrang(p.id, n));

export const chayBoCuc = (only?: number): Promise<string> => viec(async (p) => {
  const pages = p.pages.filter((x) => only == null || x.n === only);
  const loi = (n: number) => sua((q) => ({ ...q, pages: q.pages.map((x) => (x.n === n ? { ...x, trangThai: 'loi' } : x)) }));
  const luot = await Promise.all(pages.map(async (x) => ({ id: String(x.n), anh: [await b64Trang(p, x.n)] })));
  const k = await goiLoat(p.model, BO_CUC_SYSTEM, BO_CUC_SCHEMA, BO_CUC_USER, luot, 'Khoanh trang', {
    loi: (id) => loi(Number(id)),
    xong: (id, text) => {
      const n = Number(id);
      try {
        const r = parseBoCuc(text, n, uid);
        sua((q) => ({ ...q, pages: q.pages.map((x) => (x.n === n ? { ...x, kieu: r.kieu, trangThai: 'xong' } : x)), boCuc: { chot: false, khung: [...q.boCuc.khung.filter((k) => k.page !== n), ...r.khung] } }));
      } catch { loi(n); }
    },
  });
  sua((q) => ({ ...q, boCuc: { ...q.boCuc, khung: noiPhan(q) } }));
  return bao(k, 'trang');
});

export const cacLo = (p: Project): number[][] => chiaLoNoi(p.pages, p.boCuc.khung, 3);
/** Bố cục đã đổi cách chia lô so với lần chép trước: phải chép lại tất cả, không chép riêng một lô được. */
export const loDaDoi = (p: Project): boolean => JSON.stringify(cacLo(p)) !== JSON.stringify(p.chep.lo.map((l) => l.pages));

async function luotLo(p: Project, chon: number[]): Promise<Luot[]> {
  return Promise.all(chon.map(async (i) => {
    const pages = p.chep.lo[i].pages;
    return { id: String(i), anh: await Promise.all(pages.map((n) => b64Trang(p, n))), user: loiNhanLo(p, pages, p.chep.cau.filter((c) => c.lo === i - 1).map((c) => c.tex).join('\n')) };
  }));
}
const docLo = (text: string, lo: number): Cau[] => parseTrang(text).cau.map((c) => { const nm = normalizeOcr(c.tex); return { id: uid(), lo, soNguon: c.soNguon.replace(/\D/g, ''), phan: c.phan, dang: c.dang, tex: nm.tex, orig: c.tex, canXacMinh: c.canXacMinh.filter((x) => !/khong co khoa/i.test(x.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))), ok: [], loi: checkCau(nm.tex, c.dang) }; });
/** Lô bị Google chặn thì chia đôi, không cắt ngang câu vắt trang. Một phần ⇒ không chia được nữa. */
const nuaLo = (p: Project, i: number): number[][] => { const l = p.chep.lo[i].pages; return chiaLoNoi(p.pages.filter((x) => l.includes(x.n)), p.boCuc.khung, Math.ceil(l.length / 2)); };
const loiChep = (m: string): string => (/RECITATION/.test(m) ? 'Google chặn vì thấy trang này giống văn bản đã công bố. Đổi sang model khác (ví dụ Gemini 4 Hydrogen) rồi bấm vào lô này để chép lại.' : m);
export const chayChep = (only?: number): Promise<string> => viec(async (p0) => {
  if (loDaDoi(p0)) { only = undefined; sua((q) => ({ ...q, chep: { lo: cacLo(q).map((pages) => ({ pages, trangThai: 'cho' })), cau: [] } })); }
  const p = layKho().p!, chon = p.chep.lo.map((_, i) => i).filter((i) => only == null || i === only);
  const lo = (i: number, trangThai: Project['chep']['lo'][number]['trangThai'], loi?: string) => sua((q) => ({ ...q, chep: { ...q.chep, lo: q.chep.lo.map((l, j) => (j === i ? { ...l, trangThai, loi } : l)) } }));
  const chan: number[] = [];
  const ghi = (i: number, cau: Cau[]) => sua((q) => { const nx = { ...q, chep: { ...q.chep, cau: [...q.chep.cau.filter((c) => c.lo !== i), ...cau].sort((a, b) => a.lo - b.lo) } }; return q.khoa.gan ? ganKhoa(nx) : nx; });
  const k = await goiLoat(p.model, OCR_LO_SYSTEM, OCR_TRANG_SCHEMA, '', await luotLo(p, chon), 'Chép lô', {
    bat: (id) => lo(Number(id), 'doc'),
    loi: (id, m) => { const i = Number(id); if (/RECITATION/.test(m) && nuaLo(p, i).length > 1) chan.push(i); else lo(i, 'loi', loiChep(m)); },
    xong: (id, text) => {
      const i = Number(id);
      try {
        const cau = docLo(text, i);
        lo(i, 'xong');
        ghi(i, cau);
      } catch { lo(i, 'loi', 'AI trả kết quả sai khuôn. Bấm vào lô này để chép lại.'); }
    },
  });
  for (const i of chan) {
    const nua = nuaLo(p, i), cau: Cau[][] = [], hong: string[] = [];
    const luot = await Promise.all(nua.map(async (l, j) => ({ id: String(j), anh: await Promise.all(l.map((n) => b64Trang(p, n))), user: loiNhanLo(p, l, '') })));
    const r = await goiLoat(p.model, OCR_LO_SYSTEM, OCR_TRANG_SCHEMA, '', luot, 'Google chặn cả lô, chép từng nửa', {
      loi: (id, m) => { hong[Number(id)] = loiChep(m); },
      xong: (id, text) => { try { cau[Number(id)] = docLo(text, i); } catch { hong[Number(id)] = 'AI trả kết quả sai khuôn. Bấm vào lô này để chép lại.'; } },
    });
    k.dung ||= r.dung;
    const thieu = nua.flatMap((l, j) => (cau[j] ? [] : l)), co = nua.flatMap((l, j) => (cau[j] ? l : []));
    if (co.length) ghi(i, cau.flat()); // giữ nửa đã chép được, lô vẫn báo lỗi để không tưởng là đủ câu
    if (!thieu.length) { k.xong++; k.loi--; lo(i, 'xong'); }
    else if (hong.some(Boolean)) lo(i, 'loi', `${co.length ? `Mới chép được trang ${co.join(', ')}; còn thiếu trang ${thieu.join(', ')}. ` : ''}${hong.find(Boolean)}`);
  }
  sua((q) => ({ ...q, chep: { ...q.chep, lo: q.chep.lo.map((l) => (l.trangThai === 'doc' ? { ...l, trangThai: 'cho' } : l)) } })); // lô đang đọc dở khi bấm Dừng
  return bao(k, 'lô');
});

/** Lượt hai: model khác chép lại từng lô, không được thấy bản một. */
export const chayLuotHai = (model: string): Promise<string> => viec(async (p) => {
  const chon = p.chep.lo.map((_, i) => i).filter((i) => p.chep.cau.some((c) => c.lo === i));
  const luot = (await luotLo(p, chon)).map((l) => ({ ...l, user: loiNhanLo(p, p.chep.lo[Number(l.id)].pages, '') }));
  let khong = 0;
  const k = await goiLoat(model, OCR_LO_SYSTEM, OCR_TRANG_SCHEMA, '', luot, 'Đọc lượt hai', {
    loi: () => undefined,
    xong: (id, text) => {
      let ds: ReturnType<typeof parseTrang>['cau'] = [];
      try { ds = parseTrang(text).cau; } catch { khong++; return; }
      sua((q) => ({ ...q, chep: { ...q.chep, cau: q.chep.cau.map((c) => {
        if (c.lo !== Number(id)) return c;
        const m = ds.filter((x) => x.soNguon.replace(/\D/g, '') === c.soNguon && (x.phan === c.phan || !x.phan || !c.phan));
        return m.length === 1 ? { ...c, hai: { tex: normalizeOcr(m[0].tex).tex, giu: [] } } : { ...c, hai: undefined };
      }) } }));
    },
  });
  const thieu = layKho().p!.chep.cau.filter((c) => !c.hai).map(nhanCau);
  return bao(k, 'lô', `${khong ? ` ${khong} lô trả sai khuôn.` : ''}${thieu.length ? ` Chưa đối chiếu được: ${thieu.slice(0, 6).join(', ')}${thieu.length > 6 ? '…' : ''}.` : ''}`);
});

/** Nơi có bảng đáp án: cả trang (trang riêng) hoặc khung bảng nằm trong trang đề. */
export const nguonKhoa = (p: Project): { id: string; page: number; khung?: Khung }[] => p.pages.flatMap((x) => {
  const ks = p.boCuc.khung.filter((k) => k.page === x.n && k.loai === 'dapan');
  return x.kieu === 'dapan' ? [{ id: `${x.n}`, page: x.n }] : x.kieu === 'de' ? ks.map((k) => ({ id: `${x.n}#${k.id}`, page: x.n, khung: k })) : [];
});
export const chayKhoa = (): Promise<string> => viec(async (p) => {
  const da = new Set<number>(); let hong = 0;
  const luot = await Promise.all(nguonKhoa(p).map(async (s) => ({ id: s.id, anh: [s.khung ? await catKhung(p, s.khung) : await b64Trang(p, s.page)] })));
  const k = await goiLoat(p.model, DOC_KHOA_SYSTEM, DOC_KHOA_SCHEMA, DOC_KHOA_USER, luot, 'Đọc bảng đáp án', {
    loi: () => undefined,
    xong: (id, text) => {
      const page = Number(id.split('#')[0]);
      try { const m = parseDocKhoa(text, page, uid); sua((q) => ({ ...q, khoa: { ...q.khoa, muc: [...q.khoa.muc.filter((x) => x.page !== page || da.has(page)), ...m] } })); da.add(page); } catch { hong++; }
    },
  });
  if (k.xong > hong) sua(ganKhoa);
  return bao(k, 'bảng', hong ? ` ${hong} bảng trả sai khuôn, bấm đọc lại.` : '');
});

const suaHinh = (id: string, h: Partial<Hinh>) => sua((q) => ({ ...q, hinh: q.hinh.some((x) => x.id === id) ? q.hinh.map((x) => (x.id === id ? { ...x, ...h } : x)) : [...q.hinh, { id, tikz: '', trangThai: 'cho', ghiChu: '', ...h }] }));
export { suaHinh };
export const chayHinh = (ids: string[], model: string): Promise<string> => viec(async (p) => {
  const ks = p.boCuc.khung.filter((k) => ids.includes(k.id) && laHinh(k));
  let gian = '';
  await dungHinh(ks.map((k) => {
    const c = p.chep.cau.find((x) => cacMoc(x.tex).includes(k.so ?? 0)), cu = p.hinh.find((h) => h.id === k.id);
    const u = loiNhanHinh(k.loai as 'hinh' | 'bbt', c?.tex ?? '');
    return { id: k.id, user: cu?.trangThai === 'lech' && cu.tikz ? loiNhanVeLai(u, cu.tikz, cu.ghiChu) : u };
  }), {
    goi: async (v, luot: LuotHinh[], vong) => {
      const out = new Map<string, string | Error>(), so = v === 'so';
      const k = await goiLoat(model, so ? SO_HINH_SYSTEM : DUNG_HINH_SYSTEM, so ? SO_HINH_SCHEMA : DUNG_HINH_SCHEMA, so ? SO_HINH_USER : '', luot.map((l) => ({ id: l.id, anh: l.anh, user: l.user || undefined })), so ? 'So với ảnh gốc' : vong ? `Sửa lỗi hình, vòng ${vong}` : 'Dựng hình', {
        xong: (id, t) => out.set(id, t), loi: (id, m) => out.set(id, new Error(m)),
      });
      if (k.dung) gian = k.dung;
      return out;
    },
    dich: async (t) => { try { return { svg: (await renderTikz(t)).svg }; } catch (e) { const x = asTikzErr(e); return { loi: x.message, log: x.log, sua: x.stage === 'latex' || x.stage === 'svg' }; } },
    anhGoc: (id) => catKhung(p, ks.find((k) => k.id === id)!),
    anhDung: async (svg) => pngSangJpeg((await svgToPng(svg)).b64),
    bao: (id, h) => suaHinh(id, { ...h, model }),
  });
  const kq = layKho().p!.hinh.filter((h) => ids.includes(h.id)), dem = (t: Hinh['trangThai']) => kq.filter((h) => h.trangThai === t).length;
  return `${gian ? `${gian} ` : ''}${dem('giong')} hình giống ảnh gốc, ${dem('lech')} hình lệch, ${dem('loi')} hình lỗi.`;
});
async function pngSangJpeg(b64: string): Promise<string> {
  return anhJpeg(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/png' }));
}

/** Dùng ảnh cắt từ đề thay cho TikZ. */
export async function dungAnhCat(p: Project, k: Khung, ten: string): Promise<void> {
  await invoke('ocr_proj_save_fig', { id: p.id, name: ten, b64: await catKhung(p, k) });
  suaHinh(k.id, { trangThai: 'anh', ghiChu: '' });
}

/** Biên dịch thử từng câu bằng TeX Live (không gọi AI). */
export const bienDichThu = (): Promise<string> => viec(async (p) => {
  const cau = p.chep.cau, tex = cau.map((c) => texCuoi(p, c)), signal = { stop: false };
  const dir = await invoke<string>('ocr_proj_fig_dir', { id: p.id });
  const { images } = await collectImages(tex.map((latex) => ({ latex, dir })));
  let n = 0, loi = 0;
  datChay({ id: 'bien-dich', text: `Biên dịch thử: 0/${cau.length}`, dung: false });
  await compileBatch(tex, false, { signal, images, onEach: (i, r) => {
    n++; if (!r.ok) loi++;
    if (layKho().chay?.dung) signal.stop = true; else chuChay(`Biên dịch thử: ${n}/${cau.length}`);
    const bd = { dau: dauMa(tex[i]), loi: r.ok ? '' : r.fail.label + (r.fail.message ? ` (${r.fail.message.slice(0, 160)})` : '') };
    sua((q) => ({ ...q, chep: { ...q.chep, cau: q.chep.cau.map((c) => (c.id === cau[i].id ? { ...c, bd } : c)) } }));
  } });
  return `${signal.stop ? 'Đã dừng. ' : ''}Biên dịch thử ${n} câu, ${loi ? `${loi} câu lỗi` : 'không câu nào lỗi'}.`;
});
