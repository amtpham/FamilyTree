import { type SubmitEvent, useState } from 'react';
import { resetAll, signIn, signUp } from '../lib/store';
import { errorText } from '../ui';
import { Field, readForm } from './Form';
import ModeToggle from './ModeToggle';

export default function SignIn({ creating }: { creating: boolean }) {
  const [error, setError] = useState('');
  const [wasReset, setWasReset] = useState(false);
  const enter = () => { window.location.hash = '#/tree'; };

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = readForm(e.currentTarget);
    try {
      if (creating) signUp(v.name, v.email); else signIn(v.email);
      enter();
    } catch (err) { setError(errorText(err)); }
  }
  function reset() {
    if (!window.confirm('Delete every account and tree saved in this browser, and restore the demo family?')) return;
    resetAll();
    setWasReset(true);
  }

  return (
    <main className="center">
      <ModeToggle />
      <form className="signin" onSubmit={submit}>
        <h1>{creating ? 'Start your family tree' : 'Family Tree'}</h1>
        <p>{creating
          ? 'Each account has one tree. You can share it once you’ve built it.'
          : 'Build your family tree and share it with relatives.'}</p>
        {creating && <Field label="Your name"><input name="name" required autoComplete="name" /></Field>}
        <Field label="Email"><input name="email" type="email" required autoComplete="email" /></Field>
        <p className="error" role="alert">{error}</p>
        <button className="btn primary">{creating ? 'Create account' : 'Sign in'}</button>
        <a href={creating ? '#/signin' : '#/signup'}>{creating ? 'I already have an account' : 'Create an account'}</a>
        <hr />
        <button type="button" className="btn" onClick={() => { signIn('demo@example.com'); enter(); }}>Explore the demo family</button>
        <p className="hint">
          Prototype: there are no passwords, and everything stays in this browser.{' '}
          {wasReset
            ? <span role="status">Data reset.</span>
            : <button type="button" className="link" onClick={reset}>Reset prototype data</button>}
        </p>
      </form>
    </main>
  );
}
