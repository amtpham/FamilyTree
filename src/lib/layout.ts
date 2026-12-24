// Turns a tree into card positions and connector paths. No DOM.
//
// 1. Give everyone a generation: children below parents, couples side by side.
// 2. Group couples into blocks that move together.
// 3. Sweep up and down, pulling blocks toward their parents/children without overlap.

import type { FamilyData } from '../types';
import { childrenOf, parentsOf } from './family';

export interface Point { x: number; y: number } // x is the card's centre, y its top
// `id` stays the same as the line moves, so it can be animated.
export interface Path { id: string; d: string; from: Point; to: Point; kind: 'spouse' | 'partner' | 'child' }
export interface Layout {
  pos: Record<string, Point>;
  generation: Record<string, number>; // 0 is the oldest; people with no relationships are left out
  paths: Path[];
  bounds: { left: number; right: number; top: number; bottom: number };
  looseAt: Point | null; // where the "Not connected yet" label goes
  W: number;
  H: number;
}
interface Block { order: string[]; width: number; x: number }
interface Union { parents: string[]; kids: string[]; row: number; lane: number }

// GAP matches COUPLE_GAP so that children line up under their parents instead of a few pixels off.
// Trees run out of width long before height, so cards are upright: portrait on top, name below.
const W = 136, H = 136, GAP = 28, COUPLE_GAP = 28, LANE = 14, CORNER = 12;
const FACE = 44; // the middle of the portrait, where lines leave a card. A blank circle has the same middle.
const ROW_GAP = 68, BUS = 30; // space between generations, and how far down it lines run sideways
const avg = (a: number[]) => a.reduce((s, n) => s + n, 0) / a.length;

// Down, across, down, with rounded corners. Always the same commands, so it can be animated.
function elbow(x1: number, y1: number, bus: number, x2: number, y2: number) {
  const r = Math.min(CORNER, Math.abs(x2 - x1) / 2, bus - y1, y2 - bus), side = Math.sign(x2 - x1);
  return `M${x1} ${y1}V${bus - r}Q${x1} ${bus} ${x1 + side * r} ${bus}H${x2 - side * r}Q${x2} ${bus} ${x2} ${bus + r}V${y2}`;
}

export function layoutTree(tree: FamilyData): Layout {
  const pos: Record<string, Point> = {}, paths: Path[] = [], generation: Record<string, number> = {};
  const parents: Record<string, string[]> = {}, children: Record<string, string[]> = {}, partners: Record<string, string[]> = {};
  const couples = new Map<string, { a: string; b: string; married: boolean }>();
  const pairKey = (a: string, b: string) => [a, b].sort().join('|');

  for (const p of tree.people) {
    parents[p.id] = parentsOf(tree, p.id);
    children[p.id] = childrenOf(tree, p.id);
    partners[p.id] = [];
  }
  for (const l of tree.links) {
    if (l.type === 'spouse') couples.set(pairKey(l.from, l.to), { a: l.from, b: l.to, married: true });
  }
  for (const p of tree.people) {
    const [a, b] = parents[p.id];
    if (b && !couples.has(pairKey(a, b))) couples.set(pairKey(a, b), { a, b, married: false });
  }
  for (const { a, b } of couples.values()) { partners[a].push(b); partners[b].push(a); }

  // Left to right: hand-arranged siblings first, then by birth year.
  const rank = Object.fromEntries(tree.people.map(p => [p.id, p.order ?? 10000 + (p.born || 9999)]));
  const reach = (start: string, next: (id: string) => string[]) => {
    const out: string[] = [], seen = new Set([start]), stack = [start];
    while (stack.length) {
      const id = stack.pop()!;
      out.push(id);
      for (const n of next(id)) if (!seen.has(n)) { seen.add(n); stack.push(n); }
    }
    return out;
  };

  const placed = new Set<string>(), groups: string[][] = [], loose: string[] = [];
  for (const p of tree.people) {
    if (placed.has(p.id)) continue;
    const ids = reach(p.id, id => [...parents[id], ...children[id], ...partners[id]]);
    ids.forEach(id => placed.add(id));
    if (ids.length > 1) groups.push(ids); else loose.push(p.id);
  }

  let left = 0, bottom = 0;
  for (const ids of groups) {
    const box = layoutGroup(ids, left);
    left = box.right + 80;
    bottom = Math.max(bottom, box.bottom);
  }

  // People with no relationships yet stand beside the tree, in columns about as tall as it is.
  let looseAt: Point | null = null;
  if (groups.length && loose.length) {
    looseAt = { x: left, y: 0 };
    const perColumn = Math.max(1, Math.floor((bottom - 32 + GAP) / (H + GAP)));
    loose.forEach((id, i) => {
      pos[id] = { x: left + W / 2 + Math.floor(i / perColumn) * (W + GAP), y: 32 + (i % perColumn) * (H + GAP) };
    });
  } else {
    loose.forEach((id, i) => { pos[id] = { x: W / 2 + (i % 5) * (W + GAP), y: Math.floor(i / 5) * (H + GAP) }; });
  }

  const all = Object.values(pos);
  const bounds = all.length ? {
    left: Math.min(...all.map(p => p.x)) - W / 2, right: Math.max(...all.map(p => p.x)) + W / 2,
    top: 0, bottom: Math.max(...all.map(p => p.y)) + H,
  } : { left: 0, right: 0, top: 0, bottom: 0 };
  return { pos, generation, paths, bounds, looseAt, W, H };

  function layoutGroup(ids: string[], originX: number) {
    const gen = Object.fromEntries(ids.map(id => [id, 0]));
    // Repeat limits guard against odd data (e.g. marriages across generations) never settling.
    for (let i = 0, changed = true; changed && i < ids.length * 2; i++) {
      changed = false;
      for (const id of ids) {
        const want = Math.max(gen[id], ...parents[id].map(p => gen[p] + 1), ...partners[id].map(p => gen[p]));
        if (want !== gen[id]) { gen[id] = want; changed = true; }
      }
    }
    const sameRow = (id: string) => partners[id].filter(p => gen[p] === gen[id]);
    // Drop in-laws' ancestors down so they sit directly above their children.
    for (let i = 0, changed = true; changed && i < ids.length * 2; i++) {
      changed = false;
      for (const id of ids) {
        const block = reach(id, sameRow);
        const kids = block.flatMap(b => children[b]);
        const want = kids.length ? Math.min(...kids.map(k => gen[k])) - 1 : gen[id];
        if (want > gen[id]) { block.forEach(b => { gen[b] = want; }); changed = true; }
      }
    }
    const base = Math.min(...ids.map(id => gen[id]));
    const rowCount = Math.max(...ids.map(id => gen[id])) - base + 1;

    // Blocks: couples (and chains of remarriages) that stay together.
    const rows = Array.from({ length: rowCount }, (): Block[] => []);
    const done = new Set<string>();
    for (const id of [...ids].sort((a, b) => rank[a] - rank[b])) {
      if (done.has(id)) continue;
      const members = reach(id, sameRow);
      const end = members.find(m => sameRow(m).length === 1) || id;
      const order = reach(end, sameRow);
      order.forEach(m => done.add(m));
      const row = rows[gen[id] - base];
      const width = order.length * W + (order.length - 1) * COUPLE_GAP;
      row.push({ order, width, x: row.length * 400 });
    }
    const x: Record<string, number> = {}, offset: Record<string, number> = {};
    const setOffsets = (b: Block) => b.order.forEach((m, i) => { offset[m] = -b.width / 2 + W / 2 + i * (W + COUPLE_GAP); });
    const apply = (b: Block) => b.order.forEach(m => { x[m] = b.x + offset[m]; });
    rows.flat().forEach(b => { setOffsets(b); apply(b); });

    const mid = (list: string[]) => avg(list.map(i => x[i]));
    const withParents = (b: Block) => b.order.filter(m => parents[m].length);
    const pullUp = (b: Block) => withParents(b).map(m => mid(parents[m]) - offset[m]);
    const pullDown = (b: Block) => {
      const kids = [...new Set(b.order.flatMap(m => children[m]))];
      return kids.map(k => x[k] - avg(parents[k].filter(p => b.order.includes(p)).map(p => offset[p])));
    };
    const spread = (a: number[]) => { const m = avg(a); return a.reduce((s, n) => s + (n - m) ** 2, 0); };

    // Closest non-overlapping positions to the desired ones (isotonic regression).
    function settle(row: Block[], want: number[]) {
      let run = 0;
      const shift = row.map((b, i) => (run += i ? (row[i - 1].width + b.width) / 2 + GAP : 0));
      const pools: { sum: number; n: number }[] = [];
      row.forEach((_, i) => {
        pools.push({ sum: want[i] - shift[i], n: 1 });
        while (pools.length > 1) {
          const q = pools[pools.length - 1], p = pools[pools.length - 2];
          if (p.sum / p.n <= q.sum / q.n) break;
          p.sum += q.sum; p.n += q.n; pools.pop();
        }
      });
      let i = 0;
      for (const p of pools) {
        for (let k = 0; k < p.n; k++, i++) { row[i].x = p.sum / p.n + shift[i]; apply(row[i]); }
      }
    }

    for (let sweep = 0; sweep < 40; sweep++) {
      const down = sweep % 2 === 0;
      for (const row of down ? rows : [...rows].reverse()) {
        if (down) {
          // Flip a couple if that puts each partner nearer their own parents.
          for (const b of row) {
            const before = pullUp(b);
            if (before.length < 2) continue;
            b.order.reverse(); setOffsets(b);
            if (spread(pullUp(b)) >= spread(before)) { b.order.reverse(); setOffsets(b); }
          }
        }
        const hasParents = row.some(b => withParents(b).length);
        if (sweep < 24 && down === hasParents) {
          const key = new Map(row.map(b => {
            const blood = withParents(b);
            const pull = blood.length ? blood.map(m => mid(parents[m])) : pullDown(b);
            return [b, {
              at: Math.round(pull.length ? avg(pull) : b.x),
              family: blood.length ? [...parents[blood[0]]].sort().join('|') : '',
              rank: Math.min(...(blood.length ? blood : b.order).map(m => rank[m])),
            }];
          }));
          row.sort((p, q) => {
            const a = key.get(p)!, b = key.get(q)!;
            return a.at - b.at || a.family.localeCompare(b.family) || a.rank - b.rank;
          });
        }
        settle(row, row.map(b => {
          const pull = down ? pullUp(b) : pullDown(b);
          return pull.length ? avg(pull) : b.x;
        }));
      }
    }

    const minX = Math.min(...ids.map(id => x[id])) - W / 2;
    ids.forEach(id => { x[id] += originX - minX; });

    // One connector per set of parents. Overlapping ones get their own lane.
    const unions = new Map<string, Union>();
    for (const id of ids) {
      if (!parents[id].length) continue;
      const key = [...parents[id]].sort().join('|');
      if (!unions.has(key)) unions.set(key, { parents: parents[id], kids: [], row: 0, lane: 0 });
      unions.get(key)!.kids.push(id);
    }
    const lanes = rows.map((): [number, number][][] => []);
    // Lines start midway between the parents, or directly above a child who is nearly there already:
    // a slightly off-centre straight line looks better than a tiny kink.
    const srcX = (u: Union) => {
      const middle = avg(u.parents.map(p => x[p])), slack = u.parents.length > 1 ? COUPLE_GAP / 2 - 3 : 24;
      const near = u.kids.map(k => x[k]).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
      return Math.abs(near - middle) <= slack ? near : middle;
    };
    for (const u of [...unions.values()].sort((a, b) => srcX(a) - srcX(b))) {
      u.row = Math.max(...u.parents.map(p => gen[p])) - base;
      const xs = [srcX(u), ...u.kids.map(k => x[k])];
      const lo = Math.min(...xs) - 8, hi = Math.max(...xs) + 8;
      const list = lanes[u.row];
      let lane = list.findIndex(l => l.every(([a, b]) => hi < a || lo > b));
      if (lane < 0) { lane = list.length; list.push([]); }
      list[lane].push([lo, hi]);
      u.lane = lane;
    }
    const top: number[] = [];
    let y = 0;
    rows.forEach((_, i) => { top.push(y); y += H + ROW_GAP + Math.max(0, lanes[i].length - 1) * LANE; });
    ids.forEach(id => {
      generation[id] = gen[id] - base;
      pos[id] = { x: x[id], y: top[generation[id]] };
    });

    const joined: Record<string, number> = {};
    for (const [key, { a, b, married }] of couples) {
      if (!ids.includes(a)) continue;
      const A = pos[a], B = pos[b], kind = married ? 'spouse' : 'partner';
      const adjacent = A.y === B.y && Math.abs(Math.abs(A.x - B.x) - W - COUPLE_GAP) < 1;
      if (adjacent || A.y !== B.y) {
        paths.push({ d: `M${A.x} ${A.y + FACE}L${B.x} ${B.y + FACE}`, kind, id: `couple-${key}`, from: A, to: B });
        joined[key] = Math.max(A.y, B.y) + FACE;
      } else {
        const by = A.y + H + 12; // other spouses sit in between: loop underneath
        paths.push({ d: `M${A.x} ${A.y + H}V${by}H${B.x}V${B.y + H}`, kind, id: `couple-${key}`, from: A, to: B });
        joined[key] = by;
      }
    }
    for (const [key, u] of unions) {
      const sx = srcX(u);
      const sy = u.parents.length > 1 ? joined[key] : pos[u.parents[0]].y + FACE;
      const bus = top[u.row] + H + BUS + u.lane * LANE;
      for (const k of u.kids) {
        paths.push({ d: elbow(sx, sy, bus, pos[k].x, pos[k].y), kind: 'child', id: `child-${k}`, from: { x: sx, y: sy }, to: pos[k] });
      }
    }
    return {
      right: Math.max(...ids.map(id => pos[id].x)) + W / 2,
      bottom: Math.max(...ids.map(id => pos[id].y)) + H,
    };
  }
}
