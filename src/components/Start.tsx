import { type ReactNode, type SubmitEvent, useEffect, useState } from 'react';
import { readCode } from '../lib/code';
import { closeTree, earlierTree, openTree, rememberedCode, startDemo, startFromEarlier, startTree } from '../lib/store';
import { CopyRow, Field, readForm, useTask } from './Form';
import ModeToggle from './ModeToggle';

// A short message in the middle of the page.
export function Notice({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <main className="center">
      <ModeToggle />
      <div className="signin">
        <h1 role="status">{title}</h1>
        {text && <p>{text}</p>}
        {children}
      </div>
    </main>
  );
}

export function Start({ message }: { message: string }) {
  const { busy, error, run } = useTask();
  const [earlier] = useState(earlierTree);

  function open(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const { code } = readForm(e.currentTarget);
    run(() => openTree(code));
  }
  return (
    <main className="center">
      <ModeToggle />
      <div className="signin">
        <h1>Family Tree</h1>
        <p>Build your family tree and share it with relatives. No account needed.</p>
        <button className="btn primary" disabled={busy} onClick={() => run(startTree)}>Start a tree</button>
        {earlier && <button className="btn" disabled={busy} onClick={() => run(startFromEarlier)}>Continue your earlier tree</button>}
        <button className="btn" disabled={busy} onClick={startDemo}>Explore the demo family</button>
        <hr />
        <form className="stack" onSubmit={open}>
          <Field label="Already have a tree? Enter its code">
            <input name="code" required placeholder="K7QM-4XRT-9WBD" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
          </Field>
          <button className="btn" disabled={busy}>Open tree</button>
        </form>
        <p className="error" role="alert">{error || message}</p>
        <p className="hint">Trees and photos are stored online. Only add what you’re happy to share, and ask living relatives first. You use this site at your own risk.</p>
      </div>
    </main>
  );
}

// Someone followed an edit link. The code leaves the address bar once used, so it isn't shared by accident.
export function OpenLink({ code }: { code: string }) {
  const { busy, error, run } = useTask();
  const [current] = useState(rememberedCode);
  const replaces = current !== null && current !== readCode(code);
  const leave = () => window.location.replace('#/');
  const open = () => run(async () => { await openTree(code); leave(); });

  useEffect(() => { if (!replaces) open(); }, []);

  if (replaces) {
    return (
      <Notice title="Open this tree instead?" text="This device already has another tree. Save its code first if you want to come back to it.">
        <CopyRow value={current} label="Code for the tree on this device" button="Copy code" />
        <p className="error" role="alert">{error}</p>
        <button className="btn primary" disabled={busy} onClick={open}>Open the new tree</button>
        <button className="btn" disabled={busy} onClick={leave}>Keep my current tree</button>
      </Notice>
    );
  }
  if (!error) return <Notice title="Opening your tree…" />;
  return (
    <Notice title="The tree couldn’t be opened" text={error}>
      <button className="btn primary" disabled={busy} onClick={open}>Try again</button>
      <button className="btn" onClick={() => { closeTree({ discard: true }); leave(); }}>Go to the start</button>
    </Notice>
  );
}
