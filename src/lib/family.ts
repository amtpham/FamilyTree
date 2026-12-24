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

// People can be added blank and filled in later, so anything shown to users needs a stand-in name.
export const displayName = (p: Person) => fullName(p) || 'Unnamed';
const firstName = (p: Person) => p.first || 'Someone unnamed';
export const isBlank = (p: Person) => !fullName(p) && !lifespan(p);

// The last word is the last name; everything before it is the first.
export function splitName(name: string) {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words.pop()! : '';
  return { first: words.join(' '), last };
}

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

export function addPerson(tree: FamilyData, fields: PersonFields): string {
  const p: Person = { id: newId(), first: '', last: '', gender: '', born: null, died: null, birthplace: '', residence: '', occupation: '', bio: '', photos: [] };
  tree.people.push(p);
  updatePerson(tree, p.id, fields);
  return p.id;
}

export function updatePerson(tree: FamilyData, id: string, fields: PersonFields) {
  const next = { ...person(tree, id), ...fields, id };
  if (/^(fe)?male$/i.test(next.gender)) next.gender = next.gender.toLowerCase();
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
  if (parents.includes(parentId)) throw new Error(`${firstName(parent)} is already ${firstName(child)}’s parent.`);
  if (parents.length >= 2) throw new Error(`${firstName(child)} already has two parents. Remove one first.`);
  if (isAncestor(tree, childId, parentId)) throw new Error(`${firstName(parent)} is a descendant of ${firstName(child)}, so can’t also be a parent.`);
  if (spousesOf(tree, childId).includes(parentId)) throw new Error(`${firstName(parent)} is ${firstName(child)}’s spouse, so can’t also be a parent.`);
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
  if (kind === 'parent') addParentLink(tree, relativeId, personId);
  if (kind === 'spouse') addSpouseLink(tree, personId, relativeId);
  if (kind === 'child') {
    addParentLink(tree, personId, relativeId);
    if (otherParentId && !parentsOf(tree, relativeId).includes(otherParentId)) addParentLink(tree, otherParentId, relativeId);
  }
  if (kind === 'sibling') {
    // Siblings are joined through a shared parent: mine, or theirs, or a blank one if neither is known.
    const parents = parentsOf(tree, personId);
    if (parents.length) {
      const missing = parents.filter(p => !parentsOf(tree, relativeId).includes(p));
      if (!missing.length) throw new Error(`${firstName(rel)} is already ${firstName(me)}’s sibling.`);
      missing.forEach(p => addParentLink(tree, p, relativeId));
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

// Puts someone in a spot next to `personId`: a new blank person, or `relativeId` if they're already here.
// Also returns the names of the children a new parent was given.
export function addRelative(tree: FamilyData, personId: string, role: Role, { relativeId, otherParentId }: { relativeId?: string; otherParentId?: string }) {
  // Brothers and sisters who share the only known parent almost always share the missing one too.
  const [parent, second] = parentsOf(tree, personId);
  const siblings = parent && !second ? childrenOf(tree, parent).filter(c => c !== personId && parentsOf(tree, c).length === 1) : [];
  const id = relativeId ?? addPerson(tree, {});
  addRelationship(tree, { personId, role, relativeId: id, otherParentId });
  const kids = role === 'parent' && !relativeId ? siblings : [];
  kids.forEach(c => addParentLink(tree, id, c));
  return { id, parentOf: [personId, ...kids].map(c => firstName(person(tree, c))) };
}

// Moves someone who's already in the tree. As a child or sibling they join that family and leave
// their old parents; as a partner or parent they keep the ties they have. Their own partner and
// children always come with them.
export function movePerson(tree: FamilyData, id: string, targetId: string, spot: Kind, otherParentId?: string) {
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
