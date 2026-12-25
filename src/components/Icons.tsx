// Biểu tượng nét mảnh, vẽ bằng SVG (không dùng emoji).
type P = { size?: number };
const base = (size: number) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true });

export const IcEdit = ({ size = 22 }: P) => <svg {...base(size)}><path d="M4 20h4L19 9l-4-4L4 16v4z" /><path d="M13.5 6.5l4 4" /></svg>;
export const IcBank = ({ size = 22 }: P) => <svg {...base(size)}><path d="M4 5h4v14H4zM10 5h4v14h-4z" /><path d="M16 6.5l3.5-1 3 13-3.5 1z" /></svg>;
export const IcLibrary = ({ size = 22 }: P) => <svg {...base(size)}><path d="M4 5h5v14H4zM11 5h5v14h-5zM18.5 6l2.5 13" /></svg>;
export const IcExam = ({ size = 22 }: P) => <svg {...base(size)}><path d="M6 3h8l5 5v13H6z" /><path d="M14 3v5h5M9.5 13h6M9.5 17h6" /></svg>;
export const IcScan = ({ size = 22 }: P) => <svg {...base(size)}><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 9h10M7 12h10M7 15h6" /></svg>;
export const IcImport = ({ size = 22 }: P) => <svg {...base(size)}><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>;
export const IcTex = ({ size = 22 }: P) => <svg {...base(size)}><path d="M8 5c-2 0-3 1-3 3v2.5c0 1-.6 1.5-1.5 1.5.9 0 1.5.5 1.5 1.5V16c0 2 1 3 3 3M16 5c2 0 3 1 3 3v2.5c0 1 .6 1.5 1.5 1.5-.9 0-1.5.5-1.5 1.5V16c0 2-1 3-3 3" /><path d="M10 9.5l4 5M14 9.5l-4 5" /></svg>;
export const IcTree = ({ size = 22 }: P) => <svg {...base(size)}><path d="M6 4v16M6 8h7M6 15h7" /><path d="M13 6h6v4h-6zM13 13h6v4h-6z" /></svg>;
export const IcShapes = ({ size = 22 }: P) => <svg {...base(size)}><circle cx="8" cy="8" r="4" /><path d="M14 14h6v6h-6zM4 20l4.5-7 4.5 7z" /></svg>;
export const IcCompass = ({ size = 22 }: P) => <svg {...base(size)}><circle cx="12" cy="5" r="2" /><path d="M11 7L6 20M13 7l5 13M8.5 14.5c2.200 1.300 4.800 1.300 7 0" /></svg>;
export const IcPlay = ({ size = 22 }: P) => <svg {...base(size)}><rect x="3" y="4" width="18" height="13" rx="2" /><path d="m10 8 5 2.5-5 2.5zM8 21h8" /></svg>;
export const IcBackup = ({ size = 22 }: P) => <svg {...base(size)}><path d="M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z" /><path d="M4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></svg>;
export const IcSearch = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>;
export const IcCopy = ({ size = 18 }: P) => <svg {...base(size)}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></svg>;
export const IcMore = ({ size = 18 }: P) => <svg {...base(size)}><circle cx="5" cy="12" r="1.4" fill="currentColor" /><circle cx="12" cy="12" r="1.4" fill="currentColor" /><circle cx="19" cy="12" r="1.4" fill="currentColor" /></svg>;
export const IcHealth = ({ size = 22 }: P) => <svg {...base(size)}><path d="M3 12h4l2.5-6 4 12 2.5-6H21" /></svg>;
export const IcTrash = ({ size = 18 }: P) => <svg {...base(size)}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>;
export const IcCheck = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2.25}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
export const IcCheckCircle = ({ size = 22 }: P) => <svg {...base(size)} strokeWidth={2}><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.5 2.5L16 9.5" /></svg>;
export const IcAlert = ({ size = 22 }: P) => <svg {...base(size)} strokeWidth={2}><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17.5v.5" /></svg>;
export const IcPlus = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><path d="M12 5v14M5 12h14" /></svg>;
export const IcX = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><path d="M6 6l12 12M18 6L6 18" /></svg>;
export const IcLock = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
export const IcUnlock = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 7.5-2" /></svg>;
export const IcSwap = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4" /></svg>;
export const IcDice = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><rect x="4" y="4" width="16" height="16" rx="3" /><circle cx="9" cy="9" r="1.2" fill="currentColor" /><circle cx="15" cy="15" r="1.2" fill="currentColor" /><circle cx="15" cy="9" r="1.2" fill="currentColor" /><circle cx="9" cy="15" r="1.2" fill="currentColor" /></svg>;
// Khu Hệ thống (danh sách mục Cài đặt)
export const IcSpark = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></svg>;
export const IcInfo = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></svg>;
export const IcRefresh = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4" /></svg>;
export const IcGauge = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><path d="M4 18a8 8 0 1 1 16 0" /><path d="M12 18l4-6" /></svg>;
export const IcMonitor = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></svg>;
// Thanh bên và nút nền
export const IcHome = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><path d="M4 11l8-7 8 7v8a1.500 1.500 0 0 1-1.500 1.500H15V14H9v6.500H5.500A1.500 1.500 0 0 1 4 19z" /></svg>;
export const IcTodo = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><path d="M3 5.500L4.500 7l3-3M3 12.500L4.500 14l3-3M3 19.500L4.500 21l3-3M11 6h10M11 13h10M11 20h10" /></svg>;
export const IcSliders = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.500" /><circle cx="8" cy="17" r="2.500" /></svg>;
export const IcSun = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400" /></svg>;
export const IcMoon = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2}><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z" /></svg>;
export const IcChev = ({ size = 16 }: P) => <svg {...base(size)} strokeWidth={2.2}><path d="m9 6 6 6-6 6" /></svg>;
export const IcStar = ({ size = 16 }: P) => <svg {...base(size)}><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></svg>;
export const IcAskMark = ({ size = 16 }: P) => <svg {...base(size)}><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .8-1 1.6M12 16.5v.1" /></svg>;
export const IcColumn = ({ size = 16 }: P) => <svg {...base(size)}><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><path d="M9.5 5v14" /></svg>;
export const IcRows = ({ size = 16 }: P) => <svg {...base(size)}><path d="M4 6h16M4 12h16M4 18h16" /></svg>;
export const IcGrid = ({ size = 16 }: P) => <svg {...base(size)}><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>;
export const IcExpand = ({ size = 16 }: P) => <svg {...base(size)}><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" /></svg>;
