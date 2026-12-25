// Saving, conflicts and lost connections, with a pretend server and browser.
import assert from 'node:assert/strict';
import { beforeEach, test, vi } from 'vitest';
import type { TreeContent } from '../src/types';

const server = { code: '', version: 0, tree: null as TreeContent | null, down: false, loseReply: false, saves: 0 };
vi.mock('../src/lib/api', () => {
  class ApiError extends Error {
    constructor(readonly status: number) { super(`status ${status}`); }
    get temporary() { return this.status === 0; }
  }
  const check = (code: string) => {
    if (server.down) throw new ApiError(0);
    if (code !== server.code) throw new ApiError(404);
  };
  const replied = () => { if (server.loseReply) { server.loseReply = false; throw new ApiError(0); } };
  return {
    ApiError,
    createTree: async (code: string, tree: TreeContent) => {
      if (server.down) throw new ApiError(0);
      Object.assign(server, { code, tree: structuredClone(tree), version: 1 });
      return { version: 1 };
    },
    loadTree: async (code: string) => { check(code); return structuredClone({ ...server.tree!, shareToken: null, version: server.version }); },
    saveTree: async (code: string, version: number, tree: TreeContent) => {
      check(code);
      if (version !== server.version) throw new ApiError(409);
      server.saves++;
      server.tree = structuredClone(tree);
      server.version++;
      replied();
      return { version: server.version };
    },
    changeCode: async (code: string, next: string) => { check(code); server.code = next; replied(); return {}; },
  };
});

const saved = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v), removeItem: (k: string) => saved.delete(k),
});
vi.stubGlobal('window', { addEventListener() {} });
vi.stubGlobal('document', { addEventListener() {}, hidden: false });
// Read the state the way a component would, without rendering one.
vi.mock('react', async original => ({ ...(await original<object>()), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }));
const store = await import('../src/lib/store');
const now = () => store.useStore();
const rename = (name: string) => store.updateTree(t => { t.name = name; });
const elsewhere = (name: string) => { server.tree!.name = name; server.version++; };

beforeEach(async () => {
  vi.useFakeTimers();
  await store.closeTree({ discard: true });
  saved.clear();
  Object.assign(server, { down: false, loseReply: false, saves: 0 });
  await store.startTree();
});
const wait = (ms = 1000) => vi.advanceTimersByTimeAsync(ms);

test('quick edits are saved together', async () => {
  rename('A'); rename('B');
  assert.equal(now().save, 'saving');
  await wait();
  assert.deepEqual([server.tree!.name, server.saves, now().save], ['B', 1, 'saved']);
});

test('edits made offline are kept and saved later', async () => {
  server.down = true;
  rename('Offline');
  await wait();
  assert.equal(now().save, 'offline');
  await assert.rejects(store.closeTree(), /aren’t saved yet/);
  server.down = false;
  await wait(6000);
  assert.deepEqual([server.tree!.name, now().save], ['Offline', 'saved']);
});

test('a lost reply isn’t mistaken for someone else’s change', async () => {
  server.loseReply = true;
  rename('Mine');
  await wait(7000);
  assert.deepEqual([now().save, server.saves], ['saved', 1]);
  rename('Again');
  await wait();
  assert.equal(server.tree!.name, 'Again');
});

test('a clash waits for a choice, and either choice works', async () => {
  for (const keep of ['mine', 'theirs'] as const) {
    elsewhere('Theirs');
    const undo = rename('Mine');
    await wait();
    assert.equal(now().save, 'conflict');
    assert.equal(server.tree!.name, 'Theirs', 'nothing is overwritten before the choice');
    await store.resolveConflict(keep);
    const expected = keep === 'mine' ? 'Mine' : 'Theirs';
    assert.deepEqual([server.tree!.name, now().tree!.name, now().save], [expected, expected, 'saved']);
    if (keep === 'theirs') assert.throws(undo, /can’t be undone/);
  }
});

test('a replaced code still opens the tree if the reply was lost', async () => {
  const old = now().code;
  server.loseReply = true;
  await assert.rejects(store.replaceCode());
  await store.openRemembered();
  assert.equal(now().status, 'ready');
  assert.notEqual(now().code, old);
  assert.equal(saved.get('family-tree-code'), server.code);
});

test('edits stop being sent once the code has been replaced elsewhere', async () => {
  server.code = 'changed';
  rename('Mine');
  await wait();
  assert.equal(now().save, 'lost');
});

test('a tree from before the server can be brought over', async () => {
  saved.set('family-tree-prototype-v1', JSON.stringify({ session: 'u', users: [], trees: [{
    ownerId: 'u', name: 'Old tree', shareToken: 'x', links: [],
    people: [{ id: 'a', first: 'Ada', last: '', gender: '', born: 1900, died: null, notes: 'Hello' }],
  }] }));
  await store.startFromEarlier();
  assert.deepEqual([server.tree!.name, server.tree!.people[0].bio, server.tree!.people[0].photos], ['Old tree', 'Hello', []]);
});

test('the name order survives reopening the tree', async () => {
  store.updateTree(t => { t.lastFirst = true; });
  await wait();
  await store.openRemembered();
  assert.equal(now().tree!.lastFirst, true);
});
