import { addRelative, displayName, onlySharing, parentChoices, parentsOf, person, roleName, shortName, spousesOf } from '../lib/family';
import type { Person, Tree } from '../types';
import { errorText, useUi } from '../ui';
import { Dialog } from './Form';
import { Avatar } from './Photos';

// Asked when adding a second parent and the first already has a partner: it may be them, or someone from another relationship.
export default function ParentDialog({ tree, child, onAdded, onClose }: { tree: Tree; child: Person; onAdded: (id: string) => void; onClose: () => void }) {
  const ui = useUi();
  const [parentId] = parentsOf(tree, child.id);
  const name = (p: Person) => shortName(p) || 'this person';
  const list = new Intl.ListFormat('en');
  function choose(relativeId?: string) {
    try {
      let added = { id: '', parentOf: [] as string[] };
      ui.changeWithUndo(t => { added = addRelative(t, child.id, 'parent', { relativeId }); },
        () => (relativeId ? `${displayName(person(tree, relativeId), tree)} is now ${name(child)}’s parent` : `Parent added for ${list.format(added.parentOf)}`));
      onClose();
      onAdded(added.id);
    } catch (err) { ui.notify(errorText(err)); }
  }
  return (
    <Dialog title={`Who is ${name(child)}’s other parent?`} onClose={onClose}>
      <div className="who">
        <ul>
          {parentChoices(tree, child.id).map(p => (
            <li key={p.id}>
              <button type="button" onClick={() => choose(p.id)}>
                <Avatar person={p} />
                <span>{displayName(p, tree)}<small>{name(person(tree, parentId))}’s {spousesOf(tree, parentId).includes(p.id) ? roleName('spouse', p) : 'partner'}</small></span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => choose()}>
              <span className="avatar empty" />
              <span>Someone else<small>Adds a new parent for {list.format([child, ...onlySharing(tree, child.id)].map(name))}</small></span>
            </button>
          </li>
        </ul>
      </div>
    </Dialog>
  );
}
