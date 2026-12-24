import { type CSSProperties, type FocusEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clamp, POPUP_GAP, POPUP_WIDTH, type Size } from '../lib/camera';
import {
  displayName, fullName, isBlank, relativesOf, removePerson, removeRelationship, ROLE_NAMES, roleName, ROLES, splitName, updatePerson,
} from '../lib/family';
import type { Gender, Kind, Person, PersonFields, Tree } from '../types';
import { capital, useUi } from '../ui';
import Editable from './Editable';
import { Avatar, Gallery, useAddPhotos } from './Photos';

interface Props {
  tree: Tree;
  person: Person;
  beside: { left: number; right: number; top: number }; // the family the popup shouldn't cover, on screen
  area: Size; // the space the popup must stay inside
  onClose: () => void;
  canEdit: boolean;
}

type Part = 'born' | 'died' | 'home' | 'work' | 'bio';

// A person's profile. Viewers and editors see the same page; for editors the text can be
// typed over, and chips underneath offer whatever is still missing.
export default function PersonPopup({ tree, person: p, beside, area, onClose, canEdit }: Props) {
  const ui = useUi();
  const ref = useRef<HTMLElement>(null);
  const [height, setHeight] = useState(0);
  const [opened, setOpened] = useState<Part | null>(null); // a part kept on show while it's being filled in
  const photos = useAddPhotos(p);
  const startsBlank = useRef(canEdit && !fullName(p)).current;

  useLayoutEffect(() => {
    const el = ref.current!, measure = () => setHeight(el.offsetHeight);
    const watcher = new ResizeObserver(measure);
    measure();
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  useEffect(() => { if (!startsBlank) ref.current!.focus({ preventScroll: true }); }, [startsBlank]);

  const fitsRight = beside.right + POPUP_GAP + POPUP_WIDTH + POPUP_GAP <= area.width;
  const fitsLeft = beside.left - POPUP_GAP - POPUP_WIDTH >= POPUP_GAP;
  const wanted = fitsRight || !fitsLeft ? beside.right + POPUP_GAP : beside.left - POPUP_GAP - POPUP_WIDTH;
  const x = clamp(wanted, POPUP_GAP, Math.max(POPUP_GAP, area.width - POPUP_WIDTH - POPUP_GAP));
  const y = clamp(beside.top - 40, POPUP_GAP, Math.max(POPUP_GAP, area.height - height - POPUP_GAP));

  const save = (fields: PersonFields) => ui.edit(t => updatePerson(t, p.id, fields));
  const saveYear = (field: 'born' | 'died') => (value: string) => {
    if (value && !/^\d{1,4}$/.test(value)) ui.notify('Enter a year, like 1958.');
    else save({ [field]: Number(value) || null });
  };

  const filled: Record<Part, boolean> = {
    born: Boolean(p.born || p.birthplace), died: Boolean(p.died), home: Boolean(p.residence), work: Boolean(p.occupation), bio: Boolean(p.bio),
  };
  const shows = (part: Part) => filled[part] || (canEdit && opened === part);
  // Keeps a part open while focus is inside it, so emptying it doesn't make it vanish mid-edit.
  const holding = (part: Part) => canEdit ? {
    onFocus: () => setOpened(part),
    onBlur: (e: FocusEvent<HTMLElement>) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpened(null); },
  } : {};
  const chips = ([['born', 'Born'], ['home', p.died ? 'Lived in' : 'Lives in'], ['work', 'Occupation'], ['bio', 'Bio'], ['died', 'Died']] as [Part, string][])
    .filter(([part]) => !shows(part));

  // One piece of text: editable for editors, plain for viewers.
  const text = (label: string, value: string, placeholder: string, onSave: (v: string) => void, extra: Partial<Parameters<typeof Editable>[0]> = {}): ReactNode =>
    canEdit
      ? <Editable label={label} value={value} placeholder={placeholder} onSave={onSave} {...extra} />
      : value && <span className={extra.className}>{value}</span>;

  const isLoose = tree.people.length > 1 && !tree.links.some(l => l.from === p.id || l.to === p.id);

  return (
    <section ref={ref} className="popup" role="dialog" aria-label={displayName(p)} tabIndex={-1}
      style={{ '--x': `${x}px`, '--y': `${y}px`, width: POPUP_WIDTH } as CSSProperties}>
      <button className="close" aria-label="Close" onClick={onClose}><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" /></svg></button>

      <div className="hero">
        {canEdit && !p.photos.length
          ? (
            <button className="add-portrait" onClick={photos.pick} disabled={photos.busy} aria-label="Add a photo">
              <Avatar person={p} /><span>{photos.busy ? 'Adding…' : 'Add photo'}</span>
            </button>
          )
          : <Avatar person={p} />}
        <h2>{canEdit
          ? <Editable label="Name" value={fullName(p)} placeholder="Type a name" autoFocus={startsBlank} onSave={v => save(splitName(v))} />
          : displayName(p)}</h2>
        {canEdit && <RoleQuestion tree={tree} person={p} onPick={gender => save({ gender })} />}
        {shows('work') && <div className="work" {...holding('work')}>{text('Occupation', p.occupation, 'What do they do?', v => save({ occupation: v }), { autoFocus: !filled.work })}</div>}
      </div>

      {(shows('born') || shows('home') || shows('died')) && (
        <dl>
          {shows('born') && (
            <div {...holding('born')}><dt>Born</dt><dd>
              {text('Birth year', p.born ? String(p.born) : '', 'Year', saveYear('born'), { className: 'year', onLeave: true, autoFocus: !filled.born })}
              {text('Birthplace', p.birthplace, 'Where?', v => save({ birthplace: v }))}
            </dd></div>
          )}
          {shows('home') && (
            <div {...holding('home')}><dt>{p.died ? 'Lived in' : 'Lives in'}</dt><dd>
              {text('Home', p.residence, 'Town or city', v => save({ residence: v }), { autoFocus: !filled.home })}
            </dd></div>
          )}
          {shows('died') && (
            <div {...holding('died')}><dt>Died</dt><dd>
              {text('Year of death', p.died ? String(p.died) : '', 'Year', saveYear('died'), { className: 'year', onLeave: true, autoFocus: !filled.died })}
            </dd></div>
          )}
        </dl>
      )}

      {shows('bio') && (
        <div className="bio" {...holding('bio')}>
          {text('Bio', p.bio, 'What should the family remember about them?', v => save({ bio: v }), { multiline: true, autoFocus: !filled.bio })}
        </div>
      )}
      {p.photos.length > 0 && <Gallery person={p} canEdit={canEdit} adding={photos} />}
      {!canEdit && !Object.values(filled).some(Boolean) && !p.photos.length && <p className="hint">Nothing has been added about them yet.</p>}

      {canEdit && (
        <>
          {photos.input}
          {!isBlank(p) && chips.length > 0 && (
            <div className="chips">
              {chips.map(([part, label]) => <button key={part} className="chip" onClick={() => setOpened(part)}>+ {label}</button>)}
            </div>
          )}
          {isLoose && (
            <p className="hint connect">Not connected yet. Drag their card next to a relative, or{' '}
              <button className="link" onClick={() => ui.openDialog({ type: 'connect', personId: p.id })}>choose who they’re related to</button>.
            </p>
          )}
          <MoreOptions tree={tree} person={p} />
        </>
      )}
    </section>
  );
}

// "Leo's mother / father": asked once, right where the answer matters.
function RoleQuestion({ tree, person: p, onPick }: { tree: Tree; person: Person; onPick: (gender: Gender) => void }) {
  if (p.gender) return null;
  const { parent, spouse, child } = relativesOf(tree, p.id);
  const [kind, other]: [Kind, Person | undefined] = child[0] ? ['parent', child[0]] : parent[0] ? ['child', parent[0]] : ['spouse', spouse[0]];
  if (!other) return null;
  const roles = ROLE_NAMES.filter(r => ROLES[r].kind === kind && ROLES[r].gender);
  return (
    <div className="role" role="group" aria-label="Relationship">
      {other.first && <span>{other.first}’s</span>}
      {roles.map(r => <button key={r} className="chip" onClick={() => onPick(ROLES[r].gender!)}>{r}</button>)}
    </div>
  );
}

const REMOVABLE = ['parent', 'spouse', 'child'] as const; // siblings come from shared parents, so there's no link to remove

function MoreOptions({ tree, person: p }: { tree: Tree; person: Person }) {
  const ui = useUi();
  const all = relativesOf(tree, p.id);
  const relatives = REMOVABLE.flatMap(kind => all[kind].map(relative => ({ kind, relative })));
  return (
    <details className="more">
      <summary>More options</summary>
      <label>Gender
        <select value={p.gender} onChange={e => ui.edit(t => updatePerson(t, p.id, { gender: e.target.value as Gender }))}>
          <option value="">Not specified</option><option value="female">Female</option><option value="male">Male</option>
        </select>
      </label>
      {relatives.length > 0 && (
        <ul>
          {relatives.map(({ kind, relative }) => {
            const role = roleName(kind, relative), name = displayName(relative);
            return (
              <li key={relative.id}>
                <span>{capital(role)}: {name}</span>
                <button className="btn quiet" aria-label={`Unlink ${name} as ${role}`}
                  onClick={() => ui.changeWithUndo(t => removeRelationship(t, p.id, kind, relative.id), () => `${name} unlinked`)}>Unlink</button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="actions start">
        {tree.people.length > 1 && <button className="btn" onClick={() => ui.openDialog({ type: 'connect', personId: p.id })}>Connect to someone</button>}
        <button className="btn quiet danger" onClick={() => ui.changeWithUndo(t => removePerson(t, p.id), () => `${displayName(p)} deleted`)}>Delete person</button>
      </div>
    </details>
  );
}
