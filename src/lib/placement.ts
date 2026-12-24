// Where new people can go. A spot around a card *is* the relationship:
// above = parent, beside = partner, below = child, top corner = sibling. No DOM.
import type { FamilyData } from '../types';
import { childrenOf, parentsOf, partnersOf, siblingsOf } from './family';
import type { Layout } from './layout';

export type Spot = 'parent' | 'spouse' | 'child' | 'sibling';
export const SPOT_LABEL: Record<Spot, string> = { parent: 'Parent', spouse: 'Partner', child: 'Child', sibling: 'Sibling' };

export interface Handle {
  key: string;
  spot: Spot;
  x: number; // centre, in layout units
  y: number;
  labelled: boolean; // false where there's only room for a "+"
  otherParentId?: string;
}

// Handles stay a constant size on screen, down to this zoom.
export const handleScale = (k: number) => 1 / Math.max(k, 0.6);

// The "+" buttons around a card.
export function handlesFor(tree: FamilyData, layout: Layout, id: string, k: number): Handle[] {
  const { pos, W, H } = layout, me = pos[id], s = handleScale(k);
  const handles: Handle[] = [];
  if (parentsOf(tree, id).length < 2) handles.push({ key: 'parent', spot: 'parent', x: me.x, y: me.y - 24 * s, labelled: true });

  // With a partner, children hang from the couple, so each couple gets its own handle.
  const partners = partnersOf(tree, id);
  for (const other of partners.length ? partners : [undefined]) {
    const x = other && pos[other].y === me.y ? (me.x + pos[other].x) / 2 : me.x;
    handles.push({ key: `child-${other ?? ''}`, spot: 'child', x, y: me.y + H + 24 * s, labelled: true, otherParentId: other });
  }

  // Beside: whichever side is emptier.
  const crowding = (side: number) => {
    const near = Object.keys(pos).filter(o => {
      const dx = (pos[o].x - me.x) * side;
      return o !== id && Math.abs(pos[o].y - me.y) < H && dx > 0 && dx < W + 110 * s;
    });
    return near.some(o => partners.includes(o)) ? 2 : near.length ? 1 : 0;
  };
  const side = crowding(-1) < crowding(1) ? -1 : 1, free = crowding(side) === 0;
  handles.push({ key: 'spouse', spot: 'spouse', x: me.x + side * (W / 2 + (free ? 52 : 17) * s), y: me.y + H / 2, labelled: free });
  // Siblings share the line coming down from the parents, so they start up there, on the other corner.
  handles.push({ key: 'sibling', spot: 'sibling', x: me.x - side * 78 * s, y: me.y - 24 * s, labelled: true });
  return handles;
}

// 'before' and 'after' rearrange siblings instead of changing who they're related to.
export interface Target { id: string; spot: Spot | 'before' | 'after'; otherParentId?: string }

// Which card, and which side of it, a dragged person is being held next to.
export function targetAt(tree: FamilyData, { pos, W, H }: Layout, carried: string | null, x: number, y: number): Target | null {
  let best: Target | null = null, bestDistance = 1;
  const siblings = carried ? siblingsOf(tree, carried) : [];
  for (const { id } of tree.people) {
    if (id === carried) continue;
    const dx = x - pos[id].x, dy = y - (pos[id].y + H / 2);
    const distance = Math.max(Math.abs(dx) / (W / 2 + 60), Math.abs(dy) / (H / 2 + 60));
    if (distance >= bestDistance) continue;
    const beside = Math.abs(dx) > W / 2 - 30 && Math.abs(dy) < H / 2;
    const above: Spot = Math.abs(dx) > 60 || parentsOf(tree, id).length === 2 ? 'sibling' : 'parent';
    const spot = siblings.includes(id) && (beside || dy < 0) ? (dx < 0 ? 'before' : 'after') : beside ? 'spouse' : dy < 0 ? above : 'child';
    const gap = (other: string) => Math.abs((pos[id].x + pos[other].x) / 2 - x);
    const otherParentId = spot === 'child' ? partnersOf(tree, id).filter(p => p !== carried).sort((a, b) => gap(a) - gap(b))[0] : undefined;
    best = { id, spot, otherParentId };
    bestDistance = distance;
  }
  return best;
}

export interface Box { left: number; right: number; top: number; bottom: number }

// What should stay visible while someone's profile is open: their immediate family,
// or only their own card when the family is wider than `maxWidth`.
export function focusBox(tree: FamilyData, layout: Layout, id: string, k: number, canEdit: boolean, maxWidth: number): Box {
  const { pos, W, H } = layout, s = handleScale(k);
  const own: Box[] = [{ left: pos[id].x - W / 2, right: pos[id].x + W / 2, top: pos[id].y, bottom: pos[id].y + H }];
  if (canEdit) {
    for (const h of handlesFor(tree, layout, id, k)) {
      const w = (h.labelled ? 46 : 15) * s;
      own.push({ left: h.x - w, right: h.x + w, top: h.y - 16 * s, bottom: h.y + 16 * s });
    }
  }
  const family = [...parentsOf(tree, id), ...partnersOf(tree, id), ...childrenOf(tree, id)]
    .map(f => ({ left: pos[f].x - W / 2, right: pos[f].x + W / 2, top: pos[f].y, bottom: pos[f].y + H }));
  const around = (boxes: Box[]): Box => ({
    left: Math.min(...boxes.map(b => b.left)), right: Math.max(...boxes.map(b => b.right)),
    top: Math.min(...boxes.map(b => b.top)), bottom: Math.max(...boxes.map(b => b.bottom)),
  });
  const all = around([...own, ...family]);
  return (all.right - all.left) * k <= maxWidth ? all : around(own);
}
