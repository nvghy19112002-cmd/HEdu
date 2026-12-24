// Ô mã TikZ (CodeMirror): đánh số dòng, tô màu, làm nổi các dòng của hình đang chọn và dòng lỗi.
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { bracketMatching, HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { Annotation, EditorState, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import { Decoration, type DecorationSet, drawSelection, EditorView, keymap, lineNumbers } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { useEffect, useRef } from 'react';

const ngoai = Annotation.define<boolean>(), danhDau = StateEffect.define<{ on: ReadonlySet<number>; bad: ReadonlySet<number> }>();
const lOn = Decoration.line({ class: 'cm-blk' }), lBad = Decoration.line({ class: 'cm-errline' });
const marks = StateField.define<DecorationSet>({ create: () => Decoration.none, update(v, tr) { let out = v.map(tr.changes); for (const e of tr.effects) if (e.is(danhDau)) { const b = new RangeSetBuilder<Decoration>(); for (const n of [...new Set([...e.value.on, ...e.value.bad])].sort((x, y) => x - y)) if (n < tr.state.doc.lines) { const at = tr.state.doc.line(n + 1).from; if (e.value.on.has(n)) b.add(at, at, lOn); if (e.value.bad.has(n)) b.add(at, at, lBad); } out = b.finish(); } return out; }, provide: (f) => EditorView.decorations.from(f) });
const hl = HighlightStyle.define([{ tag: tags.keyword, class: 'cm-hl-k' }, { tag: [tags.bracket, tags.squareBracket, tags.brace], class: 'cm-hl-b' }, { tag: [tags.number, tags.atom, tags.tagName, tags.string], class: 'cm-hl-m' }, { tag: tags.comment, class: 'cm-hl-c' }]);
const theme = EditorView.theme({ '&': { height: '100%', backgroundColor: 'var(--paper)', color: 'var(--ink)' }, '.cm-scroller': { fontFamily: 'var(--f-code)', fontSize: '12.5px', lineHeight: '1.6', overflow: 'auto' }, '.cm-gutters': { backgroundColor: 'var(--paper-2)', color: 'var(--ink-3)', borderRight: '1px solid var(--line-2)' }, '&.cm-focused': { outline: 'none' }, '.cm-gutterElement': { padding: '0 6px 0 8px' }, '.cm-selectionLayer .cm-selectionBackground': { background: 'color-mix(in srgb, var(--pri) 22%, transparent)' }, '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': { background: 'color-mix(in srgb, var(--pri) 32%, transparent)' }, '.cm-cursor': { borderLeftColor: 'var(--ink)' } });

/** `text` là mã đang hiện; khi người dùng gõ thì gọi `onEdit`, rời ô thì `onDone`. */
export function Ma({ text, on, bad, onEdit, onDone, onLine }: { text: string; on: ReadonlySet<number>; bad: ReadonlySet<number>; onEdit(t: string): void; onDone(): void; onLine(ln: number): void }) {
  const host = useRef<HTMLDivElement>(null), view = useRef<EditorView | null>(null), cb = useRef({ onEdit, onDone, onLine }); cb.current = { onEdit, onDone, onLine };
  useEffect(() => {
    const v = new EditorView({ parent: host.current!, state: EditorState.create({ doc: '', extensions: [lineNumbers(), history(), drawSelection(), bracketMatching(), StreamLanguage.define(stex), syntaxHighlighting(hl), EditorView.lineWrapping, theme, marks, EditorView.contentAttributes.of({ 'aria-label': 'Mã TikZ của hình, sửa được', spellcheck: 'false' }),
      keymap.of([{ key: 'Escape', run: (x) => { x.contentDOM.blur(); return true; } }, ...historyKeymap, ...defaultKeymap]),
      EditorView.updateListener.of((u) => { if (u.docChanged && !u.transactions.some((t) => t.annotation(ngoai))) cb.current.onEdit(u.state.doc.toString()); }),
      EditorView.domEventHandlers({ blur: () => { cb.current.onDone(); }, mouseup: (_e, x) => { cb.current.onLine(x.state.doc.lineAt(x.state.selection.main.head).number - 1); } })] }) }); view.current = v; return () => { v.destroy(); view.current = null; };
  }, []);
  useEffect(() => { const v = view.current!; if (v.state.doc.toString() !== text) { const top = v.scrollDOM.scrollTop; v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text }, annotations: ngoai.of(true) }); v.scrollDOM.scrollTop = top; } }, [text]);
  useEffect(() => { const v = view.current!; const first = [...on][0], go = first !== undefined && first < v.state.doc.lines && !v.hasFocus; v.dispatch({ effects: [danhDau.of({ on, bad }), ...(go ? [EditorView.scrollIntoView(v.state.doc.line(first + 1).from, { y: 'nearest', yMargin: 30 })] : [])] }); }, [on, bad, text]);
  return <div className="vh-ma-o" ref={host} />;
}
