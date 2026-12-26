import { type CSSProperties, type MouseEvent, type PointerEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type Camera, clamp, COMFORTABLE, fit, frame, roomBeside, type Size, zoomAt } from '../lib/camera';
import { addPerson, addRelative, arrangeSiblings, displayName, findPerson, fullName, isBlank, lifespan, movePerson, nicknamesOf, parentChoices, parentsOf, partnersOf, siblingsOf } from '../lib/family';
import { type Layout, layoutTree, type Path, shapeOf } from '../lib/layout';
import { familyBox, focusBox, handleScale, handlesFor, SPOT_LABEL, type Spot, type Target, targetAt } from '../lib/placement';
import type { Tree } from '../types';
import { errorText, useUi } from '../ui';
import { Avatar } from './Photos';
import PersonPopup from './PersonPopup';

interface Props {
  tree: Tree;
  selected: string | null;
  finds: number; // goes up each time someone is looked up by search
  onSelect: (id: string | null) => void;
  canEdit: boolean;
  viewer?: string | null; // who is looking, if they said: the tree is arranged around them, and opens on their family
}

// Someone being dragged into place. A null id means a new person.
interface Carry { id: string | null; x: number; y: number; target: Target | null; problem?: string }
interface Drag { active: boolean; moved: boolean; px: number; py: number; x: number; y: number; carry?: { id: string | null }; hold?: ReturnType<typeof setTimeout> }

const GLIDE_MS = 380;
const sizeOf = (el: HTMLElement): Size => ({ width: el.clientWidth, height: el.clientHeight });

export default function TreeScreen({ tree, selected, finds, onSelect, canEdit, viewer = null }: Props) {
  const ui = useUi();
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const previous = useRef<{ layout: Layout; selected: string | null; finds: number; isEmpty: boolean } | null>(null);
  const moved = useRef<string | null>(null); // who was just dragged somewhere else
  const [camera, setCamera] = useState<Camera | null>(null);
  const [dragging, setDragging] = useState(false);
  const [carry, setCarry] = useState<Carry | null>(null);
  const [tip, setTip] = useState(() => !rememberTip());
  const [glide, setGlide] = useState(0); // counts glides; 0 means nothing is gliding
  const shape = useMemo(() => shapeOf(tree), [tree]);
  const layout = useMemo(() => layoutTree(tree, viewer), [shape, viewer]);
  const { pos, generation, W, H, bounds, paths, looseAt } = layout;
  const families = useMemo(() => {
    const groups = new Map<string, Path[]>();
    for (const p of paths) if (p.kind === 'child') groups.set(p.family, [...(groups.get(p.family) ?? []), p]);
    return [...groups];
  }, [paths]);
  const line = ({ id, d }: Path, className: string) => <path key={className + id} d={d} className={className} style={{ d: `path("${d}")` } as CSSProperties} />;
  const isEmpty = tree.people.length === 0;
  const only = tree.people.length === 1 ? tree.people[0].id : null;

  // Where the tree opens: the viewer's own family, or everyone.
  const opening = () => fit(sizeOf(stageRef.current!), viewer && pos[viewer] ? familyBox(tree, layout, viewer) : bounds);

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
      if (!cam || !before || before.isEmpty) next = opening();
      else next = { ...cam, x: cam.x + dx * cam.k, y: cam.y + dy * cam.k };
      return next && refocus ? bring(next, selected!, true) : next;
    });
    if (before) setGlide(n => n + 1);
  }, [layout, selected, finds, isEmpty]);

  // Said who they are, or changed it.
  const lastViewer = useRef(viewer);
  useEffect(() => {
    if (lastViewer.current === viewer) return;
    lastViewer.current = viewer;
    setGlide(n => n + 1);
    setCamera(opening());
  });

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
      const start = opening();
      setCamera(selected && pos[selected] ? bring(start, selected, true) : start);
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
    if (spot === 'parent' && parentChoices(tree, id).length) return ui.openDialog({ type: 'parent', personId: id });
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
    // Seen through someone's eyes, their parents stand out of order among their siblings. Only the usual order is saved.
    const usual = viewer ? layoutTree(tree).pos : pos;
    const across = (a: string, b: string) => usual[a].x - usual[b].x;
    const was = [id, ...siblingsOf(tree, id)].sort(across), order = was.filter(s => s !== id);
    order.splice(order.indexOf(targetId) + (spot === 'after' ? 1 : 0), 0, id);
    const name = displayName(findPerson(tree, id)!, tree);
    if (order.join() === was.join()) throw new Error(`${name} is already here`);
    arrangeSiblings(t, order);
    // Couples sit between both their families, which can outweigh the order asked for.
    const stays = (at: Layout['pos']) => (at[id].x < at[targetId].x) !== (spot === 'before');
    if (viewer && stays(layoutTree(t, viewer).pos)) throw new Error('To put them here, set the start view to everyone');
    if (stays(layoutTree(t).pos)) throw new Error(`${name} stays on this side, near their partner’s family`);
  }
  function move(id: string, target: Target) {
    moved.current = id;
    try { ui.changeWithUndo(t => applyMove(t, id, target), () => `${displayName(findPerson(tree, id)!, tree)} moved`); }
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

  // Each generation has its own colour. Unconnected people stay grey.
  const youngest = Math.max(1, ...Object.values(generation));
  const mix = (from: string, to: string, t: number) => `color-mix(in oklch, var(${to}) ${Math.round(t * 100)}%, var(${from}))`;
  const ringColor = (id: string) => {
    if (!(id in generation)) return 'var(--gen-none)';
    const t = generation[id] / youngest;
    // Coral to honey, then through sage to blue.
    return t < 1 / 3 ? mix('--gen-first', '--gen-second', t * 3) : mix('--gen-second', '--gen-last', (t * 3 - 1) / 2);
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
              {/* A family's lines are drawn over a wider one in the background's colour, which leaves a small gap in any
                  line they cross, so it's clear the two don't join. `d` is a style too, because only CSS can animate it. */}
              {families.map(([family, lines]) => <g key={family}>{lines.map(p => line(p, 'gap'))}{lines.map(p => line(p, 'line'))}</g>)}
              {paths.filter(p => p.kind !== 'child').map(p => line(p, 'line'))}
          </svg>
          {looseAt && <p className="loose" style={{ transform: `translate(${looseAt.x}px, ${looseAt.y}px)` }}>Not connected yet</p>}
          {tree.people.map(p => {
            const classes = ['card', isBlank(p) && 'blank', fullName(p, tree).length > 14 && 'long', nicknamesOf(p) && 'known', nicknamesOf(p).length > 18 && 'many', p.id === selected && 'selected', p.id === target?.id && (carry?.problem ? 'target refused' : 'target'), p.id === carry?.id && 'lifted'];
            return (
              <div key={p.id} className="slot" style={{ width: W, height: H, transform: `translate(${pos[p.id].x - W / 2}px, ${pos[p.id].y}px)` }}>
                <button className={classes.filter(Boolean).join(' ')} aria-pressed={p.id === selected} aria-label={[displayName(p, tree), nicknamesOf(p), lifespan(p)].filter(Boolean).join(', ')}
                  data-person={p.id} style={{ '--ring': ringColor(p.id) } as CSSProperties}
                  onClick={() => onSelect(p.id)}
                  onFocus={e => { if (e.target.matches(':focus-visible')) setCamera(c => c && bring(c, p.id, false)); }}>
                  <Avatar person={p} />
                  <span className="card-text"><strong>{fullName(p, tree)}</strong><small className="nickname">{nicknamesOf(p)}</small><small>{lifespan(p)}</small></span>
                  {p.id === viewer && <span className="you">{p.died ? 'Start' : 'You'}</span>}
                </button>
              </div>
            );
          })}
          {handlesOn && camera && handlesFor(tree, layout, handlesOn, camera.k).map(h => (
            <button key={handlesOn + h.key} className="handle"
              style={{ left: h.x, top: h.y }} title={`Add ${SPOT_LABEL[h.spot].toLowerCase()}`}
              aria-label={`Add ${SPOT_LABEL[h.spot].toLowerCase()}${h.otherParentId ? ` with ${displayName(findPerson(tree, h.otherParentId)!, tree)}` : ''}`}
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
        <PersonPopup key={chosen.id} tree={tree} person={chosen} canEdit={canEdit} viewer={viewer && pos[viewer] ? viewer : null} onClose={close} onJump={onSelect} area={stageSize}
          beside={{ left: camera.x + box.left * camera.k, right: camera.x + box.right * camera.k, top: camera.y + pos[chosen.id].y * camera.k }} />
      )}
    </main>
  );
}

// What dropping someone here will do, in words.
function describe(tree: Tree, carried: string | null, { id, spot, otherParentId }: Target) {
  const name = (who: string) => displayName(findPerson(tree, who)!, tree);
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
