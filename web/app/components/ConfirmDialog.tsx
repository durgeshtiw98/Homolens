'use client';

import { useEffect, useId, useRef } from 'react';

type Props = {
  title: string;
  description: string;
  detail?: string;
  busy?: boolean;
  error?: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export default function ConfirmDialog({ title, description, detail, busy = false, error, onCancel, onConfirm }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    cancel.current?.focus();
    return () => { if (element.open) element.close(); };
  }, []);

  return <dialog ref={dialog} className="lx-confirm" aria-labelledby={titleId} aria-describedby={descriptionId} onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <div className="lx-confirm-icon" aria-hidden="true">×</div>
    <span className="lx-confirm-kicker">REMOVE FROM THIS DEVICE</span>
    <h2 id={titleId}>{title}</h2>
    <p id={descriptionId}>{description}</p>
    {detail && <div className="lx-confirm-detail">{detail}</div>}
    <p className="lx-confirm-warning">This action cannot be undone.</p>
    {error && <p className="lx-confirm-error" role="alert">{error}</p>}
    <div className="lx-confirm-actions"><button ref={cancel} type="button" className="lx-confirm-cancel" onClick={onCancel} disabled={busy}>Cancel</button><button type="button" className="lx-confirm-delete" onClick={onConfirm} disabled={busy}>{busy ? 'Removing…' : 'Remove'}</button></div>
  </dialog>;
}
