// Family rules. No DOM, no storage.
//
// Only two kinds of link are stored:
//   { type: 'parent', from: parentId, to: childId }
//   { type: 'spouse', from: personId, to: personId }
// Everything else (son, mother, sister...) is derived from links plus gender.

import type { FamilyData, Gender, Kind, NameOrder, Person, PersonFields, Photo, Role } from '../types';

export const ROLES: Record<Role, { kind: Kind; gender?: Gender }> = {
  mother:   { kind: 'parent',  gender: 'female' },
  father:   { kind: 'parent',  gender: 'male' },
  parent:   { kind: 'parent' },
  wife:     { kind: 'spouse',  gender: 'female' },
  husband:  { kind: 'spouse',  gender: 'male' },
  spouse:   { kind: 'spouse' },
  daughter: { kind: 'child',   gender: 'female' },
  son:      { kind: 'child',   gender: 'male' },
  child:    { kind: 'child' },
  sister:   { kind: 'sibling', gender: 'female' },
  brother:  { kind: 'sibling', gender: 'male' },
  sibling:  { kind: 'sibling' },
};
export const ROLE_NAMES = Object.keys(ROLES) as Role[];

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const findPerson = (tree: FamilyData, id: string | null) => tree.people.find(p => p.id === id);
export function person(tree: FamilyData, id: string): Person {
  const found = findPerson(tree, id);
  if (!found) throw new Error('That person is no longer in the tree.');
  return found;
}
// `order` is the tree, or anything else that says which name comes first.
export const fullName = (p: Person, order: NameOrder) => (order.lastFirst ? [p.last, p.first] : [p.first, p.last]).filter(Boolean).join(' ');

// People can be added blank and filled in later, so anything shown to users needs a stand-in name.
export const displayName = (p: Person, order: NameOrder) => fullName(p, order) || 'Unnamed';
// All their nicknames, each in quotes, or ''. People separate them with commas, and sometimes ; or /.
export const nicknamesOf = (p: Person) =>
  (p.nickname ?? '').split(/[,;/]/).map(n => n.trim()).filter(Boolean).map(n => `“${n}”`).join(', ');
// Ignores case and accents, so "jose" finds "José". Some letters aren't an accent on another one, such as the first
// in "Đinh", so they're listed.
const LETTERS: Record<string, string> = { đ: 'd', ð: 'd', ø: 'o', ł: 'l', ı: 'i', ß: 'ss', æ: 'ae', œ: 'oe', þ: 'th' };
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[đðøłıßæœþ]/g, l => LETTERS[l]).trim();
// Every word has to appear somewhere in the name, in any order. Whole words come first, then the starts of words, so
// "an" lists An before Anna, and both before Hoang.
export function findPeople(people: Person[], query: string, order: NameOrder): Person[] {
  const words = plain(query).split(/\s+/);
  const missing = (p: Person) => {
    const name = plain([displayName(p, {}), p.nickname].join(' ')), parts = name.split(/[^\p{L}\p{N}]+/u);
    return words.reduce((sum, w) => sum + (parts.includes(w) ? 0 : parts.some(n => n.startsWith(w)) ? 1 : name.includes(w) ? 2 : Infinity), 0);
  };
  return people.map(p => ({ p, by: missing(p), name: displayName(p, order) })).filter(({ by }) => by < Infinity)
    .sort((a, b) => a.by - b.by || a.name.localeCompare(b.name)).map(({ p }) => p);
}
export const shortName = (p: Person) => p.first || p.last;
const firstName = (p: Person) => shortName(p) || 'Someone unnamed';
export const isBlank = (p: Person) => !shortName(p) && !lifespan(p);

// Nothing recorded at all, apart from perhaps a gender: only there to hold relatives together.
export const isPlaceholder = (p: Person) => isBlank(p) && !p.nickname && !p.photos.length && !p.bio && !p.birthplace && !p.residence && !p.occupation;

export function lifespan(p: Person) {
  if (p.born && p.died) return `${p.born}–${p.died}`;
  if (p.born) return `Born ${p.born}`;
  if (p.died) return `Died ${p.died}`;
  return '';
}

export const parentsOf = (tree: FamilyData, id: string) =>
  tree.links.filter(l => l.type === 'parent' && l.to === id).map(l => l.from);
export const childrenOf = (tree: FamilyData, id: string) =>
  tree.links.filter(l => l.type === 'parent' && l.from === id).map(l => l.to);
export const spousesOf = (tree: FamilyData, id: string) =>
  tree.links.filter(l => l.type === 'spouse' && (l.from === id || l.to === id))
    .map(l => (l.from === id ? l.to : l.from));
export const siblingsOf = (tree: FamilyData, id: string) =>
  [...new Set(parentsOf(tree, id).flatMap(p => childrenOf(tree, p)))].filter(s => s !== id);

// Spouses, plus anyone they share a child with.
export const partnersOf = (tree: FamilyData, id: string) =>
  [...new Set([...spousesOf(tree, id), ...childrenOf(tree, id).flatMap(c => parentsOf(tree, c))])].filter(p => p !== id);

function isAncestor(tree: FamilyData, ancestorId: string, id: string) {
  const seen = new Set<string>();
  const queue = [id];
  while (queue.length) {
    for (const p of parentsOf(tree, queue.pop()!)) {
      if (p === ancestorId) return true;
      if (!seen.has(p)) { seen.add(p); queue.push(p); }
    }
  }
  return false;
}

// The word for `p` in a relationship of this kind, e.g. ('child', female) -> 'daughter'.
export function roleName(kind: Kind, p: Person): Role {
  const ofKind = ROLE_NAMES.filter(r => ROLES[r].kind === kind);
  return ofKind.find(r => ROLES[r].gender === p.gender) ?? ofKind.find(r => !ROLES[r].gender)!;
}

export function relativesOf(tree: FamilyData, id: string): Record<Kind, Person[]> {
  const byBirth = (ids: string[]) => ids.map(i => person(tree, i)).sort((a, b) => (a.born || 9999) - (b.born || 9999));
  return {
    parent: byBirth(parentsOf(tree, id)),
    spouse: byBirth(spousesOf(tree, id)),
    child: byBirth(childrenOf(tree, id)),
    sibling: byBirth(siblingsOf(tree, id)),
  };
}

// Years that look like a slip, in words, or null. Only ever a note: old records are often uncertain.
export function yearsNote(tree: FamilyData, id: string, thisYear = new Date().getFullYear()): string | null {
  const p = person(tree, id), name = firstName(p);
  if (p.born && p.born > thisYear) return `${p.born} hasn’t happened yet.`;
  if (p.died && p.died > thisYear) return `${p.died} hasn’t happened yet.`;
  if (p.born && p.died && p.died - p.born > 120) return `That would make ${name} ${p.died - p.born} years old.`;
  const pairs = [...parentsOf(tree, id).map(o => [person(tree, o), p]), ...childrenOf(tree, id).map(o => [p, person(tree, o)])];
  for (const [parent, child] of pairs) {
    if (!child.born) continue;
    const a = firstName(parent), b = firstName(child);
    if (parent.born && child.born <= parent.born) return `${b} (${child.born}) isn’t younger than their parent ${a} (${parent.born}).`;
    if (parent.born && child.born - parent.born < 13) return `${a} would have been ${child.born - parent.born} when ${b} was born.`;
    if (parent.died && child.born > parent.died + 1) return `${b} was born in ${child.born}, after ${a} died in ${parent.died}.`;
  }
  return null;
}

const NOTHING: Omit<Person, 'id'> = { first: '', last: '', gender: '', genderLabel: '', born: null, died: null, birthplace: '', residence: '', occupation: '', bio: '', photos: [] };
export function addPerson(tree: FamilyData, fields: PersonFields): string {
  const p: Person = { id: newId(), ...structuredClone(NOTHING) };
  tree.people.push(p);
  updatePerson(tree, p.id, fields);
  return p.id;
}

export function updatePerson(tree: FamilyData, id: string, fields: PersonFields) {
  const next = { ...person(tree, id), ...fields, id };
  if (next.born && next.died && next.died < next.born) throw new Error('The death year is before the birth year.');
  Object.assign(person(tree, id), next);
}

export function removePerson(tree: FamilyData, id: string) {
  tree.people = tree.people.filter(p => p.id !== id);
  tree.links = tree.links.filter(l => l.from !== id && l.to !== id);
}

export function addPhotos(tree: FamilyData, id: string, photos: Photo[]) {
  person(tree, id).photos.push(...photos);
}
export function removePhoto(tree: FamilyData, id: string, photoId: string) {
  const p = person(tree, id);
  p.photos = p.photos.filter(x => x.id !== photoId);
}
// Keeps its place, so a cropped main picture stays the main picture.
export function replacePhoto(tree: FamilyData, id: string, photoId: string, photo: Photo) {
  const p = person(tree, id);
  if (!p.photos.some(x => x.id === photoId)) throw new Error('That photo has been removed.');
  p.photos = p.photos.map(x => (x.id === photoId ? photo : x));
}
// Deletes someone. If their relatives are only connected through them, a blank card takes their place,
// so nobody drifts apart; deleting that one removes it for good. Returns whether a blank card was left.
export function deletePerson(tree: FamilyData, id: string): boolean {
  const p = person(tree, id);
  if (!isPlaceholder(p) && holdsTogether(tree, id)) {
    const { order } = p;
    tree.people[tree.people.indexOf(p)] = { id, ...structuredClone(NOTHING), ...(order !== undefined && { order }) };
    return true;
  }
  removePerson(tree, id);
  return false;
}
function holdsTogether(tree: FamilyData, id: string) {
  const near = [...new Set(tree.links.filter(l => l.from === id || l.to === id).map(l => (l.from === id ? l.to : l.from)))];
  if (near.length < 2) return false;
  const without: FamilyData = { people: tree.people.filter(p => p.id !== id), links: tree.links.filter(l => l.from !== id && l.to !== id) };
  const reached = new Set([near[0]]);
  for (const at of reached) for (const l of without.links) {
    if (l.from === at) reached.add(l.to);
    if (l.to === at) reached.add(l.from);
  }
  const kids = childrenOf(tree, id);
  return near.some(n => !reached.has(n)) || kids.some(k => kids.some(o => o !== k && !siblingsOf(without, k).includes(o)));
}

// Index 0 makes it the main picture.
export function movePhoto(tree: FamilyData, id: string, photoId: string, index: number) {
  const { photos } = person(tree, id);
  const from = photos.findIndex(x => x.id === photoId);
  if (from >= 0) photos.splice(index, 0, ...photos.splice(from, 1));
}

// Including anyone they share a child with. Only the quick ways to add a partner stop here, so nobody gets a second one by
// accident. Choosing another parent for a child, or "Link someone", can go past it: people remarry.
export const MAX_PARTNERS = 1;
function partnerProblem(tree: FamilyData, a: string, b: string): string | null {
  if (partnersOf(tree, a).includes(b)) return null;
  const full = [a, b].find(id => partnersOf(tree, id).length >= MAX_PARTNERS);
  return full ? `${firstName(person(tree, full))} already has a partner, ${firstName(person(tree, partnersOf(tree, full)[0]))}.` : null;
}

// Why someone can't be a child's parent, or null if they can.
function parentProblem(tree: FamilyData, parentId: string, childId: string): string | null {
  const parent = person(tree, parentId), child = person(tree, childId);
  const parents = parentsOf(tree, childId);
  if (parentId === childId) return 'Someone can’t be their own parent.';
  if (parents.includes(parentId)) return `${firstName(parent)} is already ${firstName(child)}’s parent.`;
  if (parents.length >= 2) return `${firstName(child)} already has two parents. Remove one first.`;
  if (isAncestor(tree, childId, parentId)) return `${firstName(parent)} is a descendant of ${firstName(child)}, so can’t also be a parent.`;
  if (spousesOf(tree, childId).includes(parentId)) return `${firstName(parent)} is ${firstName(child)}’s spouse, so can’t also be a parent.`;
  return null;
}

// Links a parent and child. A real parent takes over a blank one, along with that card's other ties.
function linkParent(tree: FamilyData, parentId: string, childId: string) {
  const blank = parentsOf(tree, childId).find(p => isPlaceholder(person(tree, p)));
  if (blank && blank !== parentId && !isPlaceholder(person(tree, parentId)) && !parentsOf(tree, childId).includes(parentId)) {
    const trial = structuredClone(tree);
    try { takeOver(trial, blank, parentId); } catch { return addParentLink(tree, parentId, childId); }
    return takeOver(tree, blank, parentId);
  }
  addParentLink(tree, parentId, childId);
}
function takeOver(tree: FamilyData, blankId: string, id: string) {
  const ties = tree.links.filter(l => l.from === blankId || l.to === blankId);
  removePerson(tree, blankId);
  // Children come last, so that partners are in place first.
  for (const l of [...ties].sort((a, b) => Number(a.type === 'parent') - Number(b.type === 'parent'))) {
    const from = l.from === blankId ? id : l.from, to = l.to === blankId ? id : l.to;
    if (l.type === 'spouse') { if (!spousesOf(tree, from).includes(to)) addSpouseLink(tree, from, to); }
    else if (!parentsOf(tree, to).includes(from)) addParentLink(tree, from, to);
  }
}
function addParentLink(tree: FamilyData, parentId: string, childId: string) {
  const problem = parentProblem(tree, parentId, childId);
  if (problem) throw new Error(problem);
  tree.links.push({ type: 'parent', from: parentId, to: childId });
}

function addSpouseLink(tree: FamilyData, a: string, b: string) {
  const pa = person(tree, a), pb = person(tree, b);
  if (a === b) throw new Error('Someone can’t be their own spouse.');
  if (spousesOf(tree, a).includes(b)) throw new Error(`${firstName(pa)} and ${firstName(pb)} are already spouses.`);
  if (isAncestor(tree, a, b) || isAncestor(tree, b, a)) throw new Error(`${firstName(pa)} and ${firstName(pb)} are in a direct parent–child line, so can’t be spouses.`);
  tree.links.push({ type: 'spouse', from: a, to: b });
}

// "relativeId is the <role> of personId". otherParentId only applies to children.
export function addRelationship(tree: FamilyData, { personId, role, relativeId, otherParentId }: {
  personId: string; role: Role; relativeId: string; otherParentId?: string;
}) {
  const { kind, gender } = ROLES[role];
  const me = person(tree, personId), rel = person(tree, relativeId);
  if (personId === relativeId) throw new Error('Choose a different person.');
  if (gender && ['female', 'male'].includes(rel.gender) && rel.gender !== gender) {
    throw new Error(`${firstName(rel)} is recorded as ${rel.gender}. Choose a different relationship, or edit ${firstName(rel)} first.`);
  }
  if (kind === 'parent') linkParent(tree, relativeId, personId);
  if (kind === 'spouse') addSpouseLink(tree, personId, relativeId);
  if (kind === 'child') {
    linkParent(tree, personId, relativeId);
    if (otherParentId && !parentsOf(tree, relativeId).includes(otherParentId)) linkParent(tree, otherParentId, relativeId);
  }
  if (kind === 'sibling') {
    // Siblings are joined through a shared parent: mine, or theirs, or a blank one if neither is known.
    const parents = parentsOf(tree, personId);
    if (parents.length) {
      const missing = parents.filter(p => !parentsOf(tree, relativeId).includes(p));
      if (!missing.length) throw new Error(`${firstName(rel)} is already ${firstName(me)}’s sibling.`);
      missing.forEach(p => linkParent(tree, p, relativeId));
    } else {
      const theirs = parentsOf(tree, relativeId);
      if (!theirs.length) {
        theirs.push(addPerson(tree, {}));
        addParentLink(tree, theirs[0], relativeId);
      }
      theirs.forEach(p => addParentLink(tree, p, personId));
    }
  }
  if (gender && !rel.gender) rel.gender = gender;
}

// The first parent's partners, any of whom could be the missing second one. It could also be someone new.
export function parentChoices(tree: FamilyData, id: string): Person[] {
  const parents = parentsOf(tree, id);
  return parents.length === 1 ? partnersOf(tree, parents[0]).filter(p => !parentProblem(tree, p, id)).map(p => person(tree, p)) : [];
}
// Brothers and sisters who also have that one parent and no other. They almost always share the missing one too.
export function onlySharing(tree: FamilyData, id: string): Person[] {
  const parents = parentsOf(tree, id);
  return parents.length === 1 ? siblingsOf(tree, id).filter(s => parentsOf(tree, s).length === 1).map(s => person(tree, s)) : [];
}

// Puts someone in a spot next to `personId`: a new blank person, or `relativeId` if they're already here.
// Also returns the names of the children a new parent was given.
export function addRelative(tree: FamilyData, personId: string, role: Role, { relativeId, otherParentId }: { relativeId?: string; otherParentId?: string }) {
  const kids = role === 'parent' && !relativeId ? onlySharing(tree, personId).map(p => p.id) : [];
  const id = relativeId ?? addPerson(tree, {});
  addRelationship(tree, { personId, role, relativeId: id, otherParentId });
  kids.forEach(c => addParentLink(tree, id, c));
  return { id, parentOf: [personId, ...kids].map(c => firstName(person(tree, c))) };
}

// After two people become partners: each one's children who have no second parent, so could be the other's too.
export function childrenToShare(tree: FamilyData, a: string, b: string) {
  return [[a, b], [b, a]].map(([parentId, newParentId]) => ({
    parentId, newParentId,
    children: relativesOf(tree, parentId).child.filter(c => parentsOf(tree, c.id).length === 1 && !parentProblem(tree, newParentId, c.id)),
  })).filter(group => group.children.length);
}
export function linkChildren(tree: FamilyData, parentId: string, childIds: string[]) {
  childIds.forEach(id => addParentLink(tree, parentId, id));
}

// Moves someone who's already in the tree. As a child or sibling they join that family and leave
// their old parents; as a partner or parent they keep the ties they have. Their own partner and
// children always come with them.
export function movePerson(tree: FamilyData, id: string, targetId: string, spot: Kind, otherParentId?: string) {
  const problem = spot === 'spouse' && partnerProblem(tree, targetId, id);
  if (problem) throw new Error(problem);
  const joining = spot === 'child' ? [targetId, otherParentId].filter(p => p !== undefined) : spot === 'sibling' ? parentsOf(tree, targetId) : [];
  if (joining.length) {
    if ([...joining].sort().join() === parentsOf(tree, id).sort().join()) throw new Error(`${firstName(person(tree, id))} is already here`);
    tree.links = tree.links.filter(l => !(l.type === 'parent' && l.to === id));
  }
  addRelationship(tree, { personId: targetId, role: spot, relativeId: id, otherParentId });
}

// Fixes the left-to-right order of a set of siblings.
export function arrangeSiblings(tree: FamilyData, ids: string[]) {
  ids.forEach((id, i) => { person(tree, id).order = i; });
}

// Siblings have no link of their own, so only parent, child and spouse can be removed.
export function removeRelationship(tree: FamilyData, personId: string, kind: Exclude<Kind, 'sibling'>, relativeId: string) {
  tree.links = tree.links.filter(l => {
    if (kind === 'parent') return !(l.type === 'parent' && l.from === relativeId && l.to === personId);
    if (kind === 'child') return !(l.type === 'parent' && l.from === personId && l.to === relativeId);
    return !(l.type === 'spouse' && [l.from, l.to].includes(personId) && [l.from, l.to].includes(relativeId));
  });
}
