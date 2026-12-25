// What gets saved for a tree, and the check it must pass. Shared by the app and the Worker.
import type { Gender, Link, Look, LookPart, Person, TreeContent } from '../types';

export const MAX_BYTES = 1_500_000; // the database allows 2 MB per row

// Goes up when trees can hold something an older version of the app would drop. The app sends its FORMAT
// with every save, so a page left open since before an update can't erase what it doesn't know about.
export const FORMAT = 3;
export const formatNeeded = (tree: Pick<TreeContent, 'people' | 'lastFirst'>) => (tree.lastFirst || tree.people.some(p => p.nickname) ? 3 : tree.people.some(p => p.look) ? 2 : 1);

type Fields = Record<string, unknown>;
const bad = (): never => { throw new Error('This tree couldn’t be read.'); };
const fields = (v: unknown): Fields => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Fields : bad());
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : bad());
const text = (v: unknown): string => (typeof v === 'string' ? v : bad());
const id = (v: unknown): string => text(v) || bad();
const number = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : bad());
const year = (v: unknown) => (v === null ? null : number(v));
const oneOf = <T extends string>(v: unknown, options: readonly T[]): T => options.find(o => o === v) ?? bad();

// Sorts any gender, as typed, into the few the app works with. Everything custom counts as nonbinary,
// but keeps its own word.
export function readGender(typed: unknown, label: unknown = ''): { gender: Gender; genderLabel: string } {
  const word = text(typed).trim(), key = word.toLowerCase();
  if (key === '' || key === 'female' || key === 'male') return { gender: key, genderLabel: '' };
  const own = key === 'nonbinary' ? text(label).trim() || 'Nonbinary' : word;
  return { gender: 'nonbinary', genderLabel: own.slice(0, 40) };
}

const LOOK_PARTS: LookPart[] = ['hair', 'glasses', 'face', 'beard', 'clothes'];
// Options aren't checked against the list: the app draws any it doesn't know automatically.
function cleanLook(v: unknown): Look | null {
  const chosen = LOOK_PARTS.filter(part => fields(v)[part] !== undefined).map(part => [part, text(fields(v)[part]).slice(0, 20)]);
  return chosen.length ? Object.fromEntries(chosen) : null;
}

function cleanPerson(v: unknown): Person {
  const p = fields(v), look = p.look === undefined ? null : cleanLook(p.look);
  const nickname = text(p.nickname ?? '').trim().slice(0, 80);
  return {
    id: id(p.id), first: text(p.first), last: text(p.last), ...readGender(p.gender, p.genderLabel ?? ''),
    born: year(p.born), died: year(p.died),
    birthplace: text(p.birthplace), residence: text(p.residence), occupation: text(p.occupation), bio: text(p.bio),
    photos: list(p.photos).map(x => ({ id: id(fields(x).id) })),
    ...(nickname && { nickname }),
    ...(look && { look }),
    ...(p.order !== undefined && { order: number(p.order) }),
  };
}

// Returns only the known fields, in a fixed order. Throws if anything is the wrong shape.
export function cleanTree(v: unknown): TreeContent {
  const t = fields(v);
  const people = list(t.people).map(cleanPerson);
  const ids = new Set(people.map(p => p.id));
  if (ids.size !== people.length) bad();
  const links = list(t.links).map((l): Link => {
    const { type, from, to } = fields(l);
    if (!ids.has(id(from)) || !ids.has(id(to))) bad();
    return { type: oneOf(type, ['parent', 'spouse']), from: id(from), to: id(to) };
  });
  return { name: text(t.name).trim().slice(0, 80) || 'My family tree', people, links, ...(t.lastFirst === true && { lastFirst: true }) };
}
