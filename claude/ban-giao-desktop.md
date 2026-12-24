# Bàn giao HEdu (25/12/2026, phiên Claude Code desktop)

Quy tắc chung ở `AGENTS.md`. Ghi đè tệp này mỗi lần dừng việc.

## Trạng thái
- main 16c3b6f (#321, màn Vẽ hình). beta.68 là bản phát hành mới nhất; beta.69 chưa có phép.
- Đợt 2 của màn Vẽ hình (thao tác chuẩn, bố cục, nối với ô soạn câu) ở nhánh `claude/ve-hinh-2`: chờ chủ dự án cho gộp.

## Màn Vẽ hình
- Lõi `src/lib/vehinh/` không phụ thuộc giao diện: `scene` (mô hình hình học) → `emit` (sinh mã TikZ) → `read` (đọc mã thành nét) → `svg`. Khung vẽ LUÔN dựng từ mã, nên sửa mã hay sửa hình đều đi cùng một đường.
- `edit.applyCode` đưa mã gõ tay về đối tượng; lệnh không hiểu giữ nguyên ở loại `raw`.
- `tools` (công cụ), `pick` (bấm, bắt dính, kéo), `mau` (hình mẫu), `dovat` (113 đồ vật), `bbt`, `chart`, `tree` (ba trang bảng), `doc` (tệp `.hinh`).
- Giao diện: `src/screens/VeHinh.tsx`, `src/components/vehinh/`, `src/muc-ve-hinh.css`.
- `sua` (cắt, chép, dán, thứ tự, ẩn hiện, sửa nhanh), `kho` (Hình của tôi: `hedu.vehinh` là mã hình đang mở, mỗi hình một khoá `hedu.vehinh.h.<mã>`). Cách nhìn ở `hedu.vehinh.nhin`; phím ở `hedu.vehinh.phim`; màu riêng ở `hedu.vehinh.mau`.
- Kiểm: `src/lib/vehinh/vehinh.test.ts` (26 nhóm).
- `VeHinhChen` (cuối `src/screens/VeHinh.tsx`) mở màn vẽ phủ lên màn khác: ô soạn câu, Soạn TeX, Kho hình đều dùng nó. `tikzTai` trong `lib/khochen.ts` tìm hình ở chỗ con trỏ. Mở ra mà không sửa thì mã cũ giữ nguyên văn.
- `src/components/FigureBuilder.tsx` (công cụ vẽ cũ) không còn nơi nào gọi; chưa xoá, chờ chủ dự án.
