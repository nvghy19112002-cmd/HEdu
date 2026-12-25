// Logic thuần của Mục lục & Bộ lọc ở màn Ngân hàng (không phụ thuộc React): trạng thái, cascade, lọc, đếm theo chiều.
// Hai nhóm: VỊ TRÍ (Lớp → Phân môn → Chương → Bài → Dạng) và THUỘC TÍNH (Mức độ, Loại câu, Hình, Kiểm duyệt).
import { figureOf, FIGURE_LABEL, type FigureFilter } from './figure';
import { tocOf } from './banktree';
import { DEFAULT_SORT, NO_RANK, sortList, type RankOf, type SortMode } from './qsort';
import { LEVEL_LABEL, LEVELS, REVIEW_LABEL, reviewOf, TYPE_LABEL, TYPES, type Level, type QType, type Question, type ReviewFilter, type Taxonomy } from './types';

export interface BankFilters {
  /** id của Lớp trong cây mục lục (KHÔNG phải số lớp: nhiều lớp có thể trùng số, vd các mã chữ đều là 0) */
  gradeId: string | null;
  branchId: string | null;
  chapterId: string | null;
  lessonId: string | null;
  formId: string | null;
  levels: Set<Level>;
  types: Set<QType>;
  figure: FigureFilter;
  review: ReviewFilter;
  /** nhãn (Question.tags) phải có; null = không lọc */
  tag: string | null;
  /** mục "Chưa có ID": null = không chọn · 'all' = mọi câu chưa có ID · số = theo lớp giáo viên chọn khi nhập (0 = chưa rõ lớp). Loại trừ với vị trí. */
  noId: NoIdPick;
  /** đã bấm mục "Tất cả" ở cây (xem cả kho). Vắng/false và chưa chọn Lớp/"Chưa có ID" = CHƯA chọn mục nào ⇒ chưa hiện câu (xem `scopeChosen`). */
  all?: boolean;
}

/** Đã chọn phạm vi để xem câu chưa: "Tất cả", một Lớp (và các cấp con) hoặc "Chưa có ID". Chưa chọn ⇒ Ngân hàng chưa hiện câu (chủ dự án chốt 01/11/2026). */
export const scopeChosen = (f: BankFilters): boolean => !!f.all || f.gradeId != null || f.noId != null;

export type NoIdPick = null | 'all' | number;
/** lớp của câu Chưa có ID khi chưa biết */
export const NOID_UNKNOWN = 0;

export const emptyFilters = (): BankFilters => ({
  gradeId: null, branchId: null, chapterId: null, lessonId: null, formId: null,
  levels: new Set(), types: new Set(), figure: 'all', review: 'all', tag: null, noId: null, all: false,
});

/** Chọn nhiều: chọn ĐỦ mọi giá trị ≡ "Tất cả" (không phải đang lọc). Rỗng cũng là không lọc. */
export const levelsActive = (f: BankFilters) => f.levels.size > 0 && f.levels.size < LEVELS.length;
export const typesActive = (f: BankFilters) => f.types.size > 0 && f.types.size < TYPES.length;
/** Số bộ lọc THUỘC TÍNH đang bật (Mức độ và Loại câu đếm theo số giá trị chọn; chọn đủ = 0). */
export const attrCount = (f: BankFilters) => (levelsActive(f) ? f.levels.size : 0) + (typesActive(f) ? f.types.size : 0) + (f.figure !== 'all' ? 1 : 0) + (f.review !== 'all' ? 1 : 0) + (f.tag ? 1 : 0);
/** Số nhóm thuộc tính đang bật (để hiện trên đầu nhóm "Lọc câu hỏi"). */
export const attrGroups = (f: BankFilters) => (levelsActive(f) ? 1 : 0) + (typesActive(f) ? 1 : 0) + (f.figure !== 'all' ? 1 : 0) + (f.review !== 'all' ? 1 : 0) + (f.tag ? 1 : 0);
export const posActive = (f: BankFilters) => f.gradeId != null || f.noId != null;

// ---- cascade ----
const clearFrom = {
  branch: { branchId: null, chapterId: null, lessonId: null, formId: null },
  chapter: { chapterId: null, lessonId: null, formId: null },
  lesson: { lessonId: null, formId: null },
} as const;

/** `g` = null là mục "Tất cả" (xem cả kho). */
export const pickGrade = (f: BankFilters, g: string | null): BankFilters => ({ ...f, gradeId: g, ...clearFrom.branch, noId: null, all: g == null });
/** Chọn mục "Chưa có ID" (hoặc một lớp trong đó): bỏ vị trí trong cây. */
export const pickNoId = (f: BankFilters, v: NoIdPick): BankFilters => ({ ...f, gradeId: null, ...clearFrom.branch, noId: v, all: false });
export const pickBranch = (f: BankFilters, id: string | null): BankFilters => ({ ...f, ...clearFrom.branch, branchId: id });
export const pickChapter = (tax: Taxonomy, f: BankFilters, id: string | null): BankFilters => ({
  ...f, ...clearFrom.chapter, chapterId: id,
  branchId: id ? chapterBranchMap(tax).get(id) ?? f.branchId : f.branchId, // chọn chương mà chưa chọn phân môn → tự điền phân môn
});
export const pickLesson = (f: BankFilters, id: string | null): BankFilters => ({ ...f, ...clearFrom.lesson, lessonId: id });
export const pickForm = (f: BankFilters, id: string | null): BankFilters => ({ ...f, formId: id });
/** "Xoá bộ lọc": chỉ 4 thuộc tính; KHÔNG đụng vị trí. */
export const clearAttrs = (f: BankFilters): BankFilters => ({ ...f, levels: new Set(), types: new Set(), figure: 'all', review: 'all', tag: null });
/** "Đặt lại toàn bộ" (phần bộ lọc): vị trí + thuộc tính. Ô tìm và phạm vi do màn Ngân hàng đặt lại. */
export const resetAll = (): BankFilters => emptyFilters();

// ---- tra cứu cây (nhớ đệm theo đối tượng cây) ----
/** Các bảng tra của cây, tính một lần cho mỗi cây. */
export interface TaxMaps {
  chapterBranch: Map<string, string>;
  chapterGrade: Map<string, string>;
  /** số lớp → id Lớp, CHỈ khi số đó duy nhất trong cây (dự phòng cho câu chưa gán chương) */
  gradeByNum: Map<number, string>;
}
const taxCache = new WeakMap<Taxonomy, TaxMaps>();
export function taxMaps(tax: Taxonomy): TaxMaps {
  let m = taxCache.get(tax);
  if (!m) {
    const chapterBranch = new Map<string, string>(), chapterGrade = new Map<string, string>(), count = new Map<number, string[]>();
    for (const g of tax.grades) {
      count.set(g.grade, [...(count.get(g.grade) ?? []), g.id]);
      for (const b of g.branches) for (const c of b.chapters) { chapterBranch.set(c.id, b.id); chapterGrade.set(c.id, g.id); }
    }
    const gradeByNum = new Map<number, string>();
    for (const [n, ids] of count) if (ids.length === 1) gradeByNum.set(n, ids[0]);
    m = { chapterBranch, chapterGrade, gradeByNum };
    taxCache.set(tax, m);
  }
  return m;
}
/** chapterId → branchId */
export function chapterBranchMap(tax: Taxonomy): Map<string, string> { return taxMaps(tax).chapterBranch; }

/** Gỡ các giá trị vị trí không còn hợp lệ (vd cây bị sửa/đổi tên trong màn Chương trình): rơi về "Tất cả" ở cấp đó. */
export function sanitize(tax: Taxonomy, f: BankFilters): BankFilters {
  if (f.noId === undefined) f = { ...f, noId: null }; // phiên lưu từ bản cũ
  if (f.noId != null) return f.gradeId || f.branchId || f.chapterId || f.lessonId || f.formId ? { ...f, gradeId: null, ...clearFrom.branch } : f;
  if (f.gradeId == null) return f.branchId || f.chapterId || f.lessonId || f.formId ? { ...f, ...clearFrom.branch } : f;
  const g = tax.grades.find((x) => x.id === f.gradeId);
  if (!g) return { ...pickGrade(f, null), all: false }; // lớp không còn trong cây: về trạng thái chưa chọn
  let out = f;
  const br = f.branchId ? g.branches.find((b) => b.id === f.branchId) : undefined;
  if (f.branchId && !br) out = pickBranch(out, null);
  const chapters = (out.branchId ? g.branches.filter((b) => b.id === out.branchId) : g.branches).flatMap((b) => b.chapters);
  const ch = out.chapterId ? chapters.find((c) => c.id === out.chapterId) : undefined;
  if (out.chapterId && !ch) out = { ...out, ...clearFrom.chapter };
  const ls = ch && out.lessonId ? ch.lessons.find((l) => l.id === out.lessonId) : undefined;
  if (out.lessonId && !ls) out = { ...out, ...clearFrom.lesson };
  if (out.formId && !(ls && ls.forms.some((x) => x.id === out.formId))) out = { ...out, formId: null };
  return out;
}

/** Thứ tự câu theo mục lục (cho kiểu sắp xếp 'toc'): Dạng, thiếu thì Bài, thiếu nữa thì Chương; câu Chưa có ID đứng cuối. */
export function rankIn(tax: Taxonomy, noIdOf?: (q: Question) => number | null): RankOf {
  const { rank } = tocOf(tax);
  return (q) => (noIdOf && noIdOf(q) !== null ? NO_RANK : rank.get(`f:${q.formId}`) ?? rank.get(`l:${q.lessonId}`) ?? rank.get(`c:${q.chapterId}`) ?? NO_RANK);
}

// ---- lọc + đếm theo chiều ----
export interface FilterCtx {
  chapterBranch: Map<string, string>;
  chapterGrade: Map<string, string>;
  gradeByNum: Map<number, string>;
  /** true nếu câu khớp ô tìm (đã gồm trường hợp ô tìm trống) */
  textOk: (uid: string) => boolean;
  /** "Toàn kho": bỏ qua VỊ TRÍ khi tìm; chỉ nên bật khi đang có chữ tìm */
  wide: boolean;
  /** kiểu sắp xếp của danh sách (mặc định: theo mục lục) */
  sort?: SortMode;
  /** thứ tự theo mục lục, chỉ dùng khi sắp 'toc' */
  rank?: RankOf;
  /** câu thuộc mục "Chưa có ID" ⇒ lớp giáo viên chọn khi nhập (NOID_UNKNOWN = chưa rõ); câu đã có vị trí thật ⇒ null */
  noIdOf?: (q: Question) => number | null;
  /** đã chọn phạm vi (`scopeChosen`); false và không "Toàn kho" ⇒ chưa hiện câu nào (mặc định true) */
  chosen?: boolean;
}

/** Dựng ngữ cảnh lọc từ cây. */
export const facetCtx = (tax: Taxonomy, textOk: (uid: string) => boolean, wide: boolean, sort?: SortMode, noIdOf?: (q: Question) => number | null, chosen = true): FilterCtx => ({ ...taxMaps(tax), textOk, wide, sort, rank: rankIn(tax, noIdOf), noIdOf, chosen });

export interface Facets {
  /** Các câu hiện ra (đã sắp theo mới sửa trước) */
  list: Question[];
  /** Số câu trong vị trí hiện tại, chưa lọc thuộc tính (mẫu số của "N / M") */
  scoped: number;
  /** Số câu trong VỊ TRÍ hiện tại, bỏ qua chữ tìm và thuộc tính (để phân biệt "mục chưa có câu" với "bị lọc hết") */
  inScope: number;
  /** trong `inScope`, số câu đã duyệt */
  okInScope: number;
  grade: Map<string, number>; gradeAll: number;
  branch: Map<string, number>;
  chapter: Map<string, number>;
  lesson: Map<string, number>;
  form: Map<string, number>;
  /** số câu của MỌI mục trong cây (khóa banktree.nodeKey), theo chữ tìm và bộ lọc thuộc tính nhưng KHÔNG theo mục đang chọn — cho cây thư mục */
  node: Map<string, number>;
  /** trong `node`, số câu chưa được duyệt */
  nodeWait: Map<string, number>;
  /** trong `gradeAll`, số câu chưa được duyệt */
  waitAll: number;
  level: Map<Level, number>;
  type: Map<QType, number>;
  figure: Record<'yes' | 'no' | 'unknown', number>;
  review: Record<'unreviewed' | 'needs_fix' | 'approved', number>;
  /** nhãn → số câu (áp vị trí + mọi thuộc tính khác + ô tìm, bỏ riêng bộ lọc Nhãn) */
  tag: Map<string, number>;
  /** số câu khi bỏ riêng bộ lọc Nhãn (một câu nhiều nhãn chỉ đếm một lần) */
  tagAll: number;
  /** mục "Chưa có ID": tổng và theo lớp (NOID_UNKNOWN = chưa rõ lớp); theo chữ tìm + thuộc tính như `node` */
  noId: number;
  noIdBy: Map<number, number>;
}

const inc = <K,>(m: Map<K, number>, k: K) => m.set(k, (m.get(k) ?? 0) + 1);
const B_LEVEL = 1, B_TYPE = 2, B_FIG = 4, B_REV = 8, B_TAG = 16;

/**
 * Một lượt O(N). Số đếm "theo chiều":
 *  - lựa chọn thuộc tính: áp VỊ TRÍ + mọi thuộc tính KHÁC + ô tìm, bỏ chính thuộc tính đó;
 *  - lựa chọn vị trí cấp d: áp các cấp phía trên + mọi thuộc tính + ô tìm, bỏ chính cấp d và các cấp dưới (vì chọn cấp khác sẽ đặt lại cấp dưới).
 */
export function computeFacets(questions: readonly Question[], f: BankFilters, ctx: FilterCtx): Facets {
  const r: Facets = {
    list: [], scoped: 0, inScope: 0, okInScope: 0, grade: new Map(), gradeAll: 0, branch: new Map(), chapter: new Map(), lesson: new Map(), form: new Map(), node: new Map(), nodeWait: new Map(), waitAll: 0,
    level: new Map(), type: new Map(), figure: { yes: 0, no: 0, unknown: 0 }, review: { unreviewed: 0, needs_fix: 0, approved: 0 }, tag: new Map(), tagAll: 0,
    noId: 0, noIdBy: new Map(),
  };
  const lv = levelsActive(f), ty = typesActive(f);
  const noIdSel = f.noId ?? null;
  // đếm cây theo mã của từng cấp rồi mới ghép khoá: khỏi tạo 5 chuỗi cho mỗi câu
  const tally = { g: new Map<string, [number, number]>(), b: new Map<string, [number, number]>(), c: new Map<string, [number, number]>(), l: new Map<string, [number, number]>(), f: new Map<string, [number, number]>() };
  const bump = (m: Map<string, [number, number]>, k: string | undefined, wait: number) => { if (!k) return; const a = m.get(k); if (a) { a[0]++; a[1] += wait; } else m.set(k, [1, wait]); };
  for (const q of questions) {
    // Câu "Chưa có ID": vị trí lưu chỉ là chỗ giữ ⇒ không thuộc Lớp/Chương/Bài/Dạng nào, không cộng vào số đếm của cây
    const ni = ctx.noIdOf?.(q) ?? null;
    const noId = ni !== null;
    const brOfQ = noId ? undefined : ctx.chapterBranch.get(q.chapterId);
    // Lớp của câu: theo cây (qua chương); câu chưa gán chương thì dự phòng theo số lớp nếu số đó duy nhất
    const gOfQ = noId ? undefined : ctx.chapterGrade.get(q.chapterId) ?? ctx.gradeByNum.get(q.grade);
    const chQ = noId ? '' : q.chapterId, lsQ = noId ? '' : q.lessonId, fmQ = noId ? '' : q.formId;
    const pos = [
      noIdSel != null ? noId && (noIdSel === 'all' || ni === noIdSel) : f.gradeId == null || gOfQ === f.gradeId,
      !f.branchId || brOfQ === f.branchId,
      !f.chapterId || chQ === f.chapterId,
      !f.lessonId || lsQ === f.lessonId,
      !f.formId || fmQ === f.formId,
    ];
    let prefix = 0;
    while (prefix < 5 && pos[prefix]) prefix++;
    if (prefix === 5) { r.inScope++; if (q.review === 'approved') r.okInScope++; }
    if (!ctx.textOk(q.uid)) continue;
    const posOk = ctx.wide || (ctx.chosen !== false && prefix === 5);
    const fig = figureOf(q);
    let fails = 0;
    if (lv && !f.levels.has(q.level)) fails |= B_LEVEL;
    if (ty && !f.types.has(q.type)) fails |= B_TYPE;
    if (f.figure !== 'all' && fig !== f.figure) fails |= B_FIG;
    const rv = reviewOf(q);
    if (f.review !== 'all' && rv !== f.review) fails |= B_REV;

    if (f.tag && !q.tags.includes(f.tag)) fails |= B_TAG;

    if (posOk && fails === 0) r.list.push(q);
    if (posOk) r.scoped++;
    if (fails === 0) {
      if (gOfQ) inc(r.grade, gOfQ);
      r.gradeAll++;
      if (prefix >= 1 && brOfQ) inc(r.branch, brOfQ);
      if (prefix >= 2 && chQ) inc(r.chapter, chQ);
      if (prefix >= 3 && lsQ) inc(r.lesson, lsQ);
      if (prefix >= 4 && fmQ) inc(r.form, fmQ);
      const w = rv === 'approved' ? 0 : 1;
      r.waitAll += w;
      bump(tally.g, gOfQ, w); bump(tally.b, brOfQ, w); bump(tally.c, chQ, w); bump(tally.l, lsQ, w); bump(tally.f, fmQ, w);
      if (noId) { r.noId++; inc(r.noIdBy, ni); }
    }
    if (posOk) {
      if ((fails & ~B_LEVEL) === 0) inc(r.level, q.level);
      if ((fails & ~B_TYPE) === 0) inc(r.type, q.type);
      if ((fails & ~B_FIG) === 0) r.figure[fig]++;
      if ((fails & ~B_REV) === 0) r.review[rv]++;
      if ((fails & ~B_TAG) === 0) { r.tagAll++; for (const t of q.tags) inc(r.tag, t); }
    }
  }
  for (const [p, m] of Object.entries(tally)) for (const [id, [n, w]] of m) { r.node.set(`${p}:${id}`, n); r.nodeWait.set(`${p}:${id}`, w); }
  sortList(r.list, ctx.sort ?? DEFAULT_SORT, ctx.rank);
  return r;
}

// ---- trạng thái rỗng & chip điều kiện ----
export type AttrKey = 'level' | 'type' | 'figure' | 'review' | 'tag';
export interface AttrChip { key: AttrKey; label: string; /** số câu sẽ có nếu bỏ riêng điều kiện này */ after: number }

const sumMap = <K,>(m: Map<K, number>) => { let n = 0; for (const v of m.values()) n += v; return n; };

/** Các điều kiện thuộc tính đang bật, mỗi điều kiện kèm số câu sẽ có nếu bỏ riêng nó (lấy từ số đếm theo chiều, không tính lại). */
export function attrChips(f: BankFilters, facets: Facets): AttrChip[] {
  const out: AttrChip[] = [];
  if (levelsActive(f)) out.push({ key: 'level', label: `Mức độ: ${LEVELS.filter((l) => f.levels.has(l)).map((l) => LEVEL_LABEL[l]).join(', ')}`, after: sumMap(facets.level) });
  if (typesActive(f)) out.push({ key: 'type', label: `Loại câu: ${TYPES.filter((t) => f.types.has(t)).map((t) => TYPE_LABEL[t]).join(', ')}`, after: sumMap(facets.type) });
  if (f.figure !== 'all') out.push({ key: 'figure', label: `Hình: ${FIGURE_LABEL[f.figure]}`, after: facets.figure.yes + facets.figure.no + facets.figure.unknown });
  if (f.review !== 'all') out.push({ key: 'review', label: `Duyệt: ${REVIEW_LABEL[f.review]}`, after: facets.review.unreviewed + facets.review.needs_fix + facets.review.approved });
  if (f.tag) out.push({ key: 'tag', label: `Nhãn: ${f.tag}`, after: facets.tagAll });
  return out;
}
/** Bỏ riêng một điều kiện thuộc tính. */
export function dropAttr(f: BankFilters, key: AttrKey): BankFilters {
  return key === 'level' ? { ...f, levels: new Set() } : key === 'type' ? { ...f, types: new Set() } : key === 'figure' ? { ...f, figure: 'all' } : key === 'tag' ? { ...f, tag: null } : { ...f, review: 'all' };
}

/** Vì sao danh sách rỗng: 'bank' kho trống · 'scope' mục chưa có câu · 'filters' có câu nhưng bộ lọc loại hết · 'text' do chữ tìm. null = không rỗng. */
export type EmptyKind = 'bank' | 'choose' | 'scope' | 'filters' | 'text' | null;
export function emptyKind(facets: Facets, f: BankFilters, o: { totalQuestions: number; hasText: boolean; wide: boolean }): EmptyKind {
  if (facets.list.length) return null;
  if (o.totalQuestions === 0) return 'bank';
  if (!o.wide && !scopeChosen(f)) return 'choose';
  if (!o.wide && facets.inScope === 0) return 'scope';
  if (attrCount(f) > 0) return 'filters';
  return o.hasText ? 'text' : 'scope';
}
