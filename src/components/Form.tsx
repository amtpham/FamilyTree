// Shared dialog and form pieces.
import { type ReactNode, type SubmitEvent, useEffect, useRef, useState } from 'react';
import { errorText } from '../ui';

export type FormValues = Record<string, string>; // only fields on the form are present
export const readForm = (form: HTMLFormElement) => Object.fromEntries(new FormData(form)) as FormValues;

export function Dialog({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal(); }, []);
  return (
    <dialog ref={ref} className={wide ? 'wide' : undefined} aria-label={title} onClose={onClose}>
      <div className="stack">
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

// onSubmit receives the field values. If it throws, the message is shown in the form.
export function FormDialog({ title, submitLabel, onSubmit, onClose, children }: {
  title: string; submitLabel: string; onSubmit: (values: FormValues) => void; onClose: () => void; children: ReactNode;
}) {
  const [error, setError] = useState('');
  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      onSubmit(readForm(e.currentTarget));
      onClose();
    } catch (err) { setError(errorText(err)); }
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={submit}>
        {children}
        <p className="error" role="alert">{error}</p>
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary">{submitLabel}</button>
        </div>
      </form>
    </Dialog>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

// Text to copy, with a button that does it.
export function CopyRow({ value, label, button, onCopied }: { value: string; label: string; button: string; onCopied?: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [done, setDone] = useState<{ value: string; text: string } | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      onCopied?.();
    } catch {
      // Browsers inside other apps, such as chat apps, often only allow the older way.
      const el = input.current!;
      el.focus();
      el.setSelectionRange(0, value.length);
      if (!document.execCommand('copy')) return setDone({ value, text: matchMedia('(hover: none)').matches ? 'Hold the text to copy' : 'Press Ctrl+C' });
    }
    setDone({ value, text: 'Copied' });
  }
  return (
    <div className="copy">
      <input ref={input} readOnly value={value} aria-label={label} onFocus={e => e.target.select()} onCopy={onCopied} />
      <button type="button" className="btn primary" onClick={copy}>{done?.value === value ? done.text : button}</button>
    </div>
  );
}

// Runs something that takes a moment, showing an error if it fails.
export function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(task: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try { await task(); }
    catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }
  return { busy, error, run };
}
