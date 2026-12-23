import { DEFAULT_LOOK, isDark, parseLook } from './theme';
let fail = 0;
const ok = (c: boolean, m: string) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
console.log('nền và màu app');
ok(eq(parseLook(null), DEFAULT_LOOK), 'chưa lưu: nền sáng, xanh mực');
ok(eq(parseLook('{"mode":"dark","tone":"tim"}'), { mode: 'dark', tone: 'tim' }), 'đọc lại đúng');
ok(eq(parseLook('{"mode":"xyz","tone":"toString"}'), DEFAULT_LOOK), 'giá trị lạ về mặc định');
ok(eq(parseLook('hỏng'), DEFAULT_LOOK) && eq(parseLook('null'), DEFAULT_LOOK), 'chuỗi hỏng về mặc định');
ok(isDark('system', true) && !isDark('system', false) && !isDark('light', true) && isDark('dark', false), 'theo Windows chỉ khi chọn');
if (fail) { console.error(`${fail} lỗi`); process.exit(1); }
