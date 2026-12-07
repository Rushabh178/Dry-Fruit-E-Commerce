import { useState } from 'react';
import { Btn, Field, Modal, inputCls, useAction } from './ui.jsx';

/** Confirms a correction that changes history. The reason is required and stored with the person's name. */
export default function ReasonDialog({ title, children, confirm, danger = false, success, run, onClose, onDone, ready = true }) {
  const [reason, setReason] = useState('');
  const [busy, act] = useAction();
  async function submit(e) {
    e.preventDefault();
    const r = await act(() => run(reason.trim()), success);
    if (!r.ok) return;
    onDone?.(r.result);
    onClose();
  }
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        {children}
        <Field label="Reason" hint="Kept in the change history with your name.">
          <input required minLength={3} maxLength={200} className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn type="submit" variant={danger ? 'danger' : 'primary'} disabled={busy || !ready || reason.trim().length < 3}>{busy ? 'Working…' : confirm}</Btn>
        </div>
      </form>
    </Modal>
  );
}
