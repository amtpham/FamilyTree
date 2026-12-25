import { displayName, person as personIn, updatePerson } from '../lib/family';
import type { LookPart, Person, Tree } from '../types';
import { useUi } from '../ui';
import Character, { LOOK_OPTIONS, lookOf } from './Character';
import { Dialog } from './Form';

// Changes someone's drawn character. Every choice shows straight away, on them and in the tree.
export default function LookDialog({ tree, person: p, onClose }: { tree: Tree; person: Person; onClose: () => void }) {
  const ui = useUi();
  const now = lookOf(p), isDrawn = Boolean(p.gender || p.look);
  const choose = (part: LookPart, option: string) =>
    ui.edit(t => updatePerson(t, p.id, { look: { ...personIn(t, p.id).look, [part]: option } }));

  return (
    <Dialog title={`${displayName(p, tree)}’s look`} onClose={onClose} wide>
      <div className="look">
        <div className="look-now"><span className="avatar"><Character person={p} /></span></div>
        <div className="look-parts">
          {LOOK_OPTIONS.map(({ part, label, options }) => (
            <div key={part} role="group" aria-label={label}>
              <h3>{label}</h3>
              <div className="look-options">
                {options.map(([option, name]) => (
                  <button key={option} type="button" className="avatar" aria-label={name} title={name}
                    aria-pressed={isDrawn && now[part] === option} onClick={() => choose(part, option)}>
                    <Character person={{ ...p, look: { ...p.look, [part]: option } }} view={part === 'hair' ? 'all' : part === 'clothes' ? 'clothes' : 'head'} />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="actions">
        {p.look && <button type="button" className="btn quiet extra" onClick={() => ui.edit(t => updatePerson(t, p.id, { look: undefined }))}>Reset</button>}
        <button type="button" className="btn primary" onClick={onClose}>Done</button>
      </div>
    </Dialog>
  );
}
