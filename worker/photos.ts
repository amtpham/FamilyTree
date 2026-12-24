// Photo storage. Photos have their own database, so filling it up can't stop trees from being saved.
//
// Bytes travel to and from D1 as hex text. D1 otherwise sends them as a JSON list of numbers, and
// converting that takes longer than the 10 ms of processing the free plan allows.
import { Buffer } from 'node:buffer';
import { jpegSize, MAX_BYTES, MAX_SIDE, MAX_THUMB_BYTES, MAX_TOTAL_BYTES, PHOTOS_PER_TREE, STORED_PER_TREE, THUMB_SIDE } from '../src/lib/photoRules';
import { type Env, Problem, reply } from './shared';

const ID = /^[a-z0-9]{1,40}$/;

async function readJpeg(value: unknown, maxBytes: number, maxSide: number) {
  if (!(value instanceof Blob)) throw new Problem(400, 'That photo couldn’t be read.');
  if (value.size > maxBytes) throw new Problem(413, 'That photo is too big.');
  const bytes = new Uint8Array(await value.arrayBuffer());
  const size = jpegSize(bytes);
  if (!size || !size.width || !size.height) throw new Problem(400, 'That photo couldn’t be read.');
  if (Math.max(size.width, size.height) > maxSide) throw new Problem(413, 'That photo is too big.');
  return bytes;
}

export async function addPhoto(request: Request, env: Env, treeId: string, treeData: string) {
  const tooBig = Number(request.headers.get('Content-Length')) > MAX_BYTES + MAX_THUMB_BYTES + 10_000;
  if (tooBig) throw new Problem(413, 'That photo is too big.');
  const form = await request.formData().catch(() => { throw new Problem(400, 'That photo couldn’t be read.'); });
  const id = form.get('id');
  if (typeof id !== 'string' || !ID.test(id)) throw new Problem(400, 'That photo couldn’t be read.');
  const full = await readJpeg(form.get('full'), MAX_BYTES, MAX_SIDE);
  const thumb = await readJpeg(form.get('thumb'), MAX_THUMB_BYTES, THUMB_SIDE);

  const bytes = full.length + thumb.length;
  // Counted as unused until a saved tree includes it. Photos moved from an older version already are.
  const isUsed = treeData.includes(`"${id}"`);
  // The limits are part of the insert, so uploads arriving together can't slip past them.
  const added = await env.PHOTOS.prepare(`
    INSERT INTO photos (tree_id, id, bytes, unused_since, full, thumb)
    SELECT ?1, ?2, ?3, CASE WHEN ?4 THEN NULL ELSE CURRENT_TIMESTAMP END, unhex(?5), unhex(?6)
    WHERE (SELECT count(*) FROM photos WHERE tree_id = ?1 AND unused_since IS NULL) < ?7
      AND (SELECT count(*) FROM photos WHERE tree_id = ?1) < ?8
      AND (SELECT coalesce(sum(bytes), 0) FROM photos) + ?3 <= ?9
    ON CONFLICT DO NOTHING`)
    .bind(treeId, id, bytes, isUsed ? 1 : 0, Buffer.from(full).toString('hex'), Buffer.from(thumb).toString('hex'), PHOTOS_PER_TREE, STORED_PER_TREE, MAX_TOTAL_BYTES)
    .run();
  if (added.meta.changes) return reply({ id }, 201);

  const now = await env.PHOTOS.prepare(`
    SELECT count(*) FILTER (WHERE unused_since IS NULL) AS used, count(*) AS stored, count(*) FILTER (WHERE id = ?2) AS same
    FROM photos WHERE tree_id = ?1`).bind(treeId, id).first<{ used: number; stored: number; same: number }>();
  if (now?.same) return reply({ id }); // sent twice, for example after a lost reply
  if (now && now.used >= PHOTOS_PER_TREE) throw new Problem(409, `This tree has reached its ${PHOTOS_PER_TREE} photos. Remove one to add another.`);
  if (now && now.stored >= STORED_PER_TREE) throw new Problem(409, 'Too many photos were added and removed today. Try again tomorrow.');
  throw new Problem(409, 'There’s no room for more photos right now.');
}

export async function getPhoto(request: Request, env: Env, treeId: string, id: string) {
  const column = new URL(request.url).searchParams.get('size') === 'thumb' ? 'thumb' : 'full';
  const row = await env.PHOTOS.prepare(`SELECT hex(${column}) AS image FROM photos WHERE tree_id = ? AND id = ?`).bind(treeId, id).first<{ image: string }>();
  if (!row) throw new Problem(404, 'That photo isn’t available.');
  return new Response(Buffer.from(row.image, 'hex'), {
    headers: {
      'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff',
      // A photo never changes, but only this browser may keep a copy.
      'Cache-Control': 'private, max-age=604800', Vary: 'Authorization',
    },
  });
}

export async function listPhotos(env: Env, treeId: string) {
  const { results } = await env.PHOTOS.prepare('SELECT id FROM photos WHERE tree_id = ?').bind(treeId).all<{ id: string }>();
  return reply({ ids: results.map(r => r.id) });
}

// Notes which photos a tree has stopped, or started, using. Only touches the ones that changed.
export async function markUnused(env: Env, treeId: string, usedIds: string[]) {
  await env.PHOTOS.prepare(`
    UPDATE photos SET unused_since = CASE WHEN unused_since IS NULL THEN CURRENT_TIMESTAMP END
    WHERE tree_id = ?1 AND (unused_since IS NULL) = (id NOT IN (SELECT value FROM json_each(?2)))`)
    .bind(treeId, JSON.stringify(usedIds)).run();
}

// Runs once a day. Deletes photos unused for a day, which leaves time for undo.
// Each is checked against its saved tree first, in case a mark is out of date.
export async function deleteUnused(env: Env) {
  const { results: old } = await env.PHOTOS.prepare(`
    SELECT tree_id, id FROM photos WHERE unused_since < datetime('now', '-1 day') ORDER BY unused_since LIMIT 1000`).all<{ tree_id: string; id: string }>();
  if (!old.length) return;
  const { results: inUse } = await env.DB.prepare(`
    SELECT DISTINCT t.id AS tree_id, json_extract(photo.value, '$.id') AS id
    FROM trees t, json_each(t.data, '$.people') person, json_each(person.value, '$.photos') photo
    WHERE t.id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify([...new Set(old.map(p => p.tree_id))])).all<{ tree_id: string; id: string }>();
  const key = (p: { tree_id: string; id: string }) => `${p.tree_id} ${p.id}`;
  const keep = new Set(inUse.map(key));
  const chosen = (used: boolean) => JSON.stringify(old.filter(p => keep.has(key(p)) === used).map(key));
  const match = "tree_id || ' ' || id IN (SELECT value FROM json_each(?))";
  await env.PHOTOS.batch([
    env.PHOTOS.prepare(`DELETE FROM photos WHERE unused_since < datetime('now', '-1 day') AND ${match}`).bind(chosen(false)),
    env.PHOTOS.prepare(`UPDATE photos SET unused_since = NULL WHERE ${match}`).bind(chosen(true)),
  ]);
}
