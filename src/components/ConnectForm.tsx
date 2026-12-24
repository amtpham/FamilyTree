import { useState } from 'react';
import { addRelative, displayName, lifespan, parentsOf, partnersOf, person, ROLE_NAMES } from '../lib/family';
import type { Person, Role, Tree } from '../types';
import { useUi } from '../ui';
import { FormDialog } from './Form';

// Links two people who are both already in the tree, as a sentence: "Iris is the mother of Peter."
export default function ConnectForm({ tree, me, onClose }: { tree: Tree; me: Person; onClose: () => void }) {
  const ui = useUi();
  const others = tree.people.filter(p => p.id !== me.id).sort((a, b) => displayName(a).localeCompare(displayName(b)));
  const [role, setRole] = useState<Role>('parent');
  const [otherId, setOtherId] = useState(others[0]?.id ?? '');
  const roles = ROLE_NAMES.filter(r => !me.gender || !isOpposite(r, me));

  function save() {
    // A child of someone with one partner is assumed to be the couple's, unless they already have a parent.
    const partners = partnersOf(tree, otherId);
    const otherParentId = partners.length === 1 && !parentsOf(tree, me.id).length ? partners[0] : undefined;
    ui.changeWithUndo(t => addRelative(t, otherId, role, { relativeId: me.id, otherParentId }),
      () => `${displayName(me)} is now ${displayName(person(tree, otherId))}’s ${role}`);
  }

  return (
    <FormDialog title={`Connect ${displayName(me)}`} submitLabel="Connect" onSubmit={save} onClose={onClose}>
      <div className="sentence">
        <span>{displayName(me)} is the</span>
        <select aria-label="Relationship" value={role} onChange={e => setRole(e.target.value as Role)}>
          {roles.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
        <span>of</span>
        <select aria-label="Relative" value={otherId} onChange={e => setOtherId(e.target.value)}>
          {others.map(p => <option key={p.id} value={p.id}>{[displayName(p), lifespan(p)].filter(Boolean).join(', ')}</option>)}
        </select>
      </div>
    </FormDialog>
  );
}

const FEMALE: Role[] = ['mother', 'wife', 'daughter', 'sister'], MALE: Role[] = ['father', 'husband', 'son', 'brother'];
const isOpposite = (role: Role, p: Person) => (p.gender === 'female' ? MALE : FEMALE).includes(role);
