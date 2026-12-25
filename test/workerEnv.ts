// The real Worker with temporary local databases, for tests.
import { readdirSync, readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';

interface Statement { bind(...values: unknown[]): Statement; run(): Promise<unknown>; all<T>(): Promise<{ results: T[] }> }
interface Db { prepare(sql: string): Statement }
export interface Env { DB: Db; PHOTOS: Db; REQUESTS: object; NEW_TREES: object; UPLOADS: object; GUESSES: object }

// Loaded by a computed path: the Worker is type-checked separately, with Cloudflare's types.
const path = '../worker/index';
export const worker: { fetch(request: Request, env: Env): Promise<Response>; scheduled(event: null, env: Env): Promise<void> } =
  (await import(/* @vite-ignore */ path)).default;

export async function startWorker() {
  const proxy = await getPlatformProxy({ persist: false });
  const allow = { limit: async () => ({ success: true }) };
  const env = { ...proxy.env, REQUESTS: allow, NEW_TREES: allow, UPLOADS: allow, GUESSES: allow } as unknown as Env;
  for (const [db, folder] of [[env.DB, 'migrations'], [env.PHOTOS, 'migrations-photos']] as const) {
    for (const file of readdirSync(folder).sort()) {
      const sql = readFileSync(`${folder}/${file}`, 'utf8').replace(/--.*$/gm, '');
      for (const statement of sql.split(';').filter(s => s.trim())) await db.prepare(statement).run();
    }
  }
  return { env, dispose: proxy.dispose };
}
