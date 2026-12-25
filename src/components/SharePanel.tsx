// Cài đặt → Dữ liệu & sao lưu → Chia sẻ với đồng nghiệp: xuất gói câu hỏi (.json) theo phạm vi, và nhận gói của người khác (xem trước rồi mới ghép).
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { downloadText } from '../app-context';
import { choiceOf, counts, MAX_PACK_BYTES, merge, parsePack, plan, type Choice, type PlanRow, type SharePack, type Verdict } from '../lib/bankshare';
import { getTaxonomy } from '../lib/curriculum';
import { decisionsLoaded, loadDecisions, trashList } from '../lib/dupdecisions';
import { parseExTest } from '../lib/extest';
import { useIdReview } from '../lib/idreview';
import { diffLines } from '../lib/linediff';
import { saveTextFile } from '../lib/savefile';
import { loadShareBase } from '../lib/sharebase';
import { exportPack, receivePack, shareGrade, shareReady } from '../lib/sharerun';
import { useBank } from '../lib/store';
import { ConfirmDialog } from './ConfirmDialog';
import { IcAlert, IcCheckCircle } from './Icons';
import { QuestionView } from './QuestionView';
import { SetGroup, SetRow, SetSwitch } from './SetRow';

const NAME_KEY = 'hedu.share.from';
const lsGet = () => { try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } };
const lsSet = (v: string) => { try { localStorage.setItem(NAME_KEY, v); } catch { /* không nhớ được tên thì lần sau gõ lại */ } };
const num = (n: number) => n.toLocaleString('vi-VN');
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

const KINDS: [Verdict, string, string][] = [
  ['new', 'Câu mới', 'Thêm vào ngân hàng.'],
  ['update', 'Có cập nhật', 'Thay bằng bản mới của đồng nghiệp; bản cũ vào Lịch sử của câu.'],
  ['conflict', 'Cả hai cùng sửa', 'Bạn chọn từng câu ở dưới; chưa chọn thì giữ của bạn.'],
  ['keep-mine', 'Bạn đã sửa', 'Giữ của bạn; đồng nghiệp chưa sửa gì thêm.'],
  ['same', 'Giống nhau', 'Không làm gì.'],
  ['dup', 'Trùng nội dung', 'Bỏ qua vì bạn đã có câu y hệt.'],
  ['no-place', 'Chưa có chỗ trong cây', 'Bỏ qua; muốn nhận thì thêm chương, bài, dạng này vào cây rồi nhận lại gói.'],
  ['trashed', 'Đang ở Thùng rác', 'Bỏ qua vì bạn đã xoá; cần thì khôi phục từ Thùng rác.'],
];

export function SharePanel({ onReceived }: { onReceived(): void }) {
  const { questions } = useBank();
  const idVer = useIdReview();
  const tax = getTaxonomy();
  const [from, setFrom] = useState(lsGet);
  const [grade, setGrade] = useState('all');
  const [onlyOk, setOnlyOk] = useState(false);
  const [busy, setBusy] = useState<'' | 'send' | 'open'>('');
  const [note, setNote] = useState<{ bad: boolean; title: string; text: string } | null>(null);
  const [got, setGot] = useState<{ name: string; pack: SharePack; base: ReadonlyMap<string, string>; trashed: ReadonlySet<string> } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const picked = useMemo(() => questions.filter((q) => (grade === 'all' || shareGrade(q) === Number(grade)) && (!onlyOk || q.review === 'approved')), [questions, grade, onlyOk, idVer]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async () => {
    setBusy('send'); setNote(null);
    try {
      const { text, missing } = await exportPack(picked, tax, from.trim() || 'Đồng nghiệp');
      const name = `hedu-chia-se-${grade === 'all' ? '' : `khoi-${grade}-`}${new Date().toLocaleDateString('sv')}.json`;
      const r = await saveTextFile(name, text, () => downloadText(name, text, 'application/json'));
      if (r.kind === 'error') setNote({ bad: true, title: 'Chưa xuất được gói', text: r.message });
      else if (r.kind !== 'cancelled') setNote({ bad: false, title: `Đã xuất gói ${num(picked.length)} câu`, text: `${r.kind === 'saved' ? `Lưu ở ${r.path}. ` : ''}Gửi tệp này cho đồng nghiệp qua Zalo, email hoặc thư mục chung.${missing ? ` Có ${num(missing)} ảnh không đọc được nên không kèm trong gói.` : ''}` });
    } catch (e) { setNote({ bad: true, title: 'Chưa xuất được gói', text: msg(e) }); } finally { setBusy(''); }
  };
  const open = async (f: File) => {
    setBusy('open'); setNote(null);
    const bad = (text: string) => setNote({ bad: true, title: 'Không nhận được gói này', text: `${text} Ngân hàng của bạn không thay đổi.` });
    try {
      if (f.size > MAX_PACK_BYTES) { bad('Gói quá lớn (trên 200 MB). Hãy nhờ người gửi chia theo từng khối.'); return; }
      const r = parsePack(await f.text());
      if ('error' in r) { bad(r.error); return; }
      if (!decisionsLoaded()) await loadDecisions();
      setGot({ name: f.name, pack: r.pack, base: await loadShareBase(), trashed: new Set(trashList().map((t) => t.q.uid)) });
    } catch (e) { bad(msg(e)); } finally { setBusy(''); }
  };

  return (
    <SetGroup label="Chia sẻ với đồng nghiệp" title="Chia sẻ với đồng nghiệp" hint="Gửi, nhận câu hỏi bằng một tệp. Người nhận xem trước rồi mới ghép.">
      {!shareReady() ? <span className="sys-hint">Kho đang dùng cách lưu cũ nên chưa chia sẻ được. Hãy chuyển kho sang SQLite trước.</span> : (
        <>
          <SetRow t="Tên của bạn" d="Hiện cho người nhận gói.">
            <input className="inp ht2-in" aria-label="Tên của bạn" value={from} maxLength={80} placeholder="Cô Lan" onChange={(e) => { setFrom(e.target.value); lsSet(e.target.value); }} />
          </SetRow>
          <SetRow t="Khối cần gửi" d="Gửi cả ngân hàng hoặc chỉ một khối.">
            <select className="sel" aria-label="Phạm vi gửi" value={grade} onChange={(e) => setGrade(e.target.value)}>
              <option value="all">Mọi khối</option>
              {tax.grades.map((g) => <option key={g.id} value={g.grade}>{g.name}</option>)}
            </select>
          </SetRow>
          <SetRow t="Chỉ gửi câu đã duyệt" d="Tắt thì gửi cả câu chưa kiểm tra.">
            <SetSwitch label="Chỉ gửi câu đã duyệt" on={onlyOk} set={setOnlyOk} />
          </SetRow>
          <SetRow t="Gửi câu hỏi" d={`Sẽ gửi ${num(picked.length)} câu, kèm lời giải và ảnh.`}>
            <button type="button" className="btn btn-sm" disabled={!picked.length || !!busy} onClick={() => { void send(); }}>{busy === 'send' ? 'Đang xuất…' : 'Xuất gói…'}</button>
          </SetRow>
          <SetRow t="Nhận gói" d="Xem trước rồi mới ghép vào ngân hàng. HEdu tự tạo điểm khôi phục trước khi nhận.">
            <button type="button" className="btn btn-sm" disabled={!!busy} onClick={() => file.current?.click()}>{busy === 'open' ? 'Đang đọc…' : 'Chọn gói…'}</button>
          </SetRow>
        </>
      )}
      <input ref={file} type="file" accept=".json" hidden aria-label="Tệp gói chia sẻ" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void open(f); }} />
      {note && <div className={`note ${note.bad ? 'bad' : 'ok'}`} role={note.bad ? 'alert' : 'status'}>{note.bad ? <IcAlert /> : <IcCheckCircle />}<div className="note-body"><b>{note.title}</b><span>{note.text}</span></div></div>}
      {got && <ReceiveDialog {...got} onClose={() => setGot(null)} onDone={(t) => { setGot(null); onReceived(); setNote({ bad: false, title: 'Đã nhận gói', text: t }); }} />}
    </SetGroup>
  );
}

function ReceiveDialog({ name, pack, base, trashed, onClose, onDone }: { name: string; pack: SharePack; base: ReadonlyMap<string, string>; trashed: ReadonlySet<string>; onClose(): void; onDone(text: string): void }) {
  const { questions } = useBank();
  const tax = getTaxonomy();
  const [chosen, setChosen] = useState<ReadonlyMap<string, Choice>>(new Map());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const rows = useMemo(() => plan(pack, questions, tax, base, trashed), [pack, questions, tax, base, trashed]);
  const c = useMemo(() => counts(rows), [rows]);
  const n = useMemo(() => { const m = merge(rows, chosen, tax, { nextSeq: 1, now: 0, newUid: () => '' }); return m.adds.length + m.updates.length; }, [rows, chosen, tax]);
  const places = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) if (r.verdict === 'no-place') { const k = r.theirs.path.filter(Boolean).join(' › ') || `Lớp ${r.theirs.loc.grade}, không rõ chương bài`; m.set(k, (m.get(k) ?? 0) + 1); }
    return [...m];
  }, [rows]);
  const pick = (list: readonly PlanRow[], v: Choice) => setChosen((old) => { const m = new Map(old); for (const r of list) m.set(r.uid, v); return m; });
  const accept = async () => {
    setBusy(true); setErr('');
    try {
      const r = await receivePack(pack, rows, chosen, tax);
      if (!r.ok) { setErr(r.message); return; }
      onDone(`Thêm ${num(r.added)} câu, cập nhật ${num(r.updated)} câu. Câu nhận về ở trạng thái “Chưa kiểm tra”.${r.warn ? ` Lưu ý: ${r.warn}.` : ''} Muốn quay lại như trước, dùng điểm “Trước khi nhập hàng loạt” ở mục Điểm khôi phục.`);
    } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  const group = (v: Verdict, title: string, isOpen: boolean) => {
    const list = rows.filter((r) => r.verdict === v);
    return list.length > 0 && <Group key={v} title={`${title} (${num(list.length)})`} open={isOpen} list={list} from={pack.from} chosen={chosen} pick={pick} />;
  };
  return (
    <div className="cs-dlg">
      <ConfirmDialog title="Nhận gói câu hỏi" confirmLabel={n ? `Nhận ${num(n)} câu` : 'Lưu lựa chọn'} cancelLabel="Không nhận" busy={busy} disabled={!n && !chosen.size} onCancel={onClose} onConfirm={() => { void accept(); }}>
        <p>Gói của <b>{pack.from}</b>{pack.exportedAt && `, xuất lúc ${new Date(pack.exportedAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}`}, {num(pack.questions.length)} câu. Tệp: {name}</p>
        <ul className="cs-sum" aria-label="Số câu theo từng loại">
          {KINDS.filter(([k]) => c[k]).map(([k, t, d]) => <li key={k}><b className="cs-n">{num(c[k])}</b><span><b>{t}</b>{d}</span></li>)}
        </ul>
        {!n && !c.conflict && !c['keep-mine'] && !c.update && <p role="status">Gói này không có gì để nhận thêm.</p>}
        {group('conflict', 'Cả hai cùng sửa', true)}
        {group('update', 'Có cập nhật', false)}
        {group('keep-mine', 'Bạn đã sửa', false)}
        {places.length > 0 && (
          <details className="cs-g"><summary>Chưa có chỗ trong cây ({num(c['no-place'])})</summary>
            <ul className="cs-pl">{places.slice(0, 50).map(([k, m]) => <li key={k}>{k}: {num(m)} câu</li>)}{places.length > 50 && <li>và {num(places.length - 50)} chỗ khác</li>}</ul>
          </details>
        )}
        {err && <div className="note bad" role="alert"><IcAlert /><div className="note-body"><b>Chưa nhận gói</b><span>{err}</span></div></div>}
      </ConfirmDialog>
    </div>
  );
}

const STEP = 20;
function Group({ title, open, list, from, chosen, pick }: { title: string; open: boolean; list: readonly PlanRow[]; from: string; chosen: ReadonlyMap<string, Choice>; pick(l: readonly PlanRow[], v: Choice): void }) {
  const [on, setOn] = useState(open);
  const [max, setMax] = useState(STEP);
  return (
    <details className="cs-g" open={on} onToggle={(e) => setOn(e.currentTarget.open)}>
      <summary>{title}</summary>
      {on && (
        <>
          {list.length > 1 && <div className="cs-all"><span>Chọn cho cả {num(list.length)} câu:</span><button type="button" className="btn btn-sm" onClick={() => pick(list, 'mine')}>Giữ của tôi</button><button type="button" className="btn btn-sm" onClick={() => pick(list, 'theirs')}>Lấy của đồng nghiệp</button></div>}
          {list.slice(0, max).map((r) => <Pair key={r.uid} r={r} from={from} value={r.verdict === 'conflict' && !chosen.has(r.uid) ? '' : choiceOf(r, chosen)} onPick={(v) => pick([r], v)} />)}
          {list.length > max && <button type="button" className="btn btn-sm" onClick={() => setMax(max + STEP)}>Xem thêm {num(Math.min(STEP, list.length - max))} câu</button>}
        </>
      )}
    </details>
  );
}

function Pair({ r, from, value, onPick }: { r: PlanRow; from: string; value: Choice | ''; onPick(v: Choice): void }) {
  const mine = r.mine!;
  const side = (who: ReactNode, latex: string) => <div className="cs-side"><b>{who}</b><QuestionView p={parseExTest(latex)} variant="compact" raw={latex} /></div>;
  const code = useMemo(() => diffLines(mine.latex, r.theirs.latex), [mine.latex, r.theirs.latex]);
  return (
    <div className="cs-pair">
      <div className="cs-two">{side(`Của bạn, #${String(mine.seq).padStart(4, '0')}`, mine.latex)}{side(`Của ${from}`, r.theirs.latex)}</div>
      <details><summary>Xem khác nhau trong mã LaTeX</summary>
        <pre className="hist-pre">{code.map((o, i) => <span key={i} className={`hd-${o.t}`}>{o.t === 'add' ? '+ ' : o.t === 'del' ? '− ' : '  '}{o.text}{'\n'}</span>)}</pre>
      </details>
      <label className="cs-pick">Cách xử lý
        <select className="sel" value={value} onChange={(e) => onPick(e.target.value as Choice)}>
          {value === '' && <option value="" disabled>Chưa chọn (tạm giữ của bạn)</option>}
          <option value="mine">Giữ của tôi</option>
          <option value="theirs">Lấy của đồng nghiệp</option>
          <option value="both">Giữ cả hai</option>
        </select>
      </label>
    </div>
  );
}
