// The open tree, and keeping it saved. Edits show straight away and are sent to the server shortly after.
// The UI only touches data through this file and photos.ts.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Person, SavedTree, Tree } from '../types';
import * as api from './api';
import { codeInLink, isCustomKey, newCode, PASSWORD_MIN, passwordKey, readCode, readCustomCode } from './code';
import { addPerson } from './family';
import { cleanTree, readGender } from './treeData';

const CODE = 'family-tree-code'; // the tree this device opens
const CUSTOM = 'family-tree-code-custom'; // the custom code that CODE is the key for, if it is one
const NEXT = 'family-tree-code-next'; // a replacement code, until the server confirms it
const NOTED = 'family-tree-code-noted'; // the code that has been copied somewhere safe
const OLD_DATA = 'family-tree-prototype-v1'; // from before there was a server
const SAVE_DELAY = 800;
const RETRY_DELAY = 5000;

// offline: retrying. conflict: changed elsewhere, waiting for a choice. lost: the code stopped working.
// refused: the server won't accept this version of the tree; the next edit tries again.
export type SaveState = 'saved' | 'saving' | 'offline' | 'conflict' | 'lost' | 'refused';
export interface State {
  status: 'start' | 'loading' | 'unreachable' | 'ready';
  code: string | null; // null until a tree is open. With a custom code, it's the key that gave us.
  tree: Tree | null;
  save: SaveState;
  message: string; // why the last open or save failed
  session: number; // goes up each time a tree is opened or closed
  codeNoted: boolean;
}

// Storage can be blocked, for example in some private windows. The app still works, but won't remember the tree.
const storage = {
  get(key: string) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* see above */ } },
  remove(key: string) { try { localStorage.removeItem(key); } catch { /* see above */ } },
};

let state: State = { status: 'loading', code: null, tree: null, save: 'saved', message: '', session: 0, codeNoted: false };
let version = 0; // the server's version that our edits are based on
let dirty = false; // there are edits the server doesn't have
let busy = false; // a save or code change is under way
let loads = 0; // goes up whenever the server's copy replaces ours, which makes older undos invalid
let timer: ReturnType<typeof setTimeout> | undefined;

const listeners = new Set<() => void>();
function set(change: Partial<State>) {
  state = { ...state, ...change };
  listeners.forEach(fn => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export const useStore = () => useSyncExternalStore(subscribe, () => state);

// Fills in fields added since a tree was saved. When saved data changes shape, extend this.
const BLANK: Omit<Person, 'id'> = { first: '', last: '', gender: '', genderLabel: '', born: null, died: null, birthplace: '', residence: '', occupation: '', bio: '', photos: [] };
function upgrade({ name, people, links, shareToken, custom, lastFirst }: Tree): Tree {
  return { name, people: people.map(p => ({ ...BLANK, ...p, ...readGender(p.gender ?? '', p.genderLabel ?? '') })), links, shareToken, ...(custom && { custom }), ...(lastFirst && { lastFirst }) };
}

// ---- Opening and closing

function show(code: string, tree: Tree, treeVersion: number) {
  clearTimeout(timer);
  version = treeVersion;
  dirty = false;
  loads++;
  set({ status: 'ready', code, tree, save: 'saved', message: '', codeNoted: isCustomKey(code) || storage.get(NOTED) === code });
}
function remember(code: string, custom?: string) {
  storage.set(CODE, code);
  storage.remove(NEXT);
  if (custom) storage.set(CUSTOM, custom); else storage.remove(CUSTOM);
}

// The code to type to get back to this device's tree.
export const rememberedCode = () => {
  const code = storage.get(CODE);
  return code && isCustomKey(code) ? storage.get(CUSTOM) : code;
};

// Opens the tree this device used last. Also the "Try again" action.
export async function openRemembered() {
  const code = storage.get(CODE);
  const session = state.session + 1;
  if (!code) return set({ status: 'start', session });
  set({ status: 'loading', session, message: '' });
  try {
    const next = storage.get(NEXT);
    let tree: SavedTree, used = code;
    try { tree = await api.loadTree(code); }
    catch (err) {
      // The code may have been replaced without us hearing back.
      if (!next || !(err instanceof api.ApiError) || err.status !== 404) throw err;
      tree = await api.loadTree(used = next);
    }
    if (state.session !== session) return;
    remember(used, isCustomKey(used) ? storage.get(CUSTOM) ?? undefined : undefined);
    show(used, upgrade(tree), tree.version);
  } catch (err) {
    if (state.session !== session) return;
    if (err instanceof api.ApiError && !err.temporary) set({ status: 'start', message: 'The code saved on this device no longer works. Enter the new one.' });
    else set({ status: 'unreachable', message: (err as Error).message });
  }
}
// The first time the main page is shown.
export function openFirst() {
  if (state.session === 0) openRemembered();
}

// Thrown when the code is right but its password is still missing.
export const needsPassword = (err: unknown) => err instanceof api.ApiError && err.status === 401;

// Throws a message for the user if the code is wrong.
export async function openTree(typed: string, password = '') {
  const text = codeInLink(typed);
  const original = readCode(text), custom = readCustomCode(text);
  if (!original && !custom) throw new Error('Check the code. It’s 12 letters and numbers, like K7QM-4XRT-9WBD, unless someone made their own.');
  if (state.save !== 'lost') await saveNow(); // an edit link can be opened over a tree that's in use
  let code = original ?? '', tree: SavedTree | undefined;
  if (original) {
    // A custom code can happen to look like an original one.
    tree = await api.loadTree(original).catch(err => { if (err instanceof api.ApiError && err.status === 404) return undefined; throw err; });
  }
  if (!tree) {
    ({ key: code } = await api.openCustom(custom!, password ? await passwordKey(password, custom!) : undefined));
    tree = await api.loadTree(code);
  }
  remember(code, isCustomKey(code) ? custom! : undefined);
  set({ session: state.session + 1 });
  show(code, upgrade(tree), tree.version);
}

async function start(tree: Tree) {
  const code = newCode();
  const saved = await api.createTree(code, cleanTree(tree));
  remember(code);
  set({ session: state.session + 1 });
  show(code, tree, saved.version);
}
export function startTree() {
  const tree: Tree = { name: 'My family tree', shareToken: null, people: [], links: [] };
  addPerson(tree, {});
  return start(tree);
}

// A tree made before there was a server, if this browser has one. It stays in the browser as a backup.
export function earlierTree(): Tree | null {
  try {
    const old = JSON.parse(storage.get(OLD_DATA) ?? 'null');
    const mine = old?.trees.filter((t: { ownerId: string; people: unknown[] }) => t.ownerId !== 'demo' && t.people.length) ?? [];
    const found = mine.find((t: { ownerId: string }) => t.ownerId === old.session) ?? mine[0];
    if (!found) return null;
    const people = found.people.map(({ notes = '', ...p }: { notes?: string }) => ({ bio: notes, ...p }));
    const tree = upgrade({ ...found, people, shareToken: null });
    return { ...tree, ...cleanTree(tree) };
  } catch { return null; }
}
export async function startFromEarlier() {
  const tree = earlierTree();
  if (tree) await start(tree);
}

// Closes the tree and forgets its code on this device.
export async function closeTree({ discard = false } = {}) {
  if (!discard) await saveNow();
  if (state.code && storage.get(CODE) === state.code) { storage.remove(CODE); storage.remove(NEXT); storage.remove(CUSTOM); }
  clearTimeout(timer);
  dirty = false;
  set({ status: 'start', code: null, tree: null, save: 'saved', message: '', session: state.session + 1 });
}

// ---- Editing and saving

// Applies `change` to a copy; if it throws, nothing changes. Returns an undo.
export function updateTree(change: (tree: Tree) => void): () => void {
  const before = state.tree;
  if (!before) throw new Error('This tree is closed. Open it again to make changes.');
  const next = structuredClone(before);
  change(next);
  set({ tree: next });
  if (state.code) {
    dirty = true;
    if (state.save === 'saved' || state.save === 'refused') set({ save: 'saving' });
    schedule(SAVE_DELAY);
  }
  const at = loads;
  return () => {
    if (loads !== at) throw new Error('The tree has been updated since, so that can’t be undone.');
    updateTree(t => { Object.assign(t, structuredClone({ people: before.people, links: before.links })); });
  };
}

function schedule(delay: number) {
  clearTimeout(timer);
  timer = setTimeout(save, delay);
}

async function save() {
  clearTimeout(timer);
  const { code, tree, session } = state;
  if (busy || !dirty || !code || !tree || state.save === 'conflict' || state.save === 'lost') return;
  const sent = cleanTree(tree);
  const done = (newVersion: number) => {
    version = newVersion;
    dirty = state.tree !== tree;
    set({ save: dirty ? 'saving' : 'saved', message: '' });
  };
  busy = true;
  try {
    const result = await api.saveTree(code, version, sent);
    if (state.session === session) done(result.version);
  } catch (err) {
    if (state.session !== session) return;
    const { status, temporary, message } = err as api.ApiError;
    if (status === 409) {
      // It may be our own save, if the reply to it got lost.
      const theirs = await api.loadTree(code).catch(() => null);
      if (state.session !== session) return;
      if (!theirs) set({ save: 'offline' });
      else if (JSON.stringify(cleanTree(upgrade(theirs))) === JSON.stringify(sent)) done(theirs.version);
      else set({ save: 'conflict' });
    }
    else if (status === 404) set({ save: 'lost' });
    else set({ save: temporary ? 'offline' : 'refused', message });
  } finally {
    busy = false;
    if (dirty && state.save === 'saving') schedule(SAVE_DELAY);
    if (dirty && state.save === 'offline') schedule(RETRY_DELAY);
  }
}

const idle = async () => { while (busy) await new Promise(done => setTimeout(done, 50)); };
async function saveNow() {
  await idle();
  await save();
  await idle();
  if (dirty) throw new Error('Your latest changes aren’t saved yet. Try again in a moment.');
}

// After a conflict: keep the edits made here, or take the version from elsewhere.
export async function resolveConflict(keep: 'mine' | 'theirs') {
  const { code, session } = state;
  if (!code) return;
  const theirs = await api.loadTree(code);
  if (state.session !== session || state.save !== 'conflict') return;
  if (keep === 'theirs') return show(code, upgrade(theirs), theirs.version);
  version = theirs.version;
  set({ save: 'saving' });
  await save();
}

// Picks up changes made elsewhere, unless there are edits here to save first.
async function refresh() {
  const { code, session } = state;
  if (state.status !== 'ready' || !code || dirty || busy) return;
  const theirs = await api.loadTree(code).catch((err: api.ApiError) => err);
  if (state.session !== session || state.code !== code || dirty || busy) return;
  if (theirs instanceof api.ApiError) { if (theirs.status === 404) set({ save: 'lost' }); }
  else if (theirs.version > version) show(code, upgrade(theirs), theirs.version);
  else if (theirs.version === version && (theirs.shareToken !== state.tree!.shareToken || JSON.stringify(theirs.custom ?? null) !== JSON.stringify(state.tree!.custom ?? null))) {
    set({ tree: { ...state.tree!, shareToken: theirs.shareToken, custom: theirs.custom } });
  }
}

// ---- Codes and sharing

export async function replaceCode() {
  await saveNow();
  const { code, session } = state;
  if (!code) return;
  const next = newCode();
  storage.set(NEXT, next); // in case the reply never arrives
  busy = true;
  try {
    await api.changeCode(code, next);
    if (state.session !== session) return;
    remember(next);
    set({ code: next, codeNoted: false, tree: state.tree && { ...state.tree, custom: null } });
  } finally {
    busy = false;
    if (dirty) schedule(SAVE_DELAY);
  }
}
export function noteCode() {
  if (state.code) storage.set(NOTED, state.code);
  set({ codeNoted: true });
}

// Replaces the tree's code with one someone made up. As with a new random code, the old one stops working everywhere.
// If the reply gets lost, this device asks for the new code the next time it's opened.
export async function setCustomCode(text: string, password: string) {
  const custom = readCustomCode(text);
  if (!custom) throw new Error('Use 6 to 40 letters or numbers.');
  if (password && password.length < PASSWORD_MIN) throw new Error(`Passwords need at least ${PASSWORD_MIN} characters.`);
  const stretched = password ? await passwordKey(password, custom) : undefined;
  await saveNow();
  const { code, session } = state;
  if (!code) return;
  busy = true;
  try {
    const made = await api.setCustom(code, { code: custom, password: stretched });
    if (state.session !== session || !state.tree) return;
    remember(made.key, custom);
    set({ code: made.key, codeNoted: true, tree: { ...state.tree, custom: made.custom } });
  } finally {
    busy = false;
    if (dirty) schedule(SAVE_DELAY);
  }
}

export async function setSharing(on: boolean) {
  const { code, session } = state;
  if (!code) return;
  const { shareToken } = await api.setSharing(code, on);
  if (state.session === session && state.tree) set({ tree: { ...state.tree, shareToken } });
}

type Shared = { status: 'loading' | 'missing' | 'unreachable'; tree?: undefined } | { status: 'ready'; tree: Tree };
export function useSharedTree(token = ''): Shared & { retry: () => void } {
  const [shared, setShared] = useState<Shared>({ status: 'loading' });
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let current = true, shown = 0;
    async function load() {
      try {
        const tree = await api.viewTree(token);
        if (!current || tree.version === shown) return;
        shown = tree.version;
        setShared({ status: 'ready', tree: upgrade(tree) });
      } catch (err) {
        if (!current) return;
        if (err instanceof api.ApiError && !err.temporary) setShared({ status: 'missing' });
        else if (!shown) setShared({ status: 'unreachable' }); // otherwise keep showing what we have
      }
    }
    const onVisible = () => { if (!document.hidden) load(); };
    load();
    document.addEventListener('visibilitychange', onVisible);
    return () => { current = false; document.removeEventListener('visibilitychange', onVisible); };
  }, [token, tries]);
  return { ...shared, retry: () => { setShared({ status: 'loading' }); setTries(n => n + 1); } };
}

// ---- Page events

document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else refresh(); });
window.addEventListener('online', save);
window.addEventListener('beforeunload', e => {
  if (!dirty) return;
  save();
  e.preventDefault(); // the browser asks before closing with unsaved changes
});
