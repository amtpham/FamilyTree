import { type SubmitEvent, useState } from 'react';
import { childrenToShare, displayName, findPerson, fullName, lifespan, linkChildren, partnersOf } from '../lib/family';
import type { Tree } from '../types';
import { errorText, useUi } from '../ui';
import { Dialog } from './Form';
import { Avatar } from './Photos';

// Asked when two people become partners and either already has children with no second parent.
export default function ChildrenDialog({ tree, couple: [a, b], undo, onClose }: {
  tree: Tree; couple: [string, string]; undo: () => void; onClose: () => void;
}) {
  const ui = useUi();
  const [error, setError] = useState('');
  const groups = findPerson(tree, a) && findPerson(tree, b) ? childrenToShare(tree, a, b) : [];
  // If both already have children, or either had a partner before, it's probably a stepfamily, so nobody is ticked to begin with.
  const [skipped, setSkipped] = useState(() => (groups.length > 1 || [a, b].some(id => partnersOf(tree, id).length > 1) ? groups.flatMap(g => g.children.map(c => c.id)) : []));
  const chosen = groups.map(g => ({ ...g, children: g.children.filter(c => !skipped.includes(c.id)) }));
  const count = chosen.reduce((n, g) => n + g.children.length, 0);
  const childWord = count === 1 ? 'child' : 'children';
  const name = (id: string) => fullName(findPerson(tree, id)!, tree) || 'the new partner';

  // The browser closes the dialog itself, which puts the cursor back where it was, such as a new partner's name.
  function submit(e: SubmitEvent<HTMLFormElement>) {
    try {
      ui.changeWithUndo(t => chosen.forEach(g => linkChildren(t, g.newParentId, g.children.map(c => c.id))),
        () => `Partner and ${count} ${childWord} linked`, undo);
    } catch (err) { e.preventDefault(); setError(errorText(err)); }
  }

  return (
    <Dialog title="Do they share any children?" onClose={onClose}>
      <form method="dialog" onSubmit={submit}>
        {groups.map(({ parentId, newParentId, children }) => (
          <fieldset key={parentId}>
            <legend>Also link to {name(newParentId)}:</legend>
            {children.map(c => (
              <label key={c.id} className="pick">
                <input type="checkbox" checked={!skipped.includes(c.id)}
                  onChange={e => setSkipped(ids => (e.target.checked ? ids.filter(id => id !== c.id) : [...ids, c.id]))} />
                <Avatar person={c} />
                <span>{displayName(c, tree)}<small>{lifespan(c)}</small></span>
              </label>
            ))}
          </fieldset>
        ))}
        <p className="error" role="alert">{error}</p>
        <div className="actions">
          <button type="button" className="btn" onClick={e => e.currentTarget.closest('dialog')!.close()}>Not now</button>
          <button className="btn primary" disabled={!count} autoFocus>{count ? `Link ${count} ${childWord}` : 'Link children'}</button>
        </div>
      </form>
    </Dialog>
  );
}
