// '' is not set. People can type any gender: it's kept in genderLabel, and counted as nonbinary here.
// Nonbinary people get the neutral family words (parent, child...).
export type Gender = '' | 'female' | 'male' | 'nonbinary';

export interface Person {
  id: string;
  first: string;
  last: string;
  gender: Gender;
  genderLabel: string; // the word they use, when gender is nonbinary
  born: number | null;
  died: number | null;
  birthplace: string;
  residence: string;
  occupation: string;
  bio: string;
  photos: Photo[]; // the first is the main picture
  look?: Look; // parts of their drawn character chosen by hand
  order?: number; // place among siblings once arranged by hand; otherwise they go by birth year
}
// Choices for the drawn character. Whatever is missing is picked automatically. The options are in Character.tsx.
export type LookPart = 'hair' | 'glasses' | 'face' | 'beard' | 'clothes';
export type Look = Partial<Record<LookPart, string>>;
export interface Photo {
  id: string;
}
export type PersonFields = Partial<Omit<Person, 'id'>>;

// 'parent': `from` is the parent of `to`. 'spouse': order doesn't matter.
export interface Link {
  type: 'parent' | 'spouse';
  from: string;
  to: string;
}

export interface FamilyData {
  people: Person[];
  links: Link[];
}
export interface TreeContent extends FamilyData {
  name: string;
}
export interface Tree extends TreeContent {
  shareToken: string | null; // null while sharing is off
}
// As the server sends it. `version` goes up with every save, which is how clashing edits are noticed.
export interface SavedTree extends Tree {
  version: number;
}

export type Kind = 'parent' | 'spouse' | 'child' | 'sibling';
export type Role =
  | 'mother' | 'father' | 'parent' | 'wife' | 'husband' | 'spouse'
  | 'daughter' | 'son' | 'child' | 'sister' | 'brother' | 'sibling';
