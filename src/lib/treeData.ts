// What gets saved for a tree, and the check it must pass. Shared by the app and the Worker.
import type { Gender, Link, Person, TreeContent } from '../types';

export const MAX_BYTES = 1_500_000; // the database allows 2 MB per row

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

function cleanPerson(v: unknown): Person {
  const p = fields(v);
  return {
    id: id(p.id), first: text(p.first), last: text(p.last), ...readGender(p.gender, p.genderLabel ?? ''),
    born: year(p.born), died: year(p.died),
    birthplace: text(p.birthplace), residence: text(p.residence), occupation: text(p.occupation), bio: text(p.bio),
    photos: list(p.photos).map(x => ({ id: id(fields(x).id) })), // `src` is only for the demo's built-in art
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
  return { name: text(t.name).trim().slice(0, 80) || 'My family tree', people, links };
}
