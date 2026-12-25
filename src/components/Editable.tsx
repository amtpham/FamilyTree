import { useLayoutEffect, useRef, useState } from 'react';

interface Props {
  value: string;
  onSave: (value: string) => void;
  label: string;
  placeholder: string;
  className?: string;
  multiline?: boolean;
  autoFocus?: boolean;
  fit?: boolean; // only as wide as the text, to sit beside another one. Enter then moves on to the next.
  onLeave?: boolean; // save when leaving the field instead of on every keystroke
}

// Text that can be clicked and typed over in place. At rest it looks like ordinary text.
export default function Editable({ value, onSave, label, placeholder, className = '', multiline, autoFocus, fit, onLeave }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState<string | null>(null); // what's being typed; null when not focused
  const text = draft ?? value;

  // Grow to fit, so long text wraps the way it does for viewers.
  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  const field = (
    <textarea ref={ref} rows={1} cols={fit ? 1 : undefined} className={`editable ${className}`} aria-label={label} placeholder={placeholder}
      value={text} autoFocus={autoFocus} spellCheck={multiline ?? false}
      onFocus={() => setDraft(value)}
      onChange={e => {
        const next = multiline ? e.target.value : e.target.value.replace(/\s*\n\s*/g, ' ');
        setDraft(next);
        if (!onLeave) onSave(next.trim());
      }}
      onBlur={() => {
        if (onLeave && text.trim() !== value) onSave(text.trim());
        setDraft(null);
      }}
      onKeyDown={e => {
        if (e.key === 'Escape' || (e.key === 'Enter' && !multiline)) {
          e.preventDefault();
          e.stopPropagation(); // Escape leaves the field first; a second press closes the profile
          const beside = e.key === 'Enter' && fit && e.currentTarget.parentElement!.nextElementSibling?.querySelector('textarea');
          (beside || e.currentTarget.closest<HTMLElement>('.popup'))?.focus();
        }
      }} />
  );
  // A hidden copy of the text sets the width.
  return fit ? <span className="fit" data-text={text || placeholder}>{field}</span> : field;
}
