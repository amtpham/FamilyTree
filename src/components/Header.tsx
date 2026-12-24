import type { FocusEvent } from 'react';
import { closeTree, startTree, type State, updateTree } from '../lib/store';
import type { Tree } from '../types';
import { errorText, useUi } from '../ui';
import ModeToggle from './ModeToggle';
import Search from './Search';

export default function Header({ store, tree, onFind }: { store: State; tree: Tree; onFind: (personId: string) => void }) {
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
        {store.code ? (
          <>
            {(store.save === 'saved' || store.save === 'saving') && <span className="save-state">{store.save === 'saved' ? 'Saved' : 'Saving…'}</span>}
            <button className="btn quiet" onClick={() => ui.openDialog({ type: 'code' })}>{store.codeNoted ? 'Code' : 'Save your code'}</button>
            <button className="btn primary" onClick={() => ui.openDialog({ type: 'share' })}>Share</button>
          </>
        ) : (
          <>
            <span className="save-state demo">Demo, not saved</span>
            <button className="btn quiet" onClick={() => closeTree()}>Leave</button>
            <button className="btn primary" onClick={() => startTree().catch(err => ui.notify(errorText(err)))}>Start my own</button>
          </>
        )}
      </div>
    </header>
  );
}
