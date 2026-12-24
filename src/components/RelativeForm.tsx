import { useState } from 'react';
import { addPerson, addRelationship, fullName, lifespan, parentsOf, person, ROLE_NAMES, ROLES, spousesOf } from '../lib/family';
import { updateTree } from '../lib/store';
import type { Person, Role, Tree } from '../types';
import { capital, useUi } from '../ui';
import { Field, FormDialog, type FormValues, GenderField, readPerson, YearFields } from './Form';

// Adds a relative of `me`: either someone new, or a member already in the tree.
export default function RelativeForm({ tree, me, startRole, onClose }: {
  tree: Tree; me: Person; startRole: Role; onClose: () => void;
}) {
  const ui = useUi();
  const [role, setRole] = useState(startRole);
  const [source, setSource] = useState<'new' | 'existing'>('new');
  const [last, setLast] = useState<string | null>(null); // null until typed, so the suggestion can follow the role

  const { kind, gender } = ROLES[role];
  const others = tree.people.filter(p => p.id !== me.id).sort((a, b) => fullName(a).localeCompare(fullName(b)));
  const spouses = spousesOf(tree, me.id).map(id => person(tree, id));
  const suggestedLast = kind === 'child' || kind === 'sibling' ? me.last : '';

  function save(values: FormValues) {
    let name = '';
    updateTree(t => {
      const relativeId = values.relativeId || addPerson(t, readPerson(values));
      addRelationship(t, { personId: me.id, role, relativeId, otherParentId: values.otherParentId });
      name = person(t, relativeId).first;
    });
    ui.notify(`${name} added as ${me.first}’s ${role}`);
  }

  return (
    <FormDialog title={`Add a relative of ${fullName(me)}`} submitLabel="Add relative" onSubmit={save} onClose={onClose}>
      <div className="pair">
        <Field label="Relationship">
          <select value={role} onChange={e => setRole(e.target.value as Role)}>
            {ROLE_NAMES.map(r => <option key={r} value={r}>{capital(r)}</option>)}
          </select>
        </Field>
        {others.length > 0 && (
          <Field label="Who">
            <select value={source} onChange={e => setSource(e.target.value as 'new' | 'existing')}>
              <option value="new">Someone new</option>
              <option value="existing">Already in the tree</option>
            </select>
          </Field>
        )}
      </div>
      {kind === 'sibling' && !parentsOf(tree, me.id).length && (
        <p className="hint">Add a parent for {me.first} first. Siblings are connected through a shared parent.</p>
      )}
      {source === 'new' ? (
        <>
          <div className="pair">
            <Field label="First name"><input name="first" required autoComplete="off" /></Field>
            <Field label="Last name">
              <input name="last" autoComplete="off" value={last ?? suggestedLast} onChange={e => setLast(e.target.value)} />
            </Field>
          </div>
          <YearFields />
          {!gender && <GenderField />}
        </>
      ) : (
        <Field label="Family member">
          <select name="relativeId">
            {others.map(p => <option key={p.id} value={p.id}>{[fullName(p), lifespan(p)].filter(Boolean).join(', ')}</option>)}
          </select>
        </Field>
      )}
      {kind === 'child' && spouses.length > 0 && (
        <Field label="Other parent">
          <select name="otherParentId" defaultValue={spouses.length === 1 ? spouses[0].id : ''}>
            {spouses.map(s => <option key={s.id} value={s.id}>{fullName(s)}</option>)}
            <option value="">Not specified</option>
          </select>
        </Field>
      )}
    </FormDialog>
  );
}
