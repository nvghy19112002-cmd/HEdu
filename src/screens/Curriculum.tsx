// Màn Chương trình: bảng chương, bài, dạng kèm số câu theo mức độ; nút "Sửa cây" mở cây mục lục để SỬA.
// Cây nằm trong dữ liệu của bạn, nên đổi sách giáo khoa chỉ cần sửa ở đây hoặc nạp file cây khác.
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../app-context';
import { IcCheck, IcEdit, IcImport, IcTrash, IcX } from '../components/Icons';
import { emptyFilters, taxMaps } from '../lib/bankfilter';
import { fold } from '../lib/banksearch';
import { saveSession } from '../lib/banksession';
import { fullTree, nodeStats, visibleTree, type TreeNode } from '../lib/banktree';
import { loadSort } from '../lib/bankview';
import { useTaxonomy } from '../lib/curriculum';
import { lackText, THIN, topGrade } from '../lib/home';
import { affectedByTaxChange, codeClashes, newClash } from '../lib/idsync';
import { applyTaxonomy, applyTaxonomyKeepIds, useBank } from '../lib/store';
import {
  addChild, childKind, countNodes, fromJson, KIND_LABEL, moveNode, removeNode, renameNode,
  setNodeCode, shortName, toJson,
} from '../lib/taxonomy';
import { LEVELS, LEVEL_LABEL, type Branch, type Chapter, type Form, type Grade, type Lesson, type Level, type Question, type Taxonomy, type TaxKind } from '../lib/types';
import { useNoIdOf } from '../lib/usetriage';

const nf = new Intl.NumberFormat('vi-VN');
/** Bài ít câu hơn chương nên ngưỡng "còn mỏng" thấp hơn. */
const THIN_LESSON = 10;
const NO_LV = [0, 0, 0, 0] as const;
const sum = (a: readonly number[]) => a.reduce((x, n) => x + n, 0);

/** Chỗ đang xem, giữ trong phiên: bấm số sang màn Câu hỏi rồi quay lại vẫn đứng đúng chỗ cũ. */
let kept: { open: Set<string>; grade: string | null } | null = null;

type AnyNode = Grade | Branch | Chapter | Lesson | Form;

function readFile(file: File): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsText(file, 'utf-8'); });
}

function kidsOf(node: AnyNode, kind: TaxKind): AnyNode[] {
  if (kind === 'grade') return (node as Grade).branches;
  if (kind === 'branch') return (node as Branch).chapters;
  if (kind === 'chapter') return (node as Chapter).lessons;
  if (kind === 'lesson') return (node as Lesson).forms;
  return [];
}

export function CurriculumScreen() {
  const { go, toast, showFile } = useApp();
  const { tax } = useTaxonomy();
  const { questions } = useBank();
  const [edit, setEdit] = useState(false);
  const [open, setOpen] = useState<Set<string>>(() => kept?.open ?? new Set(tax.grades.flatMap((g) => g.branches.find((b) => b.chapters.length)?.chapters[0].id ?? []))); // mở sẵn chương đầu mỗi lớp
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const back = useRef<string | null>(null); // đóng ô đổi tên hay hộp xoá thì trả con trỏ về đúng mục đó
  const [confirmReset, setConfirmReset] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const n = countNodes(tax);
  const noIdOf = useNoIdOf();
  const stats = useMemo(() => nodeStats(questions, taxMaps(tax), noIdOf), [questions, tax, noIdOf]);
  const tree = useMemo(() => fullTree(tax, new Map([...stats].map(([k, s]) => [k, sum(s.lv)]))), [tax, stats]);
  const [gradePick, setGrade] = useState<string | null>(kept?.grade ?? null);
  const [query, setQuery] = useState('');
  useEffect(() => { kept = { open, grade: gradePick }; }, [open, gradePick]);
  const gradeId = tax.grades.some((g) => g.id === gradePick) ? gradePick : topGrade(tax, stats);
  const gradeNode = tree.find((g) => g.path.gradeId === gradeId);
  const startEdit = () => {
    // vào sửa thì mở sẵn lớp đang xem, đỡ phải tìm lại
    const g = tax.grades.find((x) => x.id === gradeId);
    if (!edit && g) setOpen((s) => new Set([...s, g.id, ...g.branches.map((b) => b.id)]));
    setEdit(!edit); setRenaming(null); setConfirmDel(null); setConfirmReset(false);
  };
  /** số câu đang nằm trong mỗi nút (để cảnh báo trước khi xoá) */
  const used = useMemo(() => {
    const m = new Map<string, number>();
    const bump = (id: string) => { if (id) m.set(id, (m.get(id) ?? 0) + 1); };
    for (const q of questions as Question[]) { bump(q.chapterId); bump(q.lessonId); bump(q.formId); }
    return m;
  }, [questions]);

  const change = (next: Taxonomy, msg?: string) => { applyTaxonomy(next); if (msg) toast(msg); };
  /** Mã đổi làm ID6 của câu đổi theo ⇒ hỏi trước, rồi đổi cây + ID trong LaTeX của câu đang khớp trong cùng một lần ghi. */
  const [codeAsk, setCodeAsk] = useState<{ next: Taxonomy; n: number } | null>(null);
  const changeCode = (next: Taxonomy) => {
    if (next === tax) return;
    // đi qua mã trùng thì câu mất ID tạm thời, đổi lại cũng không khớp nữa ⇒ chặn ngay
    const dup = newClash(tax, next);
    if (dup) { toast(`Mã “${dup.code}” đã dùng cho ${dup.names.map((x) => `“${x}”`).join(' và ')}. Hãy chọn mã khác.`); return; }
    const n = affectedByTaxChange(questions, tax, next);
    if (n === 0) change(next); else setCodeAsk({ next, n });
  };
  const clashes = useMemo(() => codeClashes(tax), [tax]);
  const flip = (id: string) => setOpen((s) => { const x = new Set(s); x.has(id) ? x.delete(id) : x.add(id); return x; });

  const onLoadFile = async (f: File) => {
    try {
      const { tax: next, warnings } = fromJson(await readFile(f));
      const c = countNodes(next);
      change(next, `Đã nạp cây mới: ${c.grades} lớp, ${c.chapters} chương, ${c.lessons} bài, ${c.forms} dạng.${warnings.length ? ` (${warnings.length} cảnh báo)` : ''}`);
      if (warnings.length) console.warn('Cảnh báo khi nạp cây:', warnings);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Không đọc được file cây.');
    }
  };

  const q = fold(query.trim());
  const shown = q ? visibleTree(tree, { query, showEmpty: true, selected: null, selectedPath: new Set() }) : gradeNode ? [gradeNode] : [];
  const hitDeep = (x: TreeNode): boolean => fold(`${x.code} ${x.label}`).includes(q) || x.children.some(hitDeep);
  const chapters = gradeNode?.children.flatMap((b) => b.children.map((c) => c.key.slice(2))) ?? [];
  const allOpen = chapters.length > 0 && chapters.every((id) => open.has(id));
  const flipAll = () => setOpen((s) => { const x = new Set(s); for (const id of chapters) allOpen ? x.delete(id) : x.add(id); return x; });
  /** Mở màn Câu hỏi đúng mục vừa bấm (và đúng mức độ, nếu bấm ở cột mức độ) */
  const openBank = (x: TreeNode, l?: Level) => {
    saveSession({ f0: { ...emptyFilters(), ...x.path, levels: new Set(l ? [l] : []) }, text: '', wide: false, sort: loadSort(), page: 0 });
    go({ screen: 'bank' });
  };

  /** Hàng của bảng xem; bấm chương để mở bài, bấm bài để mở dạng, bấm số để xem câu. `max` = mục nhiều câu nhất cùng cấp, để thanh dài ngắn so được với nhau. */
  const viewRow = (x: TreeNode, max: number, grade = ''): ReactNode => {
    const id = x.key.slice(2);
    if (x.kind === 'grade') return x.children.map((b) => viewRow(b, 0, x.label));
    if (x.kind === 'branch') {
      const m = Math.max(0, ...x.children.map((k) => k.count));
      return <Fragment key={x.key}><tr className="vc-br"><th scope="rowgroup" colSpan={7}>{q ? `${grade} · ${x.label}` : x.label}</th><td>{nf.format(x.count)}</td></tr>{x.children.map((k) => viewRow(k, m))}</Fragment>;
    }
    const lv = stats.get(x.key)?.lv ?? NO_LV;
    const on = open.has(id) || (!!q && x.children.some(hitDeep));
    const min = x.kind === 'chapter' ? THIN : x.kind === 'lesson' ? THIN_LESSON : 0;
    const kidMax = Math.max(0, ...x.children.map((k) => k.count));
    const name = x.kind === 'chapter' ? x.label : shortName(x.label);
    return (
      <Fragment key={x.key}>
        <tr className={`vc-${x.kind}${x.count ? '' : ' vc-0'}`}>
          <td className="mono">{x.code}</td>
          <td>{x.children.length ? <button type="button" className="vc-open" aria-expanded={on} onClick={() => flip(id)}><i aria-hidden="true">›</i>{name}</button> : <span className="vc-leaf">{name}</span>}</td>
          {x.count > 0 ? <>
            <td><div className="vc-dist" aria-hidden="true" style={{ width: max ? `${Math.max(8, (x.count / max) * 100)}%` : undefined }}>{LEVELS.map((l, i) => lv[i] > 0 && <i key={l} className={`lvm-${l}`} style={{ flexGrow: lv[i] }} />)}</div></td>
            {LEVELS.map((l, i) => <td key={l} className="vc-n">{lv[i] > 0
              ? <button type="button" className={lv[i] < min ? 'vc-num thin' : 'vc-num'} aria-label={`${name}, ${LEVEL_LABEL[l]}: xem ${nf.format(lv[i])} câu`} onClick={() => openBank(x, l)}>{nf.format(lv[i])}</button>
              : <span className={min ? 'vc-num thin' : 'vc-num'}>0</span>}</td>)}
            <td><button type="button" className="vc-num" title={min ? lackText(lv, min) || undefined : undefined} aria-label={`${name}: xem cả ${nf.format(x.count)} câu`} onClick={() => openBank(x)}>{nf.format(x.count)}</button></td>
          </> : <><td colSpan={5}>Chưa có câu</td><td>0</td></>}
        </tr>
        {on && x.children.map((k) => viewRow(k, kidMax))}
      </Fragment>
    );
  };

  /** Hàng của cây khi sửa. Là hàm vẽ chứ không phải component riêng: nếu không, mỗi phím gõ sẽ dựng lại ô nhập và mất dấu đang gõ. */
  const editRow = (node: AnyNode, kind: TaxKind, depth: number): ReactNode => {
    const ck = childKind(kind);
    const kids = kidsOf(node, kind);
    const expanded = open.has(node.id);
    const count = used.get(node.id) ?? 0;
    const isRenaming = renaming === node.id;
    return (
      <li key={node.id}>
        <div className={`ctrow d${depth}`}>
          <button type="button" className="ctcar" aria-expanded={expanded} disabled={!kids.length} onClick={() => flip(node.id)} aria-label={expanded ? 'Thu lại' : 'Mở ra'}>
            {kids.length ? '›' : '·'}
          </button>
          <input className="ctcode" value={node.code} maxLength={1} aria-label={`Mã ${KIND_LABEL[kind]}`}
            onChange={(e) => changeCode(setNodeCode(tax, node.id, e.target.value))} />
          {isRenaming ? (
            <form className="ctname-form" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); back.current = node.id; setRenaming(null); } }} onSubmit={(e) => { e.preventDefault(); back.current = node.id; change(renameNode(tax, node.id, draft)); setRenaming(null); }}>
              <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Tên mới" />
              <button type="submit" className="ico" aria-label="Lưu tên"><IcCheck /></button>
              <button type="button" className="ico" aria-label="Huỷ" onClick={() => { back.current = node.id; setRenaming(null); }}><IcX /></button>
            </form>
          ) : (
            <button type="button" className="ctname" ref={(el) => { if (el && back.current === node.id) { back.current = null; el.focus(); } }} onClick={() => { setRenaming(node.id); setDraft(node.name); }}>
              {kind === 'form' || kind === 'lesson' ? shortName(node.name) : node.name}
            </button>
          )}
          {count > 0 && <span className="cnt" title="số câu đang ở đây">{count}</span>}
          {kids.length > 0 && <span className="ctkids">{kids.length} {KIND_LABEL[ck!].toLowerCase()}</span>}
          <span className="ctacts">
            <button type="button" className="ico" aria-label="Lên" title="Lên" onClick={() => change(moveNode(tax, node.id, -1))}>↑</button>
            <button type="button" className="ico" aria-label="Xuống" title="Xuống" onClick={() => change(moveNode(tax, node.id, 1))}>↓</button>
            {ck && <button type="button" className="ico" aria-label={`Thêm ${KIND_LABEL[ck]}`} title={`Thêm ${KIND_LABEL[ck]}`} onClick={() => { change(addChild(tax, node.id, `${KIND_LABEL[ck]} mới`)); setOpen((s) => new Set(s).add(node.id)); }}>+</button>}
            {confirmDel === node.id ? (
              <button key="hoi" type="button" className="btn btn-sm btn-danger" onClick={() => { change(removeNode(tax, node.id), 'Đã xoá.'); setConfirmDel(null); }} onBlur={() => setConfirmDel(null)} onKeyDown={(e) => { if (e.key === 'Escape') { back.current = node.id; setConfirmDel(null); } }} autoFocus>
                Xoá{count > 0 ? ` (${count} câu mất vị trí)` : ''}?
              </button>
            ) : (
              <button key="xoa" type="button" className="ico danger" aria-label="Xoá" title="Xoá" onClick={() => setConfirmDel(node.id)}><IcTrash /></button>
            )}
          </span>
        </div>
        {expanded && kids.length > 0 && ck && (
          <ul className="ctkidlist">
            {kids.map((k) => editRow(k, ck, depth + 1))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <div className="vc">
      <header className="vc-top">
        <h1>Chương trình</h1>
        <span className="vc-sub">{tax.name}, {n.grades} lớp, {n.chapters} chương, {n.lessons} bài, {n.forms} dạng</span>
        <button type="button" className="btn btn-outline" onClick={() => showFile({ title: 'Cây mục lục', name: 'cay-muc-luc.json', text: toJson(tax), mime: 'application/json' })}><IcImport size={16} />Xuất khung</button>
        <button type="button" className={edit ? 'btn btn-accent' : 'btn btn-outline'} aria-pressed={edit} onClick={startEdit}>{edit ? <IcCheck /> : <IcEdit size={16} />}{edit ? 'Xong' : 'Sửa cây'}</button>
      </header>

      <div className="vc-body">
        <section className="vc-card vc-cur" aria-label={edit ? 'Sửa cây mục lục' : 'Bảng chương trình'}>
          {edit ? (
            <div className="vc-tools">
              <button type="button" className="btn btn-outline" onClick={() => change(addChild(tax, null, 'Lớp mới'))}>+ Thêm lớp</button>
              <button type="button" className="btn btn-outline" onClick={() => file.current?.click()}>Nạp cây từ file…</button>
              {confirmReset ? (
                <>
                  <button type="button" className="btn btn-danger" onClick={() => { applyTaxonomy(null); setConfirmReset(false); toast('Đã đưa về cây mặc định.'); }}>Xác nhận đưa về mặc định</button>
                  <button type="button" className="btn btn-outline" onClick={() => setConfirmReset(false)}>Huỷ</button>
                </>
              ) : (
                <button type="button" className="btn btn-outline" onClick={() => setConfirmReset(true)}>Đưa về cây mặc định</button>
              )}
              <input ref={file} type="file" accept=".json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) await onLoadFile(f); e.target.value = ''; }} />
              <p>
                Bấm vào tên để sửa, vào ô mã để đổi mã (một ký tự), nút + để thêm mục con. Mã câu ghép từ mã các cấp: <span className="mono">[Lớp][Phân môn][Chương][Mức độ][Bài]-[Dạng]</span>, ví dụ <span className="mono">2D1H1-1</span>.
                {' '}Đổi tên hay đổi mã không làm mất vị trí của câu.
              </p>
            </div>
          ) : (
            <div className="vc-tools">
              <div className="seg" role="group" aria-label="Chọn lớp">{tree.map((g) => <button key={g.key} type="button" aria-pressed={!q && g.path.gradeId === gradeId} onClick={() => { setQuery(''); setGrade(g.path.gradeId); }}>{g.label}</button>)}</div>
              <input type="search" className="vc-find" value={query} placeholder="Tìm chương, bài, dạng, mã" aria-label="Tìm chương, bài, dạng hoặc mã ở cả ba lớp" onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQuery(''); }} />
              {!q && chapters.length > 0 && <button type="button" className="btn btn-outline" onClick={flipAll}>{allOpen ? 'Gập hết' : 'Mở hết bài'}</button>}
              <span className="vc-leg"><i aria-hidden="true" />Còn mỏng: chương dưới {THIN} câu, bài dưới {THIN_LESSON} câu</span>
            </div>
          )}
          {codeAsk && (
            <div className="qe-confirm vc-ask" role="alertdialog" aria-label="Đổi mã" onKeyDown={(e) => { if (e.key === 'Escape') setCodeAsk(null); }}>
              <span><b>Đổi mã này làm ID6 của {codeAsk.n} câu thay đổi.</b> HEdu sẽ đổi cây và cập nhật ID trong LaTeX của các câu đang khớp ID trong cùng một lần lưu; câu có ID đang lệch/lỗi giữ nguyên để thầy/cô xử lý. Đổi tên không làm đổi ID.</span>
              <span className="head-actions">
                <button type="button" className="btn btn-sm btn-accent" autoFocus onClick={() => { const k = applyTaxonomyKeepIds(codeAsk.next); setCodeAsk(null); toast(`Đã đổi mã; cập nhật ID trong LaTeX cho ${k} câu.`); }}>Đổi mã</button>
                <button type="button" className="btn btn-sm" onClick={() => setCodeAsk(null)}>Thôi</button>
              </span>
            </div>
          )}
          {clashes.length > 0 && (
            <p className="vc-clash" role="alert">
              Cây có mã trùng giữa các mục cùng cấp nên câu trong các mục này không tạo được ID6:{' '}
              {clashes.slice(0, 5).map((c) => `${KIND_LABEL[c.kind]} mã “${c.code}” trong “${c.parentName}”: ${c.names.join(', ')}`).join('; ')}{clashes.length > 5 ? `; … (${clashes.length} nhóm)` : ''}. Hãy đổi mã cho khác nhau.
            </p>
          )}
          <div className="vc-scroll">
            {edit ? <ul className="cttree vc-tree">{tax.grades.map((g) => editRow(g, 'grade', 0))}</ul>
              : shown.some((g) => g.children.length) ? (
                <table className="vc-t">
                  <thead><tr><th scope="col">Mã</th><th scope="col">Chương, bài</th><th scope="col">Phân bố</th>{LEVELS.map((l) => <th key={l} scope="col" className={`vc-n lvm-${l}`}><i aria-hidden="true" />{LEVEL_LABEL[l]}</th>)}<th scope="col">Số câu</th></tr></thead>
                  <tbody>{shown.map((x) => viewRow(x, 0))}</tbody>
                </table>
              ) : q ? <p className="vc-empty"><b>Không có mục nào khớp “{query.trim()}”</b>Thử gõ ngắn hơn, không cần dấu.</p> : <p className="vc-empty">Lớp này chưa có chương nào. Bấm Sửa cây để thêm.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
