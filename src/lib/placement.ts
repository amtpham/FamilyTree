// Where new people can go. A spot around a card *is* the relationship:
// above = parent, beside = partner, below = child, top corner = sibling. No DOM.
import type { FamilyData } from '../types';
import { childrenOf, isPlaceholder, MAX_PARTNERS, parentsOf, partnersOf, person, siblingsOf } from './family';
import type { Layout } from './layout';

export type Spot = 'parent' | 'spouse' | 'child' | 'sibling';
export const SPOT_LABEL: Record<Spot, string> = { parent: 'Parent', spouse: 'Partner', child: 'Child', sibling: 'Sibling' };

export interface Handle {
  key: string;
  spot: Spot;
  x: number; // centre, in layout units
  y: number;
  otherParentId?: string;
}

// Handles stay a constant size on screen, down to this zoom.
export const handleScale = (k: number) => 1 / Math.max(k, 0.85);

// The "+" buttons around a card. They sit in the gaps between cards, so they never cover anyone.
export function handlesFor(tree: FamilyData, layout: Layout, id: string, k: number): Handle[] {
  const { pos, W, H } = layout, me = pos[id], s = handleScale(k), half = (W + 28) / 2;
  const above = me.y - 17 * s, below = me.y + H + 16 * s;
  const handles: Handle[] = [];
  if (parentsOf(tree, id).length < 2) handles.push({ key: 'parent', spot: 'parent', x: me.x, y: above });

  // With a partner, children hang from the couple, so each couple gets its own handle.
  const partners = partnersOf(tree, id);
  for (const other of partners.length ? partners : [undefined]) {
    const x = other && pos[other].y === me.y ? (me.x + pos[other].x) / 2 : me.x;
    handles.push({ key: `child-${other ?? ''}`, spot: 'child', x, y: below, otherParentId: other });
  }

  // Beside, on whichever side is emptier. With people on both sides, it moves down to a free spot below.
  const crowding = (side: number) => {
    const near = Object.keys(pos).filter(o => {
      const dx = (pos[o].x - me.x) * side;
      return o !== id && Math.abs(pos[o].y - me.y) < H && dx > 0 && dx < W + 90 * s;
    });
    return near.some(o => partners.includes(o)) ? 2 : near.length ? 1 : 0;
  };
  const side = crowding(-1) < crowding(1) ? -1 : 1;
  if (partners.length >= MAX_PARTNERS) { /* no room for another */ }
  else if (crowding(side) === 0) handles.push({ key: 'spouse', spot: 'spouse', x: me.x + side * (W / 2 + 48 * s), y: me.y + 44 });
  else {
    const taken = handles.filter(h => h.spot === 'child').map(h => h.x);
    const x = [me.x, me.x + side * half, me.x - side * half].find(at => taken.every(t => Math.abs(t - at) >= half - 1)) ?? me.x + side * 2 * half;
    handles.push({ key: 'spouse', spot: 'spouse', x, y: below });
  }
  // Siblings share the line coming down from the parents, so they start up there, on the other corner.
  handles.push({ key: 'sibling', spot: 'sibling', x: me.x - side * half, y: above });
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
    // In a gap between two cards, assume a sibling is being rearranged rather than married to the neighbour.
    const pull = siblings.includes(id) && Math.abs(dy) < H / 2 ? 0.7 : 1;
    const distance = pull * Math.max(Math.abs(dx) / (W / 2 + 60), Math.abs(dy) / (H / 2 + 60));
    if (distance >= bestDistance) continue;
    const beside = Math.abs(dx) > W / 2 - 30 && Math.abs(dy) < H / 2;
    const above: Spot = Math.abs(dx) > 38 || parentsOf(tree, id).filter(p => !isPlaceholder(person(tree, p))).length === 2 ? 'sibling' : 'parent';
    const spot = siblings.includes(id) && (beside || dy < 0) ? (dx < 0 ? 'before' : 'after') : beside ? 'spouse' : dy < 0 ? above : 'child';
    const gap = (other: string) => Math.abs((pos[id].x + pos[other].x) / 2 - x);
    const otherParentId = spot === 'child' ? partnersOf(tree, id).filter(p => p !== carried).sort((a, b) => gap(a) - gap(b))[0] : undefined;
    best = { id, spot, otherParentId };
    bestDistance = distance;
  }
  return best;
}

export interface Box { left: number; right: number; top: number; bottom: number }

const around = (boxes: Box[]): Box => ({
  left: Math.min(...boxes.map(b => b.left)), right: Math.max(...boxes.map(b => b.right)),
  top: Math.min(...boxes.map(b => b.top)), bottom: Math.max(...boxes.map(b => b.bottom)),
});
const cardBox = ({ pos, W, H }: Layout, id: string): Box => ({ left: pos[id].x - W / 2, right: pos[id].x + W / 2, top: pos[id].y, bottom: pos[id].y + H });

// Someone with their parents, brothers and sisters, partner and children: where a viewer who is this person starts.
export const familyBox = (tree: FamilyData, layout: Layout, id: string) =>
  around([id, ...parentsOf(tree, id), ...siblingsOf(tree, id), ...partnersOf(tree, id), ...childrenOf(tree, id)].map(f => cardBox(layout, f)));

// What should stay visible while someone's profile is open: their immediate family,
// or only their own card when the family is wider than `maxWidth`.
export function focusBox(tree: FamilyData, layout: Layout, id: string, k: number, canEdit: boolean, maxWidth: number): Box {
  const s = handleScale(k);
  const own: Box[] = [cardBox(layout, id)];
  if (canEdit) {
    for (const h of handlesFor(tree, layout, id, k)) {
      own.push({ left: h.x - 42 * s, right: h.x + 42 * s, top: h.y - 14 * s, bottom: h.y + 14 * s });
    }
  }
  const family = [...parentsOf(tree, id), ...partnersOf(tree, id), ...childrenOf(tree, id)]
    .map(f => cardBox(layout, f));
  const all = around([...own, ...family]);
  return (all.right - all.left) * k <= maxWidth ? all : around(own);
}
