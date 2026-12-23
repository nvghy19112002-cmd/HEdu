// Hỏi "có / không" từ bất kì đâu: `if (!(await ask({...}))) return;`.
// KHÔNG dùng window.confirm: trong bản Windows (WebView của Tauri) nó bị chặn quyền và trả về một Promise, tức là luôn được coi như "đồng ý".
import { useSyncExternalStore } from 'react';
import { ConfirmDialog } from './ConfirmDialog';

export interface AskOptions { title: string; /** nội dung thường, xuống dòng bằng \n */ text?: string; ok: string; cancel?: string; danger?: boolean }

let queue: readonly { id: number; o: AskOptions; done(yes: boolean): void }[] = [];
let seq = 0;
const subs = new Set<() => void>();
const set = (q: typeof queue) => { queue = q; subs.forEach((f) => f()); };

/** Mở hộp hỏi của app; nhiều câu hỏi thì hiện lần lượt. Huỷ, Esc, bấm ra ngoài đều là "không". */
export const ask = (o: AskOptions) => new Promise<boolean>((resolve) => {
  const id = ++seq;
  set([...queue, { id, o, done: (yes) => { set(queue.filter((x) => x.id !== id)); resolve(yes); } }]);
});

/** Đặt đúng một lần ở gốc app, sau mọi màn để nằm trên các hộp khác. */
export function AskHost() {
  const cur = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => queue[0]);
  if (!cur) return null;
  const { o, done } = cur;
  return (
    <ConfirmDialog key={cur.id} title={o.title} confirmLabel={o.ok} cancelLabel={o.cancel} danger={o.danger} onConfirm={() => done(true)} onCancel={() => done(false)}>
      {o.text && <p style={{ whiteSpace: 'pre-line' }}>{o.text}</p>}
    </ConfirmDialog>
  );
}
