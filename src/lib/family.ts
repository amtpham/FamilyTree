// Family rules. No DOM, no storage.
//
// Only two kinds of link are stored:
//   { type: 'parent', from: parentId, to: childId }
//   { type: 'spouse', from: personId, to: personId }
// Everything else (son, mother, sister...) is derived from links plus gender.

import type { FamilyData, Gender, Kind, Person, PersonFields, Photo, Role } from '../types';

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
export const fullName = (p: Person) => [p.first, p.last].filter(Boolean).join(' ');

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
  return ROLE_NAMES.find(r => ROLES[r].kind === kind && ROLES[r].gender === (p.gender || undefined))!;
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

export function addPerson(tree: FamilyData, fields: PersonFields): string {
  const p: Person = { id: newId(), first: '', last: '', gender: '', born: null, died: null, birthplace: '', residence: '', occupation: '', bio: '', photos: [] };
  tree.people.push(p);
  updatePerson(tree, p.id, fields);
  return p.id;
}

export function updatePerson(tree: FamilyData, id: string, fields: PersonFields) {
  const next = { ...person(tree, id), ...fields, id };
  if (!next.first.trim()) throw new Error('Enter a first name.');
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
// Index 0 makes it the main picture.
export function movePhoto(tree: FamilyData, id: string, photoId: string, index: number) {
  const { photos } = person(tree, id);
  const from = photos.findIndex(x => x.id === photoId);
  if (from >= 0) photos.splice(index, 0, ...photos.splice(from, 1));
}

function addParentLink(tree: FamilyData, parentId: string, childId: string) {
  const parent = person(tree, parentId), child = person(tree, childId);
  const parents = parentsOf(tree, childId);
  if (parentId === childId) throw new Error('Someone can’t be their own parent.');
  if (parents.includes(parentId)) throw new Error(`${parent.first} is already ${child.first}’s parent.`);
  if (parents.length >= 2) throw new Error(`${child.first} already has two parents. Remove one first.`);
  if (isAncestor(tree, childId, parentId)) throw new Error(`${parent.first} is a descendant of ${child.first}, so can’t also be a parent.`);
  if (spousesOf(tree, childId).includes(parentId)) throw new Error(`${parent.first} is ${child.first}’s spouse, so can’t also be a parent.`);
  tree.links.push({ type: 'parent', from: parentId, to: childId });
}

function addSpouseLink(tree: FamilyData, a: string, b: string) {
  const pa = person(tree, a), pb = person(tree, b);
  if (a === b) throw new Error('Someone can’t be their own spouse.');
  if (spousesOf(tree, a).includes(b)) throw new Error(`${pa.first} and ${pb.first} are already spouses.`);
  if (isAncestor(tree, a, b) || isAncestor(tree, b, a)) throw new Error(`${pa.first} and ${pb.first} are in a direct parent–child line, so can’t be spouses.`);
  tree.links.push({ type: 'spouse', from: a, to: b });
}

// "relativeId is the <role> of personId". otherParentId only applies to children.
export function addRelationship(tree: FamilyData, { personId, role, relativeId, otherParentId }: {
  personId: string; role: Role; relativeId: string; otherParentId?: string;
}) {
  const { kind, gender } = ROLES[role];
  const me = person(tree, personId), rel = person(tree, relativeId);
  if (personId === relativeId) throw new Error('Choose a different person.');
  if (gender && rel.gender && rel.gender !== gender) {
    throw new Error(`${rel.first} is recorded as ${rel.gender}. Choose a different relationship, or edit ${rel.first} first.`);
  }
  if (kind === 'parent') addParentLink(tree, relativeId, personId);
  if (kind === 'spouse') addSpouseLink(tree, personId, relativeId);
  if (kind === 'child') {
    addParentLink(tree, personId, relativeId);
    if (otherParentId && !parentsOf(tree, relativeId).includes(otherParentId)) addParentLink(tree, otherParentId, relativeId);
  }
  if (kind === 'sibling') {
    const parents = parentsOf(tree, personId);
    if (!parents.length) throw new Error(`Add a parent for ${me.first} first. Siblings are connected through a shared parent.`);
    const missing = parents.filter(p => !parentsOf(tree, relativeId).includes(p));
    if (!missing.length) throw new Error(`${rel.first} is already ${me.first}’s sibling.`);
    missing.forEach(p => addParentLink(tree, p, relativeId));
  }
  if (gender) rel.gender = gender;
}

// Siblings have no link of their own, so only parent, child and spouse can be removed.
export function removeRelationship(tree: FamilyData, personId: string, kind: Exclude<Kind, 'sibling'>, relativeId: string) {
  tree.links = tree.links.filter(l => {
    if (kind === 'parent') return !(l.type === 'parent' && l.from === relativeId && l.to === personId);
    if (kind === 'child') return !(l.type === 'parent' && l.from === personId && l.to === relativeId);
    return !(l.type === 'spouse' && [l.from, l.to].includes(personId) && [l.from, l.to].includes(relativeId));
  });
}
