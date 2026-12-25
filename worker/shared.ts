export interface Env {
  DB: D1Database; // trees
  PHOTOS: D1Database;
  REQUESTS: RateLimit;
  NEW_TREES: RateLimit;
  UPLOADS: RateLimit;
  GUESSES: RateLimit;
}

// An error whose message is meant for the user.
export class Problem extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
