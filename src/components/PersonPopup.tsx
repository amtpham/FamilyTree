import { type CSSProperties, type FocusEvent, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { clamp, POPUP_GAP, POPUP_WIDTH, type Size } from '../lib/camera';
import {
  deletePerson, displayName, fullName, isBlank, relativesOf, removeRelationship, ROLE_NAMES, roleName, ROLES, shortName, updatePerson, yearsNote,
} from '../lib/family';
import { relationTo } from '../lib/relation';
import { readGender } from '../lib/treeData';
import type { Gender, Kind, Person, PersonFields, Tree } from '../types';
import { useUi } from '../ui';
import Editable from './Editable';
import { Avatar, Gallery, PhotoViewer, useAddPhotos } from './Photos';

interface Props {
  tree: Tree;
  person: Person;
  beside: { left: number; right: number; top: number }; // the family the popup shouldn't cover, on screen
  area: Size; // the space the popup must stay inside
  onClose: () => void;
  onJump: (personId: string) => void; // opens a relative instead
  canEdit: boolean;
  viewer: string | null; // who the tree is arranged around, if anyone
}

type Part = 'nickname' | 'years' | 'birthplace' | 'home' | 'work' | 'bio';

// A person's profile. Viewers and editors see the same page; for editors the text can be
// typed over, and chips underneath offer whatever is still missing.
export default function PersonPopup({ tree, person: p, beside, area, onClose, onJump, canEdit, viewer }: Props) {
  const ui = useUi();
  const ref = useRef<HTMLElement>(null);
  const [height, setHeight] = useState(0);
  const [opened, setOpened] = useState<Part | null>(null); // a part kept on show while it's being filled in
  const [viewing, setViewing] = useState(false); // the main picture, enlarged
  const photos = useAddPhotos(p);
  const relation = useMemo(() => viewer && relationTo(tree, viewer, p.id), [tree, viewer, p.id]);
  const startsBlank = useRef(canEdit && !fullName(p, tree)).current;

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
    nickname: Boolean(p.nickname), years: Boolean(p.born || p.died), birthplace: Boolean(p.birthplace), home: Boolean(p.residence), work: Boolean(p.occupation), bio: Boolean(p.bio),
  };
  const shows = (part: Part) => filled[part] || (canEdit && opened === part);
  // Keeps a part open while focus is inside it, so emptying it doesn't make it vanish mid-edit. Switching to another app,
  // to copy something, also counts as leaving, but the field is still the active one and gets focus again on return.
  const holding = (part: Part) => canEdit ? {
    onFocus: () => setOpened(part),
    onBlur: (e: FocusEvent<HTMLElement>) => { if (document.activeElement !== e.target && !e.currentTarget.contains(e.relatedTarget)) setOpened(null); },
  } : {};
  const chips = ([['nickname', 'Nickname'], ['years', 'Years'], ['birthplace', 'Birthplace'], ['home', p.died ? 'Lived in' : 'Lives in'], ['work', 'Occupation'], ['bio', 'Bio']] as [Part, string][])
    .filter(([part]) => !shows(part));

  // One piece of text: editable for editors, plain for viewers.
  const text = (label: string, value: string, placeholder: string, onSave: (v: string) => void, extra: Partial<Parameters<typeof Editable>[0]> = {}): ReactNode =>
    canEdit
      ? <Editable label={label} value={value} placeholder={placeholder} onSave={onSave} {...extra} />
      : value && <span className={extra.className}>{value}</span>;

  const note = canEdit ? yearsNote(tree, p.id) : null;
  const isLoose = tree.people.length > 1 && !tree.links.some(l => l.from === p.id || l.to === p.id);

  return (
    <section ref={ref} className="popup" role="dialog" aria-label={displayName(p, tree)} tabIndex={-1}
      style={{ '--x': `${x}px`, '--y': `${y}px`, width: POPUP_WIDTH } as CSSProperties}>
      <button className="close" aria-label="Close" onClick={onClose}><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" /></svg></button>

      <div className="hero">
        {canEdit && !p.photos.length
          ? (
            <button className="add-portrait" onClick={photos.pick} disabled={photos.busy} aria-label="Add a photo">
              <Avatar person={p} /><span>{photos.busy ? 'Adding…' : 'Add photo'}</span>
            </button>
          )
          : p.photos.length ? (
            <button className="portrait" onClick={() => setViewing(true)} aria-label="View main picture"><Avatar person={p} /></button>
          ) : <Avatar person={p} />}
        {canEdit && !p.photos.length && shortName(p) && <button className="chip edit-look" onClick={() => ui.openDialog({ type: 'look', personId: p.id })}>Edit look</button>}
        {/* Two fields, so nobody has to guess which part is the surname. Side by side they read as one name. */}
        <h2 className="name">{canEdit
          ? (tree.lastFirst ? ['last', 'first'] as const : ['first', 'last'] as const).map((part, i) => (
            <Editable key={part} fit label={part === 'first' ? 'Given names' : 'Surname'} placeholder={part === 'first' ? 'Given names' : 'Surname'}
              value={p[part]} autoFocus={startsBlank && i === 0} onSave={v => save({ [part]: v })} />
          ))
          : displayName(p, tree)}</h2>
        {relation && <div className="relation">{relation}</div>}
        {canEdit && <RoleQuestion tree={tree} person={p} onPick={gender => save(readGender(gender))} />}
        {shows('work') && <div className="work" {...holding('work')}>{text('Occupation', p.occupation, 'What do they do?', v => save({ occupation: v }), { autoFocus: !filled.work })}</div>}
      </div>

      {(shows('nickname') || shows('years') || shows('birthplace') || shows('home')) && (
        <dl>
          {shows('nickname') && (
            <div {...holding('nickname')}><dt>Known as</dt><dd>
              {text('Nickname', p.nickname ?? '', 'Separate several with commas', v => save({ nickname: v }), { autoFocus: !filled.nickname })}
            </dd></div>
          )}
          {shows('years') && (
            <div {...holding('years')}><dt>Years</dt><dd className="years">
              {text('Birth year', p.born ? String(p.born) : '', 'Born', saveYear('born'), { className: 'year', onLeave: true, autoFocus: !filled.years }) || '?'}
              <span aria-hidden="true">–</span>
              {/* Left blank, it means they're living. */}
              {text('Year of death, blank if living', p.died ? String(p.died) : '', 'present', saveYear('died'), { className: 'year', onLeave: true }) || 'present'}
            </dd></div>
          )}
          {shows('birthplace') && (
            <div {...holding('birthplace')}><dt>Born in</dt><dd>
              {text('Birthplace', p.birthplace, 'Town or city', v => save({ birthplace: v }), { autoFocus: !filled.birthplace })}
            </dd></div>
          )}
          {shows('home') && (
            <div {...holding('home')}><dt>{p.died ? 'Lived in' : 'Lives in'}</dt><dd>
              {text('Home', p.residence, 'Town or city', v => save({ residence: v }), { autoFocus: !filled.home })}
            </dd></div>
          )}
        </dl>
      )}

      <Relatives tree={tree} person={p} onJump={onJump} />
      {note && <p className="hint years-note">{note} Worth a check?</p>}

      {shows('bio') && (
        <div className="bio" {...holding('bio')}>
          {text('Bio', p.bio, 'What should the family remember about them?', v => save({ bio: v }), { multiline: true, autoFocus: !filled.bio })}
        </div>
      )}
      {viewing && p.photos.length > 0 && <PhotoViewer name={displayName(p, tree)} person={p} canEdit={canEdit} onClose={() => setViewing(false)} />}
      {p.photos.length > (canEdit ? 0 : 1) && <Gallery name={displayName(p, tree)} person={p} canEdit={canEdit} adding={photos} />}
      {!canEdit && !Object.values(filled).some(Boolean) && !p.photos.length && <p className="hint">Nothing has been added about them yet.</p>}

      {canEdit && (
        <>
          {photos.dialog}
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
          <MoreOptions tree={tree} person={p} onDeleted={onClose} />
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
  const roles = ROLE_NAMES.filter(r => ROLES[r].kind === kind); // the neutral word means nonbinary
  return (
    <div className="role" role="group" aria-label="Relationship">
      {shortName(other) && <span>{shortName(other)}’s</span>}
      {roles.map(r => <button key={r} className="chip" onClick={() => onPick(ROLES[r].gender ?? 'nonbinary')}>{r}</button>)}
    </div>
  );
}

const FAMILY: [Kind, string, string][] = [['parent', 'Parent', 'Parents'], ['spouse', 'Partner', 'Partners'], ['sibling', 'Sibling', 'Siblings'], ['child', 'Child', 'Children']];

// Close family, to jump to: in a big tree they can be a long way apart.
function Relatives({ tree, person: p, onJump }: { tree: Tree; person: Person; onJump: (personId: string) => void }) {
  const all = relativesOf(tree, p.id);
  const groups = FAMILY.filter(([kind]) => all[kind].length);
  if (!groups.length) return null;
  return (
    <dl className="relatives">
      {groups.map(([kind, one, many]) => (
        <div key={kind}><dt>{all[kind].length === 1 ? one : many}</dt><dd>
          {all[kind].map(r => (
            <button key={r.id} aria-label={`Go to ${displayName(r, tree)}, ${roleName(kind, r)}`} title={displayName(r, tree)} onClick={() => onJump(r.id)}>
              {shortName(r) || 'Unnamed'}
            </button>
          ))}
        </dd></div>
      ))}
    </dl>
  );
}

const REMOVABLE = ['parent', 'spouse', 'child'] as const; // siblings come from shared parents, so there's no link to remove

const GENDERS: [Gender, string][] = [['female', 'Female'], ['male', 'Male']];

function MoreOptions({ tree, person: p, onDeleted }: { tree: Tree; person: Person; onDeleted: () => void }) {
  const ui = useUi();
  function remove() {
    let left = false;
    ui.changeWithUndo(t => { left = deletePerson(t, p.id); },
      () => (left ? `${displayName(p, tree)} deleted. A blank card keeps their relatives connected.` : `${displayName(p, tree)} deleted`));
    onDeleted();
  }
  const setGender = (typed: string) => ui.edit(t => updatePerson(t, p.id, readGender(typed)));
  const all = relativesOf(tree, p.id);
  const relatives = REMOVABLE.flatMap(kind => all[kind].map(relative => ({ kind, relative })));
  return (
    <details className="more">
      <summary>More options</summary>
      <dl>
        <div><dt>Linked to</dt><dd className="chips">
          {relatives.map(({ kind, relative }) => {
            const role = roleName(kind, relative), name = displayName(relative, tree);
            return (
              <span key={relative.id} className="chip link-chip">
                {shortName(relative) || name}<small>{role}</small>
                <button title="Unlink" aria-label={`Unlink ${name} as ${role}`}
                  onClick={() => ui.changeWithUndo(t => removeRelationship(t, p.id, kind, relative.id), () => `${name} unlinked`)}>
                  <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" /></svg>
                </button>
              </span>
            );
          })}
          {tree.people.length > 1 && <button className="chip" onClick={() => ui.openDialog({ type: 'connect', personId: p.id })}>+ Link someone</button>}
        </dd></div>
        <div><dt>Names</dt><dd className="choices" role="group" aria-label="Name order for everyone">
          {[false, true].map(last => (
            <button key={String(last)} aria-pressed={Boolean(tree.lastFirst) === last}
              onClick={() => ui.edit(t => { if (last) t.lastFirst = true; else delete t.lastFirst; })}>{last ? 'Surname first' : 'Given first'}</button>
          ))}
          <small>Changes every name in the tree</small>
        </dd></div>
        <div><dt>Gender</dt><dd className="choices" role="group" aria-label="Gender">
          {GENDERS.map(([value, label]) => (
            <button key={value} aria-pressed={p.gender === value} onClick={() => setGender(p.gender === value ? '' : value)}>{label}</button>
          ))}
          <Editable className="own-gender" label="Another gender" placeholder="Your own" value={p.genderLabel} onSave={setGender} />
        </dd></div>
      </dl>
      <button className="delete" onClick={remove}>Delete {shortName(p) || 'this person'}</button>
    </details>
  );
}
