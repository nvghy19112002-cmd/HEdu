// Xuất hình: SVG, PNG, JPG, PDF. Có TeX Live thì dịch bằng LaTeX thật (nét và chữ đúng như bản in); không có thì dựng ảnh tạm từ khung vẽ.
import { svgToPng } from '../../lib/examword';
import { invoke, isDesktop } from '../../lib/platform';
import { fullDoc } from '../../lib/vehinh/emit';
import { readTikz, boundsOf } from '../../lib/vehinh/read';
import { thumb } from '../../lib/vehinh/svg';
import { getSettings, isTikzReady, renderTikz } from '../../lib/tikz';

/** `tam` = ảnh tạm, chưa qua LaTeX */
export async function anhSvg(code: string): Promise<{ svg: string; tam: boolean }> {
  if (isTikzReady()) return { svg: (await renderTikz(code)).svg, tam: false };
  const { prims } = readTikz(code), b = boundsOf(prims); if (!b) throw new Error('Hình chưa có gì để xuất.');
  return { svg: thumb(prims, Math.ceil((b[2] - b[0]) * 37.8 + 12), Math.ceil((b[3] - b[1]) * 37.8 + 12), 'x', true), tam: true };
}
const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
export async function anhPng(svg: string): Promise<{ b64: string; blob: Blob }> { const { b64 } = await svgToPng(svg); return { b64, blob: new Blob([bytes(b64)], { type: 'image/png' }) }; }
export async function anhJpg(png: Blob): Promise<{ b64: string; blob: Blob }> {
  const im = await createImageBitmap(png), c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0);
  const b64 = c.toDataURL('image/jpeg', 0.94).split(',')[1]; return { b64, blob: new Blob([bytes(b64)], { type: 'image/jpeg' }) };
}
export function taiVe(name: string, blob: Blob): void { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
/** lưu ảnh qua hộp "Lưu thành…"; trả đường dẫn, '' nếu huỷ, null nếu tải về kiểu trình duyệt */
export async function luuAnh(name: string, b64: string, blob: Blob): Promise<string | null> {
  const dlg = window.__TAURI__?.dialog; if (!isDesktop() || !dlg) { taiVe(name, blob); return null; } const ext = name.split('.').pop()!;
  const path = await dlg.save({ title: 'Lưu ảnh', defaultPath: name, filters: [{ name: `Ảnh ${ext.toUpperCase()} (.${ext})`, extensions: [ext] }] }); if (!path) return ''; await invoke<void>('save_image_file', { path, b64 }); return path;
}
export const luuPdf = (code: string, base: string, destDir: string): Promise<string> => invoke<string>('tex_pdf_to_dir', { files: [{ path: 'hinh.tex', text: fullDoc(code) }], main: 'hinh.tex', texBin: getSettings().texBin.trim() || null, engine: 'pdflatex', destDir, base });
