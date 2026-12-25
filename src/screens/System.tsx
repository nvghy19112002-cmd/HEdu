// Màn hình Hệ thống: phiên bản, cập nhật (kênh chính thức / beta), quay lại bản trước,
// sao lưu tự động trước cập nhật, sao lưu thủ công, dữ liệu mẫu.
import { LookPanel } from '../components/LookPanel';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../app-context';
import { FullBackupPanel } from '../components/FullBackupPanel';
import { dataSig, FREQ_LABEL, loadPrefs, runAutoBackup, savePrefs, type BackupFreq } from '../lib/autobackup';
import { examList } from '../lib/examlib';
import { getState } from '../lib/store';
import { IcAlert, IcCheckCircle } from '../components/Icons';
import { SetRow } from '../components/SetRow';
import { isDesktop } from '../lib/platform';
import { getStorageMode, storageSummary } from '../lib/storage';
import { clearTikzCache, defaultPreamble, findTeX, getSettings as getTikz, probeTeX, setSettings as setTikz, type TikzSettings } from '../lib/tikz';
import { asTikzErr } from '../lib/tikz';
import { addSamples, exportBackup, importBackup, resetToSample, useBank } from '../lib/store';
import { idReviewLoaded, loadIdReview } from '../lib/idreview';
import { loadTemplates, templatesLoaded } from '../lib/examtemplates';
import { decisionsLoaded, loadDecisions, trashCount, useDecisions } from '../lib/dupdecisions';
import {
  backupInfo, checkUpdate, CHANNEL_LABEL, formatBytes, friendlyError, installUpdate, restoreBackup,
  type BackupMeta, type Channel, type Progress, type UpdateInfo,
} from '../lib/updates';
import { FigScalePanel, ZoomPanel } from '../components/ZoomControl';
import { AiSettingsPanel } from '../components/AiSettingsPanel';
import { ExamThemePanel } from '../components/ExamThemePanel';
import { SqlitePanel } from '../components/SqlitePanel';
import { SharePanel } from '../components/SharePanel';
import { ImportLogPanel } from '../components/ImportLogPanel';
import { KhoHinhPanel } from '../components/KhoHinhPanel';
import { ensureRestorePoint, isSqlite } from '../lib/dbbackup';
import { aiKeyStatus } from '../lib/ai/client';
import { initProfiles } from '../lib/ai/profiles';
import { loadAiPrefs } from '../lib/ai/prefs';
import { PANES, paneLabel, searchSettings, takeBlock, takePane, type PaneId } from '../lib/settingsnav';
import { useUpdates } from '../update-context';

function readFile(file: File): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsText(file, 'utf-8'); });
}

function when(ts: number | null): string {
  if (!ts) return '';
  return new Date(ts).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });
}

type Phase = 'idle' | 'installing' | 'restarting';

export function SystemScreen() {
  const { toast, showFile, go } = useApp();
  useDecisions();
  const trashN = trashCount();
  const { questions } = useBank();
  const up = useUpdates();
  const desktop = isDesktop();
  const file = useRef<HTMLInputElement>(null);

  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<Progress | null>(null);
  const [installErr, setInstallErr] = useState<string | null>(null);
  const [prev, setPrev] = useState<{ state: 'none' | 'checking' | 'found' | 'missing'; info?: UpdateInfo; msg?: string }>({ state: 'none' });
  const [confirmRollback, setConfirmRollback] = useState(false);

  const [backup, setBackup] = useState<BackupMeta | null>(null);
  const [autoPrefs, setAutoPrefs] = useState(loadPrefs);
  const [autoBusy, setAutoBusy] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [restoreErr, setRestoreErr] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<{ name: string; text: string } | null>(null);
  const [tikz, setTikzState] = useState<TikzSettings>(() => getTikz());
  const [defPre, setDefPre] = useState('');
  const [probing, setProbing] = useState(false);
  const [texMsg, setTexMsg] = useState<string | null>(null);
  const [texLog, setTexLog] = useState('');
  const [texOk, setTexOk] = useState(false);

  const saveTikz = (s: TikzSettings) => { setTikzState(s); setTikz(s); };
  const autoFind = async () => {
    setTexMsg(null);
    try {
      const list = await findTeX();
      if (!list.length) { setTexOk(false); setTexMsg('Không tìm thấy TeX Live ở các chỗ cài quen thuộc. Bạn mở thư mục chứa pdflatex.exe rồi chép đường dẫn vào ô bên dưới.'); return; }
      saveTikz({ ...tikz, texBin: list[0] });
      setTexOk(true);
      setTexMsg(`Tìm thấy: ${list.join(' · ')}. Đã chọn chỗ đầu tiên, bấm Kiểm tra TeX Live để thử.`);
    } catch (e) { setTexOk(false); setTexMsg(asTikzErr(e).message); }
  };

  const checkTeX = async () => {
    setProbing(true); setTexMsg(null); setTexLog('');
    try {
      const v = await probeTeX();
      setTexOk(true);
      setTexMsg(`Dịch thử một hình thành công. ${v || ''}`.trim());
    } catch (e) {
      const err = asTikzErr(e);
      setTexOk(false);
      setTexMsg(err.message);
      setTexLog(err.log);
    } finally { setProbing(false); }
  };
  const [fileErr, setFileErr] = useState<string | null>(null);
  const [armedReset, setArmedReset] = useState(false);

  useEffect(() => { if (desktop) void defaultPreamble().then(setDefPre).catch(() => {}); }, [desktop]);

  useEffect(() => { if (desktop) backupInfo().then(setBackup).catch(() => setBackup(null)); }, [desktop]);

  const today = new Date().toISOString().slice(0, 10);
  const pct = progress?.total ? Math.min(100, Math.round((progress.downloaded / progress.total) * 100)) : null;

  const install = async (channel: Channel | 'previous') => {
    setInstallErr(null);
    setPhase('installing');
    setProgress({ downloaded: 0, total: null });
    try {
      await installUpdate(channel, setProgress);
      setPhase('restarting');
    } catch (e) {
      setPhase('idle');
      setInstallErr(friendlyError(e, 'install'));
    }
  };

  const findPrevious = async () => {
    setPrev({ state: 'checking' });
    try {
      const u = await checkUpdate('previous');
      setPrev(u ? { state: 'found', info: u } : { state: 'missing', msg: 'Chưa có bản trước để quay lại.' });
    } catch (e) {
      setPrev({ state: 'missing', msg: friendlyError(e, 'previous') });
    }
  };

  const busy = phase !== 'idle';

  // ---- khung danh mục (PR-5): chỉ đổi cách SẮP XẾP; mọi trạng thái/giá trị cài đặt ở trên giữ nguyên khi chuyển mục
  const [pane, setPane] = useState<PaneId>(() => takePane() ?? 'overview');
  const [q, setQ] = useState('');
  /** tăng mỗi lần nhận gói chia sẻ, để danh sách điểm khôi phục nạp lại */
  const [received, setReceived] = useState(0);
  /** tăng mỗi lần bấm, để tìm một khung ngay trong mục đang mở vẫn nhảy tới */
  const [hop, setHop] = useState(0);
  /** số cấu hình AI đã có khoá / đang dùng (null = chưa rõ) */
  const [aiInfo, setAiInfo] = useState<{ saved: number; total: number; active: string | null } | null>(null);
  const found = searchSettings(q);
  // màn khác mở thẳng một khung (Nhật ký nhập, Sao lưu trọn bộ) thì cuộn tới khung đó
  const [block] = useState(takeBlock);
  const jump = useRef<string | null>(block);
  useEffect(() => {
    if (!desktop) return;
    void initProfiles().then(async (st) => {
      let saved = 0;
      for (const p of st.profiles) if ((await aiKeyStatus(p.id).catch(() => ({ hasKey: false }))).hasKey) saved++;
      setAiInfo({ saved, total: st.profiles.length, active: st.profiles.find((p) => p.id === st.active)?.name ?? null });
    }).catch(() => setAiInfo(null));
  }, [desktop, pane]);
  const aiText = aiInfo === null ? 'Chưa rõ trạng thái khoá.' : aiInfo.total === 0 ? 'Chưa có cấu hình khoá API.' : `Đã lưu ${aiInfo.saved}/${aiInfo.total} khoá · ${aiInfo.active ? `đang dùng “${aiInfo.active}”` : 'chưa chọn cấu hình đang dùng'}`;
  useEffect(() => {
    const t = jump.current;
    if (!t) return;
    jump.current = null;
    const el = [...document.querySelectorAll<HTMLElement>('section[aria-label]')].find((e) => e.getAttribute('aria-label') === t);
    if (el) { el.scrollIntoView({ block: 'start' }); setTimeout(() => el.scrollIntoView({ block: 'start' }), 350); /* các khung phía trên nạp xong mới đủ cao */ const f = el.querySelector<HTMLElement>('button, input, select, textarea, summary'); f?.focus({ preventScroll: true }); }
  }, [pane, hop]);
  const open = (id: PaneId, target = '') => { jump.current = target || null; setHop((n) => n + 1); setPane(id); setQ(''); };
  const aiPrefs = loadAiPrefs();
  const diag = () => [
    `HEdu ${up.info ? `v${up.info.version}` : 'bản xem thử trên trình duyệt'} (kênh ${up.channel})`,
    `Hệ điều hành: ${typeof navigator !== 'undefined' ? navigator.platform || 'không rõ' : 'không rõ'}`,
    `Chạy trong: ${desktop ? 'app Windows' : 'trình duyệt'}; lưu trữ: ${store.label}`,
    `TeX Live: ${tikz.texBin.trim() ? 'đã đặt đường dẫn' : 'chưa đặt đường dẫn'}; kiểm tra trong phiên này: ${texMsg === null ? 'chưa' : texOk ? 'đạt' : 'không đạt'}`,
    `AI Gemini: ${aiText}; đồng ý gửi: ${aiPrefs.consent ? 'bật' : 'tắt'}`,
    `Số câu trong ngân hàng: ${questions.length}; trong Thùng rác: ${trashN}`,
  ].join('\n');
  const copyDiag = async () => {
    try { await navigator.clipboard.writeText(diag()); toast('Đã sao chép thông tin chẩn đoán (không có khoá API, câu hỏi hay đường dẫn riêng).'); }
    catch { toast('Không sao chép được tự động.'); }
  };
  const is = (id: PaneId) => pane === id;
  const store = storageSummary(getStorageMode(), up.info?.dataDir);

  const autoText = autoPrefs.last ? `Lần sao lưu tự động gần nhất: ${new Date(autoPrefs.last).toLocaleString('vi-VN')}` : 'Chưa sao lưu tự động lần nào';
  const backupNow = () => {
    setAutoBusy(true);
    void (async () => {
      const st = getState();
      const sig = dataSig({ count: st.questions.length, maxUpdated: st.questions.reduce((m, q) => Math.max(m, q.updatedAt), 0) }, await examList().catch(() => []));
      const r = await runAutoBackup(sig, Date.now(), true);
      setAutoPrefs(loadPrefs());
      toast(r.message || 'Không có gì để sao lưu.');
      setAutoBusy(false);
    })();
  };
  const trashRow = (
    <SetRow t={`${trashN.toLocaleString('vi-VN')} câu trong Thùng rác`} d="Câu đã xoá được giữ cho tới khi bạn chủ động xoá hẳn.">
      <button type="button" className="btn btn-sm" onClick={() => go({ screen: 'trash' })}>Mở Thùng rác</button>
    </SetRow>
  );

  return (
    <div className="ht ht2">
      <header className="page-head dt-head elb-head">
        <div className="te-title"><h1>Cài đặt</h1></div>
      </header>

      <div className="ht2-body">
        <nav className="ht2-card ht2-nav" aria-label="Các mục Cài đặt">
          <label className="search sm set-search">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm cài đặt…" title="Tìm theo tên: TeX Live, API, sao lưu…" aria-label="Tìm cài đặt" />
          </label>
          {q.trim() ? (
            <ul className="set-results ht2-list" aria-label="Kết quả tìm cài đặt">
              {found.length === 0 && <li className="sys-hint">Không có cài đặt nào khớp.</li>}
              {found.map((e, i) => <li key={i}><button type="button" onClick={() => open(e.pane, e.target)}><span><b>{e.label}</b><small>{paneLabel(e.pane)}</small></span></button></li>)}
            </ul>
          ) : (
            <ul className="set-list ht2-list">
              {PANES.map((p) => <li key={p.id}><button type="button" className={is(p.id) ? 'is-on' : undefined} aria-current={is(p.id) ? 'page' : undefined} onClick={() => open(p.id)}>{p.label}</button></li>)}
            </ul>
          )}
        </nav>
      <div className="ht2-card ht2-main" key={pane}><div className="ht2-in-col">
        {!desktop && (
          <div className="note warn">
            <IcAlert />
            <div className="note-body"><b>Đây là bản xem thử trên trình duyệt</b><span>Cập nhật tự động và sao lưu trước cập nhật chỉ hoạt động trong bản cài trên Windows. Các nút bên dưới đang tắt để bạn xem bố cục.</span></div>
          </div>
        )}

        {is('overview') && (
          <section className="panel" aria-label="Tổng quan">
            <h2>Tổng quan</h2>
            <div className="ht2-set">
              <SetRow t={<>HEdu {up.info ? `v${up.info.version}` : '(bản xem thử)'}</>} d={<>Kênh {up.channel === 'beta' ? 'beta' : up.channel === 'stable' ? 'chính thức' : up.channel}{up.checkedAt ? `, kiểm tra lúc ${when(up.checkedAt)}` : ', chưa kiểm tra bản mới trong phiên này'}</>}>
                <button type="button" className="btn btn-sm" onClick={() => open('updates', 'Phiên bản và cập nhật')}>Đi tới Cập nhật</button>
              </SetRow>
              <SetRow t={`${questions.length.toLocaleString('vi-VN')} câu trong ngân hàng`} d={<>Lưu bằng {store.label}{store.path ? <>, <span className="ht2-path">{store.path}</span></> : null}</>}>
                <button type="button" className="btn btn-sm" onClick={() => open('source', 'Nguồn dữ liệu')}>Xem nguồn dữ liệu</button>
              </SetRow>
              <SetRow t="Sao lưu" d={!desktop ? 'Sao lưu tự động chỉ có trong bản cài trên Windows.' : <>{autoText}. {backup ? `Bản trước cập nhật: ${backup.kind === 'swapped' ? 'dữ liệu trước lần khôi phục gần nhất' : `trước khi lên v${backup.toVersion}`}, ${when(backup.at * 1000)}.` : 'Chưa có bản sao lưu trước cập nhật.'}</>}>
                <button type="button" className="btn btn-sm" onClick={() => open('backup')}>Sao lưu, khôi phục</button>
              </SetRow>
              <SetRow t="TeX Live" d={<>{tikz.texBin.trim() ? <span className="ht2-path">{tikz.texBin}</span> : 'Chưa đặt đường dẫn (dùng TeX Live trong PATH nếu có)'}. {texMsg === null ? 'Chưa kiểm tra trong phiên này.' : texOk ? 'Đã thử: sẵn sàng.' : 'Lần thử gần nhất: chưa đạt.'}</>}>
                <button type="button" className="btn btn-sm" onClick={() => open('latex', 'Vẽ hình TikZ')}>Mở LaTeX & TikZ</button>
              </SetRow>
              <SetRow t="AI Gemini" d={<>{!desktop ? 'Chỉ dùng được trong bản cài trên Windows.' : `${aiText}.`.replace(/\.\.$/, '.')} Gửi câu hỏi lên AI: {aiPrefs.consent ? 'đã đồng ý (mỗi lượt vẫn hỏi lại)' : 'đang tắt'}.</>}>
                <button type="button" className="btn btn-sm" onClick={() => open('ai', 'AI (Gemini)')}>Mở AI Gemini</button>
              </SetRow>
              <SetRow t="Sức khoẻ ngân hàng" d="Quét mọi câu để tìm lỗi xem trước, đáp án không đọc được, câu chưa phân loại… Chỉ đọc, không sửa gì.">
                <button type="button" className="btn btn-sm" onClick={() => go({ screen: 'health' })}>Mở bảng sức khoẻ</button>
              </SetRow>
              {trashRow}
            </div>
          </section>
        )}

        {is('source') && (
          <section className="panel" aria-label="Nguồn dữ liệu">
            <h2>Ngân hàng đang dùng</h2>
            <div className="ht2-set">
              <SetRow t={`${questions.length.toLocaleString('vi-VN')} câu, lưu bằng ${store.label}`} d={store.detail} />
              <SetRow t="Nơi lưu" d={store.path ? <span className="ht2-path">{store.path}</span> : 'Trình duyệt này (không phải dữ liệu thật)'} />
              <SetRow t="Sao lưu và khôi phục" d="Nằm ở mục Dữ liệu & sao lưu.">
                <button type="button" className="btn btn-sm" onClick={() => open('backup')}>Đi tới Dữ liệu & sao lưu</button>
              </SetRow>
            </div>
            <span className="sys-hint">HEdu hiện chỉ làm việc với một ngân hàng trên máy này; chưa quản lý được nhiều nguồn dữ liệu.</span>
          </section>
        )}

        {is('updates') && (<>
        <section className="panel" aria-label="Phiên bản và cập nhật">
          <h2>Phiên bản và cập nhật</h2>
          <div className="ht2-set">
            <SetRow t={<>HEdu {up.info ? `v${up.info.version}` : '(bản xem thử)'}</>} d={up.checkedAt && !up.checking && !up.error && !up.available ? <span className="ht2-ok"><IcCheckCircle size={15} />Đang dùng bản mới nhất, kiểm tra lúc {when(up.checkedAt)}</span> : up.available ? 'Có bản mới, xem bên dưới.' : 'Chưa kiểm tra bản mới trong phiên này.'}>
              {phase === 'idle' && !up.available && <button type="button" className="btn btn-dark" disabled={!desktop || up.checking} onClick={() => void up.check()}>{up.checking ? 'Đang kiểm tra…' : 'Kiểm tra cập nhật'}</button>}
            </SetRow>
            <SetRow t="Kênh cập nhật" d={up.channel === 'stable'
              ? 'Kênh chính thức chỉ nhận các bản đã được thử kỹ.'
              : 'Kênh thử nghiệm nhận bản mới sớm hơn, có thể còn lỗi nhỏ; dữ liệu luôn được sao lưu trước mỗi lần cập nhật.'}>
              <div className="seg" role="group" aria-label="Kênh cập nhật">
                {(['stable', 'beta'] as Channel[]).map((c) => (
                  <button key={c} type="button" aria-pressed={up.channel === c} disabled={!desktop || busy} onClick={() => up.setChannel(c)}>{CHANNEL_LABEL[c]}</button>
                ))}
              </div>
            </SetRow>
          </div>
          {up.error && phase === 'idle' && <div className="note bad"><IcAlert /><div className="note-body"><b>Không kiểm tra được</b><span>{up.error}</span></div></div>}

          {up.available && phase === 'idle' && (
            <div className="note ok">
              <IcCheckCircle />
              <div className="note-body" style={{ flex: 1 }}>
                <b>Có bản mới: v{up.available.version}</b>
                {up.available.notes && <pre className="sys-notes">{up.available.notes}</pre>}
                <span>Dữ liệu được sao lưu tự động trước khi cập nhật. App sẽ tự khởi động lại.</span>
                <div className="head-actions" style={{ marginTop: 8 }}>
                  <button type="button" className="btn btn-accent" onClick={() => void install(up.channel)}>Cập nhật lên v{up.available.version}</button>
                  <button type="button" className="btn btn-ghost" onClick={() => void up.check()} disabled={up.checking}>Kiểm tra lại</button>
                </div>
              </div>
            </div>
          )}

          {phase !== 'idle' && (
            <div className="note ok" role="status" aria-live="polite">
              <IcCheckCircle />
              <div className="note-body" style={{ flex: 1 }}>
                <b>{phase === 'restarting' ? 'Đang cài đặt, app sắp khởi động lại…' : 'Đang tải bản cập nhật…'}</b>
                <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined}><div style={{ width: `${phase === 'restarting' ? 100 : pct ?? 8}%` }} /></div>
                <span>{progress ? `${formatBytes(progress.downloaded)}${progress.total ? ` / ${formatBytes(progress.total)}` : ''}` : ''} Đừng tắt máy trong lúc này.</span>
              </div>
            </div>
          )}
          {installErr && <div className="note bad"><IcAlert /><div className="note-body"><b>Chưa cập nhật được</b><span>{installErr}</span></div></div>}

        </section>
        <section className="panel" aria-label="Quay lại phiên bản trước">
          <h2>Quay lại phiên bản trước</h2>
          <div className="ht2-set">
            <SetRow t="Dùng khi bản mới có lỗi" d="Từ v0.1.0-beta.15 dữ liệu đổi cấu trúc nên bản cũ hơn không mở được; khi đó khôi phục từ “Sao lưu trước cập nhật” ở mục Dữ liệu & sao lưu.">
              {prev.state === 'none' && <button type="button" className="btn btn-sm" disabled={!desktop || busy} onClick={() => void findPrevious()}>Xem bản trước</button>}
              {prev.state === 'checking' && <span className="sys-hint">Đang tìm…</span>}
            </SetRow>
          </div>
          {prev.state === 'missing' && <span className="sys-hint" role="status">{prev.msg}</span>}
          {prev.state === 'found' && prev.info && (
            <div className="note warn">
              <IcAlert />
              <div className="note-body" style={{ flex: 1 }}>
                <b>Bản trước: v{prev.info.version}</b>
                <span>Bạn đang dùng v{prev.info.currentVersion}. Nếu bản cũ không đọc được dữ liệu mới, dùng “Sao lưu trước cập nhật” ở mục Dữ liệu & sao lưu để khôi phục dữ liệu.</span>
                <div className="head-actions" style={{ marginTop: 8 }}>
                  {confirmRollback ? (
                    <>
                      <button type="button" className="btn btn-accent btn-sm" disabled={busy} onClick={() => void install('previous')}>Xác nhận quay lại v{prev.info.version}</button>
                      <button type="button" className="btn btn-sm" onClick={() => setConfirmRollback(false)}>Huỷ</button>
                    </>
                  ) : (
                    <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setConfirmRollback(true)}>Quay lại v{prev.info.version}</button>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        </>)}

        {is('backup') && (<>
        {desktop && (
          <section className="panel" aria-label="Sao lưu tự động">
            <h2>Sao lưu tự động</h2>
            <div className="ht2-set">
              <SetRow t="Lịch sao lưu" d="Chỉ sao lưu khi dữ liệu có thay đổi; mỗi loại giữ 5 bản gần nhất.">
                <select className="sel" aria-label="Sao lưu tự động" value={autoPrefs.freq} onChange={(e) => { const p = { ...autoPrefs, freq: e.target.value as BackupFreq }; setAutoPrefs(p); savePrefs(p); }}>
                  {(Object.keys(FREQ_LABEL) as BackupFreq[]).map((k) => <option key={k} value={k}>{FREQ_LABEL[k]}</option>)}
                </select>
              </SetRow>
              <SetRow t="Sao lưu ngay bây giờ" d={`${autoText}.`}>
                <button type="button" className="btn btn-sm" disabled={autoBusy} onClick={backupNow}>{autoBusy ? 'Đang sao lưu…' : 'Sao lưu ngay'}</button>
              </SetRow>
            </div>
          </section>
        )}
        {isSqlite() && <FullBackupPanel stamp={autoPrefs.last} />}
        {isSqlite() && <SqlitePanel stamp={(autoPrefs.last ?? 0) + received} />}
        <section className="panel" aria-label="Sao lưu trước cập nhật">
          <h2>Sao lưu trước cập nhật</h2>
          <div className="ht2-set">
            {backup ? (
              <SetRow t={backup.kind === 'swapped' ? 'Dữ liệu trước lần khôi phục gần nhất' : `Trước khi lên v${backup.toVersion}`} d={`Từ app v${backup.fromVersion}, ${when(backup.at * 1000)}, ${formatBytes(backup.bytes)}. Chỉ giữ một bản gần nhất.`}>
                {confirmRestore ? (
                  <>
                    <button type="button" className="btn btn-accent btn-sm" onClick={async () => { try { await restoreBackup(); } catch (e) { setRestoreErr(friendlyError(e, 'restore')); setConfirmRestore(false); } }}>Xác nhận khôi phục</button>
                    <button type="button" className="btn btn-sm" onClick={() => setConfirmRestore(false)}>Huỷ</button>
                  </>
                ) : (
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirmRestore(true)}>Khôi phục dữ liệu về bản này</button>
                )}
              </SetRow>
            ) : (
              <SetRow t="Chưa có bản nào" d={desktop ? 'Trước mỗi lần cập nhật, app tự chép dữ liệu sang một bản sao lưu và chỉ giữ một bản gần nhất.' : 'Chỉ có trong bản cài trên Windows.'} />
            )}
          </div>
          {confirmRestore && <span className="sys-hint">Dữ liệu hiện tại sẽ trở thành bản sao lưu, nên nếu bấm nhầm bạn vẫn khôi phục lại được.</span>}
          {restoreErr && <div className="note bad"><IcAlert /><div className="note-body"><b>Không khôi phục được</b><span>{restoreErr}</span></div></div>}
        </section>

        <section className="panel" aria-label="Sao lưu thủ công">
          <h2>Sao lưu ra file</h2>
          <div className="ht2-set">
            <SetRow t="Tạo file sao lưu" d={<>File JSON gồm {questions.length.toLocaleString('vi-VN')} câu hỏi, cây mục lục, quyết định dò trùng, Thùng rác, nhãn chuẩn, trạng thái xác minh ID và mẫu ma trận đề; không gồm các điểm khôi phục.{isSqlite() && ' Muốn sao lưu đầy đủ, dùng “Lưu bản chụp .db” ở trên.'}</>}>
              <button type="button" className="btn btn-dark btn-sm" onClick={async () => { if (!decisionsLoaded()) await loadDecisions(); if (!idReviewLoaded()) await loadIdReview(); if (!templatesLoaded()) await loadTemplates(); showFile({ title: 'Bản sao lưu ngân hàng', name: `hedu-sao-luu-${today}.json`, text: exportBackup(), mime: 'application/json' }); }}>Tạo file sao lưu</button>
            </SetRow>
            <SetRow t="Khôi phục từ file" d={<><strong>Thay toàn bộ</strong> ngân hàng hiện tại bằng nội dung file; quyết định “giữ cả hai”, Thùng rác và nhãn chuẩn thì gộp thêm, không xoá gì.</>}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => file.current?.click()}>Khôi phục từ file…</button>
            </SetRow>
          </div>
            <input ref={file} type="file" accept=".json" hidden onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try { setPendingFile({ name: f.name, text: await readFile(f) }); setFileErr(null); } catch (x) { setFileErr((x as Error).message); }
            }} />
          {pendingFile && (
            <div className="note warn" role="alertdialog" aria-label="Xác nhận khôi phục từ file">
              <IcAlert />
              <div className="note-body">
                <b>Thay toàn bộ ngân hàng bằng file “{pendingFile.name}”?</b>
                <span>Ngân hàng hiện có {questions.length} câu sẽ bị thay bằng nội dung file. Phần quyết định “giữ cả hai”, Thùng rác và nhãn chuẩn trong file sẽ được GỘP vào dữ liệu đang có, không xoá gì. Nên bấm “Tạo file sao lưu” trước nếu chưa có bản sao lưu gần đây.</span>
                <div className="head-actions">
                  <button type="button" className="btn btn-sm" autoFocus onClick={() => setPendingFile(null)}>Giữ ngân hàng hiện tại</button>
                  <button type="button" className="btn btn-accent btn-sm" onClick={async () => {
                    const f = pendingFile;
                    const rp = await ensureRestorePoint('khoi-phuc-tu-tep'); // SQLite: tự chụp điểm khôi phục trước khi thay cả ngân hàng
                    if (!rp.ok) { setFileErr(rp.message); setPendingFile(null); return; }
                    try { const n = importBackup(f.text); setFileErr(null); toast(`Đã khôi phục ${n} câu từ file.`); } catch (x) { setFileErr((x as Error).message); }
                    setPendingFile(null);
                  }}>Thay bằng file này</button>
                </div>
              </div>
            </div>
          )}
          {fileErr && <div className="note bad"><IcAlert /><div className="note-body"><b>Không khôi phục được</b><span>{fileErr}</span></div></div>}
        </section>

        <SharePanel onReceived={() => setReceived((n) => n + 1)} />

        <section className="panel" aria-label="Thùng rác">
          <h2>Thùng rác</h2>
          <div className="ht2-set">{trashRow}</div>
        </section>

        <ImportLogPanel />
        <KhoHinhPanel />
        </>)}

        {is('source') && (
        <section className="panel" aria-label="Dữ liệu">
          <h2>Câu mẫu</h2>
          <div className="ht2-set">
            {desktop ? (
              // Câu mẫu chỉ để thử khi kho còn trống: kho thật đã có câu thì không cho trộn câu mẫu vào (26/11/2026).
              questions.length === 0
                ? <SetRow t="15 câu mẫu Toán 12" d="Để thử app khi kho còn trống."><button type="button" className="btn btn-sm" onClick={() => toast(`Đã thêm ${addSamples()} câu mẫu.`)}>Nạp 15 câu mẫu Toán 12</button></SetRow>
                : <SetRow t="Không nạp câu mẫu" d={`Kho đang có ${questions.length.toLocaleString('vi-VN')} câu nên không nạp, tránh lẫn câu thử với câu thật.`} />
            ) : (
              <SetRow t="Đặt lại dữ liệu mẫu" d="Đưa ngân hàng về đúng 15 câu Toán 12 ban đầu (xoá câu bạn đã thêm).">
                {armedReset ? (
                  <>
                    <button type="button" className="btn btn-accent btn-sm" onClick={() => { resetToSample(); setArmedReset(false); toast('Đã đưa về dữ liệu mẫu.'); }}>Xác nhận đặt lại</button>
                    <button type="button" className="btn btn-sm" onClick={() => setArmedReset(false)}>Huỷ</button>
                  </>
                ) : (
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setArmedReset(true)}>Đặt lại dữ liệu mẫu</button>
                )}
              </SetRow>
            )}
          </div>
          {desktop && <span className="sys-hint">Dữ liệu nằm ngoài thư mục cài đặt nên cập nhật hay cài lại app không làm mất.{up.info && <> Vị trí: <span className="ht2-path">{up.info.dataDir}</span></>}</span>}
        </section>

        )}

        {is('ai') && <AiSettingsPanel toast={toast} />}

        {is('exam') && <ExamThemePanel toast={toast} />}

        {is('display') && (<>
          <LookPanel />
          <ZoomPanel />
          <FigScalePanel />
        </>)}

        {is('latex') && (
        <section className="panel" aria-label="Vẽ hình TikZ">
          <h2>Vẽ hình TikZ bằng TeX Live</h2>
          <span className="sys-hint">
            App gọi <span className="mono">{tikz.engine === 'pdflatex' ? 'latex' : tikz.engine}</span> rồi <span className="mono">dvisvgm</span> trên máy bạn để dịch mỗi hình thành ảnh. Cần đã cài TeX Live (hoặc MiKTeX).
          </span>
          <div className="ht2-set">
            <SetRow t="Trình biên dịch" d="Dịch thử một hình để biết TeX Live chạy được chưa.">
              <button type="button" className="btn btn-outline btn-sm" disabled={!desktop} onClick={() => void autoFind()}>Tìm TeX Live tự động</button>
              <button type="button" className="btn btn-dark btn-sm" disabled={!desktop || probing} onClick={() => void checkTeX()}>{probing ? 'Đang thử dịch một hình…' : 'Kiểm tra TeX Live'}</button>
            </SetRow>
            <SetRow t="Thư mục bin của TeX Live" d="Để trống nếu đã có trong PATH.">
              <input className="inp ht2-in is-path" type="text" spellCheck={false} aria-label="Thư mục bin của TeX Live" placeholder="D:\texlive\2026\bin\windows" value={tikz.texBin} onChange={(e) => saveTikz({ ...tikz, texBin: e.target.value })} />
            </SetRow>
            <SetRow t="Bộ dịch" d="LuaLaTeX và XeLaTeX đi qua PDF, dvisvgm cần Ghostscript < 10.01 hoặc mutool.">
              <select className="sel" aria-label="Bộ dịch" value={tikz.engine} onChange={(e) => saveTikz({ ...tikz, engine: e.target.value as TikzSettings['engine'] })}>
                <option value="pdflatex">pdfLaTeX (khuyên dùng)</option>
                <option value="lualatex">LuaLaTeX</option>
                <option value="xelatex">XeLaTeX</option>
              </select>
            </SetRow>
            <SetRow t="Giới hạn thời gian" d="Quá số giây này thì dừng dịch hình.">
              <input className="num" type="number" min={5} max={180} aria-label="Giới hạn (giây)" value={tikz.timeoutSecs} onChange={(e) => saveTikz({ ...tikz, timeoutSecs: Number(e.target.value) || 40 })} /><span className="sys-hint">giây</span>
            </SetRow>
            <SetRow t="Tự vẽ hình khi mở câu hỏi" d="Hình đã vẽ được giữ lại cho lần sau.">
              <input type="checkbox" className="ht2-sw" aria-label="Tự vẽ hình khi mở câu hỏi" checked={tikz.auto} onChange={(e) => saveTikz({ ...tikz, auto: e.target.checked })} />
            </SetRow>
            <SetRow t="Hình đã dịch" d="Xoá thì hình sẽ được dịch lại khi cần.">
              <button type="button" className="btn btn-outline btn-sm" disabled={!desktop} onClick={() => void clearTikzCache().then((n) => toast(`Đã xoá ${n} hình đã dịch. Hình sẽ được dịch lại khi cần.`))}>Xoá hình đã dịch</button>
            </SetRow>
          </div>
          {texMsg && <div className={`note ${texOk ? 'ok' : 'bad'}`}>{texOk ? <IcCheckCircle /> : <IcAlert />}<div className="note-body"><b>{texOk ? 'TeX Live chạy được' : 'Chưa dịch được hình'}</b><span>{texMsg}</span>{texLog && <code className="fig-log">{texLog}</code>}</div></div>}
          <details>
            <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--ink-2)' }}>Đầu file khi dịch hình (chỉ sửa khi thiếu gói)</summary>
            <textarea className="ht2-code" spellCheck={false} value={tikz.preamble} placeholder={defPre} onChange={(e) => saveTikz({ ...tikz, preamble: e.target.value })} aria-label="Đầu file LaTeX" />
            <div className="head-actions">
              <button type="button" className="btn btn-sm" onClick={() => saveTikz({ ...tikz, preamble: '' })}>Dùng lại mặc định</button>
              <button type="button" className="btn btn-sm" onClick={() => saveTikz({ ...tikz, preamble: defPre })}>Chép mặc định ra để sửa</button>
            </div>
          </details>
        </section>
        )}

        {is('help') && (
          <>
            <section className="panel" aria-label="Giới thiệu">
              <h2>Giới thiệu</h2>
              <div className="ht2-set">
                <SetRow t={<>HEdu {up.info ? `v${up.info.version}` : '(bản xem thử)'}</>} d="Ngân hàng câu hỏi LaTeX cho giáo viên Toán. Dữ liệu lưu trên máy bạn." />
                <SetRow t="Trang chính thức và ghi chú phát hành" d={<><span className="ht2-path">github.com/nvghy19112002-cmd/HEdu</span> (mục Releases)</>} />
              </div>
            </section>
            <section className="panel" aria-label="Bắt đầu từ đâu">
              <h2>Bắt đầu từ đâu</h2>
              <ol className="set-help">
                <li><b>Đưa câu vào kho:</b> mở Nhập đề, chọn tệp Word hoặc LaTeX, rà lại từng câu rồi mới lưu.</li>
                <li><b>Phân loại:</b> mở Câu hỏi, chọn Dạng và mức độ cho câu chưa có mã. Câu còn trùng, thiếu mã hay thiếu lời giải nằm ở Cần xử lí.</li>
                <li><b>Duyệt câu:</b> đọc xong thì bấm Duyệt câu này. Soạn đề mặc định chỉ lấy câu Đã duyệt; có thể đổi ngay trong màn Soạn đề.</li>
                <li><b>Soạn đề:</b> chọn số câu theo Dạng và mức độ, xem trước, rồi Lưu vào Thư viện.</li>
                <li><b>In và gửi:</b> mở đề trong Thư viện đề, bấm Xuất đề. Muốn chiếu lên lớp thì mở Trình chiếu.</li>
                <li><b>Hình:</b> vẽ ở Vẽ hình, cất và dùng lại ở Hình TikZ.</li>
                <li><b>Nhìn tên kho:</b> góc trên bên trái ghi Kho chính là ngân hàng thật; thanh bên màu nâu là kho thử.</li>
              </ol>
            </section>
            <section className="panel" aria-label="Hướng dẫn ngắn">
              <h2>Hướng dẫn ngắn</h2>
              <ul className="set-help">
                <li><b>Tìm câu đã xoá:</b> mở Thùng rác ở thanh bên; gõ chữ, số # hoặc ID vào ô tìm.</li>
                <li><b>Khôi phục:</b> bấm Khôi phục ở câu cần lấy lại; câu nào đã có trong Ngân hàng hoặc mất vị trí sẽ được giữ lại và báo lý do.</li>
                <li><b>Xem chuẩn bằng TeX Live:</b> trong khung xem câu chọn tab Xem chuẩn rồi bấm Biên dịch (cần cài TeX Live, xem mục LaTeX & TikZ).</li>
                <li><b>Thiết lập Gemini:</b> mục AI Gemini; dán khoá API của bạn, mỗi lượt gửi câu lên AI đều hỏi lại.</li>
                <li><b>Sao lưu:</b> mục Dữ liệu & sao lưu; nên tạo file sao lưu trước khi xoá hẳn hoặc cập nhật.</li>
              </ul>
            </section>
            <section className="panel" aria-label="Thông tin chẩn đoán">
              <h2>Thông tin chẩn đoán</h2>
              <span className="sys-hint">Khi cần hỗ trợ, sao chép đoạn này gửi đi. Chỉ gồm phiên bản, hệ điều hành, trạng thái cấu hình và số lượng — không có khoá API, nội dung câu hỏi hay đường dẫn riêng.</span>
              <pre className="tr-pre" tabIndex={0} aria-label="Thông tin chẩn đoán">{diag()}</pre>
              <div className="head-actions"><button type="button" className="btn btn-sm" onClick={() => { void copyDiag(); }}>Sao chép thông tin chẩn đoán</button></div>
            </section>
          </>
        )}
      </div></div>
      </div>
    </div>
  );
}
