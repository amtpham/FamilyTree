import type { FocusEvent } from 'react';
import { signOut, updateTree } from '../lib/store';
import type { Tree, User } from '../types';
import { useUi } from '../ui';
import ModeToggle from './ModeToggle';
import Search from './Search';

export default function Header({ user, tree, onFind }: { user: User; tree: Tree; onFind: (personId: string) => void }) {
  const ui = useUi();

  function rename(e: FocusEvent<HTMLInputElement>) {
    const name = e.target.value.trim();
    if (!name) e.target.value = tree.name;
    else if (name !== tree.name) updateTree(t => { t.name = name; });
  }

  return (
    <header>
      <input key={tree.name} className="title" defaultValue={tree.name} aria-label="Tree name" maxLength={80}
        onBlur={rename} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      {tree.people.length > 0 && <Search tree={tree} onFind={onFind} />}
      <ModeToggle />
      <div className="account">
        <button className="btn primary" onClick={() => ui.openDialog({ type: 'share' })}>Share</button>
        <button className="btn quiet" title={user.email} onClick={() => { signOut(); window.location.hash = '#/signin'; }}>Sign out</button>
      </div>
    </header>
  );
}
