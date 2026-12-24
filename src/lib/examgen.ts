// Sinh đề từ Ngân hàng câu hỏi (hàm thuần, có kiểm thử):
//  1) chọn câu theo ma trận bằng luồng cực đại — các dòng ma trận chồng lấn không bị báo thiếu giả như khi chọn tham lam;
//  2) trộn phương án KHÔNG viết lại câu: chỉ hoán vị nguyên văn các nhóm {…} của \choice, mọi chữ khác giữ nguyên byte;
//  3) bảng đáp án suy ra từ chính phép hoán vị; câu không nhận diện chắc thì không trộn và nói rõ lý do;
//  4) dựng .tex bằng khai báo của giáo viên (môi trường name, \caulc/\cauds/\caukq/\cautl trong khaibaochung).
import { mergePreambles } from './qpreamble';
import { readGroup, parseExTest } from './extest';
import type { Level, QType, Question } from './types';

// ---------- Phạm vi, dòng ma trận, điều kiện đủ dùng ----------
export type ScopeKind = 'grade' | 'chapter' | 'lesson' | 'form';
export interface Scope { kind: ScopeKind; id: string }
export interface Row {
  id: string; scope: Scope; type: QType; level: Level | 'any'; count: number;
  /** tên phạm vi lúc lưu mẫu, để hiện khi nút không còn trong cây */
  label?: string;
  /** dòng từ mẫu mà nút tương ứng đã bị xóa hoặc đổi vị trí: giữ để giáo viên xem lại, không tự ánh xạ sang nút khác */
  flag?: 'mat' | 'doi-vi-tri';
}

export const inScope = (q: Question, s: Scope): boolean =>
  s.kind === 'grade' ? String(q.grade) === s.id : s.kind === 'chapter' ? q.chapterId === s.id : s.kind === 'lesson' ? q.lessonId === s.id : q.formId === s.id;
/** Dòng mang cờ (`mat` / `doi-vi-tri`) KHÔNG khớp câu nào cho tới khi giáo viên xử lý: không âm thầm lấy câu từ phạm vi chưa được xác nhận. */
export const rowMatches = (r: Row, q: Question): boolean => !r.flag && q.type === r.type && (r.level === 'any' || q.level === r.level) && inScope(q, r.scope);

/** duyet = nội dung “Đã duyệt”; xac-minh = thêm Dạng và mức độ do giáo viên xác minh; tat-ca = mọi câu trừ “Cần sửa” (có cảnh báo). */
export type Policy = 'duyet' | 'xac-minh' | 'tat-ca';
export const POLICY_LABEL: Record<Policy, string> = { duyet: 'Đã duyệt nội dung', 'xac-minh': 'Đã duyệt + xác minh Dạng và mức độ', 'tat-ca': 'Mọi câu (trừ “Cần sửa”)' };
export interface EffLike { form: string; level: string; unclassified: boolean }

/** Ký tự điều khiển (trừ xuống dòng, tab) trong LaTeX làm biên dịch lỗi “Unicode character ^^H”; câu như vậy không đưa vào đề. */
const CTRL = /[\x00-\x08\x0B\x0C\x0E-\x1F]/;
export const hasControlChars = (q: Pick<Question, 'latex'>): boolean => CTRL.test(q.latex);

export function eligible(q: Question, eff: (q: Question) => EffLike, policy: Policy): boolean {
  if (q.review === 'needs_fix' || hasControlChars(q)) return false;
  if (policy === 'tat-ca') return true;
  if (q.review !== 'approved') return false;
  if (policy === 'duyet') return true;
  return verified(eff(q)); // chỉ tính khi cần: kho lớn không phải dựng trạng thái xác minh cho mọi câu
}
/** Câu đã được giáo viên xác minh cả Dạng lẫn mức độ. */
export const verified = (eff: EffLike): boolean => !eff.unclassified && eff.form === 'gv' && eff.level === 'gv';

// ---------- Ngẫu nhiên có hạt giống ----------
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(arr: readonly T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- Phân bổ toàn cục (luồng cực đại) ----------
export interface AllocOpts {
  policy: Policy;
  eff(q: Question): EffLike;
  seed: number;
  /** câu giáo viên đã khóa theo dòng; còn đủ điều kiện và khớp dòng thì giữ nguyên */
  locked?: Readonly<Record<string, readonly string[]>>;
  /** câu đang nằm ở từng dòng: còn hợp thì giữ, để khoá/đổi một câu không làm các câu khác nhảy theo. Chỉ là ưu tiên, không phải khoá. */
  prefer?: Readonly<Record<string, string>>;
  /** câu không được chọn (đã dùng ở nơi khác) */
  exclude?: ReadonlySet<string>;
  /** câu đã dùng ở các đề trong phạm vi giáo viên chọn (PR 4B): không được máy chọn tự động; câu giáo viên đã khóa tay vẫn giữ */
  avoid?: ReadonlySet<string>;
  /** câu giáo viên đã xác nhận rõ là ngoại lệ so với chính sách (vd chọn tay câu chưa duyệt); vẫn không bao giờ nhận “Cần sửa” hay ký tự lạ */
  exceptions?: ReadonlySet<string>;
}
export type LostWhy = 'khong-con' | 'can-sua' | 'ky-tu-la' | 'bi-loai' | 'khong-khop-dong' | 'chua-dat-chinh-sach' | 'trung' | 'du-so-cau';
export const LOST_LABEL: Record<LostWhy, string> = {
  'khong-con': 'không còn trong Ngân hàng',
  'can-sua': 'đã bị đánh dấu “Cần sửa”',
  'ky-tu-la': 'có ký tự điều khiển lạ trong LaTeX',
  'bi-loai': 'đã bị loại khỏi đề',
  'khong-khop-dong': 'không còn khớp dòng ma trận (đã đổi loại, mức độ hoặc vị trí)',
  'chua-dat-chinh-sach': 'không còn đạt mức lấy câu đang chọn (vd đã đổi nội dung nên về “Chưa kiểm tra”)',
  trung: 'đã được dùng ở dòng khác',
  'du-so-cau': 'dòng đã hạ số câu thấp hơn số câu khóa',
};
export interface LostLock { rowId: string; uid: string; why: LostWhy }
export interface Alloc {
  /** câu khóa không vào được đề, kèm nguyên nhân */
  lost: LostLock[];
  /** uid được chọn cho từng dòng, khóa trước rồi tới phần máy chọn */
  picks: Record<string, string[]>;
  /** số câu còn thiếu của từng dòng (0 = đủ) */
  deficit: Record<string, number>;
  /** số câu đủ điều kiện khớp từng dòng (không trừ câu dùng cho dòng khác) */
  pool: Record<string, number>;
  /** số câu ứng viên (đủ điều kiện, khớp dòng) bị loại vì đã dùng (`avoid`) */
  avoided: Record<string, number>;
}

class Flow {
  to: number[] = []; cap: number[] = []; next: number[] = []; head: number[];
  level: number[] = []; it: number[] = [];
  constructor(public n: number) { this.head = new Array(n).fill(-1); }
  add(u: number, v: number, c: number): number {
    const id = this.to.length;
    this.to.push(v); this.cap.push(c); this.next.push(this.head[u]); this.head[u] = id;
    this.to.push(u); this.cap.push(0); this.next.push(this.head[v]); this.head[v] = id + 1;
    return id;
  }
  private bfs(s: number, t: number): boolean {
    this.level = new Array(this.n).fill(-1);
    this.level[s] = 0;
    const q = [s];
    for (let h = 0; h < q.length; h++) {
      const u = q[h];
      for (let e = this.head[u]; e !== -1; e = this.next[e]) {
        if (this.cap[e] > 0 && this.level[this.to[e]] < 0) { this.level[this.to[e]] = this.level[u] + 1; q.push(this.to[e]); }
      }
    }
    return this.level[t] >= 0;
  }
  private dfs(u: number, t: number, f: number): number {
    if (u === t) return f;
    for (; this.it[u] !== -1; this.it[u] = this.next[this.it[u]]) {
      const e = this.it[u];
      const v = this.to[e];
      if (this.cap[e] > 0 && this.level[v] === this.level[u] + 1) {
        const d = this.dfs(v, t, Math.min(f, this.cap[e]));
        if (d > 0) { this.cap[e] -= d; this.cap[e ^ 1] += d; return d; }
      }
    }
    return 0;
  }
  run(s: number, t: number): number {
    let total = 0;
    while (this.bfs(s, t)) {
      this.it = [...this.head];
      for (let f = this.dfs(s, t, Infinity); f > 0; f = this.dfs(s, t, Infinity)) total += f;
    }
    return total;
  }
}

const SCOPE_ORDER: readonly ScopeKind[] = ['form', 'lesson', 'chapter', 'grade'];

export function allocate(bank: readonly Question[], rows: readonly Row[], o: AllocOpts): Alloc {
  const rand = rng(o.seed);
  const pool: Record<string, number> = {};
  const avoided: Record<string, number> = {};
  rows.forEach((r) => { pool[r.id] = 0; avoided[r.id] = 0; });
  const byUid = new Map<string, Question>();
  const groups = new Map<string, string[]>(); // khóa = chỉ số các dòng mà câu khớp
  const matchOf = new Map<string, number[]>();
  for (const q of bank) {
    if (o.exclude?.has(q.uid) || !eligible(q, o.eff, o.policy)) continue;
    if (o.avoid?.has(q.uid)) { rows.forEach((r) => { if (rowMatches(r, q)) avoided[r.id]++; }); continue; }
    const m: number[] = [];
    rows.forEach((r, i) => { if (rowMatches(r, q)) { m.push(i); pool[r.id]++; } });
    if (!m.length) continue;
    byUid.set(q.uid, q);
    matchOf.set(q.uid, m);
    const key = m.join(',');
    const g = groups.get(key);
    if (g) g.push(q.uid); else groups.set(key, [q.uid]);
  }

  // Câu khóa đi trước và không bị chọn lại cho dòng khác. Câu khóa vẫn phải đạt điều kiện đủ dùng của chính sách, trừ ngoại lệ giáo viên đã
  // xác nhận rõ (`exceptions`). “Cần sửa” và câu có ký tự điều khiển lạ không bao giờ vào đề. Câu khóa bị loại thì ghi vào `lost`, không biến mất âm thầm.
  const want = new Set(Object.values(o.locked ?? {}).flat());
  const lockedQ = new Map<string, Question>();
  if (want.size) for (const q of bank) if (want.has(q.uid)) lockedQ.set(q.uid, q);
  const picks: Record<string, string[]> = {};
  const used = new Set<string>();
  const lost: LostLock[] = [];
  rows.forEach((r) => {
    picks[r.id] = [];
    for (const uid of o.locked?.[r.id] ?? []) {
      const q = lockedQ.get(uid);
      const why: LostWhy | null = !q ? 'khong-con' : q.review === 'needs_fix' ? 'can-sua' : hasControlChars(q) ? 'ky-tu-la' : o.exclude?.has(uid) ? 'bi-loai'
        : !rowMatches(r, q) ? 'khong-khop-dong' : !o.exceptions?.has(uid) && !eligible(q, o.eff, o.policy) ? 'chua-dat-chinh-sach' : used.has(uid) ? 'trung' : picks[r.id].length >= r.count ? 'du-so-cau' : null;
      if (why) { lost.push({ rowId: r.id, uid, why }); continue; }
      picks[r.id].push(uid);
      used.add(uid);
    }
  });
  if (o.prefer) rows.forEach((r, i) => {
    const uid = o.prefer![r.id];
    if (!uid || used.has(uid) || picks[r.id].length >= r.count || !matchOf.get(uid)?.includes(i)) return;
    picks[r.id].push(uid);
    used.add(uid);
  });
  const left = new Map<string, string[]>();
  for (const key of [...groups.keys()].sort()) left.set(key, shuffle(groups.get(key)!.filter((u) => !used.has(u)), rand));

  const keys = [...left.keys()].filter((k) => left.get(k)!.length);
  const R = rows.length, G = keys.length, S = 0, T = R + G + 1;
  const net = new Flow(T + 1);
  const edges: { row: number; g: number; id: number }[] = [];
  const order = shuffle(keys.map((_, g) => g), rand);
  for (const g of order) {
    net.add(1 + R + g, T, left.get(keys[g])!.length);
    for (const i of keys[g].split(',').map(Number)) edges.push({ row: i, g, id: net.add(1 + i, 1 + R + g, Infinity) });
  }
  // Ô phạm vi hẹp được phục vụ trước (Dạng → Bài → Chương → cả lớp): câu hiếm của một Dạng không bị ô "Cả lớp" lấy mất.
  // Mỗi lượt chỉ thêm nguồn cho các ô cùng độ hẹp rồi chạy tiếp trên đồ thị dư: số câu đã cấp cho ô hẹp không giảm, tổng cuối vẫn tối đa.
  for (const kind of SCOPE_ORDER) {
    rows.forEach((r, i) => { const need = r.count - picks[r.id].length; if (need > 0 && r.scope.kind === kind) net.add(S, 1 + i, need); });
    net.run(S, T);
  }
  for (const e of edges) {
    const f = net.cap[e.id ^ 1];
    if (f > 0) picks[rows[e.row].id].push(...left.get(keys[e.g])!.splice(0, f));
  }
  const deficit: Record<string, number> = {};
  rows.forEach((r) => { deficit[r.id] = Math.max(0, r.count - picks[r.id].length); });
  // giữ câu cũ mà làm thiếu câu thì thử lại không giữ: đủ câu quan trọng hơn
  if (o.prefer && Object.values(deficit).some((n) => n > 0)) return allocate(bank, rows, { ...o, prefer: undefined });
  return { picks, deficit, pool, lost, avoided };
}

/** Câu có thể thay cho một dòng: đủ điều kiện, khớp dòng, chưa nằm trong đề. */
export function candidatesFor(bank: readonly Question[], row: Row, o: Pick<AllocOpts, 'policy' | 'eff' | 'avoid'>, taken: ReadonlySet<string>): Question[] {
  return bank.filter((q) => !taken.has(q.uid) && !o.avoid?.has(q.uid) && rowMatches(row, q) && eligible(q, o.eff, o.policy));
}

// ---------- Các phần của đề ----------
export type PartKey = 'p1' | 'p2' | 'p3' | 'p4';
export const PARTS: PartKey[] = ['p1', 'p2', 'p3', 'p4'];
export const PART_NAME: Record<PartKey, string> = { p1: 'Phần I · Trắc nghiệm', p2: 'Phần II · Đúng / Sai', p3: 'Phần III · Trả lời ngắn', p4: 'Phần IV · Tự luận' };
export const partOf = (t: QType): PartKey => (t === 'tn' ? 'p1' : t === 'ds' ? 'p2' : t === 'tln' ? 'p3' : 'p4');
export type Picked = Record<PartKey, Question[]>;

/** Gom câu theo phần, giữ thứ tự dòng ma trận rồi thứ tự chọn trong dòng. */
export function collect(rows: readonly Row[], picks: Readonly<Record<string, readonly string[]>>, byUid: ReadonlyMap<string, Question>): Picked {
  const out: Picked = { p1: [], p2: [], p3: [], p4: [] };
  const seen = new Set<string>();
  for (const r of rows) for (const uid of picks[r.id] ?? []) {
    const q = byUid.get(uid);
    if (!q || seen.has(uid)) continue;
    seen.add(uid);
    out[partOf(q.type)].push(q);
  }
  return out;
}

// ---------- Điểm: số nguyên theo phần trăm điểm, tránh sai số số thực ----------
export type Scoring = Record<PartKey, number>;
/** Cấu trúc đề 2025: 0,25 / 1,0 / 0,5 điểm mỗi câu. Tự luận do giáo viên đặt. */
export const SCORING_2025: Scoring = { p1: 25, p2: 100, p3: 50, p4: 100 };
export const totalCenti = (n: Record<PartKey, number>, s: Scoring): number => PARTS.reduce((a, p) => a + n[p] * s[p], 0);
export const fmtScore = (centi: number): string => (centi / 100).toLocaleString('vi-VN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

// ---------- Trộn phương án nguyên văn ----------
export interface ChoiceLoc { spans: [number, number][]; correct: number }
export type ChoiceResult = { ok: true; loc: ChoiceLoc } | { ok: false; why: string };

/** Che chú thích % nhưng giữ nguyên độ dài để vị trí vẫn khớp với bản gốc. */
const blankComments = (s: string): string => s.replace(/(^|[^\\])%[^\n]*/gm, (m, p: string) => p + ' '.repeat(m.length - p.length));
const skipWs = (s: string, i: number): number => { while (i < s.length && /\s/.test(s[i])) i++; return i; };

function excludedRanges(mask: string): [number, number][] {
  const out: [number, number][] = [];
  const re = /\\loigiai(?![A-Za-z])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(mask))) {
    const g = readGroup(mask, skipWs(mask, m.index + m[0].length));
    if (g) { out.push([m.index, g[1]]); re.lastIndex = g[1]; }
  }
  const tz = /\\begin\{tikzpicture\}[\s\S]*?\\end\{tikzpicture\}/g;
  while ((m = tz.exec(mask))) out.push([m.index, m.index + m[0].length]);
  return out;
}

/** Từ khóa cho thấy phương án nhắc tới phương án khác (vd “Cả A và B đúng”): đảo vị trí sẽ làm sai nghĩa. */
const REFS: RegExp[] = [
  /(cả|tất cả|đều)\s+(các\s+)?(phương án|đáp án|ý|\b[abcd]\b)/i,
  /(phương án|đáp án)\s*\(?[abcd]\)?(?![\p{L}])/iu,
  /không\s+có\s+(phương án|đáp án)/i,
  /cả\s+(hai|ba|bốn|[234])\b/i,
  /(phương án|đáp án)\s+(trên|còn lại|dưới|sau|nào)/i,
  /\bđều\s+(đúng|sai)\b/i,
  /\b[A-D]\s*(và|,|hoặc)\s*[A-D]\b/,
];
export function refersToOthers(texts: readonly string[]): string | null {
  for (const t of texts) {
    const plain = t.replace(/\$[^$]*\$/g, ' ').replace(/\\[A-Za-z]+/g, ' ');
    if (REFS.some((re) => re.test(plain))) return 'phương án nhắc tới phương án khác (vd “cả A và B”)';
  }
  return null;
}

/** Tìm đúng một \choice{…}{…}{…}{…} ở ngoài lời giải và hình, có đúng 4 nhóm và đúng một \True. */
export function locateChoice(latex: string): ChoiceResult {
  const mask = blankComments(latex);
  const ex = excludedRanges(mask);
  const hits: number[] = [];
  const re = /\\choice(?![A-Za-z])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(mask))) if (!ex.some(([a, b]) => m!.index >= a && m!.index < b) && (m.index === 0 || mask[m.index - 1] !== '\\')) hits.push(m.index);
  if (hits.length === 0) return { ok: false, why: 'không có \\choice' };
  if (hits.length > 1) return { ok: false, why: 'có nhiều hơn một \\choice' };
  let p = hits[0] + '\\choice'.length;
  const q = skipWs(mask, p);
  if (mask[q] === '[') { const end = mask.indexOf(']', q); if (end < 0) return { ok: false, why: 'tham số [ ] của \\choice chưa đóng' }; p = end + 1; }
  const spans: [number, number][] = [];
  const texts: string[] = [];
  for (let k = 0; k < 4; k++) {
    const s = skipWs(mask, p);
    const g = readGroup(mask, s);
    if (!g) return { ok: false, why: `chỉ đọc được ${k} phương án` };
    spans.push([s, g[1]]);
    texts.push(mask.slice(s + 1, g[1] - 1));
    p = g[1];
  }
  const trues = texts.map((t) => (t.match(/\\True(?![A-Za-z])/g) ?? []).length);
  const total = trues.reduce((a, b) => a + b, 0);
  if (total !== 1) return { ok: false, why: total === 0 ? 'chưa đánh dấu \\True' : 'có nhiều hơn một \\True' };
  const ref = refersToOthers(texts);
  if (ref) return { ok: false, why: ref };
  return { ok: true, loc: { spans, correct: trues.findIndex((x) => x === 1) } };
}

/** Hoán vị nguyên văn các nhóm phương án. order[i] = chỉ số phương án gốc đặt ở vị trí i. Chỉ khoảng giữa các nhóm và mọi chữ ngoài \choice giữ nguyên. */
export function permuteChoice(latex: string, loc: ChoiceLoc, order: readonly number[]): string {
  const raw = loc.spans.map(([a, b]) => latex.slice(a, b));
  let out = '', at = 0;
  loc.spans.forEach(([a, b], i) => { out += latex.slice(at, a) + raw[order[i]]; at = b; });
  return out + latex.slice(at);
}

export const LETTERS = ['A', 'B', 'C', 'D'];

export interface Slot {
  q: Question;
  /** mã LaTeX dùng trong đề: nguyên văn, hoặc đã hoán vị phương án */
  latex: string;
  /** đáp án: chữ A–D, “ĐSĐS”, đáp số, hoặc — (tự luận) */
  key: string;
  shuffled: boolean;
  /** vì sao không trộn / không đọc được đáp án */
  note?: string;
}
export interface Variant { code: string; parts: Record<PartKey, Slot[]> }
export interface VariantOpts {
  count: number; firstCode: number; shuffleQuestions: boolean; shuffleOptions: boolean; seed: number;
  /** mã đầu giữ nguyên thứ tự và phương án gốc */
  keepFirstOriginal: boolean;
  /** câu giữ NGUYÊN VỊ TRÍ trong phần của nó ở mọi mã (các câu còn lại trộn vào những vị trí trống) */
  pinned?: ReadonlySet<string>;
  /** câu không trộn phương án A–D (vẫn trộn vị trí câu, trừ khi cũng được ghim) */
  fixedOptions?: ReadonlySet<string>;
  /** cân bằng đáp án A–D trong từng mã và tránh cùng một đáp án ở nhiều mã */
  balanceKeys?: boolean;
  /** câu chùm: uid → mã nhóm. Các câu liền nhau cùng mã nhóm trong một phần là MỘT khối: trộn cả khối, luôn đứng liền nhau, giữ thứ tự bên trong */
  groups?: Readonly<Record<string, string>>;
}

function slotOf(q: Question, part: PartKey, rand: (() => number) | null, choose?: (correct: number, rand: () => number) => number[]): Slot {
  const parsed = parseExTest(q.latex);
  if (part === 'p1') {
    const loc = locateChoice(q.latex);
    if (!loc.ok) {
      const k = parsed.options.findIndex((x) => x.correct);
      return { q, latex: q.latex, key: k >= 0 && parsed.options.length === 4 ? LETTERS[k] : '?', shuffled: false, note: rand ? `không trộn phương án: ${loc.why}` : undefined };
    }
    const order = rand ? (choose ? choose(loc.loc.correct, rand) : shuffle([0, 1, 2, 3], rand)) : [0, 1, 2, 3];
    const moved = order.some((x, i) => x !== i);
    return { q, latex: moved ? permuteChoice(q.latex, loc.loc, order) : q.latex, key: LETTERS[order.indexOf(loc.loc.correct)], shuffled: moved };
  }
  if (part === 'p2') return { q, latex: q.latex, key: parsed.options.length === 4 ? parsed.options.map((o) => (o.correct ? 'Đ' : 'S')).join('') : '?', shuffled: false };
  if (part === 'p3') return { q, latex: q.latex, key: parsed.shortAnswer ?? '?', shuffled: false };
  return { q, latex: q.latex, key: '—', shuffled: false };
}

/** Chia danh sách thành các khối: các câu LIỀN NHAU cùng mã nhóm thành một khối; câu không thuộc nhóm tự là một khối. */
export function unitsOf(list: readonly Question[], groups?: Readonly<Record<string, string>>): Question[][] {
  const out: Question[][] = [];
  for (const q of list) {
    const g = groups?.[q.uid];
    const last = out[out.length - 1];
    if (g && last && groups![last[0].uid] === g) last.push(q); else out.push([q]);
  }
  return out;
}

/** Trộn thứ tự theo khối nhưng khối có câu ghim giữ đúng chỉ số khối cũ; các khối còn lại xáo vào chỗ trống. */
export function shuffleWithPins(list: readonly Question[], pinned: ReadonlySet<string> | undefined, rand: () => number, groups?: Readonly<Record<string, string>>): Question[] {
  const units = unitsOf(list, groups);
  const isPinned = (u: Question[]) => !!pinned && u.some((q) => pinned.has(q.uid));
  if (!units.some(isPinned)) return shuffle(units, rand).flat();
  const free = shuffle(units.filter((u) => !isPinned(u)), rand);
  let k = 0;
  return units.map((u) => (isPinned(u) ? u : free[k++])).flat();
}

export function makeVariants(picked: Picked, o: VariantOpts): Variant[] {
  const out: Variant[] = [];
  const history = new Map<string, Set<string>>(); // uid → các đáp án đã dùng ở mã trước (để tránh trùng giữa các mã)
  for (let v = 0; v < o.count; v++) {
    const original = v === 0 && o.keepFirstOriginal;
    const rand = rng(o.seed + 7919 * (v + 1));
    const parts = { p1: [], p2: [], p3: [], p4: [] } as Record<PartKey, Slot[]>;
    const counts = [0, 0, 0, 0]; // số câu đã đặt đáp án A–D trong mã này (chỉ dùng khi cân bằng)
    for (const p of PARTS) {
      const list = !original && o.shuffleQuestions ? shuffleWithPins(picked[p], o.pinned, rand, o.groups) : picked[p];
      parts[p] = list.map((q) => {
        const fixed = o.fixedOptions?.has(q.uid);
        const shuf = !original && o.shuffleOptions && !fixed;
        const choose = shuf && o.balanceKeys ? (correct: number, r: () => number): number[] => {
          const prev = history.get(q.uid);
          let best: number[] = [0, 1, 2, 3], bestCost = Infinity;
          for (let t = 0; t < 12; t++) {
            const ord = shuffle([0, 1, 2, 3], r);
            const letter = ord.indexOf(correct);
            const cost = counts[letter] * 10 + (prev?.has(LETTERS[letter]) ? 6 : 0) + r();
            if (cost < bestCost) { bestCost = cost; best = ord; }
          }
          return best;
        } : undefined;
        const slot = slotOf(q, p, shuf ? rand : null, choose);
        if (p === 'p1' && /^[A-D]$/.test(slot.key)) {
          counts[LETTERS.indexOf(slot.key)]++;
          (history.get(q.uid) ?? history.set(q.uid, new Set()).get(q.uid)!).add(slot.key);
        }
        return fixed && !original && o.shuffleOptions ? { ...slot, note: slot.note ?? 'giữ nguyên phương án theo yêu cầu' } : slot;
      });
    }
    out.push({ code: String(o.firstCode + v), parts });
  }
  return out;
}

export const countsOf = (p: Picked): Record<PartKey, number> => ({ p1: p.p1.length, p2: p.p2.length, p3: p.p3.length, p4: p.p4.length });

// ---------- Kiểm tra trước khi lưu/xuất ----------
export type IssueKind = 'thieu-dap-an' | 'dap-an-mau-thuan' | 'tong-lech' | 'thieu-cau' | 'dong-chua-xu-ly' | 'sai-lech-goc';
export interface Issue { kind: IssueKind; code?: string; part?: PartKey; index?: number; uid?: string; msg: string }

const KEY_OK: Record<PartKey, (k: string) => boolean> = {
  p1: (k) => /^[A-D]$/.test(k),
  p2: (k) => /^[ĐS]{4}$/.test(k),
  p3: (k) => k !== '?' && k.trim() !== '',
  p4: () => true,
};

/** Đáp án của từng câu ở từng mã phải đầy đủ, khớp với chính văn bản đã trộn và nhất quán giữa các mã. */
export function checkVariants(vs: readonly Variant[]): Issue[] {
  const out: Issue[] = [];
  const seenText = new Map<string, string>(); // uid → nội dung đáp án đúng (không phụ thuộc vị trí)
  for (const v of vs) for (const p of PARTS) v.parts[p].forEach((s, i) => {
    const at = { code: v.code, part: p, index: i + 1, uid: s.q.uid };
    const where = `mã ${v.code}, ${PART_NAME[p].split(' · ')[0]}, câu ${i + 1}`;
    if (!KEY_OK[p](s.key)) { out.push({ kind: 'thieu-dap-an', ...at, msg: `${where}: không xác định được đáp án` }); return; }
    const parsed = parseExTest(s.latex);
    if (p === 'p1') {
      const ks = parsed.options.map((o, k) => (o.correct ? k : -1)).filter((k) => k >= 0);
      if (parsed.options.length !== 4 || ks.length !== 1 || LETTERS[ks[0]] !== s.key) { out.push({ kind: 'dap-an-mau-thuan', ...at, msg: `${where}: đáp án ${s.key} không khớp \\True trong văn bản` }); return; }
      const t = parsed.options[ks[0]].text.replace(/\s+/g, ' ').trim();
      const prev = seenText.get(s.q.uid);
      if (prev !== undefined && prev !== t) out.push({ kind: 'dap-an-mau-thuan', ...at, msg: `${where}: phương án đúng khác giữa các mã đề` });
      seenText.set(s.q.uid, t);
    } else if (p === 'p2') {
      if (parsed.options.map((o) => (o.correct ? 'Đ' : 'S')).join('') !== s.key) out.push({ kind: 'dap-an-mau-thuan', ...at, msg: `${where}: đáp án Đúng/Sai không khớp văn bản` });
    } else if (p === 'p3') {
      if ((parsed.shortAnswer ?? '?') !== s.key) out.push({ kind: 'dap-an-mau-thuan', ...at, msg: `${where}: đáp số không khớp văn bản` });
    }
  });
  return out;
}

const norm = (t: string): string => t.replace(/\s+/g, ' ').trim();
const withoutSpans = (latex: string, spans: readonly [number, number][]): string => { let out = '', at = 0; for (const [a, b] of spans) { out += latex.slice(at, a); at = b; } return out + latex.slice(at); };

/**
 * Đối chiếu từng câu trong MỖI mã đề với câu GỐC trong ngân hàng (không dựa vào đáp án máy tự ghi):
 * phần ngoài 4 phương án phải y nguyên; 4 phương án phải là một hoán vị của phương án gốc; chữ đáp án phải trỏ đúng phương án đúng của câu gốc;
 * mỗi phần có đủ và không lặp các câu đã chọn; câu ghim đứng đúng vị trí cũ.
 */
export function verifyAgainstOriginal(vs: readonly Variant[], picked: Picked, pinned?: ReadonlySet<string>, groups?: Readonly<Record<string, string>>): Issue[] {
  const out: Issue[] = [];
  for (const v of vs) for (const p of PARTS) {
    const want = picked[p].map((q) => q.uid).sort();
    const got = v.parts[p].map((s) => s.q.uid).sort();
    if (want.length !== got.length || want.some((u, i) => u !== got[i])) out.push({ kind: 'sai-lech-goc', code: v.code, part: p, msg: `mã ${v.code}, ${PART_NAME[p].split(' · ')[0]}: tập câu khác với các câu đã chọn (thiếu, thừa hoặc lặp)` });
    if (pinned?.size) picked[p].forEach((q, i) => { if (pinned.has(q.uid) && v.parts[p][i]?.q.uid !== q.uid) out.push({ kind: 'sai-lech-goc', code: v.code, part: p, index: i + 1, uid: q.uid, msg: `mã ${v.code}: câu ghim không đứng đúng vị trí ${i + 1}` }); });
    if (groups) for (const u of unitsOf(picked[p], groups)) {
      if (u.length < 2) continue;
      const pos = u.map((q) => v.parts[p].findIndex((s) => s.q.uid === q.uid));
      if (pos.some((x, i) => x < 0 || (i > 0 && x !== pos[i - 1] + 1))) out.push({ kind: 'sai-lech-goc', code: v.code, part: p, uid: u[0].uid, msg: `mã ${v.code}: các câu chùm không đứng liền nhau và đúng thứ tự` });
    }
    if (p !== 'p1') continue;
    v.parts[p].forEach((s, i) => {
      const at = { code: v.code, part: p, index: i + 1, uid: s.q.uid };
      const where = `mã ${v.code}, câu ${i + 1}`;
      const o = locateChoice(s.q.latex);
      const n = locateChoice(s.latex);
      if (!o.ok || !n.ok) { if (s.latex !== s.q.latex) out.push({ kind: 'sai-lech-goc', ...at, msg: `${where}: câu bị đổi nhưng không đọc được 4 phương án để đối chiếu` }); return; }
      if (norm(withoutSpans(s.latex, n.loc.spans)) !== norm(withoutSpans(s.q.latex, o.loc.spans))) { out.push({ kind: 'sai-lech-goc', ...at, msg: `${where}: nội dung ngoài các phương án khác câu gốc` }); return; }
      const ro = o.loc.spans.map(([a, b]) => norm(s.q.latex.slice(a, b)));
      const rn = n.loc.spans.map(([a, b]) => norm(s.latex.slice(a, b)));
      if ([...ro].sort().join('\u0000') !== [...rn].sort().join('\u0000')) { out.push({ kind: 'sai-lech-goc', ...at, msg: `${where}: bốn phương án không phải hoán vị của câu gốc` }); return; }
      const k = LETTERS.indexOf(s.key);
      if (k < 0 || rn[k] !== ro[o.loc.correct]) out.push({ kind: 'sai-lech-goc', ...at, msg: `${where}: đáp án ${s.key} không trỏ đúng phương án đúng của câu gốc` });
    });
  }
  return out;
}

export interface KeyStats {
  /** mỗi mã: số đáp án A, B, C, D ở Phần I */
  perCode: { code: string; counts: [number, number, number, number] }[];
  /** câu Phần I có cùng một đáp án ở mọi mã (khi có từ 2 mã trở lên) */
  sameEverywhere: string[];
}
export function keyStats(vs: readonly Variant[]): KeyStats {
  const perCode = vs.map((v) => {
    const c: [number, number, number, number] = [0, 0, 0, 0];
    for (const s of v.parts.p1) { const k = LETTERS.indexOf(s.key); if (k >= 0) c[k]++; }
    return { code: v.code, counts: c };
  });
  const byUid = new Map<string, Set<string>>();
  for (const v of vs) for (const s of v.parts.p1) { if (!/^[A-D]$/.test(s.key)) continue; (byUid.get(s.q.uid) ?? byUid.set(s.q.uid, new Set()).get(s.q.uid)!).add(s.key); }
  const sameEverywhere = vs.length >= 2 ? [...byUid].filter(([, k]) => k.size === 1).map(([u]) => u) : [];
  return { perCode, sameEverywhere };
}

/** Đối chiếu độc lập từ nội dung các mã đề: số câu, loại câu, mức độ từng dòng và điểm phải khớp ma trận và câu đã chọn. */
export function reconcile(rows: readonly Row[], alloc: Alloc, picked: Picked, vs: readonly Variant[], scoring: Scoring): Issue[] {
  const out: Issue[] = [];
  // dòng từ mẫu mà phạm vi đã bị xóa/đổi vị trí chưa được giáo viên xử lý: KHÔNG được lưu/xuất đề dù tổng số câu và đáp án đều đạt
  for (const r of rows) if (r.flag) out.push({ kind: 'dong-chua-xu-ly', msg: `dòng «${r.label ?? r.scope.id}» ${r.flag === 'mat' ? 'không còn trong cây chương trình' : 'đã đổi vị trí trong cây'} và chưa được xử lý` });
  const want: Record<PartKey, number> = { p1: 0, p2: 0, p3: 0, p4: 0 };
  let need = 0;
  for (const r of rows) {
    const got = alloc.picks[r.id]?.length ?? 0;
    need += got;
    want[partOf(r.type)] += got;
    if (alloc.deficit[r.id]) out.push({ kind: 'thieu-cau', msg: `còn thiếu ${alloc.deficit[r.id]} câu ở một dòng ma trận` });
  }
  const total = (c: Record<PartKey, number>) => PARTS.reduce((a, p) => a + c[p], 0);
  const pc = countsOf(picked);
  if (total(pc) !== need) out.push({ kind: 'tong-lech', msg: `tổng số câu đã chọn (${total(pc)}) khác tổng theo ma trận (${need})` });
  for (const p of PARTS) if (pc[p] !== want[p]) out.push({ kind: 'tong-lech', part: p, msg: `${PART_NAME[p]}: ${pc[p]} câu, ma trận cho ${want[p]} câu` });
  const byUid = new Map<string, Question>();
  for (const p of PARTS) for (const q of picked[p]) byUid.set(q.uid, q);
  for (const r of rows) for (const uid of alloc.picks[r.id] ?? []) {
    const q = byUid.get(uid);
    if (q && !rowMatches(r, q)) out.push({ kind: 'tong-lech', uid, msg: `câu ${uid} không khớp loại/mức độ của dòng ma trận` });
  }
  const expected = totalCenti(pc, scoring);
  for (const v of vs) {
    const vc: Record<PartKey, number> = { p1: 0, p2: 0, p3: 0, p4: 0 };
    for (const p of PARTS) for (const s of v.parts[p]) {
      vc[p]++;
      if (partOf(s.q.type) !== p) out.push({ kind: 'tong-lech', code: v.code, part: p, uid: s.q.uid, msg: `mã ${v.code}: câu ${s.q.uid} nằm sai phần` });
    }
    for (const p of PARTS) if (vc[p] !== pc[p]) out.push({ kind: 'tong-lech', code: v.code, part: p, msg: `mã ${v.code}, ${PART_NAME[p]}: ${vc[p]} câu, đề gốc có ${pc[p]} câu` });
    if (totalCenti(vc, scoring) !== expected) out.push({ kind: 'tong-lech', code: v.code, msg: `mã ${v.code}: tổng điểm ${fmtScore(totalCenti(vc, scoring))} khác ${fmtScore(expected)}` });
    const ids = (p: PartKey) => v.parts[p].map((s) => s.q.uid).sort().join();
    for (const p of PARTS) if (ids(p) !== picked[p].map((q) => q.uid).sort().join()) out.push({ kind: 'tong-lech', code: v.code, part: p, msg: `mã ${v.code}, ${PART_NAME[p]}: bộ câu khác đề gốc` });
  }
  return out;
}

/** Điểm thực tế của học sinh cho câu Đúng/Sai theo số ý đúng (cấu trúc tốt nghiệp THPT từ 2025); khác với điểm tối đa của câu (1,0). */
export const DS_POINTS_CENTI = [0, 10, 25, 50, 100] as const;
export const dsPoints = (nCorrect: number): number => DS_POINTS_CENTI[Math.max(0, Math.min(4, Math.round(nCorrect)))];

/** Câu không đưa vào đề được vì LaTeX hỏng; vẫn nằm nguyên trong Ngân hàng. */
export function brokenQuestions(bank: readonly Question[]): { uid: string; seq: number; why: string }[] {
  return bank.filter(hasControlChars).map((q) => ({ uid: q.uid, seq: q.seq, why: 'có ký tự điều khiển lạ trong LaTeX (làm TeX báo lỗi)' }));
}

// ---------- Dựng tệp .tex ----------
export interface ExamInfo { dept: string; school: string; /** tổ/ghi chú dưới tên trường; có thể để trống */ group: string; title: string; subject: string; minutes: number; /** dòng dưới thời gian, vd “(Đề thi có 4 trang)”; có thể để trống */ note: string }
export interface ExamFile { path: string; text: string }

const esc = (s: string): string => s.replace(/([#$%&_{}])/g, '\\$1').replace(/\\(?![#$%&_{}])/g, '');
/** Tham số rỗng làm môi trường `name` báo “There's no line here to end”, nên chỗ trống phải là hộp rỗng. */
const arg = (s: string): string => (s.trim() ? esc(s.trim()) : '\\mbox{}');
const cmd = (name: string, n: number): string => `\\def\\${name}{${n}}`;

function chunk<T>(a: readonly T[], n: number): T[][] { const out: T[][] = []; for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n)); return out; }

/** Bảng đáp án của một mã đề: mỗi phần một bảng, tối đa 12 câu mỗi hàng (phần II tối đa 6). */
export function keyTex(v: Variant): string {
  const L: string[] = [`\\begin{center}\\fbox{\\large\\textbf{BẢNG ĐÁP ÁN · MÃ ĐỀ ${v.code}}}\\end{center}`];
  const names: Record<PartKey, string> = { p1: 'Phần I', p2: 'Phần II', p3: 'Phần III', p4: 'Phần IV' };
  for (const p of PARTS) {
    const keys = v.parts[p].map((s) => s.key);
    if (!keys.length || p === 'p4') continue;
    L.push(`\\noindent\\textbf{${names[p]}}\\par\\smallskip`);
    const per = p === 'p2' ? 6 : 12;
    chunk(keys.map((k, i) => [i + 1, k] as const), per).forEach((row) => {
      L.push(`\\noindent\\begin{tabular}{|c|${'c|'.repeat(row.length)}}\\hline`);
      L.push(`Câu & ${row.map((r) => r[0]).join(' & ')} \\\\ \\hline`);
      L.push(`Đáp án & ${row.map((r) => esc(r[1])).join(' & ')} \\\\ \\hline\\end{tabular}\\par\\smallskip`);
    });
  }
  return L.join('\n') + '\n';
}

/** Câu nhập từ tệp Windows còn giữ \r\n; ghép với dòng \n của HEdu thì tệp lẫn hai kiểu xuống dòng. TeX đọc như nhau nên thống nhất \n. */
export const oneEol = (s: string): string => s.replace(/\r\n?/g, '\n');

/** Một mã đề: tiêu đề bằng môi trường `name` của khaibaochung, từng phần bằng \caulc/\cauds/\caukq/\cautl, câu chép nguyên văn. */
/** Định nghĩa riêng của các câu trong mã đề (macro từ đầu tệp nguồn), gộp và bỏ trùng; rỗng nếu không câu nào có. */
export const ownDefs = (v: Variant): string[] => { const m = mergePreambles(PARTS.flatMap((p) => v.parts[p].map((s) => s.q.preamble))); return m ? [m] : []; };

export function variantTex(info: ExamInfo, v: Variant): string {
  const n = (p: PartKey) => v.parts[p].length;
  const L: string[] = [
    `% Mã đề ${v.code} — do HEdu dựng từ Ngân hàng câu hỏi. Câu hỏi chép nguyên văn.`,
    `\\def\\made{${v.code}}`,
    cmd('socaulc', n('p1')), cmd('socauds', n('p2')), cmd('socaukq', n('p3')),
    ...ownDefs(v),
    `\\begin{name}{${arg(info.dept)}}{${arg(info.school)}}{${arg(info.group)}}{\\mbox{}}{${arg(info.title)}}{${arg(info.subject)}}{Thời gian làm bài: ${info.minutes} phút}{${arg(info.note)}}`,
    '\\end{name}',
  ];
  const head: Record<PartKey, string> = { p1: '\\caulc', p2: '\\cauds', p3: '\\caukq', p4: '\\cautl' };
  for (const p of PARTS) {
    if (!n(p)) continue;
    L.push('', head[p], '');
    L.push(v.parts[p].map((s) => s.latex.replace(/\s+$/, '')).join('\n\n'));
  }
  // Dòng HẾT (hedu.sty); đề dùng khai báo cũ không có lệnh này thì bỏ qua. Chân trang in “Trang x/y” theo nhãn sau.
  L.push('', '\\ifdefined\\hetde\\hetde\\fi', '\\zlabel{\\made-lastpage}');
  return oneEol(L.join('\n') + '\n');
}

export const variantFile = (code: string): string => `de-${code}.tex`;

/** Tệp thêm vào dự án (ngoài khaibaochung.tex và gói đi kèm do phía gọi cung cấp). */
/** Phần đầu dùng chung của mọi tệp chính (main.tex, main-<mã>.tex, main-dapan.tex). Phải khớp byte với `derive_main` ở Rust (bổ sung tệp cho đề cũ). */
export const MAIN_HEAD = ['\\documentclass[12pt,a4paper,twoside]{book}', '\\input{khaibaochung}', '%\\anloigiai', '\\begin{document}'].join('\n');
export const mainFile = (code: string): string => `main-${code}.tex`;

/**
 * Bộ tệp của một đề. PDF ĐỀ (main.tex gộp và main-<mã>.tex từng mã) KHÔNG chèn bảng đáp án: bảng đáp án chỉ nằm ở `dapan.tex` + `main-dapan.tex`,
 * dành riêng cho giáo viên (cờ withKeys). Nhờ vậy PDF đề phát cho học sinh không bao giờ lộ đáp án qua bảng cuối đề.
 */
export function examFiles(info: ExamInfo, variants: readonly Variant[], o: { withKeys: boolean }): ExamFile[] {
  const input = (n: string) => `\\input{${n}}`;
  const gop = [MAIN_HEAD];
  variants.forEach((v, i) => { gop.push(input(variantFile(v.code).replace(/\.tex$/, ''))); if (i < variants.length - 1) gop.push('\\newpage'); });
  gop.push('\\end{document}');
  const files: ExamFile[] = [{ path: 'main.tex', text: gop.join('\n') + '\n' }];
  for (const v of variants) {
    files.push({ path: variantFile(v.code), text: variantTex(info, v) });
    files.push({ path: mainFile(v.code), text: `${MAIN_HEAD}\n${input(variantFile(v.code).replace(/\.tex$/, ''))}\n\\end{document}\n` });
  }
  if (o.withKeys) {
    files.push({ path: 'dapan.tex', text: variants.map(keyTex).join('\\newpage\n') });
    files.push({ path: 'main-dapan.tex', text: `${MAIN_HEAD}\n${input('dapan')}\n\\end{document}\n` });
  }
  return files;
}

/** SHA-256 (hex) của nội dung tệp theo UTF-8: dấu vân các tệp nguồn của đề lúc lưu, để về sau biết tệp có bị sửa tay hay không. */
export async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** Dấu vân của main.tex và các de-<mã>.tex (tệp quyết định nội dung đề). */
export async function sourceHashes(files: readonly ExamFile[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const f of files) if (f.path === 'main.tex' || /^de-[A-Za-z0-9]+\.tex$/.test(f.path)) out[f.path] = await sha256Hex(f.text);
  return out;
}

/** Bản ghi để tái hiện đề: ma trận, hạt giống, câu được chọn và đáp án từng mã. */
export function specJson(o: { info: ExamInfo; rows: readonly Row[]; policy: Policy; seed: number; scoring: Scoring; variants: readonly Variant[]; at: string; exceptions?: Readonly<Record<string, { at: number; why: string }>>; locked?: Readonly<Record<string, readonly string[]>>; fileHashes?: Readonly<Record<string, string>>; /** dấu vết tránh câu đã dùng (PR 4B), chỉ ghi khi giáo viên bật */ tranhCauDaDung?: unknown; /** mẫu in dùng khi dựng đề (examtheme.themeStamp) */ mauIn?: unknown }): string {
  return JSON.stringify({
    v: 1, tao: o.at, thongTin: o.info, chinhSach: o.policy, hatGiong: o.seed, diemToiDaMoiCau: o.scoring, chamDungSaiTheoSoYDung: DS_POINTS_CENTI, matran: o.rows, caKhoa: o.locked ?? {}, ngoaiLe: o.exceptions ?? {}, ...(o.fileHashes ? { dauVanTep: o.fileHashes } : {}), ...(o.tranhCauDaDung ? { tranhCauDaDung: o.tranhCauDaDung } : {}), ...(o.mauIn ? { mauIn: o.mauIn } : {}),
    maDe: o.variants.map((v) => ({ ma: v.code, phan: Object.fromEntries(PARTS.map((p) => [p, v.parts[p].map((s) => ({ uid: s.q.uid, dapAn: s.key, tron: s.shuffled }))])) })),
  }, null, 2) + '\n';
}
