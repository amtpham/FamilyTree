// Shared dialog and form pieces.
import { type ReactNode, type SubmitEvent, useEffect, useRef, useState } from 'react';
import type { Gender, Person, PersonFields } from '../types';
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
export function FormDialog({ title, submitLabel, onSubmit, onClose, extraAction, children }: {
  title: string; submitLabel: string; onSubmit: (values: FormValues) => void; onClose: () => void;
  extraAction?: ReactNode; children: ReactNode;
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
          {extraAction && <div className="extra">{extraAction}</div>}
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

export function GenderField({ value = '' }: { value?: Gender }) {
  return (
    <Field label="Gender">
      <select name="gender" defaultValue={value}>
        <option value="">Not specified</option>
        <option value="female">Female</option>
        <option value="male">Male</option>
      </select>
    </Field>
  );
}

export function YearFields({ person }: { person?: Person }) {
  const year = { type: 'number', min: 1, max: 2200, placeholder: 'Year' };
  return (
    <div className="pair">
      <Field label="Born"><input name="born" {...year} defaultValue={person?.born ?? ''} /></Field>
      <Field label="Died"><input name="died" {...year} defaultValue={person?.died ?? ''} /></Field>
    </div>
  );
}

const OPTIONAL = ['birthplace', 'residence', 'occupation', 'bio'] as const;

// Form values -> person fields. Fields the form doesn't ask for are left out.
export const readPerson = (v: FormValues): PersonFields => ({
  first: v.first.trim(),
  last: v.last.trim(),
  born: Number(v.born) || null,
  died: Number(v.died) || null,
  ...(v.gender !== undefined && { gender: v.gender as Gender }),
  ...Object.fromEntries(OPTIONAL.filter(k => v[k] !== undefined).map(k => [k, v[k].trim()])),
});
