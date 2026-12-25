// Vòng dựng hình: AI dựng → biên dịch thật → lỗi thì gửi lỗi cho AI sửa (tối đa 2 vòng) → AI so với ảnh gốc.
// Lượt gọi AI, biên dịch, cắt ảnh được đưa vào từ ngoài để kiểm thử không cần mạng và TeX.
import { loiNhanSua, parseHinh, parseSoHinh } from '../ai/tasks/hinh';
import type { Hinh } from './project';

export const VONG_SUA = 2;
export interface ViecHinh { id: string; user: string }
export type LuotHinh = { id: string; user: string; anh: string[] };
export interface NguonHinh {
  /** gọi AI cả loạt; trả chữ hoặc lỗi theo từng hình, hình nào chưa gọi tới (đã bấm Dừng) thì vắng */
  goi(viec: 'dung' | 'sua' | 'so', luot: LuotHinh[], vong: number): Promise<Map<string, string | Error>>;
  /** biên dịch; `sua` = lỗi do mã hình nên đáng gửi AI sửa (thiếu TeX Live hay quá giờ thì không) */
  dich(tikz: string): Promise<{ svg: string } | { loi: string; log: string; sua: boolean }>;
  anhGoc(id: string): Promise<string>;
  anhDung(svg: string): Promise<string>;
  bao(id: string, h: Partial<Hinh>): void;
}
const chu = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function dungHinh(viec: ViecHinh[], ng: NguonHinh): Promise<void> {
  const goc = new Map<string, string>(), xong: { id: string; svg: string; ghiChu: string }[] = [];
  for (const v of viec) goc.set(v.id, await ng.anhGoc(v.id));
  let cho = viec;
  for (let vong = 0; cho.length && vong <= VONG_SUA; vong++) {
    const kq = await ng.goi(vong ? 'sua' : 'dung', cho.map((v) => ({ ...v, anh: [goc.get(v.id)!] })), vong);
    const tiep: ViecHinh[] = [];
    await Promise.all(cho.map(async ({ id, user }) => {
      const r = kq.get(id), goiGoc = viec.find((v) => v.id === id)!.user;
      if (r === undefined) return;
      if (r instanceof Error) { ng.bao(id, { trangThai: 'loi', ghiChu: r.message }); return; }
      let h: ReturnType<typeof parseHinh>;
      try { h = parseHinh(r); } catch (e) {
        ng.bao(id, { trangThai: 'loi', ghiChu: chu(e) });
        if (vong < VONG_SUA) tiep.push({ id, user: `${user}\n\nLần trước trả sai: ${chu(e)}` });
        return;
      }
      const d = await ng.dich(h.tikz);
      if ('svg' in d) { ng.bao(id, { tikz: h.tikz, trangThai: 'lech', ghiChu: 'Biên dịch được, chưa so với ảnh gốc.' }); xong.push({ id, svg: d.svg, ghiChu: h.ghiChu }); return; }
      ng.bao(id, { tikz: h.tikz, trangThai: 'loi', ghiChu: `${vong ? `Đã sửa ${vong}/${VONG_SUA} vòng. ` : ''}${d.loi}` });
      if (d.sua && vong < VONG_SUA) tiep.push({ id, user: loiNhanSua(goiGoc, h.tikz, d.log || d.loi) });
    }));
    cho = tiep;
  }
  if (!xong.length) return;
  const luot = await Promise.all(xong.map(async (x) => ({ id: x.id, user: '', anh: [goc.get(x.id)!, await ng.anhDung(x.svg)] })));
  const kq = await ng.goi('so', luot, 0);
  for (const x of xong) {
    const r = kq.get(x.id);
    if (typeof r !== 'string') { if (r) ng.bao(x.id, { ghiChu: `Chưa so được với ảnh gốc: ${r.message}` }); continue; }
    try { const s = parseSoHinh(r); ng.bao(x.id, { trangThai: s.giong ? 'giong' : 'lech', ghiChu: s.ghiChu || x.ghiChu || (s.giong ? '' : 'AI không nêu rõ chỗ khác.') }); } catch (e) { ng.bao(x.id, { ghiChu: `Chưa so được với ảnh gốc: ${chu(e)}` }); }
  }
}
