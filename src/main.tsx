import { createRoot } from 'react-dom/client';
import 'katex/dist/katex.min.css';
import './styles.css';
import './macos.css';
import './muc.css';
import './muc-cau-hoi.css';
import './muc-kho-hinh.css';
import './muc-viec.css';
import './muc-nhap-de.css';
import './muc-soan-tex.css';
import './muc-he-thong.css';
import { App } from './App';
import { StorageUpgrade } from './components/StorageUpgrade';
import { isDesktop } from './lib/platform';
import { detectStorage } from './lib/storage';
import { initStore } from './lib/store';
import { startTheme } from './lib/theme';
import './muc-trinh-chieu.css'; // để riêng cuối: các màn khác cũng thêm CSS sau muc.css
import './muc-ve-hinh.css';
import './muc-doc-de.css';
import './muc-chia-se.css';
import './muc-trang-chinh.css';
import './muc-soan-de.css';

// Chọn nơi lưu (SQLite / JSON cũ), hỏi nâng cấp nếu cần, đọc dữ liệu đã lưu, rồi mới vẽ giao diện.
async function start() {
  startTheme();
  const root = createRoot(document.getElementById('root')!);
  if (isDesktop()) {
    const d = await detectStorage();
    if (d.kind === 'legacy') await new Promise<void>((done) => root.render(<StorageUpgrade onDone={done} />));
  }
  const boot = await initStore();
  root.render(<App boot={boot} />);
}
void start();
