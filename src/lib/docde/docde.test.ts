// Bước Gắn khoá, so hai lượt, ghép hình, Cần xác minh, vòng dựng hình (AI giả lập).
import { BO_CUC_SCHEMA } from '../ai/tasks/bocuc';
import { DOC_KHOA_SCHEMA, parseDocKhoa } from '../ai/tasks/dapan';
import { DUNG_HINH_SCHEMA, parseHinh, parseSoHinh, SO_HINH_SCHEMA } from '../ai/tasks/hinh';
import { OCR_TRANG_SCHEMA } from '../ai/tasks/ocrtrang';
import { parseExTest } from '../extest';
import { dungHinh, type LuotHinh } from './dunghinh';
import { chayChep } from './chay';
import { canXem, cauXuat, chenHinh, dauMa, khacCua, noiDungDe, texCuoi } from './ghep';
import { chuanDapAn, dapAnTrongMa, datDapAn, ganKhoa, ghepKhoa, maDeCua } from './khoa';
import { newProject, type Cau, type Hinh, type Khung, type Project } from './project';
import { layKho, mo } from './kho';
import { layBanHai, soSanh } from './sosanh';
let fail = 0;
const ok = (c: boolean, m: string) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };
const R = String.raw;

ok(![BO_CUC_SCHEMA, DOC_KHOA_SCHEMA, DUNG_HINH_SCHEMA, SO_HINH_SCHEMA, OCR_TRANG_SCHEMA].some((k) => /"enum":\[[^\]]*""/.test(JSON.stringify(k))), 'khuôn không có giá trị enum rỗng (Gemini từ chối cả yêu cầu)');

console.log('Đọc đề: đáp án');
const v = (s: string) => chuanDapAn(s)?.v ?? null;
ok(v('b') === 'B' && v('Đ S Đ S') === 'ĐSĐS' && v('DSDS') === 'ĐSĐS' && v('a) Đúng b) Sai c) Sai d) Đúng') === 'ĐSSĐ' && v('D') === 'D', 'đưa đáp án về một dạng');
ok(v('-1.5') === '-1,5' && v('$2{,}5$') === '2,5' && v('12345') === null && v('?') === null && v('Đ S Đ') === null && v('A hoặc B') === null, 'số in; không đọc chắc thì bỏ');
const tn = R`\begin{ex}
  Cho 100\% số $x$. % ghi chú \choice {a}{b}
  \choice
  {$1$} % dong { le
  {$\dfrac{1}{2}$}
  {$3$}
  {$4$}
  \loigiai{ }
\end{ex}`;
const tnB = datDapAn(tn, 'tn', 'B')!;
ok(tnB.includes(R`{\True $\dfrac{1}{2}$}`) && tnB.replace(R`\True `, '') === tn, 'trắc nghiệm: chỉ thêm đúng một \\True, không đổi chữ nào khác');
ok(datDapAn(tnB, 'tn', 'B') === tnB && dapAnTrongMa(datDapAn(tnB, 'tn', 'D')!, 'tn') === 'D' && dapAnTrongMa(tn, 'tn') === '', 'gắn lại không nhân đôi; đổi khoá thì \\True chuyển chỗ');
ok(parseExTest(tnB).options[1].correct && parseExTest(tnB).options.filter((o) => o.correct).length === 1, 'bộ đọc của HEdu hiểu đáp án vừa gắn');
const ds = R`\begin{ex}
  Đề % CAN_XAC_MINH: nguon khong co khoa
  \choiceTF
  {a}
  {\True b}
  {c}
  {d}
  \loigiai{ }
\end{ex}`;
const dsK = datDapAn(ds, 'ds', 'Đ S S Đ')!;
ok(dapAnTrongMa(dsK, 'ds') === 'ĐSSĐ' && !dsK.includes('CAN_XAC_MINH'), 'đúng/sai: gắn đủ bốn ý, bỏ ghi chú "không có khoá"');
const tln = '\\begin{ex}\n  Tính\n  \\shortans{}\n  \\loigiai{ }\n\\end{ex}';
ok(datDapAn(tln, 'tln', '-1.5')?.includes('\\shortans{-1,5}') === true && datDapAn(tln, 'tln', 'B') === null && datDapAn(tn, 'tn', '-1,5') === null, 'trả lời ngắn; đáp án sai dạng thì không gắn');

const cau = (id: string, phan: Cau['phan'], so: string, dang: Cau['dang'], tex: string, lo = 0): Cau => ({ id, lo, phan, soNguon: so, dang, tex, orig: tex, canXacMinh: [], ok: [], loi: [] });
const khung = (id: string, page: number, loai: Khung['loai'], phan: Khung['phan'], c: string, so?: number): Khung => ({ id, page, loai, phan, cau: c, box: [100, 100, 300, 400], ...(so ? { so } : {}) });
const duAn = (): Project => ({ ...newProject('Thử', 'gemini-3.8-flash', Date.UTC(2026, 11, 25)), step: 3,
  pages: [1, 2, 3, 4].map((n) => ({ n, file: n < 3 ? 'a.pdf' : 'b.pdf', no: n, kieu: n % 2 ? 'de' as const : 'dapan' as const, trangThai: 'xong' as const })),
  chep: { lo: [{ pages: [1], trangThai: 'xong' }, { pages: [3], trangThai: 'xong' }], cau: [cau('a1', 'I', '1', 'tn', tn), cau('a2', 'II', '1', 'ds', ds), cau('a3', 'III', '1', 'tln', tln), cau('b1', 'I', '1', 'tn', tn, 1)] } });
const muc = parseDocKhoa(JSON.stringify({ muc: [{ phan: 'I', cau: '01', dap_an: 'b' }, { phan: 'II', cau: '1', dap_an: 'ĐSSĐ' }, { phan: 'I', cau: '9', dap_an: 'A' }, { cau: 'x', dap_an: 'A' }] }), 2, (() => { let i = 0; return () => `m${++i}`; })());
ok(muc.length === 3 && muc[0].cau === '1' && muc[0].dapAn === 'B' && muc[1].dapAn === 'Đ S S Đ', 'đọc JSON bảng đáp án, bỏ dòng không có số câu');
const p1 = { ...duAn(), khoa: { muc: [...muc, { ...muc[0], id: 'b', page: 4, dapAn: 'C' }], maDe: {}, gan: false } };
const g1 = ganKhoa(p1), lay = (p: Project, id: string) => { const c = p.chep.cau.find((x) => x.id === id)!; return dapAnTrongMa(c.tex, c.dang); };
ok(lay(g1, 'a1') === 'B' && lay(g1, 'b1') === 'C' && lay(g1, 'a2') === 'ĐSSĐ' && lay(g1, 'a3') === '', 'hai đề cùng số câu: mỗi đề theo bảng đáp án của nó; câu không có khoá để trống');
const x1 = canXem(g1);
ok(x1.some((m) => m.id === 'khoa:a3' && /không tự giải/.test(m.loi)) && x1.some((m) => m.id === 'thua:m3') && x1.some((m) => m.id === 'khoacu:a2') && x1.every((m) => m.cau !== 'a1'), 'Cần xác minh: câu thiếu khoá, đáp án thừa, dấu trên đề khác bảng');
ok(canXem({ ...g1, boQua: ['khoa:a3'] }).every((m) => m.id !== 'khoa:a3') && !canXem(p1).some((m) => m.id.startsWith('khoa:')), 'đã xem thì hết nhắc; chưa tới bước Gắn khoá thì chưa nhắc');
const p2 = { ...duAn(), khoa: { muc: [{ ...muc[0], maDe: '101' }, { ...muc[0], id: 'k2', maDe: '102', dapAn: 'D' }], maDe: {}, gan: false } };
ok(maDeCua(p2, 0).length === 2 && ghepKhoa(p2).kq.get('a1')?.tt === 'thieu' && lay(ganKhoa({ ...p2, khoa: { ...p2.khoa, maDe: { 0: '102' } } }), 'a1') === 'D', 'bảng nhiều mã đề: chưa chọn mã thì không gắn');
const bo = ganKhoa({ ...g1, khoa: { ...g1.khoa, muc: [] } });
ok(lay(bo, 'a1') === '' && lay(bo, 'a2') === 'SĐSS' && bo.chep.cau[0].tex === tn && JSON.stringify(ganKhoa(g1)) === JSON.stringify(g1), 'bỏ khoá thì câu trở lại như lúc chép; gắn lại không đổi gì');
const p3 = duAn(); p3.chep.cau.push(cau('a1b', 'I', '1', 'tn', tn)); p3.khoa.muc = muc;
ok(ghepKhoa(p3).kq.get('a1')?.tt === 'trung' && lay(ganKhoa(p3), 'a1') === '', 'hai câu trùng số: không đoán');

console.log('Đọc đề: so hai lượt');
const m1 = R`\begin{ex}
  Cho $y=\dfrac{x+1}{x-2}$ và $x=0$.
  \choice
  {\True $1{,}5$}{$2$}{$3$}{$4$}
  \loigiai{ }
\end{ex}`;
const m2 = R`\begin{ex} Cho $y=\frac{x+1}{x-2}$ và $x=3$.
  \choice {$1.5$} {$2$} {$3$} {$4$} % ghi chu
  \loigiai{ }
\end{ex}`;
const kh = soSanh(m1, m2);
ok(kh.length === 1 && kh[0].mot === '0' && kh[0].hai === '3', 'chỉ báo chỗ khác thật; cách viết, đáp án, chú thích không tính');
ok(layBanHai(m1, kh[0]) === m1.replace('x=0', 'x=3') && soSanh(m1.replace('x=0', 'x=3'), m2).length === 0, 'lấy bản hai: thay đúng một chỗ');
const thieu = soSanh('$a+b$', '$a+b+c$');
ok(thieu.length === 1 && thieu[0].mot === '' && layBanHai('$a+b$', thieu[0])?.replace(/\s/g, '') === '$a+b+c$', 'bản một thiếu: chèn thêm');
ok(layBanHai(R`$\dfrac{1}{2}$`, { mot: '1}{2', hai: '3', a: 7, b: 12, truoc: '', khoa: '' }) === null, 'làm lệch ngoặc thì không thay');
const ch: Cau = { ...cau('z', 'I', '1', 'tn', m1), hai: { tex: m2, giu: [] } };
ok(khacCua(ch).length === 1 && khacCua({ ...ch, hai: { tex: m2, giu: ['0→3'] } }).length === 0, 'chọn giữ bản một thì hết nhắc');

console.log('Đọc đề: ghép hình và xuất');
const H = R`\begin{tikzpicture}\draw (0,0)--(1,1);\end{tikzpicture}`;
const co = tn.replace('  \\choice\n', '  %%%HINH-1%%%\n  \\choice\n');
const im = chenHinh(co, 'tn', () => ({ ma: H, rong: false })), pi = parseExTest(im);
ok(im.includes('\\immini{') && pi.options.length === 4 && !!pi.figure?.includes('tikzpicture') && !im.includes('HINH-1') && /\\loigiai\{ \}\n\\end\{ex\}$/.test(im), 'một hình nhỏ: \\immini{lời đề + phương án}{hình}');
const ce = chenHinh(co, 'tn', () => ({ ma: H, rong: true }));
ok(ce.includes('\\begin{center}') && !ce.includes('\\immini') && parseExTest(ce).options.length === 4, 'hình rộng, bảng biến thiên: đặt giữa dòng');
ok(chenHinh(co, 'tn', () => null) === co, 'hình chưa dựng: giữ mốc');
const pa = chenHinh(tn.replace('{$3$}', '{\n%%%HINH-2%%%\n}'), 'tn', () => ({ ma: H, rong: false }));
ok(!!parseExTest(pa).options[2].text.includes('tikzpicture') && !pa.includes('immini'), 'phương án là hình: đặt trong phương án');
const p4: Project = { ...g1, step: 4, boCuc: { chot: true, khung: [khung('h', 1, 'hinh', 'I', '1', 1), khung('c1', 1, 'cau', 'I', '1'), khung('c4', 1, 'cau', 'I', '4')] }, chep: { ...g1.chep, cau: g1.chep.cau.map((c) => (c.id === 'a1' ? { ...c, tex: co } : c)) } };
const coH = (h: Partial<Hinh>): Project => ({ ...p4, hinh: [{ id: 'h', tikz: H, trangThai: 'giong', ghiChu: '', ...h }] });
const a1 = (p: Project) => texCuoi(p, p.chep.cau[0]);
ok(a1(coH({})).includes('tikzpicture') && a1(coH({ trangThai: 'loi' })) === co && a1(coH({ trangThai: 'anh' })).includes('\\includegraphics[width=5.7cm]{p20261225-'), 'hình lỗi không đưa vào câu; ảnh cắt dùng \\includegraphics');
const x4 = canXem(coH({ trangThai: 'lech', ghiChu: 'Thiếu nhãn B.' }));
ok(x4.some((m) => m.khung === 'h' && /Thiếu nhãn B/.test(m.loi)) && x4.some((m) => m.id === 'thieu:0:I:2') && x4.some((m) => m.id === 'sot:0|I|4') && new Set(x4.map((m) => m.id)).size === x4.length, 'Cần xác minh: hình lệch, thiếu số câu, câu chưa chép được; mã không trùng');
const cx = cauXuat(coH({ trangThai: 'lech', ghiChu: 'Thiếu nhãn B.' }), 0);
ok(/% CAN_XAC_MINH: .*Hinh 1: Khac anh goc\. Thieu nhan B\./.test(cx[0].tex) && /% CAN_XAC_MINH: De khong in dap an/.test(cx[2].tex) && cx.length === 3, 'xuất: chỗ còn mở thành ghi chú không dấu trong câu');
const nd = noiDungDe(p4, 0, true);
ok(nd.indexOf('PHẦN I.') < nd.indexOf('PHẦN II.') && nd.indexOf('PHẦN II.') < nd.indexOf('PHẦN III.') && !noiDungDe(p4, 0, false).includes('PHẦN'), 'xuất: tiêu đề phần đúng thứ tự');
ok(dauMa('ab') !== dauMa('ba') && dauMa('ab') === dauMa('ab'), 'dấu của mã');

console.log('Đọc đề: vòng dựng hình (AI giả lập)');
const nem = (f: () => unknown) => { try { f(); return false; } catch { return true; } };
ok(parseHinh(JSON.stringify({ tikz: `\`\`\`${H}\`\`\``, diem_thu: 'O(0;0)' })).tikz === H && nem(() => parseHinh(JSON.stringify({ tikz: H.replace('\\draw', '\\input{x}\\draw') }))) && nem(() => parseHinh(JSON.stringify({ tikz: 'không vẽ được' }))), 'lấy đúng khối hình; có lệnh đọc tệp thì bỏ');
ok(!parseSoHinh(JSON.stringify({ giong: true, lech: ['tô ngược'] })).giong, 'AI nói giống mà vẫn nêu chỗ khác ⇒ coi là lệch');
const tk = (s: string) => R`\begin{tikzpicture}` + s + R`\end{tikzpicture}`;
const goi: string[] = [], hinh = new Map<string, Partial<Hinh>>();
await dungHinh(['tot', 'sua', 'hong', 'lech', 'mang'].map((id) => ({ id, user: `đề ${id}` })), {
  goi: async (viec, luot: LuotHinh[], vong) => {
    goi.push(`${viec}${vong}:${luot.map((l) => l.id).join(',')}`);
    return new Map(luot.map((l): [string, string | Error] => [l.id, l.id === 'mang' ? new Error('Hết lượt hôm nay') : viec === 'so' ? JSON.stringify({ giong: l.id !== 'lech', lech: l.id === 'lech' ? ['Vùng gạch bị ngược.'] : [] }) : JSON.stringify({ loai: 'khac', tikz: tk(l.id === 'hong' || (l.id === 'sua' && vong === 0) ? 'LOI' : l.id) })]));
  },
  dich: async (t) => (t.includes('LOI') ? { loi: 'Undefined control sequence', log: '! Undefined', sua: true } : { svg: '<svg/>' }),
  anhGoc: async (id) => `goc-${id}`, anhDung: async () => 'dung',
  bao: (id, h) => hinh.set(id, { ...hinh.get(id), ...h }),
});
ok(goi.join(' | ') === 'dung0:tot,sua,hong,lech,mang | sua1:sua,hong | sua2:hong | so0:tot,lech,sua', `đúng số lượt gọi: ${goi.join(' | ')}`);
ok(hinh.get('tot')?.trangThai === 'giong' && hinh.get('sua')?.trangThai === 'giong' && hinh.get('lech')?.trangThai === 'lech' && hinh.get('lech')?.ghiChu === 'Vùng gạch bị ngược.', 'hình sửa được thì dùng, hình lệch nêu chỗ khác');
ok(hinh.get('hong')?.trangThai === 'loi' && /2\/2 vòng/.test(hinh.get('hong')?.ghiChu ?? '') && hinh.get('mang')?.ghiChu === 'Hết lượt hôm nay', 'quá 2 vòng thì dừng; lỗi mạng không tốn lượt sửa');

// Google chặn cả lô (RECITATION): chép từng nửa, giữ nửa đã được
for (const nuaHong of [false, true]) {
  const anhMoiLuot: number[] = [];
  class Channel { onmessage: (e: unknown) => void = () => undefined; }
  type X = { job: { pages: { id: string; more: unknown[] }[] }; onEvent: Channel };
  const invoke = async (cmd: string, x: X) => {
    if (cmd === 'ocr_proj_read_page') return new ArrayBuffer(3);
    if (cmd !== 'ocr_run') return null;
    let done = 0, failed = 0;
    for (const t of x.job.pages) {
      anhMoiLuot.push(1 + t.more.length); x.onEvent.onmessage({ type: 'started', pageId: t.id });
      if (t.more.length === 3 || (nuaHong && t.id === '1')) { failed++; x.onEvent.onmessage({ type: 'failed', pageId: t.id, error: { message: 'AI dừng mà không trả nội dung (RECITATION).' } }); continue; }
      const text = JSON.stringify({ trang_co_de: true, cau: [{ so_nguon: String(Number(t.id) + 1), phan: 'IV', dang: 'tl', dau_khoa: 'khong', tex: '\\begin{ex}\n  Tính.\n  \\loigiai{ }\n\\end{ex}' }] });
      done++; x.onEvent.onmessage({ type: 'done', pageId: t.id, reply: { text } });
    }
    x.onEvent.onmessage({ type: 'finished', done, failed });
    return null;
  };
  (globalThis as unknown as { window: unknown }).window = { __TAURI__: { core: { Channel, invoke } } };
  const p = newProject('chan', 'gemini-3.6-flash');
  p.pages = [1, 2, 3, 4].map((n) => ({ n, file: 'a.pdf', no: n, kieu: 'de' as const, trangThai: 'xong' as const }));
  p.boCuc = { chot: true, khung: [1, 2, 3, 4].map((n): Khung => ({ id: 'k' + n, page: n, box: [10, 10, 900, 900], loai: 'cau', phan: 'IV', cau: String(n), vatTrang: n === 3 })) };
  mo(p);
  const bao = await chayChep(), c = layKho().p!.chep;
  ok(anhMoiLuot.join() === '4,2,2', 'lô 4 trang bị chặn ⇒ chép 2 + 2 trang');
  if (!nuaHong) ok(c.lo[0].trangThai === 'xong' && c.cau.map((x) => x.soNguon).join() === '1,2' && bao === 'Xong 1 lô.', 'cả hai nửa được ⇒ lô xong, đủ câu, đúng thứ tự');
  else ok(c.lo[0].trangThai === 'loi' && c.cau.length === 1 && /trang 1, 2; còn thiếu trang 3, 4/.test(c.lo[0].loi ?? '') && /1 lô lỗi/.test(bao), 'một nửa vẫn bị chặn ⇒ giữ nửa kia, báo rõ trang còn thiếu');
}

if (fail) { console.error(`${fail} lỗi`); process.exit(1); }
console.log('docde: đạt hết.');
