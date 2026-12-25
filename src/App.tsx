import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppCtx, type FileOut, type Nav, type NavGuard, type Screen, useApp } from './app-context';
import { BootGate } from './components/BootGate';
import { AskHost } from './components/Ask';
import { CommandPalette } from './components/CommandPalette';
import { ZoomIndicator } from './components/ZoomControl';
import { startZoom } from './lib/zoom';
import { darkNow, setLook, subscribeLook } from './lib/theme';
import { FileDialog } from './components/FileDialog';
import { IcBank, IcEdit, IcHome, IcImport, IcLibrary, IcMoon, IcPlay, IcScan, IcSearch, IcShapes, IcCompass, IcSliders, IcSun, IcTex, IcTodo, IcTrash, IcTree } from './components/Icons';
import { isCtxKey, toggleCtx } from './lib/ctxcol';
import { featureOn, type FeatureKey } from './lib/features';
import type { BootResult } from './lib/store';
import { BankScreen } from './screens/Bank';
import { HomeScreen } from './screens/Home';
import { EditorScreen } from './screens/Editor';
import { ExamScreen } from './screens/Exam';
import { ExamLibraryScreen } from './screens/ExamLibrary';
import { KhoHinhScreen } from './screens/KhoHinh';
import { ImportScreen } from './screens/Extra';
import { DocDeScreen } from './screens/DocDe';
import { TexScratchScreen } from './screens/TexScratch';
import { SlideHost } from './components/SlideShow';
import { SlidesScreen } from './screens/Slides';
import { CurriculumScreen } from './screens/Curriculum';
import { SystemScreen } from './screens/System';
import { TrashScreen } from './screens/Trash';
import { VeHinhScreen } from './screens/VeHinh';
import { HealthScreen } from './screens/Health';
import { loadDecisions, trashCount, useDecisions } from './lib/dupdecisions';
import { loadIdReview } from './lib/idreview';
import { loadQHistory } from './lib/qhistory';
import { getStorageMode, storeName } from './lib/storage';
import { loadTemplates } from './lib/examtemplates';
import { UpdateProvider, useUpdates } from './update-context';
import { dataSig, runAutoBackup } from './lib/autobackup';
import { examList } from './lib/examlib';
import { getState, useBank } from './lib/store';
import { isDesktop } from './lib/platform';

// Thanh bên có chữ (mẫu bản 3, chủ dự án duyệt 23/12/2026): mọi màn nằm sẵn một lần bấm, chia theo việc của giáo viên.
type NavItem = { s: Screen; label: string; Icon: typeof IcEdit; also?: Screen; feature?: FeatureKey };
const NAV: { label: string; items: NavItem[] }[] = [
  { label: '', items: [{ s: 'home', label: 'Trang chính', Icon: IcHome }] },
  { label: 'Ngân hàng', items: [
    { s: 'bank', label: 'Câu hỏi', Icon: IcBank, also: 'editor' }, { s: 'khohinh', label: 'Hình TikZ', Icon: IcShapes }, { s: 'vehinh', label: 'Vẽ hình', Icon: IcCompass },
    { s: 'health', label: 'Cần xử lí', Icon: IcTodo }, { s: 'curriculum', label: 'Chương trình', Icon: IcTree }] },
  { label: 'Đưa đề vào', items: [{ s: 'import', label: 'Nhập đề', Icon: IcImport }, { s: 'docde', label: 'Đọc đề', Icon: IcScan }, { s: 'tex', label: 'Soạn TeX', Icon: IcTex }] },
  { label: 'Đề thi', items: [
    { s: 'examlib', label: 'Thư viện đề', Icon: IcLibrary }, { s: 'exam', label: 'Soạn đề', Icon: IcEdit, feature: 'exam' }, { s: 'slides', label: 'Trình chiếu', Icon: IcPlay }] },
  { label: 'Hệ thống', items: [{ s: 'system', label: 'Cài đặt', Icon: IcSliders }, { s: 'trash', label: 'Thùng rác', Icon: IcTrash }] },
];

export function App({ boot }: { boot: BootResult }) {
  if (!boot.ok) return <BootGate boot={boot} />;
  return <Shell recovered={boot.recovered} />;
}

function Shell({ recovered }: { recovered: boolean }) {
  const [nav, setNav] = useState<Nav>({ screen: 'home' });
  const [msg, setMsg] = useState<{ text: string; action?: { label: string; run(): void } } | null>(null);
  const [palette, setPalette] = useState(false);
  const [file, setFile] = useState<FileOut | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const toast = useCallback((m: string, action?: { label: string; run(): void }) => {
    setMsg({ text: m, action });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), action ? 8000 : 4200);
  }, []);
  const guard = useRef<NavGuard | null>(null);
  const setGuard = useCallback((g: NavGuard | null) => { guard.current = g; }, []);
  const go = useCallback((n: Nav) => {
    // còn thay đổi chưa lưu thì hỏi trước; đồng ý mới đi tiếp
    if (guard.current && !guard.current(() => { guard.current = null; go(n); })) return;
    // Lối vào sót lại tới một màn đang tắt thì về Ngân hàng, không mở tính năng đã tắt.
    if (n.screen === 'exam' && !featureOn('exam')) {
      setNav({ screen: 'bank' });
      toast('Tạo đề đang tạm ngưng trong bản này.');
      window.scrollTo(0, 0);
      return;
    }
    setNav(n);
    window.scrollTo(0, 0);
  }, [toast]);
  const api = useMemo(() => ({ nav, go, toast, openPalette: () => setPalette(true), setGuard, showFile: setFile }), [nav, go, toast, setGuard]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // trình soạn LaTeX dùng Ctrl+K để xoá dòng (như TeXstudio) và đã chặn sự kiện thì không mở bảng lệnh
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !e.defaultPrevented) { e.preventDefault(); setPalette((p) => !p); }
      // Ctrl+B: ẩn/hiện cột ngữ cảnh (Mục lục…); không bắt khi đang gõ trong ô nhập/trình soạn
      if (!e.defaultPrevented && isCtxKey(e, e.target as HTMLElement | null)) { e.preventDefault(); toggleCtx(); }
    };
    const onSaveErr = () => toast('Không ghi được dữ liệu xuống đĩa. Hãy tạo file sao lưu và kiểm tra ổ đĩa.');
    window.addEventListener('keydown', onKey);
    window.addEventListener('hedu-save-error', onSaveErr);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('hedu-save-error', onSaveErr); };
  }, [toast]);

  useEffect(() => startZoom(), []);
  // nạp tệp phụ (quyết định trùng, thùng rác) ngay khi mở app để sao lưu luôn đầy đủ
  useEffect(() => { void loadDecisions(); void loadIdReview(); void loadTemplates(); void loadQHistory(isDesktop() ? (getStorageMode() === 'sqlite' ? 'sqlite' : 'none') : 'web'); }, []);
  // sao lưu tự động theo lịch (nếu đến hạn và dữ liệu đã đổi); chỉ bản cài Windows, trễ để không tranh việc lúc mở app
  useEffect(() => {
    if (!isDesktop()) return;
    const t = window.setTimeout(() => {
      void (async () => {
        const st = getState();
        const sig = dataSig({ count: st.questions.length, maxUpdated: st.questions.reduce((m, q) => Math.max(m, q.updatedAt), 0) }, await examList().catch(() => []));
        const r = await runAutoBackup(sig, Date.now());
        if (r.ran && r.message) toast(r.message);
      })();
    }, 30_000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (recovered) toast('File dữ liệu bị lỗi nên HEdu đã lấy lại từ bản dự phòng. Nên kiểm tra các câu vừa soạn gần đây.');
  }, [recovered, toast]);

  const onFound = useCallback((u: { version: string }) => toast(`Có bản mới v${u.version}. Vào mục Cài đặt để cập nhật.`), [toast]);

  return (
    <AppCtx.Provider value={api}>
      <UpdateProvider onFound={onFound}>
        <Frame screen={nav.screen} nav={nav} />
        {palette && <CommandPalette onClose={() => setPalette(false)} />}
        <SlideHost />
        {file && <FileDialog file={file} onClose={() => setFile(null)} onToast={toast} />}
        {msg && <div className="toast" role="status">{msg.text}{msg.action && <button type="button" className="toast-act" onClick={() => { const a = msg.action; setMsg(null); a?.run(); }}>{msg.action.label}</button>}</div>}
        <AskHost />
        <ZoomIndicator />
      </UpdateProvider>
    </AppCtx.Provider>
  );
}

function Frame({ screen, nav }: { screen: Screen; nav: Nav }) {
  const { go, openPalette } = useApp();
  const { available, info } = useUpdates();
  const kho = storeName(isDesktop(), info?.dataDir);
  useDecisions(); // theo dõi để số câu trong Thùng rác luôn đúng; tệp phụ được đọc ở Shell lúc mở app
  const trashN = trashCount();
  const { questions } = useBank();
  const dark = useSyncExternalStore(subscribeLook, darkNow, darkNow);
  const count = (s: Screen) => (s === 'bank' ? questions.length : s === 'trash' ? trashN : 0);
  return (
    <div className="app" data-kho={kho.kind}>
      <nav className="rail" aria-label="Điều hướng chính">
        <div className="nv-brand"><i aria-hidden="true">√</i><b>HEdu</b><span className="nv-kho" title={kho.title}>{kho.name}</span></div>
        <button type="button" className="nv-find" onClick={openPalette} title="Tìm mọi thứ (Ctrl K)"><IcSearch /><span>Tìm mọi thứ</span><kbd>Ctrl K</kbd></button>
        {NAV.map((g) => (
          <div key={g.label} className="nv-g" role="group" aria-label={g.label || undefined}>
            {g.label && <span className="nv-l" aria-hidden="true">{g.label}</span>}
            {g.items.filter((x) => !x.feature || featureOn(x.feature)).map((x) => (
              <button key={x.s} type="button" className="nv" title={x.label} aria-current={screen === x.s || screen === x.also ? 'page' : undefined} onClick={() => go({ screen: x.s })}>
                <x.Icon size={18} /><span>{x.label}</span>
                {count(x.s) > 0 && <small>{count(x.s).toLocaleString('vi-VN')}</small>}
                {x.s === 'system' && available && <em role="img" aria-label={`Có bản mới v${available.version}`}>Mới</em>}
              </button>
            ))}
          </div>
        ))}
        <button type="button" className="nv nv-end" title={dark ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối'} onClick={() => setLook({ mode: dark ? 'light' : 'dark' })}>{dark ? <IcSun size={18} /> : <IcMoon size={18} />}<span>{dark ? 'Nền sáng' : 'Nền tối'}</span></button>
      </nav>
      <main className="main">
        {screen === 'home' && <HomeScreen />}
        {screen === 'editor' && <EditorScreen key={nav.editUid ?? `new:${nav.newAt ? JSON.stringify(nav.newAt) : ''}`} editUid={nav.editUid} newAt={nav.newAt} fromBank={nav.fromBank} />}
        {screen === 'bank' && <BankScreen />}
        {screen === 'exam' && featureOn('exam') && <ExamScreen pick={nav.examPick} />}
        {screen === 'import' && <ImportScreen />}
        {screen === 'docde' && <DocDeScreen />}
        {screen === 'tex' && <TexScratchScreen />}
        {screen === 'examlib' && <ExamLibraryScreen />}
        {screen === 'curriculum' && <CurriculumScreen />}
        {screen === 'khohinh' && <KhoHinhScreen />}
        {screen === 'vehinh' && <VeHinhScreen />}
        {screen === 'trash' && <TrashScreen />}
        {screen === 'health' && <HealthScreen />}
        {screen === 'system' && <SystemScreen />}
        {screen === 'slides' && <SlidesScreen />}
      </main>
    </div>
  );
}
