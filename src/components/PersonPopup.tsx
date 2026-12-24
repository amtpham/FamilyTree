import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { fullName, relativesOf } from '../lib/family';
import type { Person, Role, Tree } from '../types';
import { useUi } from '../ui';
import { Avatar, Gallery } from './Photos';

interface Props {
  tree: Tree;
  person: Person;
  card: { left: number; right: number; top: number }; // where the person's card is on screen
  area: { width: number; height: number };            // the space the popup must stay inside
  onClose: () => void;
  canEdit: boolean;
}

const WIDTH = 320, GAP = 12;

// A person's profile, floating beside their card. On narrow screens the CSS docks it to the bottom.
export default function PersonPopup({ tree, person: p, card, area, onClose, canEdit }: Props) {
  const ui = useUi();
  const ref = useRef<HTMLElement>(null);
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => { setHeight(ref.current!.offsetHeight); }); // content changes when the profile is edited
  useEffect(() => { ref.current!.focus({ preventScroll: true }); }, []);

  const inside = (n: number, size: number, room: number) => Math.max(GAP, Math.min(n, room - size - GAP));
  const fitsRight = card.right + GAP + WIDTH + GAP <= area.width;
  const x = inside(fitsRight ? card.right + GAP : card.left - GAP - WIDTH, WIDTH, area.width);
  const y = inside(card.top, height, area.height);

  const facts = ([
    ['Born', [p.born, p.birthplace].filter(Boolean).join(', ')],
    ['Died', p.died],
    [p.died ? 'Lived in' : 'Lives in', p.residence],
    ['Occupation', p.occupation],
  ] as const).filter(([, value]) => value);

  return (
    <section ref={ref} className="popup" role="dialog" aria-label={fullName(p)} tabIndex={-1}
      style={{ '--x': `${x}px`, '--y': `${y}px`, width: WIDTH } as CSSProperties}>
      <div className="popup-head">
        <Avatar person={p} />
        <h2>{fullName(p)}</h2>
        <button className="btn quiet" onClick={onClose}>Close</button>
      </div>
      {facts.length > 0 && (
        <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      )}
      {p.bio
        ? <p className="bio">{p.bio}</p>
        : <p className="hint">{canEdit ? `No bio yet. Edit ${p.first}’s profile to add one.` : 'No bio yet.'}</p>}
      {(canEdit || p.photos.length > 0) && <Gallery person={p} canEdit={canEdit} />}
      {canEdit && (
        <div className="actions start">
          <button className="btn" onClick={() => ui.openDialog({ type: 'person', personId: p.id })}>Edit profile</button>
          <button className="btn" onClick={() => ui.openDialog({ type: 'relative', personId: p.id, role: likelyRole(tree, p) })}>Add relative</button>
        </div>
      )}
    </section>
  );
}

// First guess for the "Add relative" form: whoever is most obviously missing.
function likelyRole(tree: Tree, p: Person): Role {
  const { parent, spouse } = relativesOf(tree, p.id);
  if (parent.length < 2) return parent.some(x => x.gender === 'female') ? 'father' : 'mother';
  return spouse.length ? 'child' : 'spouse';
}
