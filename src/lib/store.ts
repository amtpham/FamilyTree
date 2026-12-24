// Stand-in for a backend: accounts, trees and share links in localStorage.
// The UI only touches data through this file, so it's the one to swap for a real API.
// NOT secure: there are no passwords, and "read-only" is enforced only by the UI.
import { useSyncExternalStore } from 'react';
import type { Database, Person, Photo, Tree } from '../types';
import { addPerson, newId, splitName } from './family';
import { mockDatabase } from './mockData';
import { discardUnusedPhotos } from './photos';

const KEY = 'family-tree-prototype-v1';
const listeners = new Set<() => void>();
let db: Database = read() || mockDatabase();

function read(): Database | null {
  try {
    const saved: Database | null = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return saved && upgrade(saved);
  }
  catch { return null; } // unreadable data: start over
}
// Fills in fields added since the data was saved. Old `notes` become the bio, and demo people
// who still match get their new demo profile and pictures.
type OldPerson = Omit<Person, 'photos'> & { photos?: Photo[]; notes?: string };
function upgrade(saved: Database): Database {
  const demo = mockDatabase().trees[0].people;
  for (const tree of saved.trees) {
    tree.people = tree.people.map((old: OldPerson): Person => {
      const twin = demo.find(d => d.id === old.id && d.first === old.first);
      const { notes = '', ...p } = old;
      // Demo art that has since been dropped goes too.
      const photos = (p.photos ?? twin?.photos ?? []).filter(x => !x.src || demo.some(d => d.photos.some(y => y.id === x.id)));
      if (p.bio !== undefined) return { ...p, photos };
      const { birthplace = '', residence = '', occupation = '', bio = notes } = twin?.bio.startsWith(notes) ? twin : {};
      return { ...p, birthplace, residence, occupation, bio, photos };
    });
  }
  return saved;
}
function commit(next: Database) {
  localStorage.setItem(KEY, JSON.stringify(next));
  db = next;
  listeners.forEach(fn => fn());
}
// Runs `change` on a copy. If it throws, nothing is saved.
function update(change: (d: Database) => void) {
  const next = structuredClone(db);
  change(next);
  commit(next);
}

// Removed photos stay stored so undo works; clear them out next time the app opens, or on reset.
function cleanPhotos() {
  const used = new Set(db.trees.flatMap(t => t.people.flatMap(p => p.photos.map(x => x.id))));
  discardUnusedPhotos(used).catch(() => {}); // only housekeeping, so it can fail quietly
}
cleanPhotos();

// Keep other tabs, such as an open share link, up to date.
window.addEventListener('storage', e => {
  if (e.key !== KEY && e.key !== null) return;
  db = read() || mockDatabase();
  listeners.forEach(fn => fn());
});

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
const useDb = () => useSyncExternalStore(subscribe, () => db);

const treeOf = (d: Database) => d.trees.find(t => t.ownerId === d.session);
function myTree(d: Database): Tree {
  const tree = treeOf(d);
  if (!tree) throw new Error('You’re signed out. Sign in again to make changes.');
  return tree;
}
const normalise = (email: string) => email.trim().toLowerCase();

export function useAccount() {
  const d = useDb();
  return { user: d.users.find(u => u.id === d.session) || null, tree: treeOf(d) || null };
}
export function useSharedTree(token: string | undefined) {
  return useDb().trees.find(t => t.shareToken && t.shareToken === token) || null;
}

export function signIn(email: string) {
  update(d => {
    const user = d.users.find(u => u.email === normalise(email));
    if (!user) throw new Error('No account uses that email. Create one instead?');
    d.session = user.id;
  });
}
export function signUp(name: string, email: string) {
  update(d => {
    if (!name.trim()) throw new Error('Enter your name.');
    if (d.users.some(u => u.email === normalise(email))) throw new Error('That email already has an account. Sign in instead.');
    const user = { id: newId(), name: name.trim(), email: normalise(email) };
    d.users.push(user);
    // One tree per account, created with it and starting from them.
    const tree: Tree = { ownerId: user.id, name: `${user.name}’s family tree`, shareToken: null, people: [], links: [] };
    addPerson(tree, splitName(user.name));
    d.trees.push(tree);
    d.session = user.id;
  });
}
export function signOut() {
  update(d => { d.session = null; });
}

// Returns the tree as it was, for undo.
export function updateTree(change: (tree: Tree) => void): Tree {
  const before = myTree(db);
  update(d => change(myTree(d)));
  return before;
}
// Restores content only, so undo can't bring back a share link that was turned off.
export function restoreTree(before: Tree) {
  update(d => {
    const tree = treeOf(d);
    if (tree?.ownerId === before.ownerId) Object.assign(tree, structuredClone({ people: before.people, links: before.links }));
  });
}

export function startSharing() {
  const token = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
  updateTree(t => { t.shareToken = token; });
}
export function stopSharing() {
  updateTree(t => { t.shareToken = null; });
}

export function resetAll() {
  commit(mockDatabase());
  cleanPhotos();
}
