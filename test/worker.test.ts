// Runs the real Worker code against a temporary local D1 database.
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';
import { codeInLink, newCode, passwordKey, readCode, readCustomCode, readViewCode } from '../src/lib/code';
import { sampleTree } from './sampleFamily';
import { cleanTree } from '../src/lib/treeData';
import { type Env, startWorker, worker } from './workerEnv';

let env: Env, dispose: () => Promise<void>;
const tree = cleanTree(sampleTree());

beforeAll(async () => { ({ env, dispose } = await startWorker()); });
afterAll(() => dispose?.());

async function call(method: string, path: string, code?: string | null, body?: unknown) {
  const response = await worker.fetch(new Request(`http://test/api${path}`, {
    method, headers: code ? { Authorization: `Bearer ${code}` } : {}, body: body === undefined ? undefined : JSON.stringify(body),
  }), env);
  return { status: response.status, body: await response.json() };
}
async function create() {
  const code = newCode();
  assert.equal((await call('POST', '/trees', null, { code, tree })).status, 201);
  return code;
}

test('codes are readable however they are typed', () => {
  const code = newCode();
  assert.match(code, /^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  assert.equal(readCode(` ${code.toLowerCase().replaceAll('-', ' ')} `), code);
  assert.equal(readCode(`​${code.replaceAll('-', '–')}⁠`), code); // as chat apps can change it
  assert.equal(codeInLink(` https://example.com/#/edit/${code}
`), code);
  assert.equal(codeInLink('https://example.com/#/edit/h%C3%A2le-family'), 'hâle-family');
  assert.equal(codeInLink(code), code);
  assert.equal(readCode('smith'), null);
  assert.equal(readCode('0000-1111-OOOO'), null);
});

test('a tree comes back as it was saved, and only with its code', async () => {
  const code = await create();
  const { body } = await call('GET', '/tree', code);
  assert.deepEqual(body, { ...tree, shareToken: null, custom: null, version: 1 });
  assert.equal((await call('GET', '/tree', newCode())).status, 404);
  assert.equal((await call('GET', '/tree')).status, 404);
  const { results } = await env.DB.prepare('SELECT * FROM trees').all();
  assert.ok(results.length > 0 && !JSON.stringify(results).includes(code), 'the code itself is not stored');
});

test('a code can’t take over an existing tree', async () => {
  const code = await create(), other = await create();
  assert.equal((await call('POST', '/trees', null, { code, tree })).status, 400);
  assert.equal((await call('POST', '/code', other, { code })).status, 400);
  assert.equal((await call('GET', '/tree', other)).status, 200);
});

test('saving from an old version is refused, not overwritten', async () => {
  const code = await create();
  assert.deepEqual((await call('PUT', '/tree', code, { version: 1, tree: { ...tree, name: 'First' } })).body, { version: 2 });
  assert.equal((await call('PUT', '/tree', code, { version: 1, tree: { ...tree, name: 'Second' } })).status, 409);
  assert.equal((await call('GET', '/tree', code)).body.name, 'First');
});

test('broken or oversized trees are refused', async () => {
  const code = await create();
  const put = async (t: unknown) => (await call('PUT', '/tree', code, { version: 1, tree: t })).status;
  assert.equal(await put({ name: 'x', people: 'none', links: [] }), 400);
  assert.equal(await put({ ...tree, links: [{ type: 'parent', from: 'nobody', to: 'anna' }] }), 400);
  assert.equal(await put({ ...tree, people: [{ ...tree.people[0], bio: 'x'.repeat(1_600_000) }], links: [] }), 413);
  assert.equal((await call('GET', '/tree', code)).body.version, 1);
});

test('share links are read-only and can be turned off', async () => {
  const code = await create();
  const { shareToken } = (await call('POST', '/share', code)).body;
  assert.equal((await call('POST', '/share', code)).body.shareToken, shareToken, 'asking twice keeps the link');
  assert.equal((await call('GET', `/view/${shareToken}`)).body.name, tree.name);
  assert.equal((await call('PUT', '/tree', shareToken, { version: 1, tree })).status, 404);
  assert.equal((await call('PUT', `/view/${shareToken}`, null, { version: 1, tree })).status, 404);
  await call('DELETE', '/share', code);
  assert.equal((await call('GET', `/view/${shareToken}`)).status, 404);
});

test('share links are short, and links from before that keep working', async () => {
  const code = await create(), old = 'ab12'.repeat(8);
  const [{ id }] = (await env.DB.prepare('SELECT id FROM trees ORDER BY rowid DESC LIMIT 1').all<{ id: string }>()).results;
  await env.DB.prepare('UPDATE trees SET view_token = ? WHERE id = ?').bind(old, id).run();
  assert.equal((await call('GET', '/tree', code)).body.shareToken, old);
  const { shareToken } = (await call('POST', '/share', code)).body;
  assert.equal(readViewCode(shareToken), shareToken);
  assert.equal(shareToken.length, 10);
  for (const link of [old, shareToken]) assert.equal((await call('GET', `/view/${link}`)).body.name, tree.name);
  await call('DELETE', '/share', code);
  for (const link of [old, shareToken]) assert.equal((await call('GET', `/view/${link}`)).status, 404);
  assert.deepEqual([readViewCode('K7QM4XRT9W'), readViewCode('edit'), readViewCode('k7qm4xrt0w'), readViewCode('k7qm4xrt1w')], ['k7qm4xrt9w', null, null, 'k7qm4xrtlw']);
});

test('a new code replaces the old one', async () => {
  const code = await create(), next = newCode();
  assert.equal((await call('POST', '/code', code, { code: next })).status, 200);
  assert.equal((await call('GET', '/tree', code)).status, 404);
  assert.equal((await call('GET', '/tree', next)).status, 200);
});

test('too many requests are turned away', async () => {
  const deny = { limit: async () => ({ success: false }) };
  assert.equal((await worker.fetch(new Request('http://test/api/tree'), { ...env, REQUESTS: deny })).status, 429);
});

test('any gender can be saved: custom ones keep their word and count as nonbinary', async () => {
  const code = await create();
  const given = [['Agender', ''], ['nonbinary', 'Two-spirit'], ['nonbinary', ''], ['Female', ''], ['male', 'ignored'], ['', '']];
  const people = tree.people.map((p, i) => ({ ...p, order: i, ...(given[i] && { gender: given[i][0], genderLabel: given[i][1] }) }));
  assert.equal((await call('PUT', '/tree', code, { version: 1, tree: { ...tree, people } })).status, 200);
  const saved = (await call('GET', '/tree', code)).body.people;
  assert.deepEqual(saved.slice(0, 6).map((p: { gender: string; genderLabel: string }) => [p.gender, p.genderLabel]),
    [['nonbinary', 'Agender'], ['nonbinary', 'Two-spirit'], ['nonbinary', 'Nonbinary'], ['female', ''], ['male', ''], ['', '']]);
  assert.equal(saved[2].order, 2);
});

test('a chosen look is saved, and a page from before the update can’t erase it', async () => {
  const code = await create();
  const looks = tree.people.map((p, i) => (i ? p : { ...p, look: { hair: 'wavy', beard: 'none', other: 'dropped' } }));
  const put = (version: number, people: unknown, format?: number) => call('PUT', '/tree', code, { version, format, tree: { ...tree, people } });
  assert.equal((await put(1, tree.people)).status, 200, 'an older page keeps working while there’s nothing to lose');
  assert.equal((await put(2, looks, 2)).status, 200);
  const old = await put(3, tree.people);
  assert.equal(old.status, 426);
  assert.match(old.body.error, /refresh/);
  assert.deepEqual((await call('GET', '/tree', code)).body.people[0].look, { hair: 'wavy', beard: 'none' });
  assert.equal((await put(3, tree.people, 2)).status, 200, 'an up-to-date page can reset it');
  assert.ok(!('look' in (await call('GET', '/tree', code)).body.people[0]));
});

test('the name order is saved, shared, and safe from pages that don’t know about it', async () => {
  const code = await create();
  const put = (version: number, lastFirst: boolean | undefined, format: number) => call('PUT', '/tree', code, { version, format, tree: { ...tree, lastFirst } });
  assert.equal((await put(1, true, 3)).status, 200);
  assert.equal((await call('GET', '/tree', code)).body.lastFirst, true);
  const { shareToken } = (await call('POST', '/share', code)).body;
  assert.equal((await call('GET', `/view/${shareToken}`)).body.lastFirst, true);
  assert.equal((await put(2, undefined, 2)).status, 426);
  assert.equal((await put(2, undefined, 3)).status, 200);
  assert.ok(!('lastFirst' in (await call('GET', '/tree', code)).body));
});

test('nicknames are saved, and safe from pages that don’t know about them', async () => {
  const code = await create();
  const people = tree.people.map((p, i) => ({ ...p, nickname: i ? '' : ' Wally, Pop ' }));
  assert.equal((await call('PUT', '/tree', code, { version: 1, format: 3, tree: { ...tree, people } })).status, 200);
  const saved = (await call('GET', '/tree', code)).body.people;
  assert.deepEqual([saved[0].nickname, 'nickname' in saved[1]], ['Wally, Pop', false]);
  assert.equal((await call('PUT', '/tree', code, { version: 2, format: 2, tree })).status, 426);
});

test('custom codes are read the same however they are said', () => {
  for (const text of ['Hale family', 'HALE-FAMILY', ' halefamily ', 'Halé  Famïly']) assert.equal(readCustomCode(text), 'halefamily');
  assert.equal(readCustomCode('Đinh Phạm'), 'dinhpham');
  assert.equal(readCustomCode('家族の木二〇二六'), '家族の木二〇二六');
  for (const text of ['', 'abc', 'a - b - c', 'x'.repeat(41)]) assert.equal(readCustomCode(text), null);
});

test('a custom code replaces the original one, and can be replaced again', async () => {
  const code = await create(), other = await create();
  const { key, custom } = (await call('POST', '/custom', code, { code: 'Hale family' })).body;
  assert.deepEqual(custom, { code: 'halefamily', password: false });
  assert.equal((await call('GET', '/tree', code)).status, 404, 'the original code is gone');
  const opened = (await call('POST', '/open', null, { code: 'HALE-family' })).body.key;
  assert.equal(opened, key);
  assert.deepEqual((await call('GET', '/tree', key)).body.custom, custom);
  assert.equal((await call('PUT', '/tree', key, { version: 1, tree: { ...tree, name: 'By a cousin' } })).status, 200);

  // The code by itself isn't enough: it has to go through /open, where guesses are counted.
  assert.equal((await call('GET', '/tree', 'halefamily')).status, 404);
  assert.equal((await call('POST', '/custom', other, { code: 'halefamily' })).status, 409, 'it’s taken');
  assert.equal((await call('GET', '/tree', other)).body.custom, null, 'and nothing changed for whoever asked');
  // Viewers aren't told about it.
  const { shareToken } = (await call('POST', '/share', key)).body;
  assert.ok(!JSON.stringify((await call('GET', `/view/${shareToken}`)).body).includes('halefamily'));

  // Setting it again shuts out earlier devices, even with the same code.
  const next = (await call('POST', '/custom', key, { code: 'halefamily' })).body.key;
  assert.equal((await call('GET', '/tree', key)).status, 404);
  assert.equal((await call('GET', '/tree', next)).body.name, 'By a cousin');
  // Back to a random one.
  const random = newCode();
  assert.equal((await call('POST', '/code', next, { code: random })).status, 200);
  assert.equal((await call('GET', '/tree', next)).status, 404);
  assert.equal((await call('POST', '/open', null, { code: 'halefamily' })).status, 404);
  assert.equal((await call('GET', '/tree', random)).body.custom, null);
  assert.equal((await call('POST', '/custom', other, { code: 'halefamily' })).status, 200, 'the name is free again');
});

test('a custom code’s password is needed, checked and never stored', async () => {
  const code = await create(), password = await passwordKey('grandma’s pie', 'marinfamily');
  assert.equal(password, await passwordKey('grandma’s pie', 'marinfamily'));
  await call('POST', '/custom', code, { code: 'marinfamily', password });
  const open = async (sent?: unknown) => call('POST', '/open', null, { code: 'marinfamily', password: sent });
  assert.equal((await open()).status, 401);
  assert.equal((await open(await passwordKey('grandmas pie', 'marinfamily'))).status, 403);
  assert.equal((await open('grandma’s pie')).status, 400);
  const { key } = (await open(password)).body;
  assert.deepEqual((await call('GET', '/tree', key)).body.custom, { code: 'marinfamily', password: true });
  const stored = JSON.stringify((await env.DB.prepare('SELECT * FROM trees WHERE custom_code = ?').bind('marinfamily').all()).results);
  assert.ok(![password, key, code].some(secret => stored.includes(secret)));
  assert.equal((await call('POST', '/custom', key, { code: 'tiny' })).status, 400);
});

test('guessing custom codes is slowed down, per visitor and per code', async () => {
  const asked: string[] = [], usual = env.GUESSES;
  env.GUESSES = { limit: async ({ key }: { key: string }) => { asked.push(key); return { success: !key.startsWith('code ') }; } };
  assert.equal((await call('POST', '/open', null, { code: 'quinnfamily' })).status, 429);
  env.GUESSES = usual;
  assert.equal(asked.length, 2);
  assert.equal(asked[1], 'code quinnfamily');
});
