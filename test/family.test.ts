// Run with: npm test
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { FamilyData, Person, Role } from '../src/types';
import * as F from '../src/lib/family';
import { relationTo } from '../src/lib/relation';
import { layoutTree } from '../src/lib/layout';
import { fit } from '../src/lib/camera';
import { familyBox, focusBox, handlesFor, targetAt } from '../src/lib/placement';
import { sampleTree } from './sampleFamily';

const sample = () => sampleTree();
const empty = (): FamilyData => ({ people: [], links: [] });

const matchesName = (p: Person, query: string) => F.findPeople([p], query, {}).length === 1;

function assertNoOverlap(tree: FamilyData, focus?: string) {
  const { pos, W, H } = layoutTree(tree, focus);
  const all = Object.entries(pos);
  assert.equal(all.length, tree.people.length);
  for (const [a, p] of all) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    for (const [b, q] of all) {
      if (a < b) assert.ok(Math.abs(p.x - q.x) >= W - 0.01 || Math.abs(p.y - q.y) >= H, `${a} overlaps ${b}`);
    }
  }
  return pos;
}

test('sample tree: no overlaps, parents above children, couples level', () => {
  const t = sample(), pos = assertNoOverlap(t);
  for (const l of t.links) {
    if (l.type === 'parent') assert.ok(pos[l.from].y < pos[l.to].y);
    else assert.equal(pos[l.from].y, pos[l.to].y);
  }
});

test('generations count down from the oldest, skipping unconnected people', () => {
  const { generation } = layoutTree(sample());
  assert.deepEqual(['walter', 'thomas', 'chris', 'theo', 'iris'].map(id => generation[id]), [0, 1, 2, 3, undefined]);
});

test('adding relatives derives the right links', () => {
  const t = empty();
  const me = F.addPerson(t, { first: 'Me' }), mum = F.addPerson(t, { first: 'Mum' });
  F.addRelationship(t, { personId: me, role: 'mother', relativeId: mum });
  assert.equal(F.person(t, mum).gender, 'female');
  const sis = F.addPerson(t, { first: 'Sis' });
  F.addRelationship(t, { personId: me, role: 'sister', relativeId: sis });
  assert.deepEqual(F.parentsOf(t, sis), [mum]);
  assert.deepEqual(F.siblingsOf(t, me), [sis]);
  F.removePerson(t, mum);
  assert.equal(t.links.length, 0);
});

test('impossible relationships are rejected', () => {
  const t = sample();
  const add = (personId: string, role: Role, relativeId: string) => () => F.addRelationship(t, { personId, role, relativeId });
  assert.throws(add('walter', 'mother', 'nora'), /descendant/);
  assert.throws(add('nora', 'spouse', 'walter'), /parent–child line/);
  assert.throws(add('ben', 'mother', 'iris'), /two parents/);
  assert.throws(add('peter', 'father', 'iris'), /recorded as female/);
  assert.throws(add('anna', 'spouse', 'chris'), /already/);
});

test('layout copes with random valid trees', () => {
  let seed = 7;
  const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let run = 0; run < 150; run++) {
    const t = empty();
    for (let i = 0; i < 25; i++) F.addPerson(t, { first: 'P' + i });
    for (let i = 0; i < 45; i++) {
      try {
        F.addRelationship(t, { personId: t.people[rnd(25)].id, role: F.ROLE_NAMES[rnd(12)], relativeId: t.people[rnd(25)].id });
      } catch { /* rejected as invalid */ }
    }
    assertNoOverlap(t);
    assertLinesClear(t);
    for (const { id } of t.people.slice(0, 5)) { assertNoOverlap(t, id); assertLinesClear(t, id); }
    assert.ok(Math.max(0, ...Object.values(layoutTree(t).generation)) < 25, 'no more rows than people');
  }
});

test('photos can be reordered and removed', () => {
  const t = empty(), id = F.addPerson(t, { first: 'Me' });
  const ids = () => F.person(t, id).photos.map(p => p.id);
  F.addPhotos(t, id, [{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
  F.movePhoto(t, id, 'c', 0);
  assert.deepEqual(ids(), ['c', 'a', 'b']);
  F.movePhoto(t, id, 'c', 2);
  assert.deepEqual(ids(), ['a', 'b', 'c']);
  F.removePhoto(t, id, 'c');
  assert.deepEqual(ids(), ['a', 'b']);
});

test('new relatives start blank, and a missing parent is shared by siblings', () => {
  const t = empty(), me = F.addPerson(t, { first: 'Me' });
  const mum = F.addRelative(t, me, 'parent', {}).id;
  assert.ok(F.isBlank(F.person(t, mum)));
  const sis = F.addRelative(t, mum, 'child', {}).id;
  const dad = F.addRelative(t, me, 'parent', {}).id;
  assert.deepEqual(F.parentsOf(t, sis).sort(), [mum, dad].sort());
  assert.deepEqual(F.partnersOf(t, mum), [dad]);
});

test('spots around a card match what is possible', () => {
  const t = sample(), layout = layoutTree(t);
  const spots = (id: string) => handlesFor(t, layout, id, 1).map(h => h.key).sort();
  assert.deepEqual(spots('margaret'), ['child-george', 'child-peter', 'sibling']); // has both parents and a partner
  assert.deepEqual(spots('iris'), ['child-', 'parent', 'sibling', 'spouse']);

  const { x, y } = layout.pos.peter, at = (dx: number, dy: number) => targetAt(t, layout, 'iris', x + dx, y + layout.H / 2 + dy);
  assert.equal(at(0, -80)?.spot, 'parent');
  assert.equal(at(70, -90)?.spot, 'sibling');
  assert.equal(at(-120, 0)?.spot, 'spouse');
  assert.deepEqual(at(0, 80), { id: 'peter', spot: 'child', otherParentId: 'margaret' });
  assert.equal(at(-600, 0), null);

  const wide = focusBox(t, layout, 'anna', 1, true, 5000), tight = focusBox(t, layout, 'anna', 1, true, 300);
  assert.ok(wide.left < layout.pos.chris.x && wide.top <= layout.pos.thomas.y && tight.top > layout.pos.thomas.y);
});

test('siblings get a blank parent to connect them when none is known', () => {
  const t = empty(), me = F.addPerson(t, { first: 'Me' });
  const sis = F.addRelative(t, me, 'sibling', {}).id;
  assert.deepEqual(F.siblingsOf(t, me), [sis]);
  assert.equal(t.people.length, 3);
  const bro = F.addRelative(t, me, 'sibling', {}).id;
  assert.deepEqual(F.siblingsOf(t, me).sort(), [sis, bro].sort());
  assert.equal(t.people.length, 4); // the same parent is reused

  const cousin = F.addPerson(t, { first: 'New' });
  F.addRelative(t, cousin, 'brother', { relativeId: me }); // `me` already has the parent
  assert.ok(F.siblingsOf(t, cousin).includes(me));
  assert.equal(F.person(t, me).gender, 'male');
  assert.equal(t.people.length, 5);
});

test('moving someone changes the right ties and keeps the rest', () => {
  const t = sample();
  F.movePerson(t, 'anna', 'daniel', 'child', 'priya'); // to another family
  assert.deepEqual(F.parentsOf(t, 'anna').sort(), ['daniel', 'priya']);
  assert.deepEqual(F.childrenOf(t, 'anna'), ['nora', 'theo']);
  assert.deepEqual(F.spousesOf(t, 'anna'), ['chris']);
  F.movePerson(t, 'ben', 'owen', 'spouse'); // marrying keeps your parents
  assert.deepEqual(F.parentsOf(t, 'ben').sort(), ['sofia', 'thomas']);
  assert.throws(() => F.movePerson(t, 'maya', 'daniel', 'child', 'priya'), /already here/);
  assert.throws(() => F.movePerson(sample(), 'walter', 'nora', 'child'), /descendant/);
});

test('siblings can be rearranged by hand', () => {
  const t = sample();
  const target = targetAt(t, layoutTree(t), 'leo', layoutTree(t).pos.maya.x - 90, layoutTree(t).pos.maya.y + 30);
  assert.deepEqual([target?.id, target?.spot], ['maya', 'before']);
  F.arrangeSiblings(t, ['leo', 'maya']);
  const { pos } = layoutTree(t);
  assert.ok(pos.leo.x < pos.maya.x);
});

test('lines to children are straight or make a clear turn, never a tiny kink', () => {
  for (const p of layoutTree(sample()).paths.filter(p => p.kind === 'child')) {
    const step = Math.abs(p.from.x - p.to.x);
    assert.ok(step < 0.5 || step > 40, `${p.id} steps sideways by ${step}`);
  }
});

test('add buttons never cover a card or each other', () => {
  const t = sample(), layout = layoutTree(t), { pos, W, H } = layout;
  for (const { id } of t.people) {
    const boxes = handlesFor(t, layout, id, 0.9).map(h => ({ l: h.x - 40, r: h.x + 40, t: h.y - 14, b: h.y + 14 }));
    for (const [i, a] of boxes.entries()) {
      for (const p of Object.values(pos)) assert.ok(a.r <= p.x - W / 2 || a.l >= p.x + W / 2 || a.b <= p.y || a.t >= p.y + H, `${id} covers a card`);
      for (const b of boxes.slice(i + 1)) assert.ok(a.r <= b.l || a.l >= b.r || a.b <= b.t || a.t >= b.b, `${id} has overlapping buttons`);
    }
  }
});

test('the whole tree fits on screen, on a laptop or a phone, however large', () => {
  const big = empty();
  let parent = F.addPerson(big, { first: 'Root' });
  for (let g = 0; g < 12; g++) {
    const kids = Array.from({ length: 8 }, () => F.addRelative(big, parent, 'child', {}).id);
    parent = kids[g % 8];
  }
  for (const t of [sample(), big]) {
    const { bounds } = layoutTree(t);
    for (const stage of [{ width: 1360, height: 750 }, { width: 390, height: 680 }]) {
      const cam = fit(stage, bounds);
      assert.ok(cam.x + bounds.left * cam.k >= 0 && cam.x + bounds.right * cam.k <= stage.width);
      assert.ok(cam.y + bounds.top * cam.k >= 0 && cam.y + bounds.bottom * cam.k <= stage.height);
    }
  }
});

test('nonbinary people get neutral words, and a gender is never overwritten', () => {
  const t = sample(), claire = F.person(t, 'claire');
  F.updatePerson(t, 'claire', { gender: 'nonbinary' });
  assert.equal(F.roleName('child', claire), 'child');
  F.addRelationship(t, { personId: 'owen', role: 'wife', relativeId: 'claire' });
  assert.equal(claire.gender, 'nonbinary');
});

test('new partners can share the children who have no second parent', () => {
  const t = empty();
  const add = (first: string) => F.addPerson(t, { first });
  const [ana, leo, mia, zoe, dad] = ['Ana', 'Leo', 'Mia', 'Zoe', 'Dad'].map(add);
  for (const c of [leo, mia, zoe]) F.addRelationship(t, { personId: ana, role: 'child', relativeId: c });
  const { id: bo } = F.addRelative(t, ana, 'spouse', {});
  t.links.push({ type: 'parent', from: dad, to: zoe });
  const [group, ...rest] = F.childrenToShare(t, ana, bo);
  assert.deepEqual([group.newParentId, group.children.map(c => c.first), rest.length], [bo, ['Leo', 'Mia'], 0]);
  F.linkChildren(t, bo, [leo]);
  assert.deepEqual(F.parentsOf(t, leo).sort(), [ana, bo].sort());
  assert.deepEqual(F.childrenToShare(t, ana, bo)[0].children.map(c => c.first), ['Mia']);
});

test('sharing children works both ways, and never offers an impossible parent', () => {
  const t = empty();
  const [a, b, kidA, kidB] = ['A', 'B', 'KidA', 'KidB'].map(first => F.addPerson(t, { first }));
  F.addRelationship(t, { personId: a, role: 'child', relativeId: kidA });
  F.addRelationship(t, { personId: b, role: 'child', relativeId: kidB });
  F.addRelationship(t, { personId: a, role: 'spouse', relativeId: b });
  assert.deepEqual(F.childrenToShare(t, a, b).map(g => [g.newParentId, g.children.map(c => c.id)]), [[b, [kidA]], [a, [kidB]]]);
  t.links.push({ type: 'spouse', from: kidA, to: b });
  assert.deepEqual(F.childrenToShare(t, a, b).map(g => g.newParentId), [a]);
});

test('brothers and sisters stay level when one marries into a family with more generations', () => {
  const t = empty();
  const add = (...names: string[]) => names.map(first => F.addPerson(t, { first }));
  const parentOf = (parent: string, ...kids: string[]) => kids.forEach(c => F.addRelationship(t, { personId: parent, role: 'child', relativeId: c }));
  const [dad, an, hanh, salina, niece, husband, his, hisGrand, hisGreat, child] =
    add('Dad', 'An', 'Hanh', 'Salina', 'Niece', 'Husband', 'HisDad', 'HisGrandad', 'HisGreatGrandad', 'Child');
  parentOf(dad, an, hanh, salina);
  parentOf(an, niece);
  F.addRelationship(t, { personId: salina, role: 'spouse', relativeId: husband });
  parentOf(salina, child);
  parentOf(husband, child);
  // Growing one side a generation at a time must never pull the other side apart.
  for (const [older, younger] of [[his, husband], [hisGrand, his], [hisGreat, hisGrand]]) {
    parentOf(older, younger);
    const { generation: g } = layoutTree(t);
    assert.deepEqual([g[an], g[hanh], g[husband]], [g[salina], g[salina], g[salina]]);
    assert.deepEqual([g[dad], g[niece], g[child]], [g[salina] - 1, g[salina] + 1, g[salina] + 1]);
  }
  // A marriage across generations can't be drawn perfectly, but only moves the people it has to.
  const [late] = add('Late');
  parentOf(niece, late);
  const [uncle] = add('Uncle');
  parentOf(dad, uncle);
  F.addRelationship(t, { personId: uncle, role: 'spouse', relativeId: late });
  const { generation: g } = layoutTree(t);
  assert.equal(g[uncle], g[late]);
  assert.deepEqual([g[an], g[hanh]], [g[salina], g[salina]]);
  assertNoOverlap(t);
});

// Every upright and sideways stretch of a line to a child, checked against every card it isn't about.
function assertLinesClear(tree: FamilyData, focus?: string) {
  const { pos, paths, W, H } = layoutTree(tree, focus);
  for (const p of paths.filter(p => p.kind === 'child')) {
    const child = p.id.slice(6), own = [child, ...F.parentsOf(tree, child)];
    let x = 0, y = 0;
    for (const [, command, rest] of p.d.matchAll(/([MVHQ])([^MVHQ]*)/g)) {
      const n = rest.trim().split(/\s+/).map(Number);
      const [nx, ny] = command === 'V' ? [x, n[0]] : command === 'H' ? [n[0], y] : n.slice(-2);
      if (command !== 'M') for (const { id } of tree.people) {
        const c = pos[id], hits = Math.max(x, nx) > c.x - W / 2 + 1 && Math.min(x, nx) < c.x + W / 2 - 1 && Math.max(y, ny) > c.y + 1 && Math.min(y, ny) < c.y + H - 1;
        assert.ok(!hits || own.includes(id), `the line to ${child} runs behind ${id}`);
      }
      [x, y] = [nx, ny];
    }
    assert.ok(Math.abs(x - pos[child].x) < 0.01 && Math.abs(y - pos[child].y) < 0.01, 'the line reaches the child');
  }
}

test('lines never run behind a card, even when someone marries into a later generation', () => {
  const t = sample();
  assertLinesClear(t);
  // Margaret's brother-in-law's family: an uncle who marries someone a generation, then two, below him.
  for (const partner of ['ben', 'nora']) {
    const t = sample(), uncle = F.addPerson(t, { first: 'Uncle' });
    F.addRelationship(t, { personId: 'walter', role: 'child', relativeId: uncle, otherParentId: 'ruth' });
    F.addRelationship(t, { personId: uncle, role: 'spouse', relativeId: partner });
    const pos = assertNoOverlap(t);
    assert.equal(pos[uncle].y, pos[partner].y);
    assertLinesClear(t);
  }
});

test('deleting someone who holds the family together leaves a blank card', () => {
  const t = empty(), [mum, a, b] = ['Mum', 'A', 'B'].map(first => F.addPerson(t, { first, bio: 'x' }));
  for (const c of [a, b]) F.addRelationship(t, { personId: mum, role: 'child', relativeId: c });
  assert.equal(F.deletePerson(t, mum), true);
  assert.deepEqual([F.siblingsOf(t, a), F.isPlaceholder(F.person(t, mum))], [[b], true]);
  assert.equal(F.deletePerson(t, mum), false, 'the blank card can be deleted too');
  assert.equal(t.people.length, 2);
  // Nobody depends on Theo, and Walter's children still have Ruth.
  const s = sample();
  assert.deepEqual([F.deletePerson(s, 'theo'), F.deletePerson(s, 'walter'), s.people.length], [false, false, 19]);
  assert.equal(F.deletePerson(s, 'ruth'), true);
});

test('a real parent takes over a blank one', () => {
  const t = empty(), [a, b, mum, dad] = ['A', 'B', 'Mum', 'Dad'].map(first => F.addPerson(t, { first }));
  F.addRelationship(t, { personId: a, role: 'sibling', relativeId: b }); // makes a blank parent
  F.addRelationship(t, { personId: a, role: 'mother', relativeId: mum });
  F.addRelationship(t, { personId: a, role: 'father', relativeId: dad });
  assert.equal(t.people.length, 4);
  assert.deepEqual([F.parentsOf(t, a), F.parentsOf(t, b)], [[mum, dad], [mum]]);
});

test('a second partner is only added on purpose', () => {
  const t = sample(), extra = F.addPerson(t, { first: 'Extra' });
  assert.throws(() => F.movePerson(t, extra, 'anna', 'spouse'), /Anna already has a partner, Chris/); // dragging
  assert.throws(() => F.movePerson(t, 'anna', extra, 'spouse'), /already has a partner/);
  // Kit's other parent may be Anna's partner, or someone else.
  const kit = F.addPerson(t, { first: 'Kit' });
  F.addRelationship(t, { personId: 'anna', role: 'child', relativeId: kit });
  assert.deepEqual(F.parentChoices(t, kit).map(p => p.id), ['chris']);
  const other = structuredClone(t);
  F.addRelationship(other, { personId: kit, role: 'mother', relativeId: extra });
  assert.deepEqual([F.parentsOf(other, kit), F.partnersOf(other, 'anna')], [['anna', extra], ['chris', extra]]);
  F.addRelative(t, kit, 'parent', { relativeId: 'chris' });
  assert.deepEqual([F.parentsOf(t, kit), F.parentChoices(t, kit)], [['anna', 'chris'], []]);
  t.links.push({ type: 'spouse', from: 'margaret', to: extra });
  assertNoOverlap(t);
  F.addRelationship(t, { personId: 'margaret', role: 'child', relativeId: F.addPerson(t, {}), otherParentId: extra });
});

test('unlikely years get a note', () => {
  const t = sample(), note = (id: string, born: number | null, died: number | null = null) => {
    const copy = structuredClone(t);
    F.updatePerson(copy, id, { born, died });
    return F.yearsNote(copy, id, 2026);
  };
  for (const { id } of t.people) assert.equal(F.yearsNote(t, id, 2026), null, id);
  assert.match(note('nora', 1950)!, /isn’t younger/);
  assert.match(note('anna', 2010)!, /would have been 7/);
  assert.match(note('leo', 2990)!, /hasn’t happened/);
  assert.match(note('walter', 1931, 1950)!, /after Walter died/);
  assert.match(note('iris', 1800, 1999)!, /199 years old/);
  assert.equal(note('anna', null), null);
});

test('partners from two generations of one family don’t stretch the tree', () => {
  const t = empty(), [ann, kid, dan, baby] = ['Ann', 'Kid', 'Dan', 'Baby'].map(first => F.addPerson(t, { first }));
  F.addRelationship(t, { personId: ann, role: 'child', relativeId: kid });
  t.links.push({ type: 'spouse', from: dan, to: ann }, { type: 'spouse', from: dan, to: kid }); // from before the limit of one
  F.addRelationship(t, { personId: kid, role: 'child', relativeId: baby, otherParentId: dan });
  const { generation: g } = layoutTree(t);
  assert.deepEqual([g[ann], g[dan], g[kid], g[baby]], [0, 0, 1, 2]);
  assertNoOverlap(t);
  assertLinesClear(t);
});

test('names can be written surname first, and are found in any order', () => {
  const p = { ...sample().people[0], first: 'Van An', last: 'Tran' };
  assert.deepEqual([F.fullName(p, {}), F.fullName(p, { lastFirst: true })], ['Van An Tran', 'Tran Van An']);
  assert.ok(matchesName(p, 'tran an') && matchesName(p, 'an tran') && !matchesName(p, 'an hale'));
});

test('a viewer starts with their parents, siblings, partner and children in view', () => {
  const t = sample(), layout = layoutTree(t), { pos, H } = layout, box = familyBox(t, layout, 'anna');
  for (const id of ['anna', 'thomas', 'sofia', 'ben', 'chris', 'nora', 'theo']) {
    assert.ok(pos[id].x > box.left && pos[id].x < box.right && pos[id].y >= box.top && pos[id].y + H <= box.bottom, id);
  }
  for (const stage of [{ width: 1300, height: 760 }, { width: 390, height: 680 }]) {
    const cam = fit(stage, box);
    assert.ok(cam.x + box.left * cam.k >= 0 && cam.x + box.right * cam.k <= stage.width);
    assert.ok(cam.y + box.top * cam.k >= 0 && cam.y + box.bottom * cam.k <= stage.height);
  }
  assert.ok(pos.walter.y < box.top && box.right - box.left < layout.bounds.right - layout.bounds.left);
  assert.ok(matchesName(F.person(t, 'anna'), 'hale an') && matchesName(F.person(t, 'anna'), 'ANNA h') && !matchesName(F.person(t, 'anna'), 'ben'));
});

test('people can be found by nickname', () => {
  const p = { ...sample().people[0], nickname: 'Wally, Pop' };
  assert.ok(matchesName(p, 'pop') && matchesName(p, 'wal'));
  assert.deepEqual([F.nicknamesOf(p), F.nicknamesOf({ ...p, nickname: ' Wally ; Pop,, ' }), F.nicknamesOf(sample().people[0])], ['“Wally”, “Pop”', '“Wally”, “Pop”', '']);
});

test('big families joined by marriage keep their branches apart', () => {
  // Two large families joined by Ann and Bob, whose child Cat married into a third.
  const t = empty(), ids: Record<string, string> = {};
  const id = (name: string) => (ids[name] ??= F.addPerson(t, { first: name }));
  const family = (parents: string, kids: string) => {
    const [a, b] = parents.split('+').map(id);
    if (b && !F.spousesOf(t, a).includes(b)) F.addRelationship(t, { personId: a, role: 'spouse', relativeId: b });
    kids.split(' ').forEach(k => F.addRelationship(t, { personId: a, role: 'child', relativeId: id(k), otherParentId: b }));
  };
  family('g1+g2', 'a1 a2 Ann a3 a4 a5');
  family('g3+g4', 'b1 b2 Bob b3 b4');
  family('Ann+Bob', 'k1 Cat k2');
  for (const [p, n] of [['a3', 2], ['a5', 2], ['b2', 2], ['a1', 3], ['a2', 2], ['a4', 4], ['b1', 2], ['b3', 3], ['b4', 1]] as const) family(p, Array.from({ length: n }, (_, i) => p + i).join(' '));
  family('h1+h2', 'c1 Cal c2');
  family('i1+i2', 'e1 e2 e3 h1 e4'); // the third family has grandparents too, so a line has to pass over them
  family('c1', 'd1 d2');
  F.addRelationship(t, { personId: id('Cat'), role: 'spouse', relativeId: id('Cal') });

  const { pos, paths, W } = layoutTree(t);
  assertNoOverlap(t);
  assertLinesClear(t);
  // How far each family's lines reach sideways, and at what height.
  const reach = new Map<string, { row: number; left: number; right: number }>();
  for (const p of paths.filter(p => p.kind === 'child')) {
    const parents = F.parentsOf(t, p.id.slice(6)), key = [...parents].sort().join();
    const { left, right } = reach.get(key) ?? { left: Infinity, right: -Infinity };
    reach.set(key, { row: pos[parents[0]].y, left: Math.min(left, p.from.x, p.to.x), right: Math.max(right, p.from.x, p.to.x) });
  }
  const all = [...reach.values()];
  const tangled = all.flatMap((a, i) => all.slice(i + 1).filter(b => a.row === b.row && a.left < b.right && b.left < a.right));
  assert.ok(tangled.length <= 1, `${tangled.length} pairs of families have lines over each other`);
  // Where one family's line has to pass another's, it crosses it once, not once for each child.
  const strokes = paths.filter(p => p.kind === 'child').flatMap(p => {
    let x = 0, y = 0;
    return [...p.d.matchAll(/([MVHQ])([^MVHQ]*)/g)].map(([, command, rest]) => {
      const n = rest.trim().split(/\s+/).map(Number), from = { x, y };
      [x, y] = command === 'V' ? [x, n[0]] : command === 'H' ? [n[0], y] : n.slice(-2);
      return { family: p.family, command, left: Math.min(from.x, x), right: Math.max(from.x, x), top: Math.min(from.y, y), bottom: Math.max(from.y, y) };
    });
  });
  const crossings = new Set(strokes.filter(s => s.command === 'H').flatMap(h => strokes
    .filter(v => v.command === 'V' && v.family !== h.family && v.left > h.left + 1 && v.left < h.right - 1 && h.top > v.top + 1 && h.top < v.bottom - 1)
    .map(v => `${Math.round(v.left)},${Math.round(h.top)}`)));
  assert.ok(crossings.size <= 1, `lines cross in ${crossings.size} places`);
  // Neighbours from different families stand further apart than brothers and sisters.
  const gap = (a: string, b: string) => Math.abs(pos[ids[a]].x - pos[ids[b]].x) - W;
  assert.ok(gap('a10', 'a11') < gap('a12', 'a20'));
});

test('someone looking at the tree has their close family together, with in-laws at the ends', () => {
  const t = empty(), ids: Record<string, string> = {};
  const id = (name: string) => (ids[name] ??= F.addPerson(t, { first: name }));
  const family = (a: string, b: string, kids: string) => {
    if (!F.spousesOf(t, id(a)).includes(id(b))) F.addRelationship(t, { personId: id(a), role: 'spouse', relativeId: id(b) });
    kids.split(' ').forEach(k => F.addRelationship(t, { personId: id(a), role: 'child', relativeId: id(k), otherParentId: id(b) }));
  };
  family('g1', 'g2', 'aunt1 aunt2 dad aunt3');
  family('g3', 'g4', 'uncle1 mum uncle2');
  family('h1', 'h2', 'in1 in2 husband in3'); // the family aunt2 married into
  family('dad', 'mum', 'sis me bro');
  family('aunt1', 'x1', 'c1 c2');
  family('aunt2', 'husband', 'c3 c4');
  family('aunt3', 'x3', 'c5');
  family('uncle1', 'y1', 'c6 c7');
  family('uncle2', 'y2', 'c8');
  family('in1', 'z1', 'far1 far2 far3');
  family('in3', 'z3', 'far4 far5');
  const row = (focus: string) => {
    const { pos } = layoutTree(t, id(focus));
    assertNoOverlap(t, id(focus));
    assertLinesClear(t, id(focus));
    return Object.keys(ids).filter(n => pos[ids[n]].y === pos[ids.me].y).sort((a, b) => pos[ids[a]].x - pos[ids[b]].x);
  };
  const near = /^(me|sis|bro|c\d)$/, mine = row('me');
  const places = mine.flatMap((n, i) => (near.test(n) ? [i] : []));
  assert.equal(places.length, 11);
  assert.equal(places[10] - places[0], 10, `someone else stands among them: ${mine.join(' ')}`);
  // Each parent's side stays on its own side, and brothers and sisters stay in order.
  assert.deepEqual(mine.filter(n => /^(me|sis|bro)$/.test(n)), ['sis', 'me', 'bro']);
  const at = (n: string) => Math.sign(mine.indexOf(n) - mine.indexOf('me'));
  assert.ok(['c1', 'c2', 'c3', 'c4', 'c5'].every(n => at(n) === at('c1')) && ['c6', 'c7', 'c8'].every(n => at(n) === -at('c1')));
  // Seen from the other family, it's their cousins who stand together.
  const theirs = row('far1').flatMap((n, i) => (/^(far\d|c3|c4)$/.test(n) ? [i] : []));
  assert.equal(theirs[theirs.length - 1] - theirs[0], theirs.length - 1);
});

test('search ignores accents, and puts whole names before parts of names', () => {
  const people = [['Thị Hoàng Lan', 'Phạm'], ['An', 'Đinh'], ['Anh', 'Dinh'], ['Søren', 'Łukasz'], ['Thanh', 'Đỗ']]
    .map(([first, last], i) => ({ ...sample().people[0], id: `p${i}`, first, last, nickname: '' }));
  const found = (query: string) => F.findPeople(people, query, {}).map(p => p.first);
  assert.deepEqual(found('dinh'), ['An', 'Anh']);
  assert.deepEqual([found('ĐINH'), found('đinh an')], [['An', 'Anh'], ['An', 'Anh']]);
  assert.deepEqual([found('pham thi hoang lan'), found('do thanh'), found('soren lukasz')], [['Thị Hoàng Lan'], ['Thanh'], ['Søren']]);
  assert.deepEqual(found('an'), ['An', 'Anh', 'Thanh', 'Thị Hoàng Lan']);
  assert.equal(found('').length, 5);
  assert.deepEqual(found('hale'), []);
});

test('a profile says who someone is to the person in the start view', () => {
  const t = sample();
  const add = (id: string, first: string, gender: Person['gender'], links: [('parent' | 'spouse'), string, string][]) => {
    t.people.push({ ...structuredClone(F.person(t, 'iris')), id, first, gender });
    t.links.push(...links.map(([type, from, to]) => ({ type, from, to })));
  };
  const is = (viewer: string, id: string, words: string | null) => assert.equal(relationTo(t, viewer, id), words, `${id} to ${viewer}`);
  is('anna', 'anna', null);
  is('anna', 'iris', null); // not connected
  is('anna', 'thomas', 'Anna’s father');
  is('anna', 'ruth', 'Anna’s grandmother');
  is('nora', 'walter', 'Nora’s great-grandfather');
  is('walter', 'nora', 'Walter’s great-granddaughter');
  is('anna', 'ben', 'Anna’s brother');
  is('anna', 'chris', 'Anna’s husband');
  is('anna', 'margaret', 'Anna’s aunt');
  is('anna', 'priya', 'Anna’s aunt-in-law');
  is('priya', 'anna', 'Priya’s niece-in-law');
  is('nora', 'daniel', 'Nora’s great-uncle');
  is('daniel', 'theo', 'Daniel’s great-nephew');
  is('anna', 'maya', 'Anna’s cousin');
  is('nora', 'maya', 'Nora’s cousin once removed');
  is('chris', 'maya', 'Chris’s cousin-in-law');
  is('chris', 'sofia', 'Chris’s mother-in-law');
  is('sofia', 'chris', 'Sofia’s son-in-law');
  is('chris', 'ben', 'Chris’s brother-in-law');
  is('priya', 'thomas', 'Priya’s brother-in-law'); // her husband's sister's husband
  is('claire', 'george', 'Claire’s stepfather');
  is('george', 'claire', 'George’s stepdaughter');
  is('claire', 'owen', 'Claire’s brother');
  is('walter', 'elena', 'Walter’s daughter-in-law’s mother');
  is('claire', 'sofia', 'Claire’s aunt-in-law');
  is('claire', 'daniel', 'Claire’s aunt-in-law’s brother');

  add('wes', 'Wes', 'male', [['spouse', 'wes', 'maya']]);
  add('wen', 'Wen', 'female', [['parent', 'wen', 'wes']]);
  is('nora', 'wes', 'Nora’s cousin-in-law once removed');
  is('nora', 'wen', 'Mother of Nora’s cousin-in-law once removed');
  add('kit', 'Kit', 'female', [['parent', 'maya', 'kit']]);
  is('nora', 'kit', 'Nora’s second cousin');
  add('sam', 'Sam', 'female', [['parent', 'george', 'sam']]);
  is('claire', 'sam', 'Claire’s stepsister');

  // Without a gender, or a word for theirs, it stays neutral.
  F.person(t, 'margaret').gender = 'nonbinary';
  F.person(t, 'anna').gender = '';
  F.person(t, 'priya').gender = '';
  is('ben', 'margaret', 'Ben’s parent’s sibling');
  is('nora', 'margaret', 'Nora’s grandparent’s sibling');
  is('margaret', 'anna', 'Margaret’s sibling’s child');
  is('ben', 'anna', 'Ben’s sibling');
  is('ben', 'priya', 'Ben’s uncle’s spouse');

  F.person(t, 'ben').first = F.person(t, 'ben').last = '';
  is('ben', 'anna', null); // nobody to name
});

test('children from an earlier relationship can have their own second parent', () => {
  const t = empty(), id = (first: string) => t.people.find(p => p.first === first)?.id ?? F.addPerson(t, { first });
  for (const c of ['Ed', 'Flo', 'Gus', 'Hal']) F.addRelationship(t, { personId: id('Dad'), role: 'child', relativeId: id(c), otherParentId: id('Wife') });
  for (const c of ['Ana', 'Bob']) F.addRelationship(t, { personId: id('Dad'), role: 'child', relativeId: id(c) });
  assert.deepEqual([F.parentChoices(t, id('Ana')), F.onlySharing(t, id('Ana'))].map(l => l.map(p => p.first)), [['Wife'], ['Bob']]);
  const { id: mum, parentOf } = F.addRelative(t, id('Ana'), 'parent', {});
  assert.deepEqual(parentOf, ['Ana', 'Bob']);
  assert.deepEqual(F.childrenOf(t, mum), [id('Ana'), id('Bob')]);
  assert.deepEqual(F.childrenOf(t, id('Wife')).length, 4);
  // A third relationship, too.
  F.addRelationship(t, { personId: id('Dad'), role: 'child', relativeId: id('Cy') });
  assert.equal(F.parentChoices(t, id('Cy')).length, 2);
  F.addRelative(t, id('Cy'), 'parent', {});
  for (const focus of [undefined, id('Ana'), id('Ed'), id('Cy')]) assertNoOverlap(t, focus);
  assertLinesClear(t);
});
