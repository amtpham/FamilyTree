import { useState } from 'react';
import { displayName, lifespan, matchesName, nicknamesOf, parentsOf, person, shortName } from '../lib/family';
import type { Person, Tree } from '../types';
import { Dialog } from './Form';
import { Avatar } from './Photos';

// Asks someone opening a shared link which person they are, so the tree can start with their family.
export default function WhoDialog({ tree, people, onChoose, onClose }: {
  tree: Tree; people: Person[]; onChoose: (id: string | null) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const matches = people.filter(p => matchesName(p, query)).sort((a, b) => displayName(a, tree).localeCompare(displayName(b, tree)));
  // Names repeat in families, so parents are shown too.
  const about = (p: Person) => {
    const parents = parentsOf(tree, p.id).map(id => shortName(person(tree, id))).filter(Boolean);
    return [nicknamesOf(p), lifespan(p), parents.length && `child of ${parents.join(' and ')}`].filter(Boolean).join(' · ');
  };
  return (
    <Dialog title="Which one is you?" onClose={onClose}>
      <p className="hint">The tree will open on your part of the family. This is only remembered on this device.</p>
      <form className="who" onSubmit={e => { e.preventDefault(); if (query.trim() && matches[0]) onChoose(matches[0].id); }}>
        <input type="search" placeholder="Find your name" aria-label="Find your name" autoComplete="off" value={query} onChange={e => setQuery(e.target.value)} />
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
      <div className="actions"><button type="button" className="btn" onClick={() => onChoose(null)}>Show me everyone</button></div>
    </Dialog>
  );
}
