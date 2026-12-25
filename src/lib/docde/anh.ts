// Ảnh trang đề: dựng từ PDF, đọc lại từ dự án, cắt theo khung. Chỉ chạy trong cửa sổ app (cần canvas).
import { loadLib } from '../../components/PdfViewer';
import { canvasShrink } from '../pdfview';
import { invoke } from '../platform';
import type { Box, Khung, Project } from './project';

const DPI = 200;
export const toB64 = (buf: ArrayBuffer): string => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
function trang(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  return [c, g];
}
const jpeg = (c: HTMLCanvasElement) => c.toDataURL('image/jpeg', 0.88).split(',')[1];

/** Mở một PDF, đưa từng trang đã chọn (JPEG base64, khoảng 200 dpi) cho `moi`. `chon` nhận tổng số trang, trả các trang cần lấy. */
export async function trangPdf(buf: ArrayBuffer, chon: (total: number) => number[], moi: (no: number, b64: string, i: number, n: number) => Promise<void>): Promise<void> {
  const lib = await loadLib();
  const d = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, useWorkerFetch: false, disableFontFace: true, verbosity: 0 }).promise;
  try {
    const nos = chon(d.numPages);
    for (const [i, no] of nos.entries()) {
      const pg = await d.getPage(no), base = pg.getViewport({ scale: DPI / 72 });
      const vp = pg.getViewport({ scale: (DPI / 72) * canvasShrink(base.width, base.height, 4000, 12_000_000) });
      const [c, g] = trang(vp.width, vp.height);
      await pg.render({ canvasContext: g, viewport: vp }).promise;
      await moi(no, jpeg(c), i, nos.length);
    }
  } finally { void d.destroy(); }
}
export async function anhJpeg(blob: Blob): Promise<string> {
  const bmp = await createImageBitmap(blob), k = canvasShrink(bmp.width, bmp.height, 4000, 12_000_000);
  const [c, g] = trang(bmp.width * k, bmp.height * k);
  g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return jpeg(c);
}
export const docTrang = (id: string, n: number): Promise<ArrayBuffer> => invoke<ArrayBuffer>('ocr_proj_read_page', { id, page: String(n) });

/** Cắt một khung của trang, chừa lề `le` phần nghìn để không mất nhãn sát mép. */
export async function catKhung(p: Project, k: Pick<Khung, 'page' | 'box'>, le = 8): Promise<string> {
  const bmp = await createImageBitmap(new Blob([await docTrang(p.id, k.page)], { type: 'image/jpeg' }));
  const [y0, x0, y1, x1] = [Math.max(0, k.box[0] - le), Math.max(0, k.box[1] - le), Math.min(1000, k.box[2] + le), Math.min(1000, k.box[3] + le)] satisfies Box;
  const w = ((x1 - x0) / 1000) * bmp.width, h = ((y1 - y0) / 1000) * bmp.height;
  const [c, g] = trang(w, h);
  g.drawImage(bmp, (x0 / 1000) * bmp.width, (y0 / 1000) * bmp.height, w, h, 0, 0, c.width, c.height); bmp.close();
  return jpeg(c);
}
