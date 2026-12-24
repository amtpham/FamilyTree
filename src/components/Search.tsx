import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { displayName, lifespan } from '../lib/family';
import type { Tree } from '../types';
import { Avatar } from './Photos';

// Ignores case and accents, so "jose" finds "José".
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

// Finds someone by name. With nothing typed it lists everyone, so it can also be browsed.
export default function Search({ tree, onFind }: { tree: Tree; onFind: (personId: string) => void }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const matches = tree.people
    .filter(p => plain(displayName(p)).includes(plain(query)))
    .sort((a, b) => displayName(a).localeCompare(displayName(b)));

  useEffect(() => { list.current?.children[active]?.scrollIntoView({ block: 'nearest' }); }, [active, open]);

  function pick(id: string) {
    setQuery('');
    setOpen(false);
    onFind(id);
  }
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) setOpen(true);
      else if (matches.length) setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length);
    } else if (e.key === 'Enter' && open && matches[active]) pick(matches[active].id);
    else if (e.key === 'Escape') { setQuery(''); setOpen(false); }
  }
  const show = () => { setActive(0); setOpen(true); };

  return (
    <div className="search">
      <input type="search" placeholder="Find a family member" autoComplete="off" value={query}
        role="combobox" aria-label="Find a family member" aria-expanded={open} aria-controls="search-results"
        aria-activedescendant={open && matches[active] ? `result-${matches[active].id}` : undefined}
        onChange={e => { setQuery(e.target.value); show(); }} onFocus={show} onClick={() => { if (!open) show(); }}
        onBlur={() => setOpen(false)} onKeyDown={onKeyDown} />
      {open && (
        // Keeps focus in the input, so clicking a result isn't treated as leaving the search.
        <div className="results" onMouseDown={e => e.preventDefault()}>
          <ul ref={list} id="search-results" role="listbox" aria-label="Family members">
            {matches.map((p, i) => (
              <li key={p.id} id={`result-${p.id}`} role="option" aria-selected={i === active}
                onMouseMove={() => setActive(i)} onClick={() => pick(p.id)}>
                <Avatar person={p} />
                <span><strong>{displayName(p)}</strong><small>{lifespan(p)}</small></span>
              </li>
            ))}
          </ul>
          {!matches.length && <p className="hint" role="status">No one matches “{query}”.</p>}
        </div>
      )}
    </div>
  );
}
