'use client';
import { useState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Dialog } from './dialog';

/** Shows at once that the click was received, and cannot be sent twice. */
export function SubmitButton({ children, className = 'btn', disabled, label }: { children: ReactNode; className?: string; disabled?: boolean; label?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={disabled || pending} aria-busy={pending} aria-label={label}>{children}</button>;
}

type Action = (form: FormData) => Promise<void>;
const Fields = ({ fields }: { fields: Record<string, string> }) => <>{Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}</>;

export function ActionForm({ action, fields, className, children, button, disabled, label }: { action: Action; fields: Record<string, string>; className?: string; children: ReactNode; button?: string; disabled?: boolean; label?: string }) {
  return <form action={action} className={className}><Fields fields={fields} /><SubmitButton className={button} disabled={disabled} label={label}>{children}</SubmitButton></form>;
}
/** For what cannot be undone: a question first. */
export function ConfirmButton({ action, fields, button = 'btn btn-small', label, children, title, text, confirm, danger }: { action: Action; fields: Record<string, string>; button?: string; label?: string; children: ReactNode; title: string; text: ReactNode; confirm: string; danger?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={button} aria-label={label} onClick={() => setOpen(true)}>{children}</button>
      {open && <Dialog label={title} onClose={() => setOpen(false)}>
        <div className="mb-5">{text}</div>
        <div className="flex flex-wrap justify-end gap-2"><button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button>
          <ActionForm action={action} fields={fields} button={`btn ${danger ? 'btn-danger' : 'btn-main'}`}>{confirm}</ActionForm></div>
      </Dialog>}
    </>
  );
}
