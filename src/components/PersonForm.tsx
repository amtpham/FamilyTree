import { useState } from 'react';
import { addPerson, fullName, relativesOf, removePerson, removeRelationship, roleName, updatePerson } from '../lib/family';
import { updateTree } from '../lib/store';
import type { Person, Tree } from '../types';
import { capital, useUi } from '../ui';
import { Field, FormDialog, type FormValues, GenderField, readPerson, YearFields } from './Form';

// Siblings are left out: they come from shared parents, so there is no link to remove.
const REMOVABLE = ['parent', 'spouse', 'child'] as const;

// Adds a new member, or edits `person` when given.
export default function PersonForm({ tree, person, onClose }: { tree: Tree; person?: Person; onClose: () => void }) {
  const ui = useUi();
  const [removed, setRemoved] = useState<string[]>([]); // relatives to unlink on save

  const all = person && relativesOf(tree, person.id);
  const relatives = all ? REMOVABLE.flatMap(kind => all[kind].map(relative => ({ kind, relative }))) : [];
  const toggle = (id: string) => setRemoved(ids => (ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id]));

  function save(values: FormValues) {
    const fields = readPerson(values);
    if (person) {
      ui.changeWithUndo(t => {
        updatePerson(t, person.id, fields);
        for (const { kind, relative } of relatives) {
          if (removed.includes(relative.id)) removeRelationship(t, person.id, kind, relative.id);
        }
      }, 'Changes saved');
    } else {
      let id = '';
      updateTree(t => { id = addPerson(t, fields); });
      ui.select(id);
      ui.notify(`${fields.first} added`);
    }
  }
  function remove(p: Person) {
    ui.changeWithUndo(t => removePerson(t, p.id), `${fullName(p)} deleted`);
    onClose();
  }

  return (
    <FormDialog title={person ? `Edit ${fullName(person)}` : 'Add a family member'}
      submitLabel={person ? 'Save changes' : 'Add member'} onSubmit={save} onClose={onClose}
      extraAction={person && <button type="button" className="btn quiet danger" onClick={() => remove(person)}>Delete person</button>}>
      <div className="pair">
        <Field label="First name"><input name="first" required autoComplete="off" defaultValue={person?.first} /></Field>
        <Field label="Last name"><input name="last" autoComplete="off" defaultValue={person?.last} /></Field>
      </div>
      <YearFields person={person} />
      <div className="pair">
        <Field label="Birthplace"><input name="birthplace" autoComplete="off" defaultValue={person?.birthplace} /></Field>
        <Field label="Lives in"><input name="residence" autoComplete="off" defaultValue={person?.residence} /></Field>
      </div>
      <div className="pair">
        <Field label="Occupation"><input name="occupation" autoComplete="off" defaultValue={person?.occupation} /></Field>
        <GenderField value={person?.gender} />
      </div>
      <Field label="Bio"><textarea name="bio" rows={5} defaultValue={person?.bio} /></Field>
      {relatives.length > 0 && (
        <fieldset>
          <legend>Relationships</legend>
          <ul className="relationships">
            {relatives.map(({ kind, relative }) => {
              const off = removed.includes(relative.id), role = roleName(kind, relative);
              return (
                <li key={relative.id}>
                  <span className={off ? 'removed' : undefined}>{capital(role)}: {fullName(relative)}</span>
                  <button type="button" className={off ? 'btn quiet' : 'btn quiet danger'} onClick={() => toggle(relative.id)}
                    aria-label={`${off ? 'Keep' : 'Remove'} ${fullName(relative)} as ${role}`}>{off ? 'Keep' : 'Remove'}</button>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}
    </FormDialog>
  );
}
