// Khi danh sách không có câu nào: nói đúng vì sao và cho thao tác nhanh nhất để thấy câu. Chưa chọn mục thì là trang chọn lớp.
import { attrChips, dropAttr, emptyKind, type BankFilters, type Facets } from '../lib/bankfilter';
import { KIND_NAME, statN, tocNo, type NodeStat, type Toc, type TocNode } from '../lib/banktree';
import { nf } from './BankDrop';

export interface BankEmptyProps {
  toc: Toc;
  at: TocNode | null;
  f: BankFilters;
  facets: Facets;
  stats: ReadonlyMap<string, NodeStat>;
  thin: ReadonlyMap<string, number>;
  totalQuestions: number;
  text: string;
  wide: boolean;
  /** đang lọc thêm ngoài bộ lọc chính (Cần xử lí, Xác minh dạng) */
  extra: boolean;
  onF(f: BankFilters): void;
  onGo(n: TocNode | null): void;
  onClearText(): void;
  onWide(): void;
  onClearAttrs(): void;
  onNew(): void;
  onImport(): void;
}

export function BankEmpty(p: BankEmptyProps) {
  const { f, facets, toc, at } = p;
  const kind = emptyKind(facets, f, { totalQuestions: p.totalQuestions, hasText: p.text.trim().length > 0, wide: p.wide });
  if (!kind) return null;

  if (kind === 'choose') return (
    <div className="ch-start">
      <h2>Chọn lớp để xem câu</h2>
      <p>Hoặc gõ vào ô tìm: tên bài, nội dung câu, mã ID hay <b>#số</b>.</p>
      <div className="ch-lops">{toc.grades.map((g) => {
        const s = p.stats.get(g.key), n = statN(s), no = facets.noIdBy.get(g.num) ?? 0;
        return (
          <button key={g.key} type="button" onClick={() => p.onGo(g)}>
            <b>{g.name}</b><span>{nf.format(n)} câu</span>
            <span className="ch-prg" aria-hidden="true"><i style={{ width: `${n ? (s!.approved * 100) / n : 0}%` }} /></span>
            <small>{nf.format(s?.approved ?? 0)} đã duyệt, {nf.format(p.thin.get(g.key) ?? 0)} dạng mỏng</small>
            <small>{no ? `${nf.format(no)} câu chưa phân loại` : 'Không còn câu chưa phân loại'}</small>
          </button>
        );
      })}</div>
      <button type="button" className="ch-btn" onClick={() => p.onGo(null)}>Xem cả kho ({nf.format(p.totalQuestions)} câu)</button>
    </div>
  );

  const text = p.text.trim(), up = at?.up ?? null, chips = kind === 'filters' ? attrChips(f, facets) : [];
  const upN = up ? facets.node.get(up.key) ?? 0 : 0;
  const clearText = text && <button type="button" className="ch-btn" onClick={p.onClearText}>Xoá chữ tìm</button>;
  const clearAttrs = <button type="button" className="ch-btn" onClick={p.onClearAttrs}>Xoá bộ lọc</button>;
  return (
    <div className="ch-empty" role="status">
      {kind === 'bank' ? <>
        <h2>Ngân hàng đang trống</h2><p>Soạn câu đầu tiên, hoặc nhập cả tệp .tex ở màn Nhập đề.</p>
        <div><button type="button" className="ch-btn pri" onClick={p.onNew}>Câu mới</button><button type="button" className="ch-btn" onClick={p.onImport}>Nhập đề</button></div>
      </> : kind === 'filters' ? <>
        <h2>{p.wide ? 'Không có câu nào khớp bộ lọc' : `Mục này có ${nf.format(facets.inScope)} câu, nhưng bộ lọc đã loại hết`}</h2><p>Bỏ một điều kiện để thấy câu:</p>
        <div>{chips.map((c) => <button key={c.key} type="button" className="ch-btn" onClick={() => p.onF(dropAttr(f, c.key))} title={`Bỏ điều kiện ${c.label}`}>Bỏ “{c.label}”<em>{nf.format(c.after)} câu</em></button>)}{chips.length > 1 && clearAttrs}{clearText}</div>
      </> : kind === 'text' ? <>
        <h2>Không có câu nào khớp “{text}”</h2><p>{p.wide ? 'Đã tìm trong toàn kho. Thử bớt chữ hoặc gõ mã câu.' : 'Câu có thể nằm ở mục khác.'}</p>
        <div>{!p.wide && <button type="button" className="ch-btn pri" onClick={p.onWide}>Tìm trong toàn kho</button>}{clearText}{p.extra && clearAttrs}</div>
      </> : p.extra && facets.inScope > 0 ? <>
        <h2>Mục này không có câu nào như vậy</h2><p>Mục có {nf.format(facets.inScope)} câu, không câu nào khớp điều kiện đang lọc.</p><div>{clearAttrs}{clearText}</div>
      </> : f.noId != null ? <>
        <h2>Không còn câu nào chưa phân loại</h2><p>Mọi câu ở đây đã được xếp vào bài.</p><div><button type="button" className="ch-btn" onClick={() => p.onGo(null)}>Xem cả kho</button></div>
      </> : <>
        <h2>Mục này chưa có câu nào</h2><p>Soạn câu mới tại đây thì vị trí được điền sẵn.</p>
        <div><button type="button" className="ch-btn pri" onClick={p.onNew}>Câu mới ở mục này</button><button type="button" className="ch-btn" onClick={p.onImport}>Nhập đề</button>{up && upN > 0 && <button type="button" className="ch-btn" onClick={() => p.onGo(up)}>Xem cả {(tocNo(up) || (up.kind === 'grade' ? up.name : `${KIND_NAME[up.kind]} ${up.name}`)).toLowerCase()} ({nf.format(upN)} câu)</button>}</div>
      </>}
    </div>
  );
}
