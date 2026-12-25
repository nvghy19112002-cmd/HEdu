// Nút "Cần xử lí · n" ở Ngân hàng: gom các câu cần thầy/cô xem lại vào một chỗ.
// Trang chính chỉ cần ba loại nhẹ (trùng nội dung, chưa có ID, thiếu lời giải); màn Câu hỏi thêm câu đánh dấu Cần sửa và phần kiểm nội dung.
// Hàm thuần — mọi phép kiểm được truyền vào để test không cần kho thật.

export type TriageKind = 'fix' | 'err' | 'ctl' | 'ans' | 'dup' | 'noid' | 'warn' | 'nosol';
/** Thứ tự hiện trong menu: việc nặng trước. */
export const TRIAGE_KINDS: readonly TriageKind[] = ['fix', 'err', 'ctl', 'ans', 'dup', 'noid', 'warn', 'nosol'];
export const TRIAGE_LABEL: Record<TriageKind, string> = { fix: 'Đã đánh dấu Cần sửa', err: 'Công thức không hiện được', ctl: 'Có ký tự ẩn', ans: 'Không đọc chắc được đáp án', dup: 'Trùng nội dung', noid: 'Chưa có ID', warn: 'Có cảnh báo khi kiểm câu', nosol: 'Thiếu lời giải' };
export const TRIAGE_HINT: Record<TriageKind, string> = {
  fix: 'Bạn đã đánh dấu có lỗi, chưa đưa vào đề được', err: 'Ngoặc lệch hoặc lệnh sai, nên sửa mã', ctl: 'Làm TeX báo lỗi, chưa đưa vào đề được',
  ans: 'Thiếu hoặc thừa đáp án đúng; tạo đề cần có đáp án', dup: 'Giống nhau nguyên văn, nên giữ lại một câu', noid: 'Chưa rõ thuộc bài nào nên chưa lấy vào đề được',
  warn: 'Đáng ngờ nhưng vẫn dùng được, nên xem lại', nosol: 'Vẫn dùng được, nhưng bản có lời giải sẽ trống',
};

export interface TriageQ { uid: string; latex: string }
export interface TriageOpts<Q extends TriageQ> {
  /** câu thuộc mục "Chưa có ID" */
  noId(q: Q): boolean;
  /** khoá so trùng (null = không so, vd câu rỗng) */
  dupKey(q: Q): string | null;
  /** hai câu đã được thầy/cô kết luận "không trùng" hoặc "biến thể hợp lệ" (quyết định còn hiệu lực) */
  decided(a: Q, b: Q): boolean;
  hasSolution(latex: string): boolean;
  /** việc khác của câu (màn Câu hỏi: Cần sửa, kiểm nội dung) */
  more?(q: Q): readonly TriageKind[];
}
export interface TriageResult {
  /** uid → các loại việc cần xử lí (chỉ chứa câu có ít nhất một loại) */
  kinds: Map<string, TriageKind[]>;
  count: Record<TriageKind, number>;
  /** số câu cần xử lí (một câu nhiều loại chỉ đếm một lần) */
  total: number;
  /** còn đang so câu trùng ở phía sau: số "trùng" và tổng chưa đủ */
  pending?: boolean;
  /** còn đang kiểm nội dung (công thức, ký tự ẩn, đáp án, cảnh báo) */
  checking?: boolean;
}

/** Một lượt O(N) (+ so cặp trong từng nhóm cùng khoá, nhóm thường rất nhỏ). */
export function triage<Q extends TriageQ>(qs: readonly Q[], o: TriageOpts<Q>): TriageResult {
  const groups = new Map<string, Q[]>();
  for (const q of qs) {
    const k = o.dupKey(q);
    if (!k) continue;
    const g = groups.get(k);
    if (g) g.push(q); else groups.set(k, [q]);
  }
  const dup = new Set<string>();
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    for (let i = 0; i < g.length; i++) {
      for (let j = i + 1; j < g.length; j++) {
        if (o.decided(g[i], g[j])) continue;
        dup.add(g[i].uid); dup.add(g[j].uid);
      }
    }
  }
  const kinds = new Map<string, TriageKind[]>();
  const count = Object.fromEntries(TRIAGE_KINDS.map((k) => [k, 0])) as Record<TriageKind, number>;
  for (const q of qs) {
    const ks: TriageKind[] = [];
    if (dup.has(q.uid)) ks.push('dup');
    if (o.noId(q)) ks.push('noid');
    if (!o.hasSolution(q.latex)) ks.push('nosol');
    if (o.more) { ks.push(...o.more(q)); if (ks.length > 1) ks.sort((a, b) => TRIAGE_KINDS.indexOf(a) - TRIAGE_KINDS.indexOf(b)); }
    if (!ks.length) continue;
    for (const k of ks) count[k]++;
    kinds.set(q.uid, ks);
  }
  return { kinds, count, total: kinds.size };
}

/** Lọc theo nút Cần xử lí: 'all' = có ít nhất một loại. */
export function triageOk(r: TriageResult, uid: string, want: TriageKind | 'all'): boolean {
  const ks = r.kinds.get(uid);
  if (!ks) return false;
  return want === 'all' || ks.includes(want);
}

// ---- Tô màu mã LaTeX ở khung chi tiết (chỉ để đọc; không đổi nội dung) ----
export type TexTok = { t: 'txt' | 'cmt' | 'env' | 'math' | 'cmd' | 'brace'; s: string };
/** Tách mã thành các mảnh; nối lại các `s` phải ra đúng chuỗi gốc. */
export function texTokens(src: string): TexTok[] {
  const re = /(%[^\n]*)|(\\(?:begin|end)\{[^}]*\})|(\$[^$\n]*\$)|(\\[a-zA-Z@]+)|([{}])/g;
  const out: TexTok[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m.index > last) out.push({ t: 'txt', s: src.slice(last, m.index) });
    out.push({ t: m[1] ? 'cmt' : m[2] ? 'env' : m[3] ? 'math' : m[4] ? 'cmd' : 'brace', s: m[0] });
    last = re.lastIndex;
  }
  if (last < src.length) out.push({ t: 'txt', s: src.slice(last) });
  return out;
}
