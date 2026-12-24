// Run with: npm test
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { FamilyData, Role } from '../src/types';
import * as F from '../src/lib/family';
import { layoutTree } from '../src/lib/layout';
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
  assert.throws(add('iris', 'sister', 'nora'), /Add a parent/);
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
