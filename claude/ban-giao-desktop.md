# Bàn giao HEdu (25/12/2026, phiên Claude Code desktop)

Quy tắc chung ở `AGENTS.md`. Ghi đè tệp này mỗi lần dừng việc.

## Trạng thái
- main 75cb943 (#320). beta.68 là bản phát hành mới nhất; beta.69 chưa có phép.
- Màn Vẽ hình ở PR #321, nhánh `claude/ve-hinh`: chờ chủ dự án cho gộp.

## Màn Vẽ hình
- Lõi `src/lib/vehinh/` không phụ thuộc giao diện: `scene` (mô hình hình học) → `emit` (sinh mã TikZ) → `read` (đọc mã thành nét) → `svg`. Khung vẽ LUÔN dựng từ mã, nên sửa mã hay sửa hình đều đi cùng một đường.
- `edit.applyCode` đưa mã gõ tay về đối tượng; lệnh không hiểu giữ nguyên ở loại `raw`.
- `tools` (công cụ), `pick` (bấm, bắt dính, kéo), `mau` (hình mẫu), `dovat` (113 đồ vật), `bbt`, `chart`, `tree` (ba trang bảng), `doc` (tệp `.hinh`).
- Giao diện: `src/screens/VeHinh.tsx`, `src/components/vehinh/`, `src/muc-ve-hinh.css`.
- Hình tự giữ ở localStorage `hedu.vehinh`; phím ở `hedu.vehinh.phim`; màu riêng ở `hedu.vehinh.mau`.
- Kiểm: `src/lib/vehinh/vehinh.test.ts` (18 nhóm).
