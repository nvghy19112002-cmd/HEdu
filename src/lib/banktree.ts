// Cây mục lục của màn Ngân hàng (kiểu thư mục): Lớp → (Phân môn nếu lớp có nhiều phân môn) → Chương → Bài → Dạng, kèm số câu.
// Hàm thuần, có kiểm thử: dựng cây hiển thị theo số đếm, ô tìm thư mục (không dấu), ẩn mục chưa có câu, đường dẫn để chọn.
import type { BankFilters } from './bankfilter';
import { gradeLabel } from './taxonomy';
import type { Taxonomy } from './types';

export type NodeKind = 'grade' | 'branch' | 'chapter' | 'lesson' | 'form';
export interface NodePath { gradeId: string | null; branchId: string | null; chapterId: string | null; lessonId: string | null; formId: string | null }
export interface TreeNode { key: string; kind: NodeKind; label: string; code: string; count: number; path: NodePath; children: TreeNode[] }

/** Khóa đếm của một nút (tiền tố theo cấp để không lẫn id giữa các cấp). */
export const nodeKey = (kind: NodeKind, id: string): string => `${kind[0]}:${id}`;

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

/** Khóa của mục đang chọn (mục sâu nhất trong bộ lọc), null = "Tất cả". */
export function selectedKey(f: Pick<BankFilters, 'gradeId' | 'branchId' | 'chapterId' | 'lessonId' | 'formId'>): string | null {
  if (f.formId) return nodeKey('form', f.formId);
  if (f.lessonId) return nodeKey('lesson', f.lessonId);
  if (f.chapterId) return nodeKey('chapter', f.chapterId);
  if (f.branchId) return nodeKey('branch', f.branchId);
  if (f.gradeId) return nodeKey('grade', f.gradeId);
  return null;
}

/** Cây đầy đủ theo chương trình. Lớp chỉ có một phân môn thì bỏ cấp phân môn (chương nằm thẳng dưới lớp). */
export function fullTree(tax: Taxonomy, counts: ReadonlyMap<string, number>): TreeNode[] {
  const n = (k: string) => counts.get(k) ?? 0;
  return tax.grades.map((g) => {
    const gp: NodePath = { gradeId: g.id, branchId: null, chapterId: null, lessonId: null, formId: null };
    const chaptersOf = (b: (typeof g.branches)[number]): TreeNode[] => b.chapters.map((c) => {
      const cp: NodePath = { ...gp, branchId: b.id, chapterId: c.id };
      return {
        key: nodeKey('chapter', c.id), kind: 'chapter', label: c.name, code: `${g.code}${b.code}${c.code}`, count: n(nodeKey('chapter', c.id)), path: cp,
        children: c.lessons.map((l) => {
          const lp: NodePath = { ...cp, lessonId: l.id };
          return {
            key: nodeKey('lesson', l.id), kind: 'lesson', label: l.name, code: `${g.code}${b.code}${c.code}${l.code}`, count: n(nodeKey('lesson', l.id)), path: lp,
            children: l.forms.map((f) => ({ key: nodeKey('form', f.id), kind: 'form' as const, label: f.name, code: `${g.code}${b.code}${c.code}${l.code}-${f.code}`, count: n(nodeKey('form', f.id)), path: { ...lp, formId: f.id }, children: [] })),
          };
        }),
      };
    });
    const multi = g.branches.filter((b) => b.chapters.length).length > 1;
    const children = multi
      ? g.branches.map((b) => ({ key: nodeKey('branch', b.id), kind: 'branch' as const, label: b.name, code: `${g.code}${b.code}`, count: n(nodeKey('branch', b.id)), path: { ...gp, branchId: b.id }, children: chaptersOf(b) }))
      : g.branches.flatMap(chaptersOf);
    return { key: nodeKey('grade', g.id), kind: 'grade', label: gradeLabel(g), code: g.code, count: n(nodeKey('grade', g.id)), path: gp, children };
  });
}

/**
 * Cây để hiện: lọc theo chữ tìm (tên hoặc mã, không dấu) — giữ mục khớp và các mục cha của nó; ẩn mục 0 câu (trừ khi `showEmpty`
 * hoặc mục nằm trên đường tới mục đang chọn, để giáo viên không "mất" chỗ đang đứng).
 */
export function visibleTree(nodes: readonly TreeNode[], o: { query: string; showEmpty: boolean; selected: string | null; selectedPath: ReadonlySet<string> }): TreeNode[] {
  const q = fold(o.query.trim());
  const walk = (ns: readonly TreeNode[]): TreeNode[] => ns.flatMap((x) => {
    const kids = walk(x.children);
    const hit = !q || fold(`${x.code} ${x.label}`).includes(q);
    const keepEmpty = o.showEmpty || x.count > 0 || o.selectedPath.has(x.key);
    if (q ? hit || kids.length : keepEmpty) return [{ ...x, children: q && hit && !kids.length ? x.children.filter((c) => o.showEmpty || c.count > 0) : kids }];
    return [];
  });
  return walk(nodes);
}

/** Các khóa trên đường từ gốc tới mục đang chọn (để mở sẵn và không bị ẩn). */
export function pathKeys(f: NodePath): Set<string> {
  const s = new Set<string>();
  if (f.gradeId) s.add(nodeKey('grade', f.gradeId));
  if (f.branchId) s.add(nodeKey('branch', f.branchId));
  if (f.chapterId) s.add(nodeKey('chapter', f.chapterId));
  if (f.lessonId) s.add(nodeKey('lesson', f.lessonId));
  if (f.formId) s.add(nodeKey('form', f.formId));
  return s;
}

/** Áp đường dẫn của một mục vào bộ lọc (giữ nguyên các bộ lọc thuộc tính). */
export const pickPath = (f: BankFilters, p: NodePath): BankFilters => ({ ...f, ...p, noId: null });

// ---- Mục lục đánh số cho màn Câu hỏi: Lớp → Phân môn → Chương 1 → Bài 1.2 → Dạng 1.2.3 (chỉ phụ thuộc cây chương trình) ----
export interface TocNode {
  key: string; kind: NodeKind;
  /** số mục đã ghép với cấp trên ("1.2.3", chuyên đề là "CĐ1.2"); rỗng nếu tên không có số */
  no: string;
  /** tên đã bỏ phần "Chương 1." */
  name: string;
  code: string; path: NodePath; kids: TocNode[]; up: TocNode | null; grade: TocNode;
  /** số lớp (chỉ có nghĩa ở cấp Lớp) */
  num: number;
  /** chữ để tìm, đã bỏ dấu */
  find: string;
}
export interface Toc { grades: TocNode[]; by: Map<string, TocNode>; /** khoá mục → thứ tự trong mục lục */ rank: Map<string, number> }
export const KIND_NAME: Record<NodeKind, string> = { grade: 'Lớp', branch: 'Phân môn', chapter: 'Chương', lesson: 'Bài', form: 'Dạng' };
export const TOC_KINDS: readonly NodeKind[] = ['grade', 'branch', 'chapter', 'lesson', 'form'];
export const depthOf = (n: TocNode): number => TOC_KINDS.indexOf(n.kind);

/** "Chương 1. Mệnh đề" → ["1", "Mệnh đề"]; "Dạng 5" → ["5", "Dạng 5"]; không có số thì ["", tên]. */
export function splitNo(label: string): [string, string] {
  const m = label.match(/^(?:Chương|Chuyên đề|Bài|Dạng)\s*(\d+)\s*(?:[.:]\s*(.*))?$/i);
  return m ? [m[1], m[2]?.trim() || label] : ['', label];
}

const tocCache = new WeakMap<Taxonomy, Toc>();
export function tocOf(tax: Taxonomy): Toc {
  const hit = tocCache.get(tax);
  if (hit) return hit;
  const toc: Toc = { grades: [], by: new Map(), rank: new Map() };
  const make = (kind: NodeKind, id: string, label: string, code: string, up: TocNode | null, path: Partial<NodePath>, num = 0): TocNode => {
    const [own, name] = kind === 'grade' || kind === 'branch' ? ['', label.replace(/ \/ /g, ', ')] : splitNo(label);
    const no = !own ? '' : kind === 'chapter' ? (/^chuyên đề/i.test(label) ? `CĐ${own}` : own) : [up?.no, own].filter(Boolean).join('.');
    const n: TocNode = {
      key: nodeKey(kind, id), kind, no, name, code, num, kids: [], up, grade: null as never, find: fold(`${no} ${code} ${name}`),
      path: { ...(up?.path ?? { gradeId: null, branchId: null, chapterId: null, lessonId: null, formId: null }), ...path },
    };
    n.grade = up ? up.grade : n;
    toc.rank.set(n.key, toc.rank.size);
    toc.by.set(n.key, n);
    (up ? up.kids : toc.grades).push(n);
    return n;
  };
  for (const g of tax.grades) {
    const gn = make('grade', g.id, gradeLabel(g), g.code, null, { gradeId: g.id }, g.grade);
    for (const b of g.branches) {
      const bn = make('branch', b.id, b.name, `${g.code}${b.code}`, gn, { branchId: b.id });
      for (const c of b.chapters) {
        const cn = make('chapter', c.id, c.name, `${bn.code}${c.code}`, bn, { chapterId: c.id });
        for (const l of c.lessons) {
          const ln = make('lesson', l.id, l.name, `${cn.code}${l.code}`, cn, { lessonId: l.id });
          for (const f of l.forms) make('form', f.id, f.name, `${ln.code}-${f.code}`, ln, { formId: f.id });
        }
      }
    }
  }
  tocCache.set(tax, toc);
  return toc;
}

/** "Chương 1", "Chuyên đề 1", "Bài 1.2", "Dạng 1.2.3"; mục không có số thì rỗng. */
export const tocNo = (n: TocNode): string => (!n.no ? '' : n.kind === 'chapter' && n.no.startsWith('CĐ') ? `Chuyên đề ${n.no.slice(2)}` : `${KIND_NAME[n.kind]} ${n.no}`);
/** Tên đủ của mục: "1.2 Cực trị của hàm số". */
export const tocTitle = (n: TocNode): string => (n.no ? `${n.no} ${n.name}` : n.name);
/** Các mục từ Lớp tới mục này. */
export function tocPath(n: TocNode | null): TocNode[] { const a: TocNode[] = []; for (let x = n; x; x = x.up) a.unshift(x); return a; }

/** Mục cùng cấp ngay trước (−1) hoặc ngay sau (+1) trong cùng lớp, bỏ qua mục chưa có câu. */
export function tocSibling(toc: Toc, n: TocNode | null, d: 1 | -1, counts: ReadonlyMap<string, number>): TocNode | null {
  if (!n || n.kind === 'grade') return null;
  const row = [...toc.by.values()].filter((x) => x.kind === n.kind && x.grade === n.grade && (x === n || (counts.get(x.key) ?? 0) > 0));
  return row[row.indexOf(n) + d] ?? null;
}

/** Số câu của mục (tổng bốn mức độ). */
export const statN = (s: NodeStat | undefined): number => (s ? s.lv[0] + s.lv[1] + s.lv[2] + s.lv[3] : 0);
/** Dạng có dưới ngần này câu là "còn mỏng". */
export const THIN = 5;
/** Số Dạng còn mỏng trong từng mục (Dạng mỏng tính là 1). */
export function thinCounts(toc: Toc, stats: ReadonlyMap<string, NodeStat>): Map<string, number> {
  const out = new Map<string, number>();
  const walk = (n: TocNode): number => { const v = n.kind === 'form' ? (statN(stats.get(n.key)) < THIN ? 1 : 0) : n.kids.reduce((s, k) => s + walk(k), 0); out.set(n.key, v); return v; };
  toc.grades.forEach(walk);
  return out;
}

/** Mục có tên, số hoặc mã khớp chữ tìm (không dấu); mục của lớp đang xem đứng trước, cấp lớn đứng trước. */
export function findToc(toc: Toc, text: string, grade: string | null): TocNode[] {
  const q = fold(text.trim());
  if (q.length < 2 || q.startsWith('#')) return [];
  const mine = (n: TocNode) => (n.grade.key === grade ? 0 : 1);
  return [...toc.by.values()].filter((n) => n.kind !== 'grade' && n.kind !== 'branch' && n.find.includes(q)).sort((a, b) => mine(a) - mine(b) || depthOf(a) - depthOf(b));
}

// ---- Thống kê từng mục cho mục lục (số câu, phân bố mức độ, thiếu lời giải, đã duyệt) ----
export interface NodeStat { lv: [number, number, number, number]; noSol: number; approved: number }
const LV_IX: Record<string, number> = { NB: 0, TH: 1, VD: 2, VDC: 3 };
/** Câu có lời giải chưa: có \loigiai{…} mà bên trong còn chữ (bỏ khoảng trắng, ngoặc, chú thích). */
export function hasSolution(latex: string): boolean {
  const i = latex.search(/\loigiai\s*\{/);
  if (i < 0) return false;
  const body = latex.slice(latex.indexOf('{', i) + 1).split(/\end\{ex\}/)[0].replace(/%[^\n]*/g, '');
  return body.replace(/[\s{}]/g, '').length >= 2;
}
// nhớ theo ĐỐI TƯỢNG câu: duyệt một câu chỉ phải đọc lại đúng câu đó, không đọc lại cả kho
const solved = new WeakMap<object, boolean>();
function solvedOf(q: { latex: string }): boolean {
  let v = solved.get(q);
  if (v === undefined) { v = hasSolution(q.latex); solved.set(q, v); }
  return v;
}
/**
 * Một lượt O(N) trên TOÀN kho (không theo bộ lọc): mỗi câu cộng vào Lớp, Phân môn, Chương, Bài, Dạng của nó.
 * Câu "Chưa có ID" (noIdOf ≠ null) không thuộc mục nào nên không cộng, giống `computeFacets`.
 */
export function nodeStats(
  questions: readonly { uid: string; level: string; latex: string; review?: string; grade: number; chapterId: string; lessonId: string; formId: string }[],
  maps: { chapterBranch: ReadonlyMap<string, string>; chapterGrade: ReadonlyMap<string, string>; gradeByNum: ReadonlyMap<number, string> },
  noIdOf?: (q: never) => number | null,
): Map<string, NodeStat> {
  const out = new Map<string, NodeStat>();
  const add = (k: string, lv: number, noSol: boolean, ok: boolean) => {
    let s = out.get(k);
    if (!s) { s = { lv: [0, 0, 0, 0], noSol: 0, approved: 0 }; out.set(k, s); }
    if (lv >= 0) s.lv[lv]++;
    if (noSol) s.noSol++;
    if (ok) s.approved++;
  };
  for (const q of questions) {
    if (noIdOf && (noIdOf as (x: typeof q) => number | null)(q) !== null) continue;
    const g = maps.chapterGrade.get(q.chapterId) ?? maps.gradeByNum.get(q.grade);
    const b = maps.chapterBranch.get(q.chapterId);
    const lv = LV_IX[q.level] ?? -1, noSol = !solvedOf(q), ok = q.review === 'approved';
    if (g) add(`g:${g}`, lv, noSol, ok);
    if (b) add(`b:${b}`, lv, noSol, ok);
    if (q.chapterId) add(`c:${q.chapterId}`, lv, noSol, ok);
    if (q.lessonId) add(`l:${q.lessonId}`, lv, noSol, ok);
    if (q.formId) add(`f:${q.formId}`, lv, noSol, ok);
  }
  return out;
}
