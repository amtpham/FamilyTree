// Who someone is to the person the tree is arranged around, in words: "Anna’s great-aunt".

import type { FamilyData, Person } from '../types';
import { parentsOf, partnersOf, person, roleName, shortName, spousesOf } from './family';

const byGender = (p: Person, female: string, male: string, neutral: string) => (p.gender === 'female' ? female : p.gender === 'male' ? male : neutral);
const great = (n: number) => (n > 2 ? `${n}× great-` : 'great-'.repeat(n));
const REMOVED = ['', ' once removed', ' twice removed'];
const COUSINS = ['', '', 'second ', 'third ', 'fourth ', 'fifth '];

// `up` generations to the ancestor they share, then `down` to p. `law` is '-in-law' or ''.
// Aunts, uncles, nieces and nephews have no everyday neutral word, so those are spelled out: "parent’s sibling".
function bloodWord(p: Person, up: number, down: number, law = ''): string | null {
  const line = (n: number, close: string) => (n === 1 ? close : `${great(n - 2)}grand${close}`);
  if (!down) return line(up, roleName('parent', p)) + law;
  if (!up) return line(down, roleName('child', p)) + law;
  if (up === 1 && down === 1) return roleName('sibling', p) + law;
  if (up === 1 || down === 1) {
    const word = up === 1 ? byGender(p, 'niece', 'nephew', '') : byGender(p, 'aunt', 'uncle', '');
    if (word) return great(Math.max(up, down) - 2) + word + law;
    if (law) return null;
    return up === 1 ? `sibling’s ${line(down - 1, 'child')}` : `${line(up - 1, 'parent')}’s sibling`;
  }
  const degree = Math.min(up, down) - 1, removed = Math.abs(up - down);
  return `${COUSINS[degree] ?? 'distant '}cousin${law}${REMOVED[removed] ?? ` ${removed} times removed`}`;
}

interface Tie { word: string; steps: number; plain: boolean } // plain: not a step- or in-law word

// The whole line to show, or null if there's nothing to say.
export function relationTo(tree: FamilyData, viewerId: string, id: string): string | null {
  const name = shortName(person(tree, viewerId));
  if (viewerId === id || !name) return null;

  // Everyone's ancestors, and how many generations up they are. Each person counts as their own, at 0.
  const known = new Map<string, Map<string, number>>();
  const ancestors = (of: string) => {
    let found = known.get(of);
    if (!found) {
      known.set(of, found = new Map([[of, 0]]));
      for (const [at, up] of found) for (const p of parentsOf(tree, at)) if (!found.has(p)) found.set(p, up + 1);
    }
    return found;
  };
  const blood = (a: string, b: string) => {
    let best: { up: number; down: number } | null = null;
    const theirs = ancestors(b);
    for (const [shared, up] of ancestors(a)) {
      const down = theirs.get(shared);
      if (down !== undefined && (!best || up + down < best.up + best.down)) best = { up, down };
    }
    return best;
  };
  const partners = new Map(tree.people.map(p => [p.id, partnersOf(tree, p.id)]));

  // What b is to a, if there's a word for it.
  const tie = (a: string, b: string): Tie | null => {
    const p = person(tree, b);
    if (partners.get(a)!.includes(b)) return { word: spousesOf(tree, a).includes(b) ? roleName('spouse', p) : 'partner', steps: 1, plain: true };
    const own = blood(a, b);
    if (own) return { word: bloodWord(p, own.up, own.down)!, steps: own.up + own.down, plain: true };

    const ties: Tie[] = [];
    const add = (word: string | null, steps: number) => { if (word) ties.push({ word, steps, plain: false }); };
    const step = (up: number, down: number) => { const word = bloodWord(p, up, down)!; return `step${/grand/.test(word) ? '-' : ''}${word}`; };
    for (const m of partners.get(b)!) { // married to a relative of a
      const r = blood(a, m);
      if (r) add(r.up && !r.down ? step(r.up, 0) : bloodWord(p, r.up, r.down, '-in-law'), r.up + r.down + 1);
    }
    for (const m of partners.get(a)!) { // a relative of a's partner
      const r = blood(m, b);
      if (r) add(r.down && !r.up ? step(0, r.down) : bloodWord(p, r.up, r.down, '-in-law'), r.up + r.down + 1);
      for (const o of partners.get(b)!) { // or married to that partner's brother or sister
        const s = blood(m, o);
        if (s?.up === 1 && s.down === 1) add(bloodWord(p, 1, 1, '-in-law'), 4);
      }
    }
    for (const parent of parentsOf(tree, a)) for (const m of partners.get(parent)!) {
      if (parentsOf(tree, b).includes(m)) add(step(1, 1), 3);
    }
    return ties.sort((x, y) => x.steps - y.steps)[0] ?? null;
  };

  const direct = tie(viewerId, id);
  if (direct) return `${name}’s ${direct.word}`;

  // No single word, so go through someone in between: "Anna’s sister-in-law’s mother".
  let best: { via: string; word: string; cost: number } | null = null;
  for (const { id: between } of tree.people) {
    if (between === viewerId || between === id) continue;
    const first = tie(viewerId, between), second = first && tie(between, id);
    if (!first || !second) continue;
    const cost = first.steps + second.steps + (second.plain ? 0 : 0.5);
    if (!best || cost < best.cost) best = { via: first.word, word: second.word, cost };
  }
  if (best) return best.via.endsWith('removed') ? `${best.word[0].toUpperCase()}${best.word.slice(1)} of ${name}’s ${best.via}` : `${name}’s ${best.via}’s ${best.word}`;

  const linked = new Set([viewerId]);
  for (const at of linked) for (const l of tree.links) {
    if (l.from === at) linked.add(l.to);
    if (l.to === at) linked.add(l.from);
  }
  return linked.has(id) ? `Related to ${name} by marriage` : null;
}
