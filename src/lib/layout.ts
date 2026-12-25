// Turns a tree into card positions and connector paths. No DOM.
//
// 1. Give everyone a generation: children below parents, couples side by side.
// 2. Group couples into blocks that move together.
// 3. Sweep up and down, pulling blocks toward their parents/children without overlap.
// 4. If lines still cross, try keeping whole branches together, with in-laws' branches beside the couple that joins them.
//    When one person is looking, build the rows outward from them instead, so close relatives stand together.
// 5. Give every family room of its own, so its lines stay clear of the neighbours'.

import type { FamilyData } from '../types';
import { childrenOf, parentsOf } from './family';
import { type Rule, space } from './space';

export interface Point { x: number; y: number } // x is the card's centre, y its top
// `id` stays the same as the line moves, so it can be animated.
// `family` is shared by lines from the same parents.
export interface Path { id: string; family: string; d: string; from: Point; to: Point; kind: 'spouse' | 'partner' | 'child' }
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
const W = 136, H = 136, GAP = 28, COUPLE_GAP = 28, LANE = 22, CORNER = 12;
const FAMILY_GAP = 64; // wider than GAP, to show where one set of brothers and sisters ends
const LINE_ROOM = 40; // between one family's lines and the next's
const LINE_GAP = 8; // room for a line passing between cards, besides the usual GAP on each side
const FACE = 44; // the middle of the portrait, where lines leave a card. A blank circle has the same middle.
const ROW_GAP = 68, BUS = 30; // space between generations, and how far down it lines run sideways
const avg = (a: number[]) => a.reduce((s, n) => s + n, 0) / a.length;

// Down, across, down, with rounded corners. Always the same commands, so it can be animated.
function elbow(x1: number, y1: number, bus: number, x2: number, y2: number) {
  const r = Math.min(CORNER, Math.abs(x2 - x1) / 2, bus - y1, y2 - bus), side = Math.sign(x2 - x1);
  return `M${x1} ${y1}V${bus - r}Q${x1} ${bus} ${x1 + side * r} ${bus}H${x2 - side * r}Q${x2} ${bus} ${x2} ${bus + r}V${y2}`;
}

// Everything the layout depends on. Names, photos and the rest can change without moving anyone.
export const shapeOf = (tree: FamilyData) => JSON.stringify([tree.people.map(p => [p.id, p.born, p.order]), tree.links]);

// With a `focus`, the tree is arranged around that person, nearest relatives first, instead of for the fewest crossings.
export function layoutTree(tree: FamilyData, focus?: string | null): Layout {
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
    // Couples share a row, unless that's impossible: someone whose partners are parent and child, for example.
    const level: Record<string, string[]> = Object.fromEntries(ids.map(id => [id, [id]]));
    const isAbove = (a: string, b: string) => reach(a, id => [...level[id], ...children[id]]).includes(b);
    for (const { a, b } of couples.values()) {
      if (!level[a] || level[a] === level[b] || isAbove(a, b) || isAbove(b, a)) continue;
      const both = [...level[a], ...level[b]];
      both.forEach(id => { level[id] = both; });
    }
    // Count generations outward from one person, so brothers and sisters are level however far back
    // each side of the family goes.
    const gen: Record<string, number> = { [ids[0]]: 0 }, queue = [ids[0]];
    for (const id of queue) {
      const near: [string[], number][] = [[level[id], 0], [parents[id], -1], [children[id], 1]];
      for (const [list, step] of near) for (const n of list) if (!(n in gen)) { gen[n] = gen[id] + step; queue.push(n); }
    }
    // Marriages across generations can't fit that exactly, so move people down until everyone is below their parents.
    // Repeat limits guard against odd data never settling.
    for (let i = 0, changed = true; changed && i < ids.length * 2; i++) {
      changed = false;
      for (const id of ids) {
        const want = Math.max(gen[id], ...parents[id].map(p => gen[p] + 1), ...level[id].map(p => gen[p]));
        if (want !== gen[id]) { gen[id] = want; changed = true; }
      }
    }
    // Drop in-laws' ancestors down so they sit directly above their children.
    for (let i = 0, changed = true; changed && i < ids.length * 2; i++) {
      changed = false;
      for (const id of ids) {
        const block = level[id];
        const kids = block.flatMap(b => children[b]);
        const want = kids.length ? Math.min(...kids.map(k => gen[k])) - 1 : gen[id];
        if (want > gen[id]) { block.forEach(b => { gen[b] = want; }); changed = true; }
      }
    }
    const base = Math.min(...ids.map(id => gen[id]));
    const rowCount = Math.max(...ids.map(id => gen[id])) - base + 1;

    // A line that passes through a generation, because someone married into a later one, gets a narrow gap of
    // its own there. That spreads the cards apart, so a line never runs behind one. From here on, `up` and
    // `down` lead through these gaps on the way between parents and children.
    const up = { ...parents }, down = { ...children }, gaps: string[] = [];
    const isGap = (id: string) => gaps.includes(id);
    for (const id of ids) {
      let above = parents[id];
      for (let g = Math.max(...above.map(p => gen[p])) + 1; above.length && g < gen[id]; g++) {
        const gap = `gap ${g} ${id}`;
        gaps.push(gap);
        gen[gap] = g; rank[gap] = rank[id]; partners[gap] = [];
        up[gap] = above;
        for (const p of above) down[p] = [...(down[p] ?? []).filter(c => c !== id), gap];
        up[id] = above = [gap];
        down[gap] = [id];
      }
    }
    const nodes = [...ids, ...gaps];
    const sameRow = (id: string) => partners[id].filter(p => gen[p] === gen[id]);

    // Blocks: couples (and chains of remarriages) that stay together.
    const rows = Array.from({ length: rowCount }, (): Block[] => []);
    const done = new Set<string>();
    for (const id of [...nodes].sort((a, b) => rank[a] - rank[b])) {
      if (done.has(id)) continue;
      const members = reach(id, sameRow);
      const end = members.find(m => sameRow(m).length === 1) || id;
      const order = reach(end, sameRow);
      order.forEach(m => done.add(m));
      const row = rows[gen[id] - base];
      const width = isGap(id) ? LINE_GAP : order.length * W + (order.length - 1) * COUPLE_GAP;
      row.push({ order, width, x: row.length * 400 });
    }
    const x: Record<string, number> = {}, offset: Record<string, number> = {};
    const setOffsets = (b: Block) => b.order.forEach((m, i) => { offset[m] = (i - (b.order.length - 1) / 2) * (W + COUPLE_GAP); });
    const apply = (b: Block) => b.order.forEach(m => { x[m] = b.x + offset[m]; });
    rows.flat().forEach(b => { setOffsets(b); apply(b); });

    const mid = (list: string[]) => avg(list.map(i => x[i]));
    const withParents = (b: Block) => b.order.filter(m => up[m].length);
    const pullUp = (b: Block) => withParents(b).map(m => mid(up[m]) - offset[m]);
    const pullDown = (b: Block) => {
      const kids = [...new Set(b.order.flatMap(m => down[m]))];
      return kids.map(k => x[k] - avg(up[k].filter(p => b.order.includes(p)).map(p => offset[p])));
    };
    const spread = (a: number[]) => { const m = avg(a); return a.reduce((s, n) => s + (n - m) ** 2, 0); };

    const unionKey = (id: string) => [...up[id]].sort().join('|');
    // How far apart the centres of two neighbouring blocks must be. Brothers and sisters, half or whole,
    // count as family, and so do the two sets of parents of a couple.
    const related = (a: Block, b: Block) => a.order.some(m => b.order.some(n => up[m].some(p => up[n].includes(p))
      || (down[m] ?? []).some(k => (down[n] ?? []).some(o => partners[k].includes(o)))));
    const apart = (a: Block, b: Block) => (a.width + b.width) / 2 + (isGap(a.order[0]) || isGap(b.order[0]) || related(a, b) ? GAP : FAMILY_GAP);

    // Closest non-overlapping positions to the desired ones (isotonic regression). Those with more `weight` give way less.
    function settle(row: Block[], want: number[], weight = (_: Block) => 1) {
      let run = 0;
      const shift = row.map((b, i) => (run += i ? apart(row[i - 1], b) : 0));
      const pools: { sum: number; n: number }[] = [];
      const members: number[] = [];
      row.forEach((b, i) => {
        pools.push({ sum: (want[i] - shift[i]) * weight(b), n: weight(b) });
        members.push(1);
        while (pools.length > 1) {
          const q = pools[pools.length - 1], p = pools[pools.length - 2];
          if (p.sum / p.n <= q.sum / q.n) break;
          p.sum += q.sum; p.n += q.n; pools.pop();
          members[members.length - 2] += members.pop()!;
        }
      });
      let i = 0;
      for (const [pool, p] of pools.entries()) {
        for (let k = 0; k < members[pool]; k++, i++) { row[i].x = p.sum / p.n + shift[i]; apply(row[i]); }
      }
    }

    // Flip a couple if that puts each partner nearer their own parents.
    function turn(b: Block) {
      const before = pullUp(b);
      if (before.length < 2) return;
      b.order.reverse(); setOffsets(b);
      if (spread(pullUp(b)) >= spread(before)) { b.order.reverse(); setOffsets(b); }
    }
    for (let sweep = 0; sweep < 40; sweep++) {
      const down = sweep % 2 === 0;
      for (const row of down ? rows : [...rows].reverse()) {
        if (down) {
          row.forEach(turn);
        }
        const hasParents = row.some(b => withParents(b).length);
        if (sweep < 24 && down === hasParents) {
          const key = new Map(row.map(b => {
            const blood = withParents(b);
            const pull = blood.length ? blood.map(m => mid(up[m])) : pullDown(b);
            return [b, {
              at: Math.round(pull.length ? avg(pull) : b.x),
              family: blood.length ? [...up[blood[0]]].sort().join('|') : '',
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

    const blockOf: Record<string, Block> = {};
    for (const b of rows.flat()) for (const m of b.order) blockOf[m] = b;
    const blocksOf = (list: string[]) => [...new Set(list.map(m => blockOf[m]))];

    // How often lines have to cross with the rows in this order. A family whose line passes over another's crosses
    // it once for each child it has on the far side, or the other way round, whichever is less.
    function crossings(order: Block[][]) {
      let count = 0, above: Record<string, number> = {};
      for (const row of order) {
        const place: Record<string, number> = {}, families = new Map<string, { from: number; kids: number[] }>();
        row.flatMap(b => b.order).forEach((m, i) => {
          place[m] = i;
          if (!up[m].length) return;
          const key = unionKey(m);
          if (!families.has(key)) families.set(key, { from: avg(up[m].map(p => above[p])), kids: [] });
          families.get(key)!.kids.push(i);
        });
        const list = [...families.values()].sort((a, b) => a.from - b.from);
        list.forEach((a, i) => list.slice(i + 1).forEach(b => {
          const last = a.kids[a.kids.length - 1], first = b.kids[0];
          if (last > first) count += Math.min(a.kids.filter(k => k > first).length, b.kids.filter(k => k < last).length);
        }));
        above = place;
      }
      return count;
    }
    // Rows made by walking the tree from one block: each branch is finished before the next is started.
    // Children go by age, except that those who lead to another family come last, next to it.
    function walk(start: Block) {
      const order = rows.map((): Block[] => []), seen = new Set<Block>();
      const above = (b: Block) => blocksOf(b.order.flatMap(m => up[m])).filter(p => !seen.has(p));
      const leads = (b: Block, via: Block): boolean =>
        above(b).some(p => p !== via) || blocksOf(b.order.flatMap(m => down[m])).some(k => !seen.has(k) && leads(k, b));
      const age = (b: Block, parent: Block) => Math.min(...b.order.filter(m => up[m].some(p => parent.order.includes(p))).map(m => rank[m]));
      const visit = (b: Block) => {
        if (seen.has(b)) return;
        seen.add(b);
        const others = above(b);
        if (others.length > 1) visit(others[0]);
        order[gen[b.order[0]] - base].push(b);
        // A partner's children from elsewhere stay on that partner's side.
        const side = (k: Block) => avg(k.order.flatMap(m => up[m].filter(p => b.order.includes(p)).map(p => b.order.indexOf(p))));
        const kids = blocksOf(b.order.flatMap(m => down[m])).map(k => ({ k, side: side(k), leads: leads(k, b), age: age(k, b) }));
        kids.sort((p, q) => p.side - q.side || Number(p.leads) - Number(q.leads) || p.age - q.age).forEach(({ k }) => visit(k));
        others.forEach(visit);
      };
      visit(start);
      return order;
    }
    // Rows built outward from one person: their brothers and sisters, then their parents' brothers and sisters with
    // their children, and so on, one parent's side to the left and the other's to the right. Families that are only
    // related by marriage come last, at the ends.
    function around(id: string) {
      const ends = { left: rows.map((): Block[] => []), right: rows.map((): Block[] => []) }, seen = new Set<Block>();
      type Side = keyof typeof ends;
      const below = (b: Block) => blocksOf(b.order.flatMap(m => down[m]));
      const age = (b: Block, parent: Block) => Math.min(...b.order.filter(m => up[m].some(p => parent.order.includes(p))).map(m => rank[m]));
      const put = (b: Block, side: Side) => { seen.add(b); ends[side][gen[b.order[0]] - base].push(b); };
      // From the middle outward, so on the left the youngest go first.
      const kidsOf = (b: Block, side: Side) => below(b).filter(k => !seen.has(k)).sort((p, q) => (age(p, b) - age(q, b)) * (side === 'left' ? -1 : 1));
      const branch = (b: Block, side: Side) => {
        if (seen.has(b)) return;
        put(b, side);
        kidsOf(b, side).forEach(k => branch(k, side));
      };
      const size = (b: Block) => { const all = new Set([b]); for (const k of all) below(k).forEach(n => all.add(n)); return all.size; };

      const start = blockOf[up[id][0] ?? id];
      branch(start, 'right');
      // One generation further up at a time, on both sides. Until a couple who both have parents, there's only one side.
      const climb = (b: Block, side?: Side) => {
        const line = b.order.filter(m => up[m].length);
        return line.map((m, i) => ({ m, side: side ?? (line.length < 2 ? undefined : i < line.length / 2 ? 'left' as const : 'right' as const) }));
      };
      for (let line = climb(start); line.length;) {
        line = line.flatMap(({ m, side }) => blocksOf(up[m]).filter(b => !seen.has(b)).flatMap(b => {
          put(b, side ?? 'right');
          if (side) kidsOf(b, side).forEach(k => branch(k, side));
          else {
            // Brothers and sisters are shared out between both sides, which keeps this person in the middle.
            const kids = kidsOf(b, 'right'), sizes = kids.map(size), half = sizes.reduce((sum, n) => sum + n, 0) / 2;
            let split = 0;
            for (let sum = 0; split < kids.length && sum + sizes[split] / 2 < half; split++) sum += sizes[split];
            kids.slice(0, split).reverse().forEach(k => branch(k, 'left'));
            kids.slice(split).forEach(k => branch(k, 'right'));
          }
          return climb(b, side);
        }));
      }
      for (let count = 0; count < seen.size;) {
        count = seen.size;
        for (const side of ['left', 'right'] as const) for (const b of ends[side].flat()) {
          blocksOf(b.order.flatMap(m => [...up[m], ...partners[m]])).forEach(other => branch(other, side));
        }
      }
      return rows.map((_, i) => [...ends.left[i].reverse(), ...ends.right[i]]);
    }
    const centred = focus && ids.includes(focus);
    if (centred) {
      around(focus).forEach((row, i) => { rows[i] = row; });
      for (let sweep = 0; sweep < 24; sweep++) {
        const down = sweep % 2 === 0;
        for (const row of down ? rows : [...rows].reverse()) {
          if (down) row.forEach(turn);
          settle(row, row.map(b => {
            const pull = down ? pullUp(b) : pullDown(b);
            return pull.length ? avg(pull) : b.x;
          }));
        }
      }
    }
    let best = centred ? 0 : crossings(rows);
    if (best) {
      const total = rows.flat().length;
      const tops = rows.flat().filter(b => !b.order.some(m => up[m].length)).sort((a, b) => a.x - b.x).slice(0, 24);
      for (const order of tops.map(walk)) {
        if (order.flat().length < total) continue; // partners from different generations can be out of its reach
        // Put each partner on their own family's side.
        const place: Record<string, number> = {};
        const flips: Block[] = [];
        for (const row of order) {
          for (const b of row) {
            const from = b.order.filter(m => up[m].length).map(m => avg(up[m].map(p => place[p])));
            if (from.length > 1 && from[0] > from[from.length - 1]) { b.order.reverse(); flips.push(b); }
          }
          row.flatMap(b => b.order).forEach((m, i) => { place[m] = i; });
        }
        const count = crossings(order);
        if (count < best) { best = count; order.forEach((row, i) => { rows[i] = row; }); }
        else flips.forEach(b => b.order.reverse());
      }
      rows.flat().forEach(b => { setOffsets(b); });
    }

    // Now the order is settled, make room: neighbours apart, and a family's children beyond the lines of the
    // family before and short of the lines of the one after.
    const all = rows.flat(), at = new Map(all.map((b, i) => [b, i]));
    const rules: Rule[] = rows.flatMap(row => row.slice(1).map((b, i) => ({ a: at.get(row[i])!, b: at.get(b)!, by: apart(row[i], b) })));
    rows.slice(1).forEach((row, i) => {
      const families = new Map<string, { block: Block; from: number; kids: string[] }>();
      const place = Object.fromEntries(row.flatMap(b => b.order).map((m, k) => [m, k]));
      for (const kid of Object.keys(place)) {
        if (blocksOf(up[kid]).length !== 1) continue;
        const key = unionKey(kid);
        if (!families.has(key)) families.set(key, { block: blockOf[up[kid][0]], from: avg(up[kid].map(p => offset[p])), kids: [] });
        families.get(key)!.kids.push(kid);
      }
      const inOrder = [...families.values()].sort((p, q) => rows[i].indexOf(p.block) - rows[i].indexOf(q.block) || p.from - q.from);
      inOrder.slice(1).forEach((q, k) => {
        const p = inOrder[k], last = p.kids[p.kids.length - 1], first = q.kids[0];
        if (place[last] > place[first]) return;
        rules.push({ a: at.get(blockOf[last])!, b: at.get(q.block)!, by: offset[last] - q.from + LINE_ROOM });
        rules.push({ a: at.get(p.block)!, b: at.get(blockOf[first])!, by: p.from - offset[first] + LINE_ROOM });
      });
    });
    space(all.map(b => b.x), rules, positions => {
      all.forEach((b, i) => { b.x = positions[i]; apply(b); });
      return all.map(b => {
        const above = pullUp(b), below = pullDown(b);
        if (above.length && below.length) return (avg(above) + 2 * avg(below)) / 3;
        return above.length || below.length ? avg([...above, ...below]) : b.x;
      });
    }).forEach((position, i) => { all[i].x = position; apply(all[i]); });
    // Last, from the youngest up, put parents exactly over their children. Those without children make way.
    for (const row of [...rows].reverse()) {
      const below = new Map(row.map(b => [b, pullDown(b)]));
      settle(row, row.map(b => (below.get(b)!.length ? avg(below.get(b)!) : b.x)), b => (below.get(b)!.length ? 1000 : 1));
    }
    // And back down, so a child without children of their own doesn't stand just off their parents' line.
    for (const row of rows) {
      const shift = new Map(row.filter(b => !pullDown(b).length && withParents(b).length === 1).map(b => {
        const by = pullUp(b)[0] - b.x;
        return [b, Math.abs(by) < 24 ? by : 0];
      }));
      settle(row, row.map(b => b.x + (shift.get(b) ?? 0)), b => (shift.get(b) ? 1 : 1000));
    }

    const minX = Math.min(...ids.map(id => x[id])) - W / 2;
    nodes.forEach(id => { x[id] += originX - minX; });
    // Straighten lines that would only step a little to one side.
    for (const gap of [...gaps].sort((a, b) => gen[b] - gen[a])) {
      const to = x[down[gap][0]];
      if (Math.abs(to - x[gap]) <= 24) x[gap] = to;
    }

    // One connector per set of parents. Overlapping ones get their own lane.
    const unions = new Map<string, Union>();
    for (const id of nodes) {
      if (!up[id].length) continue;
      const key = unionKey(id);
      if (!unions.has(key)) unions.set(key, { parents: up[id], kids: [], row: 0, lane: 0 });
      unions.get(key)!.kids.push(id);
    }
    const lanes = rows.map(() => 1);
    // Lines start midway between the parents, or directly above a child who is nearly there already:
    // a slightly off-centre straight line looks better than a tiny kink.
    const srcX = (u: Union) => {
      const lowest = u.parents.reduce((a, b) => (gen[b] > gen[a] ? b : a));
      if (u.parents.some(p => gen[p] !== gen[lowest])) return x[lowest];
      const middle = avg(u.parents.map(p => x[p])), slack = isGap(u.parents[0]) ? 0 : u.parents.length > 1 ? COUPLE_GAP / 2 - 1.5 : 24;
      const near = u.kids.map(k => x[k]).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
      return Math.abs(near - middle) <= slack ? near : middle;
    };
    // Lines that share a stretch run at different heights, in whichever order makes them cross least. That usually
    // puts the longest on top, where it crosses a family once, instead of once for each of its children.
    const spans = [...unions.values()].map(u => {
      const from = srcX(u), kids = u.kids.map(k => x[k]);
      u.row = Math.max(...u.parents.map(p => gen[p])) - base;
      return { u, from, kids, left: Math.min(from, ...kids) - 8, right: Math.max(from, ...kids) + 8 };
    });
    type Span = typeof spans[number];
    const within = (at: number, s: Span) => at > s.left && at < s.right;
    const meet = (a: Span, b: Span) => a.left <= b.right && b.left <= a.right;
    const crossed = (over: Span, under: Span) => Number(within(under.from, over)) + over.kids.filter(k => within(k, under)).length;
    rows.forEach((_, row) => {
      const order = spans.filter(s => s.u.row === row).sort((a, b) => (b.right - b.left) - (a.right - a.left) || a.from - b.from);
      for (let pass = 0, changed = true; changed && pass < order.length; pass++) {
        changed = false;
        for (let i = 1; i < order.length; i++) {
          const [a, b] = [order[i - 1], order[i]];
          if (meet(a, b) && crossed(b, a) < crossed(a, b)) { order[i - 1] = b; order[i] = a; changed = true; }
        }
      }
      order.forEach((s, i) => {
        s.u.lane = Math.max(-1, ...order.slice(0, i).filter(o => meet(o, s)).map(o => o.u.lane)) + 1;
        lanes[row] = Math.max(lanes[row], s.u.lane + 1);
      });
    });
    const top: number[] = [];
    let y = 0;
    rows.forEach((_, i) => { top.push(y); y += H + ROW_GAP + (lanes[i] - 1) * LANE; });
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
        paths.push({ d: `M${A.x} ${A.y + FACE}L${B.x} ${B.y + FACE}`, kind, id: `couple-${key}`, family: key, from: A, to: B });
        joined[key] = Math.max(A.y, B.y) + FACE;
      } else {
        const by = A.y + H + 12; // other spouses sit in between: loop underneath
        paths.push({ d: `M${A.x} ${A.y + H}V${by}H${B.x}V${B.y + H}`, kind, id: `couple-${key}`, family: key, from: A, to: B });
        joined[key] = by;
      }
    }
    // From a set of parents down to one of their children, or to the bottom of the gap on the way there.
    const step = (id: string) => {
      const key = unionKey(id), u = unions.get(key)!, [first] = u.parents;
      const from = { x: srcX(u), y: isGap(first) ? top[gen[first] - base] + H : u.parents.length > 1 ? joined[key] : pos[first].y + FACE };
      const bus = top[u.row] + H + BUS + u.lane * LANE;
      return { from, d: elbow(from.x, from.y, bus, x[id], isGap(id) ? top[gen[id] - base] + H : pos[id].y) };
    };
    for (const id of ids) {
      if (!up[id].length) continue;
      const steps = [step(id)];
      for (let at = up[id][0]; isGap(at); at = up[at][0]) steps.unshift(step(at));
      paths.push({ d: steps.map(s => s.d).join(''), kind: 'child', id: `child-${id}`, family: [...parents[id]].sort().join('|'), from: steps[0].from, to: pos[id] });
    }
    return {
      right: Math.max(...ids.map(id => pos[id].x)) + W / 2,
      bottom: Math.max(...ids.map(id => pos[id].y)) + H,
    };
  }
}
