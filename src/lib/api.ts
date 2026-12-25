// Calls to the Worker in worker/index.ts.
import type { CustomCode, SavedTree, TreeContent } from '../types';
import { FORMAT } from './treeData';

// `status` is 0 when the server couldn't be reached.
export class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
  // Worth trying again later without changing anything.
  get temporary() { return this.status === 0 || this.status === 429 || this.status >= 500; }
}

async function send<T>(method: string, path: string, code: string | undefined, body: BodyInit | undefined, read: (response: Response) => Promise<T>): Promise<T> {
  let response: Response;
  let problem: { error?: string };
  try {
    response = await fetch(`/api${path}`, {
      method, body,
      headers: { ...(code && { Authorization: `Bearer ${code}` }), ...(typeof body === 'string' && { 'Content-Type': 'application/json' }) },
      signal: AbortSignal.timeout(body instanceof FormData ? 60_000 : 20_000),
    });
    if (response.ok) return await read(response);
    problem = await response.json();
  } catch { throw new ApiError(0, 'Can’t connect right now. Check your internet and try again.'); }
  throw new ApiError(response.status, problem.error ?? 'Something went wrong. Try again.');
}
const call = <T>(method: string, path: string, code?: string, body?: unknown) =>
  send<T>(method, path, code, body === undefined ? undefined : JSON.stringify(body), r => r.json());

export const createTree = (code: string, tree: TreeContent) => call<{ version: number }>('POST', '/trees', undefined, { code, tree });
export const loadTree = (code: string) => call<SavedTree>('GET', '/tree', code);
export const saveTree = (code: string, version: number, tree: TreeContent) => call<{ version: number }>('PUT', '/tree', code, { version, tree, format: FORMAT });
export const changeCode = (code: string, next: string) => call('POST', '/code', code, { code: next });
// `password` is what passwordKey() makes of one, never the password itself.
export const openCustom = (code: string, password?: string) => call<{ key: string }>('POST', '/open', undefined, { code, password });
export const setCustom = (code: string, custom: { code: string; password?: string }) =>
  call<{ key: string; custom: CustomCode }>('POST', '/custom', code, custom);
export const setSharing = (code: string, on: boolean) => call<{ shareToken: string | null }>(on ? 'POST' : 'DELETE', '/share', code);
export const viewTree = (token: string) => call<SavedTree>('GET', `/view/${encodeURIComponent(token)}`);

export type Access = { code: string } | { viewToken: string };
export const listPhotos = (code: string) => call<{ ids: string[] }>('GET', '/photos', code);
export function addPhoto(code: string, id: string, full: Blob, thumb: Blob) {
  const form = new FormData();
  form.set('id', id);
  form.set('full', full);
  form.set('thumb', thumb);
  return send<unknown>('POST', '/photos', code, form, r => r.json());
}
export function loadPhoto(access: Access, id: string, size: 'full' | 'thumb') {
  const path = `/photos/${id}?size=${size}`;
  return 'code' in access
    ? send('GET', path, access.code, undefined, r => r.blob())
    : send('GET', `/view/${encodeURIComponent(access.viewToken)}${path}`, undefined, undefined, r => r.blob());
}
