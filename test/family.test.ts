// Run with: npm test
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { FamilyData, Role } from '../src/types';
import * as F from '../src/lib/family';
import { layoutTree } from '../src/lib/layout';
import { fit } from '../src/lib/camera';
import { focusBox, handlesFor, targetAt } from '../src/lib/placement';
import { mockDatabase } from '../src/lib/mockData';

const demo = () => mockDatabase().trees[0];
const empty = (): FamilyData => ({ people: [], links: [] });

function assertNoOverlap(tree: FamilyData) {
  const { pos, W, H } = layoutTree(tree);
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

test('demo tree: no overlaps, parents above children, couples level', () => {
  const t = demo(), pos = assertNoOverlap(t);
  for (const l of t.links) {
    if (l.type === 'parent') assert.ok(pos[l.from].y < pos[l.to].y);
    else assert.equal(pos[l.from].y, pos[l.to].y);
  }
});

test('generations count down from the oldest, skipping unconnected people', () => {
  const { generation } = layoutTree(demo());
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
  const t = demo();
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
  assert.deepEqual(F.splitName('Mary Ann Hale'), { first: 'Mary Ann', last: 'Hale' });
  assert.deepEqual(F.splitName(' Leo '), { first: 'Leo', last: '' });
});

test('spots around a card match what is possible', () => {
  const t = demo(), layout = layoutTree(t);
  const spots = (id: string) => handlesFor(t, layout, id, 1).map(h => h.key).sort();
  assert.deepEqual(spots('margaret'), ['child-george', 'child-peter', 'sibling', 'spouse']); // has both parents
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
  const t = demo();
  F.movePerson(t, 'anna', 'daniel', 'child', 'priya'); // to another family
  assert.deepEqual(F.parentsOf(t, 'anna').sort(), ['daniel', 'priya']);
  assert.deepEqual(F.childrenOf(t, 'anna'), ['nora', 'theo']);
  assert.deepEqual(F.spousesOf(t, 'anna'), ['chris']);
  F.movePerson(t, 'ben', 'owen', 'spouse'); // marrying keeps your parents
  assert.deepEqual(F.parentsOf(t, 'ben').sort(), ['sofia', 'thomas']);
  assert.throws(() => F.movePerson(t, 'maya', 'daniel', 'child', 'priya'), /already here/);
  assert.throws(() => F.movePerson(demo(), 'walter', 'nora', 'child'), /descendant/);
});

test('siblings can be rearranged by hand', () => {
  const t = demo();
  const target = targetAt(t, layoutTree(t), 'leo', layoutTree(t).pos.maya.x - 90, layoutTree(t).pos.maya.y + 30);
  assert.deepEqual([target?.id, target?.spot], ['maya', 'before']);
  F.arrangeSiblings(t, ['leo', 'maya']);
  const { pos } = layoutTree(t);
  assert.ok(pos.leo.x < pos.maya.x);
});

test('lines to children are straight or make a clear turn, never a tiny kink', () => {
  for (const p of layoutTree(demo()).paths.filter(p => p.kind === 'child')) {
    const step = Math.abs(p.from.x - p.to.x);
    assert.ok(step < 0.5 || step > 40, `${p.id} steps sideways by ${step}`);
  }
});

test('add buttons never cover a card or each other', () => {
  const t = demo(), layout = layoutTree(t), { pos, W, H } = layout;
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
  for (const t of [demo(), big]) {
    const { bounds } = layoutTree(t);
    for (const stage of [{ width: 1360, height: 750 }, { width: 390, height: 680 }]) {
      const cam = fit(stage, bounds);
      assert.ok(cam.x + bounds.left * cam.k >= 0 && cam.x + bounds.right * cam.k <= stage.width);
      assert.ok(cam.y + bounds.top * cam.k >= 0 && cam.y + bounds.bottom * cam.k <= stage.height);
    }
  }
});

test('any gender works, and is never overwritten', () => {
  const t = demo(), claire = F.person(t, 'claire');
  F.updatePerson(t, 'claire', { gender: 'Non-binary' });
  assert.equal(F.roleName('child', claire), 'child');
  F.addRelationship(t, { personId: 'owen', role: 'wife', relativeId: 'claire' });
  assert.equal(claire.gender, 'Non-binary');
  F.updatePerson(t, 'claire', { gender: 'Female' });
  assert.equal(F.roleName('child', claire), 'daughter');
});
