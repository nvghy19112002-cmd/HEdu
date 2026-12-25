import { checkCau, ocrJob, OCR_TRANG_SYSTEM, parsePageRange, parseTrang } from './ocrtrang';
let fail = 0;
const ok = (c: boolean, m: string) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };

console.log('Nhiệm vụ AI ocr-trang');
const tn = String.raw`\begin{ex}%[2D1H2-1]
  Hàm số $y=f(x)$ đồng biến trên khoảng nào?
  \choice
  {$\left(-\infty;-1\right)$}
  {\True $(-1;1)$}
  {$(0;+\infty)$}
  {$(-2;2)$}
  \loigiai{ }
\end{ex}`;
ok(checkCau(tn, 'tn').length === 0, 'câu trắc nghiệm đúng khuôn: không lỗi');
ok(checkCau(tn.replace('\\loigiai{ }', '\\loigiai{Ta có...}'), 'tn').some((e) => e.includes('loigiai')), 'có nội dung lời giải ⇒ báo (OCR thuần)');
ok(checkCau(tn.replace('{\\True $(-1;1)$}', '{$(-1;1)$ \\True}'), 'tn').some((e) => e.includes('đầu nhóm')), '\\True không đứng đầu nhóm ⇒ báo');
ok(checkCau(tn.replace('{$(0;+\\infty)$}', '{\\True $(0;+\\infty)$}'), 'tn').some((e) => e.includes('hơn một')), 'hai \\True ⇒ báo');
ok(checkCau(tn.replace('\\end{ex}', ''), 'tn').length > 0, 'thiếu \\end{ex} ⇒ báo');
ok(checkCau(tn.replace('{$(-2;2)$}', '{$(-2;2)$'), 'tn').some((e) => e.includes('cân')), 'ngoặc không cân ⇒ báo');
ok(checkCau(tn.replace('{$(-2;2)$}', '{$\\frac{1}{2}$} % { trong chú thích'), 'tn').some((e) => e.includes('cấm')), '\\frac bị cấm, { trong chú thích không tính');
const tln = String.raw`\begin{ex}
  Tính $x$.
  \shortans{-1,5}
  \loigiai{ }
\end{ex}`;
ok(checkCau(tln, 'tln').length === 0 && checkCau(tln.replace('-1,5', '-12,5'), 'tln').length === 1 && checkCau(tln.replace('-1,5', ''), 'tln').length === 0, '\\shortans ≤ 4 ký tự, rỗng được');

const r = parseTrang(JSON.stringify({ trang_co_de: true, cau: [{ so_nguon: '3', dang: 'tn', tex: tn, hinh: [[100, 50, 300, 400], [5, 5, 1, 1], [0, 0, 2000, 10]], can_xac_minh: ['PA D: -2 hay -3?'] }], cau_dang_do: true }));
ok(r.coDe && r.cau.length === 1 && r.cau[0].hinh.length === 1 && r.cau[0].canXacMinh.length === 2 && r.dangDo, 'đọc JSON; bỏ toạ độ hình sai thang/ngược');
ok(parseTrang('{"trang_co_de":false,"cau":[{"so_nguon":"1","dang":"tn","tex":"x"}]}').cau.length === 0, 'trang không có đề ⇒ không lấy câu nào');
const mot = (dau_khoa: string, tex: string) => parseTrang(JSON.stringify({ trang_co_de: true, cau: [{ so_nguon: '1', dang: 'tn', dau_khoa, tex }] })).cau[0].tex;
ok(mot('khong', '{\\True $1$}') === '{$1$}' && mot('gach chan B', '{\\True $1$}') === '{\\True $1$}', 'không thấy khoá in mà vẫn đặt \\True ⇒ gỡ; có dấu khoá ⇒ giữ');
ok(mot('khong', 'hệ \\$\\heva{&x>0\\\\&y>0}\\$, giá 5\\$ và 7\\$') === 'hệ $\\heva{&x>0\\\\&y>0}$, giá 5\\$ và 7\\$', '\\$ quanh công thức ⇒ $; đô la thật giữ nguyên');
ok(mot('', '{\\True $1$}') === '{$1$}' && mot('bang dap an', '{\\True $1$}') === '{$1$}', 'bỏ trống dau_khoa, hoặc lấy từ bảng đáp án ⇒ gỡ \\True (bảng do bước Gắn khoá đọc)');
ok(mot('khong', 'Tính $x$.\n  \\shortans{-6}') === 'Tính $x$.\n  \\shortans{}' && mot('in dap so canh cau', '\\shortans{-6}') === '\\shortans{-6}', 'không thấy khoá in mà vẫn điền đáp số ⇒ để trống');
ok(['%%HINH-4===', '%%HINH-4%%', '%%%HINH-4%%%'].every((m) => mot('khong', '  Đề.\n  ' + m + '\n  Hỏi gì?') === '  Đề.\n  %%%HINH-4%%%\n  Hỏi gì?'), 'mốc hình viết lệch dấu ⇒ đưa về đúng mốc');
ok(mot('khong', 'hình bên %%%HINH-1%%% (phần trắng)?') === 'hình bên\n  %%%HINH-1%%%\n  (phần trắng)?' && mot('khong', '{%%%HINH-2%%%}') === '{\n  %%%HINH-2%%%\n  }', 'mốc hình viết giữa dòng ⇒ tách dòng riêng, không nuốt chữ và ngoặc phía sau');
ok(checkCau(tn.replace('$(-2;2)$', '$\\heva storyline{x>0\\\\ y>0}$'), 'tn').some((e) => e.includes('heva')) && checkCau(tn.replace('$(-2;2)$', '$\\heva{&x>0\\\\ &y>0}$'), 'tn').length === 0, '\\heva kèm chữ rác ⇒ báo');
ok(checkCau(tn.replace('{$(-2;2)$}', '{$(-2;2)}'), 'tn').some((e) => e.includes('$')) && checkCau(tn.replace('{$(-2;2)$}', '{5\\$} % giá $'), 'tn').length === 0, 'lẻ dấu $ ⇒ báo; \\$ và chú thích không tính');
const dd = (d: boolean) => parseTrang(JSON.stringify({ trang_co_de: true, cau: [1, 2].map((n) => ({ so_nguon: String(n), dang: 'tn', dau_khoa: 'khong', tex: tn })), cau_dang_do: d })).cau.map((c) => c.canXacMinh.length).join();
ok(dd(true) === '0,1' && dd(false) === '0,0', 'AI báo câu cuối còn dở ⇒ vào Cần xác minh');
let threw = false; try { parseTrang('{"cau":1}'); } catch { threw = true; }
ok(threw, 'khuôn sai ⇒ ném lỗi cho riêng trang đó');
const j = ocrJob('j1', 'gemini-3.8-flash', [{ id: 'p1', mime: 'image/png', dataB64: 'AAAA' }]);
ok(j.thinkingLevel === 'low' && j.parallel === 2 && j.schema.required.includes('cau'), 'dựng lượt gửi ocr_run');
ok(/DỮ LIỆU/.test(OCR_TRANG_SYSTEM) && /\\loigiai\{ \}/.test(OCR_TRANG_SYSTEM) && /left\./.test(OCR_TRANG_SYSTEM), 'prompt có: chống tiêm lệnh, OCR thuần, ngoặc tự giãn');

ok(JSON.stringify(parsePageRange('1-3, 5', 8)) === '[1,2,3,5]' && parsePageRange('', 3)?.length === 3 && JSON.stringify(parsePageRange('5;2-3,3', 6)) === '[2,3,5]', 'khoảng trang "1-3, 5"');
ok(parsePageRange('0', 5) === null && parsePageRange('3-1', 5) === null && parsePageRange('9', 5) === null && parsePageRange('a', 5) === null, 'khoảng trang sai ⇒ null');

// Các lỗi Gemini thật mắc ngày 26/12/2026 (chữ trong ví dụ là tự đặt)
{
  const L = String.raw;
  const doc = (tex: string, them = {}) => parseTrang(JSON.stringify({ trang_co_de: true, cau: [{ so_nguon: '1', phan: 'I', dang: 'tn', dau_khoa: 'khong', tex, ...them }] })).cau[0];
  const pa = (x: string, de = 'Hỏi gì?') => [L`\begin{ex}`, '  ' + de, L`  \choice`, '  {' + x + '}', '  {$1$}', '  {$2$}', '  {$3$}', L`  \loigiai{ }`, L`\end{ex}`].join('\n');
  const mot = doc(L`\begin{ex}\n  Cho $\heva{x \ne 1 \\ y \ge 2}$, $\nu$.\n  \choice\n  {$1$}\n  {$2$}\n  {$3$}\n  {$4$}\n  \loigiai{ }\n\end{ex}`);
  ok(mot.tex.split('\n').length === 9 && mot.tex.includes(L`\ne 1 \\ y`) && mot.tex.includes(L`$\nu$`) && !mot.loi.length, 'xuống dòng bị viết thành hai chữ \\n ⇒ dòng thật; \\ne, \\nu giữ nguyên');
  ok(doc(pa(L`\heva{x>1 \\ y<2}`)).tex.includes(L`{$\heva{x>1 \\ y<2}$}`), 'phương án là hệ mà quên $ ⇒ thêm $');
  ok(doc(pa(L`\left(0;\dfrac{1}{2}\right)`)).tex.includes(L`{$\left(0;\dfrac{1}{2}\right)$}`), 'phương án \\left(…\\right) quên $ ⇒ thêm $');
  const hong = doc(pa(L`\$\heva{x>1 \\ y<2}\}$`));
  ok(hong.tex.includes(L`{$\heva{x>1 \\ y<2}$}`) && !hong.loi.length, 'phương án viết \\$…\\}$ ⇒ $…$');
  ok(doc(pa(L`\True \heva{x>1 \\ y<2}`), { dau_khoa: 'gach chan A' }).tex.includes(L`{\True $\heva{x>1 \\ y<2}$}`), '\\True vẫn đứng đầu, ngoài $');
  const chu = doc(pa(L`\dfrac{1}{2} quãng đường`));
  ok(!chu.tex.includes(L`$\dfrac`) && chu.loi.some((x) => x.includes('ngoài dấu $')), 'công thức lẫn chữ thường ⇒ không tự sửa, có báo');
  ok(!doc(pa('$5$', L`Xét \[x \ge 1\] và \begin{align*} x &\le 2 \end{align*}`)).loi.length, 'công thức trong \\[…\\] và align không bị báo nhầm');
}

if (fail) process.exit(1);
console.log('ai/tasks/ocrtrang: đạt hết.');
