import { type SubmitEvent, useState } from 'react';
import { PASSWORD_MIN } from '../lib/code';
import { closeTree, noteCode, replaceCode, setCustomCode } from '../lib/store';
import type { CustomCode } from '../types';
import { CopyRow, Dialog, Field, readForm, useTask } from './Form';

export default function CodeDialog({ code: original, custom, onClose }: { code: string; custom: CustomCode | null; onClose: () => void }) {
  const { busy, error, run } = useTask();
  const [making, setMaking] = useState(false);
  const code = custom?.code ?? original;
  const url = `${window.location.href.split('#')[0]}#/edit/${code}`;

  function replace() {
    if (window.confirm(`Get a new${custom ? ' random' : ''} code? The current code and edit link will stop working everywhere.`)) run(replaceCode);
  }
  function close() {
    if (window.confirm(`Close this tree on this device? You’ll need its code${custom?.password ? ' and password' : ''} to open it again.`)) run(closeTree);
  }
  if (making) return <CustomCodeForm custom={custom} onDone={() => setMaking(false)} />;
  return (
    <Dialog title="Your tree’s code" onClose={onClose}>
      <p>Use this code{custom?.password && ' and its password'} to open your tree on another device. Keep {custom?.password ? 'them' : 'it'} somewhere safe, because {custom?.password ? 'they' : 'a lost code'} can’t be recovered.</p>
      <CopyRow value={code} label="Code" button="Copy code" onCopied={noteCode} />
      <p>{custom?.password ? 'Or save this link, which asks for the password.' : 'Or save this private link, which opens the tree directly.'}</p>
      <CopyRow value={url} label="Edit link" button="Copy link" onCopied={noteCode} />
      <p className="hint">
        {custom && !custom.password && 'Your code has no password, so anyone who guesses it can change your tree. '}
        {!custom && 'Hard to pass on? '}
        <button type="button" className="link" disabled={busy} onClick={() => setMaking(true)}>{custom ? 'Change the code or password' : 'Make your own code'}</button>
      </p>
      <p className="hint">Anyone with the code{custom?.password ? ' and password' : ' or this link'} can change your tree. To let people only look, use Share.</p>
      <p className="error" role="alert">{error}</p>
      <div className="actions">
        <button className="btn" disabled={busy} onClick={replace}>{custom ? 'Use a random code' : 'Get a new code'}</button>
        <button className="btn" disabled={busy} onClick={close}>Close tree</button>
        <button className="btn" onClick={onClose}>Done</button>
      </div>
    </Dialog>
  );
}

function CustomCodeForm({ custom, onDone }: { custom: CustomCode | null; onDone: () => void }) {
  const { busy, error, run } = useTask();
  const [hasPassword, setHasPassword] = useState(false);
  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const { code, password } = readForm(e.currentTarget);
    run(async () => { await setCustomCode(code, password); onDone(); });
  }
  return (
    <Dialog key="custom" title={custom ? 'Change the code or password' : 'Make your own code'} onClose={onDone}>
      <form onSubmit={submit}>
        <Field label="Code">
          <input name="code" required autoFocus defaultValue={custom?.code} placeholder="Hale family" maxLength={60} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        </Field>
        <p className="hint">At least 6 letters or numbers. Capitals, spaces and accents don’t matter.</p>
        <Field label="Password (optional)">
          <input name="password" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={`At least ${PASSWORD_MIN} characters`} onChange={e => setHasPassword(e.target.value !== '')} />
        </Field>
        <p className="hint">{hasPassword
          ? 'Write it down now. It won’t be shown again, and a forgotten password can’t be recovered.'
          : `${custom?.password ? 'Leaving this blank removes the password. ' : ''}Without a password, anyone who guesses the code can see and change your tree.`}</p>
        <p className="hint">This replaces the current code and edit link. Anyone using them will need the new one.</p>
        <p className="error" role="alert">{error}</p>
        <div className="actions">
          <button type="button" className="btn" onClick={onDone}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Dialog>
  );
}
