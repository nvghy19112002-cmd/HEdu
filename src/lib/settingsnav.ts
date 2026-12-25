// Điều hướng màn Cài đặt: danh sách mục (pane) và tìm cài đặt. Thuần, không đụng dữ liệu hay giá trị cài đặt.
import { fold } from './trashview';

export type PaneId = 'overview' | 'source' | 'display' | 'latex' | 'exam' | 'ai' | 'backup' | 'updates' | 'help';

export const PANES: { id: PaneId; label: string; hint: string }[] = [
  { id: 'overview', label: 'Tổng quan', hint: 'Tình trạng chung của HEdu' },
  { id: 'source', label: 'Nguồn dữ liệu', hint: 'Ngân hàng đang dùng và nơi lưu' },
  { id: 'display', label: 'Giao diện & hiển thị', hint: 'Nền tối, màu app, cỡ chữ' },
  { id: 'latex', label: 'LaTeX & TikZ', hint: 'TeX Live, bộ dịch, đầu file' },
  { id: 'exam', label: 'Đề thi', hint: 'Mẫu in, thông tin mặc định' },
  { id: 'ai', label: 'AI Gemini', hint: 'Khoá, mô hình, đồng ý gửi' },
  { id: 'backup', label: 'Dữ liệu & sao lưu', hint: 'Sao lưu, khôi phục, Thùng rác' },
  { id: 'updates', label: 'Cập nhật ứng dụng', hint: 'Kênh, bản mới, quay lại bản trước' },
  { id: 'help', label: 'Giới thiệu & trợ giúp', hint: 'Phiên bản, hướng dẫn ngắn' },
];

/** Một mục tìm được: mở đúng pane rồi cuộn tới khung có `aria-label` = `target`. */
export interface SettingEntry { pane: PaneId; label: string; target: string; words: string }

export const ENTRIES: SettingEntry[] = [
  { pane: 'overview', label: 'Tổng quan', target: '', words: 'tình trạng phiên bản thùng rác tex gemini sao lưu' },
  { pane: 'source', label: 'Nguồn dữ liệu đang dùng', target: 'Nguồn dữ liệu', words: 'ngân hàng đường dẫn thư mục json lưu ở đâu nguồn' },
  { pane: 'source', label: 'Dữ liệu mẫu', target: 'Dữ liệu', words: 'nạp câu mẫu đặt lại mẫu' },
  { pane: 'display', label: 'Nền sáng, nền tối và màu app', target: 'Nền và màu app', words: 'nền tối sáng dark mode theme màu xanh mực xanh bảng tím mực theo windows' },
  { pane: 'display', label: 'Phóng to / thu nhỏ giao diện', target: 'Cỡ hiển thị', words: 'zoom cỡ chữ phóng to thu nhỏ 80 150' },
  { pane: 'display', label: 'Cỡ hình trong xem trước', target: 'Cỡ hình trong xem trước', words: 'hình tỉ lệ cân bằng giữ nguyên figscale' },
  { pane: 'latex', label: 'Vẽ hình TikZ bằng TeX Live', target: 'Vẽ hình TikZ', words: 'tex live texlive pdflatex xelatex lualatex engine bộ dịch đường dẫn kiểm tra tikz hình cache đầu file preamble gói' },
  { pane: 'exam', label: 'Mẫu in đề thi', target: 'Mẫu in đề thi', words: 'mẫu in theme giao diện đề thi trình bày pdf khổ giấy' },
  { pane: 'exam', label: 'Thông tin mặc định của đề', target: 'Thông tin mặc định', words: 'sở phòng giáo dục trường tổ bộ môn đầu đề mặc định' },
  { pane: 'ai', label: 'AI Gemini', target: 'AI (Gemini)', words: 'ai gemini khoá khóa api key mô hình model đồng ý gửi google' },
  { pane: 'backup', label: 'Bản chụp .db, xuất JSON, kiểm tra toàn vẹn', target: 'Lưu trữ SQLite', words: 'sqlite chụp toàn vẹn xuất json khôi phục .db' },
  { pane: 'backup', label: 'Điểm khôi phục', target: 'Điểm khôi phục', words: 'quay lại hoàn tác khôi phục sqlite trước khi nhập' },
  { pane: 'backup', label: 'Sao lưu trọn bộ ra ổ khác', target: 'Sao lưu trọn bộ', words: 'usb ổ khác thư mục sao lưu trọn bộ khôi phục' },
  { pane: 'backup', label: 'Kho hình TikZ', target: 'Kho hình TikZ', words: 'nạp kho hình tikz' },
  { pane: 'backup', label: 'Sao lưu tự động', target: 'Sao lưu tự động', words: 'sao lưu tự động lịch hằng ngày tuần sao lưu ngay' },
  { pane: 'backup', label: 'Sao lưu trước cập nhật', target: 'Sao lưu trước cập nhật', words: 'sao lưu backup trước cập nhật khôi phục bản trước' },
  { pane: 'backup', label: 'Sao lưu thủ công / khôi phục từ file', target: 'Sao lưu thủ công', words: 'sao lưu file tải về khôi phục từ file json nhập xuất' },
  { pane: 'backup', label: 'Chia sẻ với đồng nghiệp', target: 'Chia sẻ với đồng nghiệp', words: 'chia sẻ đồng nghiệp gửi nhận gói ghép gộp ngân hàng giáo viên' },
  { pane: 'backup', label: 'Thùng rác', target: 'Thùng rác', words: 'thùng rác câu đã xoá khôi phục xoá hẳn' },
  { pane: 'backup', label: 'Nhật ký nhập', target: 'Nhật ký nhập', words: 'nhật ký nhập báo cáo lô nhập csv tệp' },
  { pane: 'updates', label: 'Phiên bản và cập nhật', target: 'Phiên bản và cập nhật', words: 'cập nhật update beta stable kênh phiên bản bản mới' },
  { pane: 'updates', label: 'Quay lại phiên bản trước', target: 'Quay lại phiên bản trước', words: 'quay lại rollback bản trước previous' },
  { pane: 'help', label: 'Giới thiệu & trợ giúp', target: '', words: 'giới thiệu trợ giúp hướng dẫn chẩn đoán github phiên bản' },
];

/** Tìm theo nhãn + từ khoá (bỏ dấu, không phân biệt hoa/thường, đủ mọi từ gõ vào). Chuỗi rỗng ⇒ không có kết quả. */
export function searchSettings(query: string): SettingEntry[] {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return ENTRIES.filter((e) => { const h = fold(`${e.label} ${e.words}`); return terms.every((t) => h.includes(t)); });
}

export const paneLabel = (id: PaneId): string => PANES.find((p) => p.id === id)?.label ?? id;

/** Tình trạng một mục ở Tổng quan: cần làm, đang ổn, hay chỉ để biết. */
export type SetState = 'can' | 'on' | 'tin';
const HAI_TUAN = 14 * 86_400_000;
/** Sao lưu tự động: tắt, chưa chạy lần nào hoặc quá hai tuần không chạy thì cần làm. */
export const backupState = (p: { freq: string; last: number }, now: number): SetState => (p.freq === 'off' || !p.last || now - p.last > HAI_TUAN ? 'can' : 'on');

/** Mở Cài đặt ở đúng một ngăn (vd Nhật ký nhập từ màn Nhập liệu): màn khác đặt, màn Cài đặt lấy một lần khi mở. */
let nextPane: PaneId | null = null;
let nextBlock: string | null = null;
/** `block` = nhãn của khung cần cuộn tới trong ngăn đó */
export const requestPane = (id: PaneId, block?: string) => { nextPane = id; nextBlock = block ?? null; };
export const takeBlock = (): string | null => { const b = nextBlock; nextBlock = null; return b; };
export const takePane = (): PaneId | null => { const p = nextPane; nextPane = null; return p; };
