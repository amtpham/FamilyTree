// Photo limits, storage and cleanup, with the real Worker and a temporary local D1.
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';
import { newCode } from '../src/lib/code';
import { cropOf, MAX_ZOOM, moveCrop, WHOLE } from '../src/lib/crop';
import { replacePhoto } from '../src/lib/family';
import { sampleTree } from './sampleFamily';
import { jpegSize, MAX_BYTES, MAX_TOTAL_BYTES, PHOTOS_PER_TREE, shrinkToFit, STORED_PER_TREE } from '../src/lib/photoRules';
import { cleanTree } from '../src/lib/treeData';
import { type Env, startWorker, worker } from './workerEnv';

let env: Env, dispose: () => Promise<void>;
beforeAll(async () => { ({ env, dispose } = await startWorker()); });
afterAll(() => dispose?.());

// A JPEG header of the given dimensions, padded to a number of bytes.
function jpeg(width: number, height: number, bytes = 1000) {
  const data = new Uint8Array(bytes).map((_, i) => i % 251);
  data.set([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255]);
  return data;
}
const send = async (method: string, path: string, code?: string, body?: BodyInit) =>
  worker.fetch(new Request(`http://test/api${path}`, { method, headers: code ? { Authorization: `Bearer ${code}` } : {}, body }), env);
function upload(code: string, id: string, full = jpeg(1400, 900), thumb = jpeg(240, 154)) {
  const form = new FormData();
  form.set('id', id);
  form.set('full', new Blob([full]));
  form.set('thumb', new Blob([thumb]));
  return send('POST', '/photos', code, form);
}
// Creates a tree, and returns its code and a way to save it with a different set of photos.
async function create() {
  const code = newCode(), tree = cleanTree(sampleTree());
  let version = 1;
  await send('POST', '/trees', undefined, JSON.stringify({ code, tree }));
  const { results } = await env.DB.prepare('SELECT id FROM trees ORDER BY rowid DESC LIMIT 1').all<{ id: string }>();
  const use = async (...ids: string[]) => {
    tree.people[0].photos = ids.map(id => ({ id }));
    assert.equal((await send('PUT', '/tree', code, JSON.stringify({ version: version++, tree }))).status, 200);
  };
  return { code, treeId: results[0].id, use };
}
const age = (treeId: string) => env.PHOTOS.prepare("UPDATE photos SET unused_since = datetime('now', '-2 days') WHERE tree_id = ? AND unused_since IS NOT NULL").bind(treeId).run();
const fill = (treeId: string, count: number, unused: string | null, bytes = 1) => env.PHOTOS.prepare(`
  WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?2)
  INSERT INTO photos (tree_id, id, bytes, unused_since, full, thumb) SELECT ?1, 'fill' || i, ?4, ?3, x'00', x'00' FROM n`).bind(treeId, count, unused, bytes).run();
const ids = async (code: string) => (await (await send('GET', '/photos', code)).json()).ids as string[];

test('a photo comes back exactly as uploaded, in both sizes', async () => {
  const { code } = await create(), full = jpeg(1400, 900, 300_000), thumb = jpeg(240, 154, 15_000);
  assert.equal((await upload(code, 'a1', full, thumb)).status, 201);
  assert.equal((await upload(code, 'a1', full, thumb)).status, 200, 'sending it again is harmless');
  const got = await send('GET', '/photos/a1?size=full', code);
  assert.equal(got.headers.get('Content-Type'), 'image/jpeg');
  assert.deepEqual(new Uint8Array(await got.arrayBuffer()), full);
  assert.deepEqual(new Uint8Array(await (await send('GET', '/photos/a1?size=thumb', code)).arrayBuffer()), thumb);
});

test('only this tree’s code or share link shows its photos', async () => {
  const mine = await create(), other = await create();
  await upload(mine.code, 'a1');
  assert.equal((await send('GET', '/photos/a1', other.code)).status, 404);
  assert.equal((await send('GET', '/photos/a1')).status, 404);
  assert.equal((await upload(newCode(), 'a1')).status, 404);
  const { shareToken } = await (await send('POST', '/share', mine.code)).json();
  for (const path of [`/view/${shareToken}`, `/view/${shareToken}/photos/a1`]) {
    const shown = await send('GET', path);
    assert.equal(shown.status, 200);
    assert.match(shown.headers.get('X-Robots-Tag') ?? '', /noindex/, 'search engines are told to stay away');
  }
  assert.equal((await send('POST', `/view/${shareToken}/photos/a1`)).status, 404);
  await send('DELETE', '/share', mine.code);
  assert.equal((await send('GET', `/view/${shareToken}/photos/a1`)).status, 404);
});

test('files that are too big or aren’t JPEGs are refused', async () => {
  const { code } = await create();
  assert.equal((await upload(code, 'big', jpeg(1400, 900, MAX_BYTES + 1))).status, 413);
  assert.equal((await upload(code, 'wide', jpeg(9000, 900))).status, 413);
  assert.equal((await upload(code, 'thumb', undefined, jpeg(240, 154, 50_000))).status, 413);
  assert.equal((await upload(code, 'png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 0, 0]))).status, 400);
  assert.equal((await upload(code, '../bad')).status, 400);
  assert.deepEqual(await ids(code), []);
});

test('a tree has a limit, and removing a photo makes room', async () => {
  const { code, treeId } = await create();
  await fill(treeId, PHOTOS_PER_TREE, null);
  const refused = await upload(code, 'more');
  assert.equal(refused.status, 409);
  assert.match((await refused.json()).error, /reached its 200 photos/);
  await env.PHOTOS.prepare("UPDATE photos SET unused_since = CURRENT_TIMESTAMP WHERE tree_id = ? AND id = 'fill1'").bind(treeId).run();
  assert.equal((await upload(code, 'more')).status, 201);
});

test('uploads that are never used are limited too', async () => {
  const { code, treeId } = await create();
  await fill(treeId, STORED_PER_TREE, '2999-01-01');
  assert.equal((await upload(code, 'more')).status, 409);
});

test('uploading stops before the database is full, but trees still save', async () => {
  const { code, treeId, use } = await create();
  await fill(treeId, 1, null, MAX_TOTAL_BYTES - 1000);
  const refused = await upload(code, 'more');
  assert.equal(refused.status, 409);
  assert.match((await refused.json()).error, /no room/);
  await use('fill1');
  await env.PHOTOS.prepare('DELETE FROM photos WHERE tree_id = ?').bind(treeId).run();
});

test('photos are deleted a day after they were last used', async () => {
  const { code, treeId, use } = await create();
  for (const id of ['kept', 'removed', 'undone', 'orphan']) await upload(code, id);
  await use('kept', 'removed', 'undone');
  await use('kept');
  await worker.scheduled(null, env);
  assert.equal((await ids(code)).length, 4, 'nothing is deleted within the day');
  await age(treeId);
  await use('kept', 'undone');
  await worker.scheduled(null, env);
  assert.deepEqual((await ids(code)).sort(), ['kept', 'undone']);
});

test('cleanup never deletes a photo the saved tree still shows', async () => {
  const { code, treeId, use } = await create();
  await upload(code, 'a1');
  await use('a1');
  await env.PHOTOS.prepare("UPDATE photos SET unused_since = '2020-01-01' WHERE tree_id = ?").bind(treeId).run(); // a wrong mark
  await worker.scheduled(null, env);
  assert.deepEqual(await ids(code), ['a1']);
  const { results } = await env.PHOTOS.prepare('SELECT unused_since FROM photos WHERE tree_id = ?').bind(treeId).all<{ unused_since: string | null }>();
  assert.equal(results[0].unused_since, null, 'and the mark is corrected');
});

test('uploads are limited per minute', async () => {
  const { code } = await create();
  const deny = { limit: async () => ({ success: false }) };
  const response = await worker.fetch(new Request('http://test/api/photos', { method: 'POST', headers: { Authorization: `Bearer ${code}` } }), { ...env, UPLOADS: deny });
  assert.equal(response.status, 429);
});

test('shrinking stops at the first size that fits, and otherwise gives the smallest', async () => {
  const tried: string[] = [];
  const encode = async (side: number, quality: number) => { tried.push(`${side}@${quality}`); return { size: side * quality * 400 }; };
  assert.ok((await shrinkToFit(encode, 1400, 400_000)).size <= 400_000);
  assert.deepEqual(tried, ['1400@0.85', '1400@0.75', '1400@0.65']);
  assert.equal((await shrinkToFit(encode, 1400, 1)).size, 560 * 0.65 * 400);
});

test('jpeg headers are read from the bytes', () => {
  assert.deepEqual(jpegSize(jpeg(1400, 900)), { width: 1400, height: 900 });
  assert.equal(jpegSize(new Uint8Array([0xff, 0xd8])), null);
  assert.equal(jpegSize(new TextEncoder().encode('<svg onload="alert(1)">')), null);
});

test('a crop has the shape asked for and never leaves the photo', () => {
  const wide = { width: 1600, height: 900 }, tall = { width: 900, height: 1600 };
  assert.deepEqual(cropOf(wide, 16 / 9, WHOLE), { x: 0, y: 0, width: 1, height: 1 });
  for (const image of [wide, tall]) for (const zoom of [1, 2.5, MAX_ZOOM]) for (const [x, y] of [[.5, .5], [-3, .2], [9, 9]]) {
    const crop = cropOf(image, 1, { x, y, zoom });
    assert.ok(Math.abs(crop.width * image.width - 900 / zoom) < 1e-6 && Math.abs(crop.height * image.height - 900 / zoom) < 1e-6);
    assert.ok(crop.x >= 0 && crop.y >= 0 && crop.x + crop.width <= 1 + 1e-9 && crop.y + crop.height <= 1 + 1e-9);
  }
  // Dragging far past an edge, then back a little, moves straight away.
  const edge = moveCrop(wide, 1, WHOLE, { x: 5 }), back = moveCrop(wide, 1, edge, { x: -.1 });
  assert.ok(Math.abs(edge.x - back.x - .1) < 1e-9);
  assert.equal(moveCrop(wide, 1, WHOLE, { zoom: 99 }).zoom, MAX_ZOOM);
  assert.equal(moveCrop(wide, 1, WHOLE, { zoom: .1 }).zoom, 1);
});

test('a cropped photo takes the old one’s place', () => {
  const tree = sampleTree(), [someone, other] = tree.people;
  someone.photos = [{ id: 'main' }, { id: 'second' }];
  replacePhoto(tree, someone.id, 'main', { id: 'cropped' });
  assert.deepEqual(someone.photos, [{ id: 'cropped' }, { id: 'second' }]);
  assert.throws(() => replacePhoto(tree, other.id, 'main', { id: 'x' }), /removed/);
});
