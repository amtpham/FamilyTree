import { useState } from 'react';
import { displayName, lifespan, matchesName, nicknamesOf, parentsOf, person, shortName } from '../lib/family';
import type { Person, Tree } from '../types';
import { Dialog } from './Form';
import { Avatar } from './Photos';

// Asks someone opening a shared link which person they are, so the tree can start with their family.
// Editors can pick anyone, to see what that person sees.
export default function WhoDialog({ tree, people, editing, onChoose, onClose }: {
  tree: Tree; people: Person[]; editing: boolean; onChoose: (id: string | null) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const matches = people.filter(p => matchesName(p, query)).sort((a, b) => displayName(a, tree).localeCompare(displayName(b, tree)));
  // Names repeat in families, so parents are shown too.
  const about = (p: Person) => {
    const parents = parentsOf(tree, p.id).map(id => shortName(person(tree, id))).filter(Boolean);
    return [nicknamesOf(p), lifespan(p), parents.length && `child of ${parents.join(' and ')}`].filter(Boolean).join(' · ');
  };
  return (
    <Dialog title={editing ? 'See the tree as…' : 'Which one is you?'} onClose={onClose}>
      <p className="hint">{editing
        ? 'Arranges the tree around someone, the way they’d see it from a shared link. Nothing in the tree changes.'
        : 'The tree will be arranged around you, with your closest relatives nearby. This is only remembered on this device.'}</p>
      <form className="who" onSubmit={e => { e.preventDefault(); if (query.trim() && matches[0]) onChoose(matches[0].id); }}>
        <input type="search" placeholder={editing ? 'Find a name' : 'Find your name'} aria-label={editing ? 'Find a name' : 'Find your name'} autoComplete="off" value={query} onChange={e => setQuery(e.target.value)} />
        <ul>
          {matches.map(p => (
            <li key={p.id}>
              <button type="button" onClick={() => onChoose(p.id)}>
                <Avatar person={p} /><span>{displayName(p, tree)}<small>{about(p)}</small></span>
              </button>
            </li>
          ))}
        </ul>
        {!matches.length && <p className="hint" role="status">No one matches “{query}”.</p>}
      </form>
      <div className="actions"><button type="button" className="btn" onClick={() => onChoose(null)}>{editing ? 'Show everyone' : 'Show me everyone'}</button></div>
    </Dialog>
  );
}
