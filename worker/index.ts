// The API. Page files are served by Cloudflare; only /api/* reaches this code.
// Editing needs the tree's code, sent as "Authorization: Bearer <code>". View tokens only ever read.
import { newViewCode, readCode } from '../src/lib/code';
import { cleanTree, FORMAT, formatNeeded, MAX_BYTES } from '../src/lib/treeData';
import type { SavedTree } from '../src/types';
import { addPhoto, deleteUnused, getPhoto, listPhotos, markUnused } from './photos';
import { type Env, Problem, reply } from './shared';

interface Row { id: string; view_token: string | null; short_view: string | null; name: string; data: string; version: number }

const hex = (bytes: Uint8Array) => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
// A plain hash is enough because codes are long and random, unlike passwords.
const hash = async (code: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code))));

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const tooBig = () => new Problem(413, 'This tree is too big to save.');
  if (Number(request.headers.get('Content-Length')) > MAX_BYTES) throw tooBig();
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_BYTES) throw tooBig();
  try {
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof body === 'object' && body !== null) return body as Record<string, unknown>;
  } catch { /* reported below */ }
  throw new Problem(400, 'That request couldn’t be read.');
}
function readTree(value: unknown) {
  try { return cleanTree(value); }
  catch (err) { throw new Problem(400, (err as Error).message); }
}
function codeHash(code: unknown) {
  const read = typeof code === 'string' ? readCode(code) : null;
  if (!read) throw new Problem(400, 'That isn’t a valid code.');
  return hash(read);
}

const saved = (row: Row): SavedTree => ({ name: row.name, ...JSON.parse(row.data), shareToken: row.short_view ?? row.view_token, version: row.version });

async function treeFor(request: Request, env: Env): Promise<Row> {
  const code = readCode(request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '');
  const row = code && await env.DB.prepare('SELECT id, view_token, short_view, name, data, version FROM trees WHERE edit_code_hash = ?')
    .bind(await hash(code)).first<Row>();
  if (!row) throw new Problem(404, 'No tree uses that code. Check it and try again.');
  return row;
}

async function route(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);
  const action = `${request.method} ${pathname}`;
  const visitor = request.headers.get('CF-Connecting-IP') ?? 'local';
  const slowDown = () => new Problem(429, 'Too many requests. Wait a minute and try again.');
  if (!(await env.REQUESTS.limit({ key: visitor })).success) throw slowDown();

  if (action === 'POST /api/trees') {
    if (!(await env.NEW_TREES.limit({ key: visitor })).success) throw slowDown();
    const body = await readBody(request);
    const { name, ...content } = readTree(body.tree);
    const added = await env.DB.prepare('INSERT INTO trees (id, edit_code_hash, name, data) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING')
      .bind(crypto.randomUUID(), await codeHash(body.code), name, JSON.stringify(content)).run();
    if (!added.meta.changes) throw new Problem(400, 'That code can’t be used. Try again.');
    return reply({ version: 1 }, 201);
  }

  const view = pathname.match(/^\/api\/view\/([0-9a-z]+)(?:\/photos\/([a-z0-9]+))?$/);
  if (view?.[2] && request.method === 'GET') {
    const row = await env.DB.prepare('SELECT id FROM trees WHERE view_token = ?1 OR short_view = ?1').bind(view[1]).first<{ id: string }>();
    if (!row) throw new Problem(404, 'This link isn’t available.');
    return getPhoto(request, env, row.id, view[2]);
  }
  if (view && request.method === 'GET') {
    const row = await env.DB.prepare('SELECT id, view_token, short_view, name, data, version FROM trees WHERE view_token = ?1 OR short_view = ?1').bind(view[1]).first<Row>();
    if (!row) throw new Problem(404, 'This link isn’t available.');
    return reply(saved(row));
  }

  if (action === 'GET /api/tree') return reply(saved(await treeFor(request, env)));

  if (action === 'PUT /api/tree') {
    const { id, data } = await treeFor(request, env);
    const body = await readBody(request);
    // A page open since before an update would drop details it doesn't know about.
    const format = typeof body.format === 'number' ? body.format : 1;
    if (format < FORMAT && format < formatNeeded(JSON.parse(data))) {
      throw new Problem(426, 'Family Tree has been updated. Note your last change, then refresh this page.');
    }
    const { name, ...content } = readTree(body.tree);
    if (typeof body.version !== 'number') throw new Problem(400, 'That request couldn’t be read.');
    // Checking the version in the same statement means two saves can't both win.
    const result = await env.DB.prepare('UPDATE trees SET name = ?, data = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND version = ?')
      .bind(name, JSON.stringify(content), id, body.version).run();
    if (!result.meta.changes) throw new Problem(409, 'This tree was changed somewhere else.');
    // The tree is saved either way; the daily cleanup copes with marks that are out of date.
    await markUnused(env, id, content.people.flatMap(p => p.photos.map(x => x.id))).catch(console.error);
    return reply({ version: body.version + 1 });
  }

  if (action === 'POST /api/photos') {
    if (!(await env.UPLOADS.limit({ key: visitor })).success) throw slowDown();
    const row = await treeFor(request, env);
    return addPhoto(request, env, row.id, row.data);
  }
  if (action === 'GET /api/photos') return listPhotos(env, (await treeFor(request, env)).id);
  const photo = pathname.match(/^\/api\/photos\/([a-z0-9]+)$/);
  if (photo && request.method === 'GET') return getPhoto(request, env, (await treeFor(request, env)).id, photo[1]);

  if (action === 'POST /api/share') {
    const row = await treeFor(request, env);
    const token = row.short_view ?? newViewCode();
    if (!row.short_view) await env.DB.prepare('UPDATE trees SET short_view = ? WHERE id = ?').bind(token, row.id).run();
    return reply({ shareToken: token });
  }
  if (action === 'DELETE /api/share') {
    const { id } = await treeFor(request, env);
    await env.DB.prepare('UPDATE trees SET view_token = NULL, short_view = NULL WHERE id = ?').bind(id).run();
    return reply({ shareToken: null });
  }

  if (action === 'POST /api/code') {
    const { id } = await treeFor(request, env);
    const next = await codeHash((await readBody(request)).code);
    const result = await env.DB.prepare('UPDATE OR IGNORE trees SET edit_code_hash = ? WHERE id = ?').bind(next, id).run();
    if (!result.meta.changes) throw new Problem(400, 'That code can’t be used. Try again.');
    return reply({});
  }

  throw new Problem(404, 'Not found.');
}

export default {
  async fetch(request, env) {
    const response = await route(request, env).catch(err => {
      if (err instanceof Problem) return reply({ error: err.message }, err.status);
      console.error(err);
      return reply({ error: 'Something went wrong. Try again.' }, 500);
    });
    response.headers.set('X-Robots-Tag', 'noindex, nofollow'); // public/_headers covers everything else
    return response;
  },
  async scheduled(_, env) { await deleteUnused(env); },
} satisfies ExportedHandler<Env>;
