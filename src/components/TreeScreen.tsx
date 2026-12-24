import { type CSSProperties, type MouseEvent, type PointerEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { findPerson, fullName, lifespan } from '../lib/family';
import { type Layout, layoutTree, type Point } from '../lib/layout';
import type { Tree } from '../types';
import { useUi } from '../ui';
import { Avatar } from './Photos';
import PersonPopup from './PersonPopup';

interface Props {
  tree: Tree;
  selected: string | null;
  finds: number; // goes up each time someone is looked up by search
  onSelect: (id: string | null) => void;
  canEdit: boolean;
}

// ---------- camera: { x, y, k } maps a layout point p to screen p * k + (x, y) ----------
interface Camera { x: number; y: number; k: number }
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function fit(stage: HTMLElement, { left, right, top, bottom }: Layout['bounds']): Camera {
  const w = right - left, h = bottom - top;
  const k = clamp(Math.min((stage.clientWidth - 64) / (w || 1), (stage.clientHeight - 120) / (h || 1)), 0.2, 1);
  return { k, x: (stage.clientWidth - w * k) / 2 - left * k, y: Math.max(32, (stage.clientHeight - h * k) / 2 - 20) };
}
function zoomAt(cam: Camera, factor: number, cx: number, cy: number): Camera {
  const k = clamp(cam.k * factor, 0.2, 2);
  return { k, x: cx - (cx - cam.x) * k / cam.k, y: cy - (cy - cam.y) * k / cam.k };
}
// Pan just enough to bring a card on screen. If the tree is too small to read, zoom in on the card.
function reveal(cam: Camera, stage: HTMLElement, { W, H }: Layout, p: Point): Camera {
  const pad = 24, { k } = cam;
  const room = stage.clientWidth <= 760 ? stage.clientHeight / 2 : stage.clientHeight; // popup covers the bottom half on phones
  if (k < 0.5) return { k: 0.8, x: stage.clientWidth / 2 - p.x * 0.8, y: room / 2 - (p.y + H / 2) * 0.8 };
  const left = cam.x + (p.x - W / 2) * k, top = cam.y + p.y * k;
  const shift = (start: number, size: number, limit: number) =>
    start < pad ? pad - start : start + size > limit - pad ? limit - pad - start - size : 0;
  return { k, x: cam.x + shift(left, W * k, stage.clientWidth), y: cam.y + shift(top, H * k, room) };
}

export default function TreeScreen({ tree, selected, finds, onSelect, canEdit }: Props) {
  const ui = useUi();
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ active: boolean; moved: boolean; px: number; py: number; x: number; y: number } | null>(null);
  const previous = useRef<{ layout: Layout; selected: string | null; finds: number; isEmpty: boolean } | null>(null);
  const [camera, setCamera] = useState<Camera | null>(null);
  const [dragging, setDragging] = useState(false);
  const layout = useMemo(() => layoutTree(tree), [tree]);
  const { pos, generation, W, H, bounds, paths, looseTop } = layout;
  const isEmpty = tree.people.length === 0;

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { layout, selected, finds, isEmpty };
    const was = selected ? before?.layout.pos[selected] : undefined;
    const now = selected ? layout.pos[selected] : undefined;
    setCamera(cam => {
      const stage = stageRef.current!;
      let next = cam;
      if (!cam || before?.isEmpty !== false) next = fit(stage, layout.bounds);
      // Keep the selected card still on screen while the tree around it rearranges.
      else if (was && now) next = { ...cam, x: cam.x + (was.x - now.x) * cam.k, y: cam.y + (was.y - now.y) * cam.k };
      if (next && now && (!was || before?.selected !== selected || before.finds !== finds)) next = reveal(next, stage, layout, now);
      return next;
    });
  }, [layout, selected, finds, isEmpty]);

  // Attached by hand because React's wheel listener can't call preventDefault.
  useEffect(() => {
    const stage = stageRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = stage.getBoundingClientRect();
      setCamera(c => c && zoomAt(c, Math.exp(-clamp(e.deltaY, -100, 100) * 0.002), e.clientX - box.left, e.clientY - box.top));
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    const refit = () => {
      const stage = stageRef.current!, whole = fit(stage, layout.bounds);
      const card = selected ? layout.pos[selected] : undefined;
      setCamera(card ? reveal(whole, stage, layout, card) : whole);
    };
    window.addEventListener('resize', refit);
    return () => window.removeEventListener('resize', refit);
  }, [layout, selected]);

  const zoom = (factor: number) => setCamera(c => c && zoomAt(c, factor, stageRef.current!.clientWidth / 2, stageRef.current!.clientHeight / 2));

  // Drag to pan. Capture starts only once it is clearly a drag, so card clicks still work.
  function onPointerDown(e: PointerEvent) {
    drag.current = null;
    if (camera && e.button === 0 && !(e.target as Element).closest('.zoom, .stage-add, .blank')) {
      drag.current = { active: true, moved: false, px: e.clientX, py: e.clientY, x: camera.x, y: camera.y };
    }
  }
  function onPointerMove(e: PointerEvent) {
    const d = drag.current;
    if (!d?.active) return;
    const dx = e.clientX - d.px, dy = e.clientY - d.py;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
    }
    setCamera(c => c && { ...c, x: d.x + dx, y: d.y + dy });
  }
  function onPointerEnd() {
    if (drag.current) drag.current.active = false;
    setDragging(false);
  }
  function onClickCapture(e: MouseEvent) {
    if (drag.current?.moved) { e.stopPropagation(); drag.current = null; } // end of a pan, not a click
    else if (e.target === stageRef.current || (e.target as Element).classList.contains('world')) onSelect(null);
  }

  // Bars run from dark (oldest generation) to light (youngest). Unconnected people stay grey.
  const youngest = Math.max(1, ...Object.values(generation));
  const barColor = (id: string) => id in generation
    ? `color-mix(in oklab, var(--gen-youngest) ${Math.round(generation[id] / youngest * 100)}%, var(--gen-oldest))`
    : 'var(--gen-none)';

  function close() {
    stageRef.current?.querySelector<HTMLElement>('.card.selected')?.focus({ preventScroll: true });
    onSelect(null);
  }
  const chosen = findPerson(tree, selected);
  const at = chosen && pos[chosen.id];

  return (
    <main className="tree" onKeyDown={e => { if (e.key === 'Escape' && selected && !(e.target as Element).closest('dialog, .sorting')) close(); }}>
      <div ref={stageRef} className={dragging ? 'stage dragging' : 'stage'} onClickCapture={onClickCapture}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd} onPointerLeave={onPointerEnd}>
        <div className="world" style={camera ? { transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.k})` } : undefined}>
          <svg aria-hidden="true">
            {paths.map(({ d, kind }) => <path key={kind + d} d={d} className={kind} />)}
          </svg>
          {looseTop != null && <p className="loose" style={{ top: looseTop - 34 }}>Not connected yet</p>}
          {tree.people.map(p => (
            <button key={p.id} className={p.id === selected ? 'card selected' : 'card'} aria-pressed={p.id === selected}
              style={{
                left: pos[p.id].x - W / 2, top: pos[p.id].y, width: W, height: H,
                '--bar': barColor(p.id),
              } as CSSProperties}
              onClick={() => onSelect(p.id)}
              onFocus={e => { if (e.target.matches(':focus-visible')) setCamera(c => c && reveal(c, stageRef.current!, layout, pos[p.id])); }}>
              <Avatar person={p} />
              <span className="card-text"><strong>{fullName(p)}</strong><small>{lifespan(p)}</small></span>
            </button>
          ))}
        </div>
        {isEmpty ? (
          <div className="blank">
            <h2>{canEdit ? 'Who’s first?' : 'This tree is empty'}</h2>
            {canEdit && <p>Add yourself or anyone else, then build out from there.</p>}
            {canEdit && <button className="btn primary" onClick={() => ui.openDialog({ type: 'person' })}>Add the first person</button>}
          </div>
        ) : (
          <>
            <div className="zoom">
              <button className="btn" aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}>−</button>
              <button className="btn" aria-label="Zoom in" onClick={() => zoom(1.25)}>+</button>
              <button className="btn" aria-label="Fit tree to screen" onClick={() => setCamera(fit(stageRef.current!, bounds))}>Fit</button>
            </div>
            {canEdit && (
              <div className="stage-add">
                <button className="btn" onClick={() => ui.openDialog({ type: 'person' })}>Add member</button>
              </div>
            )}
          </>
        )}
      </div>
      {chosen && at && camera && stageRef.current && (
        <PersonPopup key={chosen.id} tree={tree} person={chosen} canEdit={canEdit} onClose={close}
          card={{
            left: camera.x + (at.x - W / 2) * camera.k,
            right: camera.x + (at.x + W / 2) * camera.k,
            top: camera.y + at.y * camera.k,
          }}
          area={{ width: stageRef.current.clientWidth, height: stageRef.current.clientHeight }} />
      )}
    </main>
  );
}
