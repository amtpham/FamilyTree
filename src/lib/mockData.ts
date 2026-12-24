// A made-up family for the demo account. Edit freely, then use "Reset prototype data".
import type { Database, Gender, Person } from '../types';
import { demoPhotos } from './demoArt';

type Profile = Partial<Pick<Person, 'birthplace' | 'residence' | 'occupation' | 'bio'>>;

const rows: [string, string, string, Gender, number, number | null, Profile][] = [
  // id, first, last, gender, born, died, profile
  ['walter', 'Walter', 'Hale', 'male', 1931, 2009, {
    birthplace: 'Duluth, Minnesota', residence: 'Duluth, Minnesota', occupation: 'Hardware store owner',
    bio: 'Ran the hardware store on Mill Street. He opened it in 1956 and knew most customers by the project they were working on. Taught all of his grandchildren to fish, with mixed results.',
  }],
  ['ruth', 'Ruth', 'Hale', 'female', 1934, 2018, {
    birthplace: 'Two Harbors, Minnesota', residence: 'Duluth, Minnesota', occupation: 'School librarian',
    bio: 'Spent 31 years at the elementary school library. She met Walter when he came to fix its shelves, and always said he took far longer than he needed to.',
  }],
  ['joseph', 'Joseph', 'Marin', 'male', 1936, null, {
    birthplace: 'Valparaíso, Chile', residence: 'St. Paul, Minnesota', occupation: 'Retired machinist',
    bio: 'Moved to Minnesota in 1960 with Elena and one suitcase between them. Still repairs clocks at the kitchen table and plays chess by mail.',
  }],
  ['elena', 'Elena', 'Marin', 'female', 1938, 2021, {
    birthplace: 'Valparaíso, Chile', residence: 'St. Paul, Minnesota', occupation: 'Baker',
    bio: 'Kept the recipe book everyone still uses. Her empanadas were the reason the whole family came home every September.',
  }],
  ['thomas', 'Thomas', 'Hale', 'male', 1958, null, {
    birthplace: 'Duluth, Minnesota', residence: 'Minneapolis, Minnesota', occupation: 'Retired civil engineer',
    bio: 'Worked on bridges across the state and will point them out on any drive. Now restoring a 1962 wooden canoe.',
  }],
  ['sofia', 'Sofia', 'Marin', 'female', 1961, null, {
    birthplace: 'St. Paul, Minnesota', residence: 'Minneapolis, Minnesota', occupation: 'Pediatric nurse',
    bio: 'The family organizer. She keeps the birthday calendar and hosts the reunion every other summer.',
  }],
  ['margaret', 'Margaret', 'Hale', 'female', 1960, null, {
    birthplace: 'Duluth, Minnesota', residence: 'Madison, Wisconsin', occupation: 'Potter',
    bio: 'Runs a small studio out of her garage. Most of the family’s coffee mugs are hers.',
  }],
  ['peter', 'Peter', 'Lowe', 'male', 1957, 1995, {
    birthplace: 'Madison, Wisconsin', residence: 'Madison, Wisconsin', occupation: 'Music teacher',
    bio: 'Taught high school band and played trumpet at every family wedding, including his own.',
  }],
  ['george', 'George', 'Quinn', 'male', 1959, null, { residence: 'Madison, Wisconsin', occupation: 'Veterinarian' }],
  ['daniel', 'Daniel', 'Marin', 'male', 1964, null, {
    birthplace: 'St. Paul, Minnesota', residence: 'Chicago, Illinois', occupation: 'Restaurant owner',
    bio: 'Opened his restaurant in 1998 using Elena’s recipes. He still won’t say which one he changed.',
  }],
  ['priya', 'Priya', 'Nair', 'female', 1967, null, { birthplace: 'Kochi, India', residence: 'Chicago, Illinois', occupation: 'Architect' }],
  ['claire', 'Claire', 'Lowe', 'female', 1987, null, {
    birthplace: 'Madison, Wisconsin', residence: 'Portland, Oregon', occupation: 'Violinist',
    bio: 'Inherited her father’s ear for music, though not his love of the trumpet.',
  }],
  ['owen', 'Owen', 'Quinn', 'male', 1999, null, { residence: 'Madison, Wisconsin' }],
  ['anna', 'Anna', 'Hale', 'female', 1988, null, {
    birthplace: 'Minneapolis, Minnesota', residence: 'Seattle, Washington', occupation: 'Marine biologist',
    bio: 'Started this tree after finding a box of Ruth’s letters. Studies kelp forests, and has talked Nora into it too.',
  }],
  ['chris', 'Chris', 'Webb', 'male', 1986, null, { birthplace: 'Tacoma, Washington', residence: 'Seattle, Washington', occupation: 'Carpenter' }],
  ['ben', 'Ben', 'Hale', 'male', 1991, null, { birthplace: 'Minneapolis, Minnesota', residence: 'Denver, Colorado', occupation: 'Paramedic' }],
  ['maya', 'Maya', 'Marin', 'female', 1996, null, { birthplace: 'Chicago, Illinois', residence: 'Chicago, Illinois', occupation: 'Illustrator' }],
  ['leo', 'Leo', 'Marin', 'male', 1999, null, { birthplace: 'Chicago, Illinois' }],
  ['nora', 'Nora', 'Webb', 'female', 2017, null, { bio: 'Collects shells and has named every one of them.' }],
  ['theo', 'Theo', 'Webb', 'male', 2020, null, {}],
  ['iris', 'Iris', 'Lowe', 'female', 1929, 2003, { bio: 'Peter’s mother. Not linked yet.' }],
];
const spouses = [['walter', 'ruth'], ['joseph', 'elena'], ['thomas', 'sofia'], ['margaret', 'peter'],
  ['margaret', 'george'], ['daniel', 'priya'], ['anna', 'chris']];
const families: [string[], string[]][] = [
  [['walter', 'ruth'], ['thomas', 'margaret']],
  [['joseph', 'elena'], ['sofia', 'daniel']],
  [['thomas', 'sofia'], ['anna', 'ben']],
  [['margaret', 'peter'], ['claire']],
  [['margaret', 'george'], ['owen']],
  [['daniel', 'priya'], ['maya', 'leo']],
  [['anna', 'chris'], ['nora', 'theo']],
];

export const mockDatabase = (): Database => ({
  session: null,
  users: [{ id: 'demo', name: 'Anna Hale', email: 'demo@example.com' }],
  trees: [{
    ownerId: 'demo',
    name: 'The Hale & Marin family',
    shareToken: null,
    people: rows.map(([id, first, last, gender, born, died, profile]) => ({
      id, first, last, gender, born, died, birthplace: '', residence: '', occupation: '', bio: '', ...profile, photos: demoPhotos(id),
    })),
    links: [
      ...spouses.map(([from, to]) => ({ type: 'spouse' as const, from, to })),
      ...families.flatMap(([ps, kids]) => kids.flatMap(to => ps.map(from => ({ type: 'parent' as const, from, to })))),
    ],
  }],
});
