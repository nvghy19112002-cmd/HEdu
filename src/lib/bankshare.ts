// Chia sẻ ngân hàng câu hỏi giữa các thầy cô (thuần, có kiểm thử): dựng gói .json, kiểm gói nhận về, và so gói với kho để GHÉP.
// Khoá nhận diện câu là uid. Để biết ai đã sửa, mỗi máy nhớ "bản gốc" của từng câu: dấu nội dung ở lần nhận gói gần nhất (sharebase.ts);
// gói gửi đi mang theo dấu ấy, nên người gửi đầu tiên cũng biết đồng nghiệp đã sửa từ đúng bản mình đang có.
//   hai bên giống nhau                         → không đổi
//   gói vẫn là bản gốc, bạn đã sửa             → giữ của bạn
//   bạn vẫn giữ bản gốc, gói khác              → có cập nhật
//   còn lại                                    → xung đột, thầy/cô chọn từng câu; chưa chọn thì giữ của bạn
import { parseExTest } from './extest';
import { placeWithId } from './idsync';
import { readHead, withoutHeadId } from './idtex';
import { LEVELS, TYPES, type Level, type Location, type QType, type Question, type Taxonomy } from './types';

export interface SharedQ {
  uid: string; latex: string; type: QType; level: Level; tags: string[]; loc: Location;
  /** tên lớp/chương/bài/dạng, để dò khi cây của hai bên khác mã */
  path: string[];
  preamble?: string;
  images?: { name: string; file: string }[];
  /** dấu nội dung của bản gốc mà bên gửi đang sửa từ đó */
  base?: string;
  /** câu chưa có ID: `loc` chỉ là chỗ để tạm; `lop` = lớp đã biết */
  noId?: true; lop?: number;
}
export interface SharePack { app: 'HEdu'; kind: 'share'; v: 1; from: string; exportedAt: string; questions: SharedQ[]; /** tên trong kho ảnh → base64 */ images: Record<string, string> }

export const MAX_PACK_BYTES = 200 * 1024 * 1024;
const MAX_QUESTIONS = 100_000;
const MAX_TEX = 200_000;
const MAX_IMG_B64 = 16 * 1024 * 1024 + 4; // 12 MB dạng base64, bằng giới hạn của kho ảnh
export const UID_OK = /^[A-Za-z0-9_-]{1,64}$/;
const IMG_FILE = /^[0-9a-f]{32}\.(png|jpg)$/;

const norm = (s: string): string => s.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trimEnd()).join('\n').trim();
type Content = Pick<Question, 'latex' | 'preamble' | 'images'>;
/** Nội dung để so sánh: bỏ mã ID (mỗi cây một mã), kèm định nghĩa riêng và ảnh. */
const contentOf = (q: Content): string => [norm(withoutHeadId(q.latex)), norm(q.preamble ?? ''), (q.images ?? []).map((i) => `${i.name}=${i.file}`).sort().join('|')].join('\0');
const dupKey = (q: Content): string => contentOf({ latex: q.latex, images: q.images }).replace(/\s+/g, ' ');
/** Dấu nội dung (FNV-1a 32 bit + độ dài): đủ để nhận ra "đã đổi", không dùng cho bảo mật. */
export function markOf(q: Content): string {
  const t = contentOf(q);
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${h.toString(36)}:${t.length}`;
}

function pathOf(tax: Taxonomy, l: Location): string[] {
  const g = tax.grades.find((x) => x.grade === l.grade);
  for (const b of g?.branches ?? []) for (const c of b.chapters) if (c.id === l.chapterId) for (const le of c.lessons) if (le.id === l.lessonId) {
    return [g!.name, c.name, le.name, le.forms.find((x) => x.id === l.formId)?.name ?? ''];
  }
  return [];
}

/** `images` = ảnh đọc được từ kho; ảnh không đọc được thì câu đi mà không kèm ảnh đó (nơi gọi đã báo). */
export function buildPack(qs: readonly Question[], tax: Taxonomy, from: string, o: { images?: Record<string, string>; base?: ReadonlyMap<string, string>; noId?(uid: string): { lop?: number } | null } = {}): SharePack {
  const images = o.images ?? {};
  return {
    app: 'HEdu', kind: 'share', v: 1, from, exportedAt: new Date().toISOString(), images,
    questions: qs.map((q) => {
      const imgs = (q.images ?? []).filter((i) => Object.hasOwn(images, i.file)).map((i) => ({ name: i.name, file: i.file }));
      const no = o.noId?.(q.uid), base = o.base?.get(q.uid);
      return {
        uid: q.uid, latex: q.latex, type: q.type, level: q.level, tags: q.tags,
        loc: { grade: q.grade, chapterId: q.chapterId, lessonId: q.lessonId, formId: q.formId }, path: pathOf(tax, q),
        ...(q.preamble ? { preamble: q.preamble } : {}), ...(imgs.length ? { images: imgs } : {}), ...(base ? { base } : {}),
        ...(no ? { noId: true as const, ...(no.lop != null ? { lop: no.lop } : {}) } : {}),
      };
    }),
  };
}

const str = (x: unknown, max: number): x is string => typeof x === 'string' && x.length <= max && !x.includes('\0');
/** Tên ảnh trong \includegraphics: đường dẫn tương đối, không ra ngoài thư mục (cùng luật với safe_rel trong qimg.rs). */
function safeImgName(n: unknown): n is string {
  if (!str(n, 200)) return false;
  const p = n.trim().replace(/\\/g, '/').replace(/^(\.\/)+/, '');
  // eslint-disable-next-line no-control-regex
  return !!p && !p.startsWith('/') && !/[:\x00-\x1f\x7f]/.test(p) && p.split('/').every((s) => s !== '' && !/[ .]$/.test(s));
}

/** Đọc một câu trong gói; trả lý do (chữ thường) nếu câu hỏng. Chỉ lấy đúng các trường đã biết. */
function readQ(x: unknown, images: Record<string, string>): SharedQ | string {
  const q = x as SharedQ | null;
  if (!q || typeof q !== 'object') return 'không phải một câu hỏi';
  if (typeof q.uid !== 'string' || !UID_OK.test(q.uid)) return 'mã nhận diện không hợp lệ';
  if (!str(q.latex, MAX_TEX) || !q.latex.trim()) return 'nội dung trống, quá dài hoặc có ký tự lạ';
  if (!TYPES.includes(q.type) || !LEVELS.includes(q.level)) return 'loại câu hoặc mức độ không hợp lệ';
  const l = q.loc;
  if (!l || !Number.isInteger(l.grade) || !str(l.chapterId, 100) || !str(l.lessonId, 100) || !str(l.formId, 100)) return 'vị trí trong cây không hợp lệ';
  if (q.preamble !== undefined && !str(q.preamble, MAX_TEX)) return 'phần định nghĩa riêng không hợp lệ';
  if (q.base !== undefined && !str(q.base, 40)) return 'dấu bản gốc không hợp lệ';
  if (q.images !== undefined) {
    if (!Array.isArray(q.images) || q.images.length > 100) return 'danh sách ảnh không hợp lệ';
    for (const i of q.images) {
      if (!i || !safeImgName(i.name)) return 'đường dẫn ảnh không an toàn';
      if (typeof i.file !== 'string' || !IMG_FILE.test(i.file)) return 'tên ảnh không hợp lệ';
      if (!Object.hasOwn(images, i.file)) return `thiếu ảnh ${i.name}`;
    }
  }
  const list = (a: unknown, n: number, max: number): string[] => (Array.isArray(a) ? a.filter((t): t is string => str(t, max)).slice(0, n) : []);
  return {
    uid: q.uid, latex: q.latex, type: parseExTest(q.latex).type, level: q.level, tags: list(q.tags, 100, 200), path: list(q.path, 4, 500),
    loc: { grade: l.grade, chapterId: l.chapterId, lessonId: l.lessonId, formId: l.formId },
    ...(q.preamble ? { preamble: q.preamble } : {}), ...(q.images?.length ? { images: q.images.map((i) => ({ name: i.name, file: i.file })) } : {}),
    ...(q.base ? { base: q.base } : {}), ...(q.noId === true ? { noId: true as const, ...(Number.isInteger(q.lop) ? { lop: q.lop } : {}) } : {}),
  };
}

/** Gói là dữ liệu từ người khác: một chỗ sai thì từ chối CẢ gói (không nhận nửa vời), lời báo dành cho giáo viên. */
export function parsePack(text: string): { pack: SharePack } | { error: string } {
  if (text.length > MAX_PACK_BYTES) return { error: 'Gói quá lớn (trên 200 MB). Hãy nhờ người gửi chia theo từng khối.' };
  let o: unknown;
  try { o = JSON.parse(text); } catch { return { error: 'Không đọc được gói: tệp bị hỏng hoặc tải chưa hết. Hãy nhờ người gửi gửi lại.' }; }
  const p = o as Partial<SharePack> | null;
  if (!p || typeof p !== 'object' || p.app !== 'HEdu' || p.kind !== 'share') return { error: 'Tệp này không phải gói chia sẻ của HEdu. Nếu là file sao lưu, dùng “Khôi phục từ file”.' };
  if (p.v !== 1) return { error: 'Gói được tạo bằng bản HEdu mới hơn. Hãy cập nhật HEdu rồi nhận lại.' };
  if (!Array.isArray(p.questions) || !p.questions.length) return { error: 'Gói không có câu nào.' };
  if (p.questions.length > MAX_QUESTIONS) return { error: 'Gói có quá nhiều câu. Hãy nhờ người gửi chia theo từng khối.' };
  const images: Record<string, string> = {};
  if (p.images !== undefined) {
    if (!p.images || typeof p.images !== 'object' || Array.isArray(p.images)) return { error: 'Phần ảnh trong gói bị hỏng nên không nhận.' };
    for (const [f, b] of Object.entries(p.images)) {
      if (!IMG_FILE.test(f) || typeof b !== 'string' || !b || b.length > MAX_IMG_B64 || /[^A-Za-z0-9+/=]/.test(b)) return { error: 'Trong gói có ảnh hỏng, quá lớn hoặc sai loại nên không nhận.' };
      images[f] = b;
    }
  }
  const questions: SharedQ[] = [];
  const seen = new Set<string>();
  for (const [i, x] of p.questions.entries()) {
    const q = readQ(x, images);
    if (typeof q === 'string') return { error: `Câu thứ ${i + 1} trong gói bị lỗi (${q}) nên không nhận cả gói. Hãy nhờ người gửi xuất lại.` };
    if (seen.has(q.uid)) return { error: `Câu thứ ${i + 1} trong gói bị lặp mã với câu khác nên không nhận cả gói. Hãy nhờ người gửi xuất lại.` };
    seen.add(q.uid);
    questions.push(q);
  }
  const at = typeof p.exportedAt === 'string' && !Number.isNaN(Date.parse(p.exportedAt)) ? p.exportedAt : '';
  return { pack: { app: 'HEdu', kind: 'share', v: 1, from: str(p.from, 200) && p.from.trim() ? p.from.trim().slice(0, 80) : 'Đồng nghiệp', exportedAt: at, questions, images } };
}

/** Chỗ của câu trong cây của bạn: theo mã, không có thì theo tên chương/bài/dạng. null = chưa có chỗ. */
export function locate(tax: Taxonomy, q: SharedQ): Location | null {
  const g = tax.grades.find((x) => x.grade === q.loc.grade);
  if (!g) return null;
  const find = <T extends { id: string; name: string }>(list: readonly T[], by: 'id' | 'name', v: string | undefined) => (v ? list.find((x) => x[by] === v) : undefined);
  const chapters = g.branches.flatMap((b) => b.chapters);
  const go = (by: 'id' | 'name', c0?: string, l0?: string, f0?: string): Location | null => {
    const c = find(chapters, by, c0), l = c && find(c.lessons, by, l0), f = l && find(l.forms, by, f0);
    return c && l && f ? { grade: g.grade, chapterId: c.id, lessonId: l.id, formId: f.id } : null;
  };
  return go('id', q.loc.chapterId, q.loc.lessonId, q.loc.formId) ?? go('name', q.path[1], q.path[2], q.path[3]);
}

export type Verdict = 'new' | 'update' | 'conflict' | 'keep-mine' | 'same' | 'dup' | 'no-place' | 'trashed';
export interface PlanRow { uid: string; verdict: Verdict; theirs: SharedQ; mine?: Question; loc?: Location }
export type Choice = 'theirs' | 'mine' | 'both';
export type Choices = ReadonlyMap<string, Choice>;

export function plan(pack: SharePack, local: readonly Question[], tax: Taxonomy, base: ReadonlyMap<string, string>, trashed: ReadonlySet<string> = new Set()): PlanRow[] {
  const byUid = new Map(local.map((q) => [q.uid, q]));
  const texts = new Set(local.map(dupKey));
  return pack.questions.map((t): PlanRow => {
    const mine = byUid.get(t.uid);
    if (mine) {
      const row = { uid: t.uid, theirs: t, mine };
      if (contentOf(mine) === contentOf(t)) return { ...row, verdict: 'same' };
      const m = markOf(mine), b = base.get(t.uid);
      if (b === markOf(t)) return { ...row, verdict: 'keep-mine' };
      return { ...row, verdict: b === m || t.base === m ? 'update' : 'conflict' };
    }
    if (trashed.has(t.uid)) return { uid: t.uid, verdict: 'trashed', theirs: t };
    const k = dupKey(t);
    if (texts.has(k)) return { uid: t.uid, verdict: 'dup', theirs: t };
    const loc = locate(tax, t);
    if (!loc) return { uid: t.uid, verdict: 'no-place', theirs: t };
    texts.add(k); // hai câu y hệt trong cùng gói: chỉ nhận một
    return { uid: t.uid, verdict: 'new', theirs: t, loc };
  });
}

export function counts(rows: readonly PlanRow[]): Record<Verdict, number> {
  const c: Record<Verdict, number> = { new: 0, update: 0, conflict: 0, 'keep-mine': 0, same: 0, dup: 0, 'no-place': 0, trashed: 0 };
  for (const r of rows) c[r.verdict]++;
  return c;
}

/** Cách xử lý một câu hai bên khác nhau: lựa chọn của thầy/cô, chưa chọn thì chỉ câu "có cập nhật" mới lấy bản của đồng nghiệp. */
export const choiceOf = (r: PlanRow, chosen: Choices): Choice => chosen.get(r.uid) ?? (r.verdict === 'update' ? 'theirs' : 'mine');

export interface Merge { adds: Question[]; updates: { old: Question; now: Question }[]; /** câu mới còn chưa có ID */ noId: { uid: string; lop?: number }[] }

/** Dựng các câu sẽ ghi. Câu nhận về luôn "Chưa kiểm tra"; vị trí của câu đã có giữ theo kho của bạn, mã ID viết theo cây của bạn. */
export function merge(rows: readonly PlanRow[], chosen: Choices, tax: Taxonomy, o: { nextSeq: number; now: number; newUid(): string; noId?(uid: string): boolean }): Merge {
  const out: Merge = { adds: [], updates: [], noId: [] };
  let seq = o.nextSeq;
  const content = (t: SharedQ, loc: Location, keepTex: boolean): Pick<Question, 'latex' | 'type' | 'level' | 'tags' | 'preamble' | 'images'> => {
    const w = keepTex || !readHead(t.latex).ids.length ? null : placeWithId(t.latex, loc, t.level, tax, true);
    return { latex: w && 'latex' in w ? w.latex : t.latex, type: t.type, level: t.level, tags: t.tags, ...(t.preamble ? { preamble: t.preamble } : {}), ...(t.images ? { images: t.images } : {}) };
  };
  const add = (uid: string, t: SharedQ, loc: Location, noId: boolean, lop?: number) => {
    out.adds.push({ ...loc, uid, seq: seq++, createdAt: o.now, updatedAt: o.now, ...content(t, loc, noId) });
    if (noId) out.noId.push({ uid, ...(lop != null ? { lop } : {}) });
  };
  for (const r of rows) {
    if (r.verdict === 'new') { add(r.uid, r.theirs, r.loc!, !!r.theirs.noId, r.theirs.lop); continue; }
    if (!r.mine || r.verdict === 'same') continue;
    const c = choiceOf(r, chosen);
    if (c === 'mine') continue;
    const { grade, chapterId, lessonId, formId, uid, seq: s, createdAt } = r.mine;
    const loc = { grade, chapterId, lessonId, formId }, noId = !!o.noId?.(r.uid);
    if (c === 'both') add(o.newUid(), r.theirs, loc, noId);
    else out.updates.push({ old: r.mine, now: { uid, seq: s, createdAt, ...loc, updatedAt: o.now, ...content(r.theirs, loc, noId) } });
  }
  return out;
}

/** Bản gốc mới sau khi nhận: bản của đồng nghiệp đã thấy và đã xử lý. Xung đột chưa chọn thì KHÔNG nhớ, để lần sau còn hỏi lại. */
export function nextBase(base: ReadonlyMap<string, string>, rows: readonly PlanRow[], chosen: Choices): Map<string, string> {
  const out = new Map(base);
  for (const r of rows) if (r.verdict === 'new' || (r.mine && (r.verdict !== 'conflict' || chosen.has(r.uid)))) out.set(r.uid, markOf(r.theirs));
  return out;
}
