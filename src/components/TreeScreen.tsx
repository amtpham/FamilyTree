import { type CSSProperties, type MouseEvent, type PointerEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type Camera, clamp, COMFORTABLE, fit, frame, open, roomBeside, type Size, zoomAt } from '../lib/camera';
import { addPerson, addRelative, arrangeSiblings, displayName, findPerson, fullName, isBlank, lifespan, movePerson, parentsOf, partnersOf, siblingsOf } from '../lib/family';
import { type Layout, layoutTree, type Point } from '../lib/layout';
import { bestConnected, focusBox, handleScale, handlesFor, SPOT_LABEL, type Spot, type Target, targetAt } from '../lib/placement';
import type { Tree } from '../types';
import { useTheme } from '../theme';
import { errorText, useUi } from '../ui';
import { Avatar } from './Photos';
import PersonPopup from './PersonPopup';

interface Props {
  tree: Tree;
  selected: string | null;
  finds: number; // goes up each time someone is looked up by search
  onSelect: (id: string | null) => void;
  canEdit: boolean;
  home?: string; // name of whoever the tree belongs to, to start the view from them
}

// Someone being dragged into place. A null id means a new person.
interface Carry { id: string | null; x: number; y: number; target: Target | null; problem?: string }
interface Drag { active: boolean; moved: boolean; px: number; py: number; x: number; y: number; carry?: { id: string | null }; hold?: ReturnType<typeof setTimeout> }

const GLIDE_MS = 380;
const sizeOf = (el: HTMLElement): Size => ({ width: el.clientWidth, height: el.clientHeight });

export default function TreeScreen({ tree, selected, finds, onSelect, canEdit, home }: Props) {
  const ui = useUi();
  const theme = useTheme();
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const previous = useRef<{ layout: Layout; selected: string | null; finds: number; isEmpty: boolean } | null>(null);
  const moved = useRef<string | null>(null); // who was just dragged somewhere else
  const [camera, setCamera] = useState<Camera | null>(null);
  const [dragging, setDragging] = useState(false);
  const [carry, setCarry] = useState<Carry | null>(null);
  const [tip, setTip] = useState(() => !rememberTip());
  const [glide, setGlide] = useState(0); // counts glides; 0 means nothing is gliding
  const layout = useMemo(() => layoutTree(tree), [tree]);
  const { pos, generation, W, H, bounds, paths, looseAt } = layout;
  const isEmpty = tree.people.length === 0;
  const only = tree.people.length === 1 ? tree.people[0].id : null;

  function openingView(): Camera {
    const stage = sizeOf(stageRef.current!);
    const owner = tree.people.find(p => home && fullName(p) === home)?.id ?? (home ? tree.people[0]?.id : bestConnected(tree));
    if (!owner) return fit(stage, bounds);
    const family = focusBox(tree, layout, owner, COMFORTABLE, false, stage.width - 32);
    return open(stage, bounds, family);
  }
  // Zooms in first if the cards are too small to read.
  function bring(cam: Camera, id: string, withPopup: boolean): Camera {
    const stage = sizeOf(stageRef.current!);
    const near = cam.k < COMFORTABLE - 0.1 ? { k: 0.9, x: stage.width / 2 - pos[id].x * 0.9, y: stage.height / 2 - pos[id].y * 0.9 } : cam;
    return frame(near, stage, focusBox(tree, layout, id, near.k, canEdit, roomBeside(stage)), withPopup);
  }

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { layout, selected, finds, isEmpty };
    const chosenNow = selected !== null && pos[selected] !== undefined;
    const refocus = chosenNow && (before?.selected !== selected || before.finds !== finds);
    const rearranged = before !== null && before.layout !== layout && (
      Object.keys(before.layout.pos).length !== tree.people.length
      || tree.people.some(({ id }) => before.layout.pos[id]?.x !== pos[id].x || before.layout.pos[id]?.y !== pos[id].y));
    if (before && !before.isEmpty && !refocus && !rearranged) return;

    // While the tree rearranges, hold the selected card still, or failing that, as many cards as possible.
    const stayed = before ? tree.people.map(p => p.id).filter(id => id !== moved.current && before.layout.pos[id]) : [];
    const anchor = before && [before.selected, selected].find(id => id && stayed.includes(id));
    const median = (axis: 'x' | 'y') => {
      const shifts = (anchor ? [anchor] : stayed).map(id => before!.layout.pos[id][axis] - pos[id][axis]).sort((a, b) => a - b);
      return shifts[shifts.length >> 1] ?? 0;
    };
    const dx = median('x'), dy = median('y');
    moved.current = null;
    setCamera(cam => {
      let next = cam;
      if (!cam || !before || before.isEmpty) next = openingView();
      else next = { ...cam, x: cam.x + dx * cam.k, y: cam.y + dy * cam.k };
      return next && refocus ? bring(next, selected!, true) : next;
    });
    if (before) setGlide(n => n + 1);
  }, [layout, selected, finds, isEmpty]);

  useEffect(() => {
    if (!glide) return;
    const timer = setTimeout(() => setGlide(0), GLIDE_MS);
    return () => clearTimeout(timer);
  }, [glide]);

  // Attached by hand because React's wheel listener can't call preventDefault.
  useEffect(() => {
    const stage = stageRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = stage.getBoundingClientRect();
      setGlide(0);
      setCamera(c => c && zoomAt(c, Math.exp(-clamp(e.deltaY, -100, 100) * 0.002), e.clientX - box.left, e.clientY - box.top));
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    const refit = () => {
      const whole = openingView();
      setCamera(selected && pos[selected] ? bring(whole, selected, true) : whole);
    };
    window.addEventListener('resize', refit);
    return () => window.removeEventListener('resize', refit);
  });

  const zoom = (factor: number) => {
    const { width, height } = sizeOf(stageRef.current!);
    setGlide(n => n + 1);
    setCamera(c => c && zoomAt(c, factor, width / 2, height / 2));
  };

  // ---------- adding people ----------
  // Adds a blank person in a spot next to `id`, and opens them.
  function place(id: string, spot: Spot, otherParentId?: string) {
    try {
      let added = { id: '', parentOf: [] as string[] };
      ui.changeWithUndo(t => { added = addRelative(t, id, spot, { otherParentId }); }, () => (
        spot === 'parent' && added.parentOf.length > 1 ? `Parent added for ${added.parentOf.join(' and ')}` : `${SPOT_LABEL[spot]} added`));
      onSelect(added.id);
    } catch (err) { ui.notify(errorText(err)); }
  }
  // Applies a drop to `t`. Throws, with the reason, if they can't go there.
  function applyMove(t: Tree, id: string, { id: targetId, spot, otherParentId }: Target) {
    if (spot !== 'before' && spot !== 'after') return movePerson(t, id, targetId, spot, otherParentId);
    const across = (a: string, b: string) => pos[a].x - pos[b].x;
    const was = [id, ...siblingsOf(tree, id)].sort(across), order = was.filter(s => s !== id);
    order.splice(order.indexOf(targetId) + (spot === 'after' ? 1 : 0), 0, id);
    const name = displayName(findPerson(tree, id)!);
    if (order.join() === was.join()) throw new Error(`${name} is already here`);
    arrangeSiblings(t, order);
    // Couples sit between both their families, which can outweigh the order asked for.
    const after = layoutTree(t).pos;
    if ((after[id].x < after[targetId].x) !== (spot === 'before')) throw new Error(`${name} stays on this side, near their partner’s family`);
  }
  function move(id: string, target: Target) {
    moved.current = id;
    try { ui.changeWithUndo(t => applyMove(t, id, target), () => `${displayName(findPerson(tree, id)!)} moved`); }
    catch (err) { moved.current = null; ui.notify(errorText(err)); }
  }
  // Where the carried person would land, and why not if they can't.
  function carryTo(id: string | null, x: number, y: number, cam: Camera, last: Carry | null): Carry {
    const target = targetAt(tree, layout, id, (x - cam.x) / cam.k, (y - cam.y) / cam.k);
    const same = target && last?.target && target.id === last.target.id && target.spot === last.target.spot && target.otherParentId === last.target.otherParentId;
    if (same) return { ...last, x, y };
    let problem: string | undefined;
    if (target && id) {
      try { applyMove(structuredClone(tree), id, target); } catch (err) { problem = errorText(err); }
    }
    return { id, x, y, target, problem };
  }
  function addAlone() {
    let id = '';
    ui.changeWithUndo(t => { id = addPerson(t, {}); }, () => 'Person added');
    onSelect(id);
  }

  // ---------- pointer: drag the background to pan, or drag someone into place ----------
  // Dragging starts only after a few pixels, so clicks still work. On touch screens a swipe always pans,
  // and people are picked up by pressing and holding.
  function onPointerDown(e: PointerEvent) {
    drag.current = null;
    const on = (selector: string) => (e.target as Element).closest<HTMLElement>(selector);
    if (!camera || e.button !== 0 || on('.zoom, .blank-stage, .tip')) return;
    const card = canEdit && !only ? on('[data-person]') : null, lifted = card ? { id: card.dataset.person! } : undefined;
    const touch = e.pointerType === 'touch', { clientX, clientY, pointerId } = e;
    drag.current = {
      active: true, moved: false, px: e.clientX, py: e.clientY, x: camera.x, y: camera.y,
      carry: on('.add-someone') ? { id: null } : touch ? undefined : lifted,
    };
    if (touch && lifted) {
      const d = drag.current;
      d.hold = setTimeout(() => {
        if (!d.active || d.moved) return;
        d.moved = true;
        d.carry = lifted;
        const stage = stageRef.current!, at = stage.getBoundingClientRect();
        stage.setPointerCapture(pointerId);
        setDragging(true);
        setCarry(carryTo(lifted.id, clientX - at.left, clientY - at.top, camera, null));
      }, 350);
    }
  }
  function onPointerMove(e: PointerEvent) {
    const d = drag.current;
    if (!d?.active || !camera) return;
    const dx = e.clientX - d.px, dy = e.clientY - d.py;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
      setGlide(0);
      if (d.carry?.id) hideTip();
    }
    if (d.carry) {
      const stage = stageRef.current!.getBoundingClientRect();
      const x = e.clientX - stage.left, y = e.clientY - stage.top;
      const id = d.carry.id;
      setCarry(c => carryTo(id, x, y, camera, c));
    } else setCamera(c => c && { ...c, x: d.x + dx, y: d.y + dy });
  }
  function hideTip() { setTip(false); rememberTip(true); }
  function endDrag() {
    if (drag.current) { drag.current.active = false; clearTimeout(drag.current.hold); }
    setDragging(false);
    setCarry(null);
  }
  function onPointerUp() {
    if (carry?.problem) ui.notify(`${carry.problem}.`.replace('..', '.'));
    else if (carry?.id && carry.target) move(carry.id, carry.target);
    else if (carry?.target) place(carry.target.id, carry.target.spot as Spot, carry.target.otherParentId);
    else if (carry && !carry.id) addAlone();
    endDrag();
  }
  function onClickCapture(e: MouseEvent) {
    if (drag.current?.moved) { e.stopPropagation(); drag.current = null; } // end of a drag, not a click
    else if (e.target === stageRef.current || (e.target as Element).classList.contains('world')) onSelect(null);
  }

  // Holding someone near the edge scrolls the tree, so they can be taken further than one screen.
  useEffect(() => {
    if (!carry || !camera) return;
    const { width, height } = sizeOf(stageRef.current!);
    const push = (at: number, size: number) => (at < 48 ? 9 : at > size - 48 ? -9 : 0);
    const dx = push(carry.x, width), dy = push(carry.y, height);
    if (!dx && !dy || carry.id === null && carry.y > height - 90) return; // a new person starts out at the edge
    const frameId = requestAnimationFrame(() => {
      const next = { ...camera, x: clamp(camera.x + dx, 100 - bounds.right * camera.k, width - 100), y: clamp(camera.y + dy, 100 - bounds.bottom * camera.k, height - 100) };
      if (next.x === camera.x && next.y === camera.y) return;
      setCamera(next);
      setCarry(c => c && carryTo(c.id, c.x, c.y, next, null));
    });
    return () => cancelAnimationFrame(frameId);
  });

  // Rings run from dark (oldest generation) to light (youngest). Unconnected people stay grey.
  const youngest = Math.max(1, ...Object.values(generation));
  const mix = (from: string, to: string, t: number) => `color-mix(in var(--gen-path, oklab), var(${to}) ${Math.round(t * 100)}%, var(${from}))`;
  const ringColor = (id: string) => {
    if (!(id in generation)) return 'var(--gen-none)';
    const t = generation[id] / youngest;
    if (theme !== 'hearth') return mix('--gen-oldest', '--gen-youngest', t);
    // Hearth passes through honey a third of the way along; a straight blend turns khaki there.
    return t < 1 / 3 ? mix('--gen-oldest', '--gen-second', t * 3) : mix('--gen-second', '--gen-youngest', (t * 3 - 1) / 2);
  };

  function close() {
    stageRef.current?.querySelector<HTMLElement>('.card.selected')?.focus({ preventScroll: true });
    onSelect(null);
  }
  const chosen = findPerson(tree, selected);
  const handlesOn = canEdit && !carry ? chosen?.id ?? only : null;
  const stageSize = stageRef.current && sizeOf(stageRef.current);
  const box = chosen && camera && stageSize ? focusBox(tree, layout, chosen.id, camera.k, canEdit, roomBeside(stageSize)) : null;
  const target = carry?.target;
  const carried = findPerson(tree, carry?.id ?? null);

  return (
    <main className="tree" onKeyDown={e => { if (e.key === 'Escape' && selected && !(e.target as Element).closest('dialog, .sorting')) close(); }}>
      <div ref={stageRef} className={['stage', dragging && 'dragging', glide && 'gliding'].filter(Boolean).join(' ')} onClickCapture={onClickCapture}
        style={camera ? { '--pan-x': `${camera.x}px`, '--pan-y': `${camera.y}px` } as CSSProperties : undefined}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
        onPointerCancel={endDrag} onPointerLeave={endDrag}
        onContextMenu={e => { if (drag.current?.active) e.preventDefault(); /* press-and-hold means pick up */ }}>
        <div className={['world', glide && 'glide', camera && camera.k < 0.36 ? 'tiny' : camera && camera.k < 0.62 && 'far'].filter(Boolean).join(' ')}
          style={camera ? { transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.k})`, '--inv': handleScale(camera.k) } as CSSProperties : undefined}>
          <svg aria-hidden="true">
            <g>
              {/* `d` as a style too, because only CSS can animate it. */}
              {paths.map(({ id, d: straight, kind, from, to }) => {
                const d = theme === 'orchard' && kind === 'child' ? branch(from, to) : straight;
                return <path key={theme + id} d={d} className={kind} style={{ d: `path("${d}")` } as CSSProperties} />;
              })}
              {theme === 'starlight' && paths.filter(l => l.kind === 'child').map(l => {
                const { x, y } = l.to; // a star where each line reaches someone
                return <path key={`star-${l.id}`} className="star" d={`M${x} ${y - 21}q1.500 8.500 10 10q-8.500 1.500 -10 10q-1.500 -8.500 -10 -10q8.500 -1.500 10 -10`} />;
              })}
              {theme === 'orchard' && tree.people.map(p => p.id).filter(id => paths.some(l => l.id === `child-${id}`)).map(id => (
                <path key={`leaf-${id}`} className="leaf" d={`M${pos[id].x} ${pos[id].y - 8}q4 -17 21 -15q-2 16 -21 15M${pos[id].x} ${pos[id].y - 14}q-15 -1 -17 -14q15 0 17 14`} />
              ))}
            </g>
          </svg>
          {looseAt && <p className="loose" style={{ transform: `translate(${looseAt.x}px, ${looseAt.y}px)` }}>Not connected yet</p>}
          {tree.people.map(p => {
            const classes = ['card', isBlank(p) && 'blank', fullName(p).length > 14 && 'long', p.id === selected && 'selected', p.id === target?.id && (carry?.problem ? 'target refused' : 'target'), p.id === carry?.id && 'lifted'];
            return (
              <div key={p.id} className="slot" style={{ width: W, height: H, transform: `translate(${pos[p.id].x - W / 2}px, ${pos[p.id].y}px)` }}>
                <button className={classes.filter(Boolean).join(' ')} aria-pressed={p.id === selected} aria-label={[displayName(p), lifespan(p)].filter(Boolean).join(', ')}
                  data-person={p.id} style={{ '--ring': ringColor(p.id) } as CSSProperties}
                  onClick={() => onSelect(p.id)}
                  onFocus={e => { if (e.target.matches(':focus-visible')) setCamera(c => c && bring(c, p.id, false)); }}>
                  <Avatar person={p} />
                  <span className="card-text"><strong>{fullName(p)}</strong><small>{lifespan(p)}</small></span>
                </button>
              </div>
            );
          })}
          {handlesOn && camera && handlesFor(tree, layout, handlesOn, camera.k).map(h => (
            <button key={handlesOn + h.key} className="handle"
              style={{ left: h.x, top: h.y }} title={`Add ${SPOT_LABEL[h.spot].toLowerCase()}`}
              aria-label={`Add ${SPOT_LABEL[h.spot].toLowerCase()}${h.otherParentId ? ` with ${displayName(findPerson(tree, h.otherParentId)!)}` : ''}`}
              onClick={() => place(handlesOn, h.spot, h.otherParentId)}>
              <Plus />{SPOT_LABEL[h.spot]}
            </button>
          ))}
        </div>
        {carry && (
          <div className="ghost" style={{ left: carry.x, top: carry.y }}>
            {carried ? <Avatar person={carried} /> : <span className="avatar empty" />}
            <span className={carry.problem ? 'ghost-hint refused' : 'ghost-hint'}>{carry.problem ?? (target ? describe(tree, carry.id, target) : 'Drop next to a relative')}</span>
          </div>
        )}
        {isEmpty && (
          <div className="blank-stage">
            <h2>{canEdit ? 'Who’s first?' : 'This tree is empty'}</h2>
            {canEdit && <p>Start with anyone, then grow the tree from there.</p>}
            {canEdit && <button className="btn primary" onClick={addAlone}>Add the first person</button>}
          </div>
        )}
        {canEdit && only && !selected && <p className="welcome">This is the start of your tree. Add a parent, partner or child to grow it.</p>}
        {canEdit && tip && !selected && !carry && tree.people.length > 2 && (
          <p className="tip">
            <span className="for-mouse">Drag anyone to move them within the family.</span>
            <span className="for-touch">Press and hold anyone to move them.</span>
            <button onClick={hideTip}>Got it</button>
          </p>
        )}
        {!isEmpty && (
          <div className="zoom">
            <button className="btn" aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}>−</button>
            <button className="btn" aria-label="Zoom in" onClick={() => zoom(1.25)}>+</button>
            <button className="btn" aria-label="Fit tree to screen" onClick={() => { setGlide(n => n + 1); setCamera(fit(sizeOf(stageRef.current!), bounds)); }}>Fit</button>
          </div>
        )}
        {canEdit && !isEmpty && !only && (
          <button className="add-someone" onClick={addAlone} title="Drag onto the tree, or click to place later">
            <span className="avatar empty"><Plus /></span>
            <span>Add someone<small>Drag next to a relative</small></span>
          </button>
        )}
      </div>
      {chosen && !carry && box && camera && stageSize && (
        <PersonPopup key={chosen.id} tree={tree} person={chosen} canEdit={canEdit} onClose={close} area={stageSize}
          beside={{ left: camera.x + box.left * camera.k, right: camera.x + box.right * camera.k, top: camera.y + pos[chosen.id].y * camera.k }} />
      )}
    </main>
  );
}

// One smooth limb instead of right angles. It drops clear of the parents' cards before it bends.
function branch(from: Point, to: Point) {
  const clear = Math.min(from.y + 84, to.y - 60), middle = (clear + to.y) / 2;
  return `M${from.x} ${from.y}V${clear}C${from.x} ${middle + 14} ${to.x} ${middle - 14} ${to.x} ${to.y}`;
}

// What dropping someone here will do, in words.
function describe(tree: Tree, carried: string | null, { id, spot, otherParentId }: Target) {
  const name = (who: string) => displayName(findPerson(tree, who)!);
  if (spot === 'before') return `Left of ${name(id)}`;
  if (spot === 'after') return `Right of ${name(id)}`;
  const leaves = carried && parentsOf(tree, carried).length > 0 && (spot === 'child' || spot === 'sibling' && parentsOf(tree, id).length > 0);
  const others = spot === 'child' && otherParentId && partnersOf(tree, id).includes(otherParentId) ? ` and ${name(otherParentId)}` : '';
  return `${leaves ? `Move to ${SPOT_LABEL[spot].toLowerCase()}` : SPOT_LABEL[spot]} of ${name(id)}${others}`;
}

// The dragging tip is shown until it's dismissed or someone is dragged, then never again in this browser.
function rememberTip(seen?: boolean) {
  const key = 'family-tree-drag-tip';
  try {
    if (seen) localStorage.setItem(key, 'seen');
    return localStorage.getItem(key) === 'seen';
  } catch { return false; }
}

const Plus = () => <svg className="plus" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.500v9M1.500 6h9" /></svg>;
