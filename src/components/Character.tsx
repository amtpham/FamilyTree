import type { ReactNode } from 'react';
import type { LookPart, Person } from '../types';

// A little drawn person for anyone without a photo, or a plain silhouette until their gender is set.
// Each one is picked from their id, so it never changes at random, but it does respond to details:
// children look younger, and older people go grey. Any part can also be chosen by hand (`person.look`).
// Drawn in theme colours rather than skin tones, so it doesn't guess at what someone looks like.

type Hair = 'short' | 'swept' | 'long' | 'bob' | 'bun' | 'curly' | 'balding' | 'tuft' | 'parted'
  | 'shortwavy' | 'natural' | 'midwavy' | 'midcurly' | 'softwavy' | 'wavy' | 'longcurly' | 'headscarf' | 'bald';

const FRINGE = 'M31 44C31 27 44 21 51 23C62 21 70 29 69 44C64 40 57 36 52 29C47 36 39 41 31 44Z';
// Hair over the whole top of the head, down to a hairline drawn from (69, 43) to (31, 43). Use it whenever
// the back hair rises above the head; a fringe alone leaves a strip of bare scalp in between.
const cap = (hairline: string) => (
  <>
    <path style={{ stroke: 'none' }} d={`M31 43C26 13 74 13 69 43${hairline}Z`} />
    <path style={{ fill: 'none' }} d={`M69 43${hairline}`} />
  </>
);
const CURLY_EDGE = 'C66 38 63 38 61 35C57 38 53 36 51 34C47 38 43 37 41 35C38 38 34 38 31 43', MIDDLE_PART = 'C66 40 57 36 50 27C43 36 34 40 31 43';
const HAIR: Record<Hair, { back?: ReactNode; front?: ReactNode }> = {
  short: { front: <path d="M31 45C27 25 42 18 52 19C67 19 73 32 69 46C67 38 63 34 57 33C48 37 39 34 35 36C33 38 32 41 31 45Z" /> },
  swept: { front: <path d="M31 45C28 30 35 20 48 20C52 14 68 17 70 29C71 35 70 41 69 45C67 38 64 35 60 34C50 35 40 33 37 31C35 35 32 39 31 45Z" /> },
  long: { back: <path d="M30 45C25 16 75 16 70 45C70 57 73 68 76 77C68 82 60 80 57 78L43 78C39 81 31 81 24 77C28 68 30 57 30 45Z" />, front: <path d={FRINGE} /> },
  bob: { back: <path d="M29 46C23 10 77 10 71 46C73 53 73 60 70 66C64 68 36 68 30 66C27 60 27 53 29 46Z" />, front: cap('C61 41 49 37 43 27C42 34 37 39 31 43') },
  bun: { back: <path d="M42 18C40 8 59 6 59 17C60 25 43 26 42 18Z" />, front: <path d={FRINGE} /> },
  curly: {
    back: <path d="M30 50C22 49 21 39 27 36C23 28 32 21 38 23C41 14 54 13 57 19C65 15 75 22 72 31C80 35 79 47 70 50Z" />,
    front: cap(CURLY_EDGE),
  },
  balding: { front: <path d="M31 48C27 43 28 37 32 34C34 39 33 44 31 48ZM69 48C73 43 72 37 68 34C66 39 67 44 69 48Z" /> },
  tuft: { front: <path d="M44 27C41 20 47 16 50 21C51 14 59 16 55 25C52 28 47 29 44 27Z" /> },
  shortwavy: { front: (
    <>
      <path d="M31 45C26 35 29 26 36 24C38 16 47 13 53 17C61 13 69 18 69 26C74 32 71 39 69 45C68 39 66 36 63 34C58 37 54 33 50 34C45 36 41 32 38 34C34 36 32 40 31 45Z" />
      <path style={{ fill: 'none' }} d="M41 26C45 22 48 28 53 24M58 28C61 25 63 28 65 26" />
    </>
  ) },
  parted: { front: <path d="M31 46C27 28 38 18 52 18.500C66 19 73 31 69 46C68 40 66 36 62 34C54 35 46 32 41 26C40 32 33 37 31 46Z" /> },
  natural: {
    back: <path d="M30 51C21 45 22 14 50 14C78 14 79 45 70 51Z" />,
    front: cap('C66 37 60 34 50 34C40 34 34 37 31 43'),
  },
  wavy: {
    back: <path d="M30 40C24 11 76 11 70 40C70 47 76 50 75 57C74 63 80 67 78 73C77 79 69 82 62 79H38C31 82 23 79 22 73C20 67 26 63 25 57C24 50 30 47 30 40Z" />,
    front: cap('C68 37 61 35 56 27C51 35 38 36 31 43'),
  },
  midwavy: {
    back: <path d="M30 41C24 10 76 10 70 41C70 48 76 51 74 58C73 63 76 66 73 70C68 74 62 72 60 70H40C38 72 32 74 27 70C24 66 27 63 26 58C24 51 30 48 30 41Z" />,
    front: cap(MIDDLE_PART),
  },
  midcurly: {
    back: <path d="M33 70C26 72 21 66 25 61C18 58 18 50 24 47C18 42 20 33 27 32C25 23 34 16 41 19C46 12 56 12 60 19C67 16 75 23 73 32C80 33 82 42 76 47C82 50 82 58 75 61C79 66 74 72 67 70Z" />,
    front: cap(CURLY_EDGE),
  },
  softwavy: {
    back: <path d="M30 42C24 10 76 10 70 42C69 52 75 58 75 66C75 71 78 74 77 78C70 82 63 80 59 78H41C37 80 30 82 23 78C22 74 25 71 25 66C25 58 31 52 30 42Z" />,
    front: cap(MIDDLE_PART),
  },
  longcurly: {
    back: <path d="M34 82C27 85 19 80 22 73C15 70 15 62 21 59C15 55 16 47 23 45C18 39 21 31 28 31C26 22 35 16 41 19C46 12 56 12 60 19C66 16 74 22 72 31C79 31 82 39 77 45C84 47 85 55 79 59C85 62 85 70 78 73C81 80 73 85 66 82Z" />,
    front: cap(CURLY_EDGE),
  },
  headscarf: { front: <path className="scarf" fillRule="evenodd" d="M50 14C29 14 24 32 25 48C26 62 23 72 19 82C32 93 68 93 81 82C77 72 74 62 75 48C76 32 71 14 50 14ZM50 29C62 29 67 36 67 46C67 58 60 67 50 67C40 67 33 58 33 46C33 36 38 29 50 29Z" /> },
  bald: {},
};
const STYLES = {
  female: ['long', 'bob', 'bun', 'curly', 'swept'], male: ['short', 'swept', 'curly', 'short'], nonbinary: ['swept', 'curly', 'bob', 'short'],
} as const;

const OPEN = <path className="eyes" d="M43 47h.1M57 47h.1" />;
const CLOSED = <path d="M40 48C41 45.500 45 45.500 46 48M54 48C55 45.500 59 45.500 60 48" />;
const SMILE = 'M43 57C46 61 54 61 57 57', SMIRK = 'M44 57C47 60 52 60 55 56', GRIN = 'M43 56C46 63 54 63 57 56Z';
const FACES = {
  smile: [OPEN, SMILE], smirk: [OPEN, SMIRK], grin: [OPEN, GRIN], content: [CLOSED, SMILE], peaceful: [CLOSED, SMIRK], laugh: [CLOSED, GRIN],
  wink: [<><path className="eyes" d="M43 47h.1" /><path d="M54 48C55 45.500 59 45.500 60 48" /></>, SMIRK],
  calm: [OPEN, 'M45 58.500H55'],
} satisfies Record<string, [ReactNode, string]>;

const GLASSES: Record<'none' | 'round' | 'square', ReactNode> = {
  none: null,
  round: <path d="M36 47C36 41 47 41 47 47C47 53 36 53 36 47ZM53 47C53 41 64 41 64 47C64 53 53 53 53 47ZM47 46.500C49 45 51 45 53 46.500" />,
  square: <path d="M36.500 42.500H46Q47 42.500 47 43.500V49.500Q47 52 44.500 52H38Q35.500 52 35.500 49.500V43.500Q35.500 42.500 36.500 42.500ZM54 42.500H63.500Q64.500 42.500 64.500 43.500V49.500Q64.500 52 62 52H55.500Q53 52 53 49.500V43.500Q53 42.500 54 42.500ZM47 45.500C49 44.500 51 44.500 53 45.500" />,
};
// Mustaches sit just above the mouth. The mouth is drawn in a light line on beards that surround it.
const TRIMMED = 'M31.500 49C32 61 40 69 50 69C60 69 68 61 68.500 49C67 54 63 55 59 53.500C55 52 53 52.500 50 53.500C47 52.500 45 52 41 53.500C37 55 33 54 31.500 49Z';
const BEARDS: Record<'none' | 'stubble' | 'mustache' | 'curled' | 'chin' | 'goatee' | 'short' | 'full', { d: string; around?: boolean }> = {
  none: { d: '' },
  stubble: { d: TRIMMED },
  mustache: { d: 'M40.500 57.500C41 54 45 52.500 50 53.500C55 52.500 59 54 59.500 57.500C55 56.500 53 56.500 50 57C47 56.500 45 56.500 40.500 57.500Z' },
  curled: { d: 'M50 54.500C46 52 43 57 38.500 54C39.500 59 46 60 50 57C54 60 60.500 59 61.500 54C57 57 54 52 50 54.500Z' },
  chin: { d: 'M50 63.800C47 63.800 45 65.500 40.500 65.300C41.500 71 45 75.500 50 75.500C55 75.500 58.500 71 59.500 65.300C55 65.500 53 63.800 50 63.800Z' },
  goatee: { d: 'M50 53C45 51 40 53 38.500 58C39.500 65 44 71 50 71C56 71 60.500 65 61.500 58C60 53 55 51 50 53ZM50 55.800C54 54.800 57.500 55.500 58.500 58C58 62 55 64.500 50 64.500C45 64.500 42 62 41.500 58C42.500 55.500 46 54.800 50 55.800Z' },
  short: { d: TRIMMED, around: true },
  full: { d: 'M32 50C33 66 41 74 50 74C60 74 67 66 68 50C64 55 59 54 56 53C52 51 48 51 44 53C41 54 36 55 32 50Z', around: true },
};
const CLOTHES: Record<'tee' | 'vneck' | 'shirt' | 'striped' | 'turtleneck' | 'blazer', ReactNode> = {
  tee: <path d="M37 76.500C41 87 59 87 63 76.500" />,
  vneck: <><path className="skin" d="M43 73L41 76L50 88L59 76L57 73Z" /><path d="M39 75.500L50 89L61 75.500" /></>,
  shirt: <><path d="M50 85V101M54 91h.1M54 98h.1" /><path className="pale" d="M41 74L50 85L42 91L35 78ZM59 74L50 85L58 91L65 78Z" /></>,
  striped: <path d="M37 76.500C41 87 59 87 63 76.500M20 89C38 95 62 95 80 89" />,
  turtleneck: <path className="cloth" d="M41.500 70C46 73 54 73 58.500 70L61 78C55 83 45 83 39 78Z" />,
  blazer: <><path className="pale" d="M41 75L50 99L59 75L50 82Z" /><path className="deep" d="M41 74L33 78L31 87L38 88L49 101L50 96ZM59 74L67 78L69 87L62 88L51 101L50 96Z" /></>,
};

interface Drawn { hair: Hair; face: keyof typeof FACES; glasses: keyof typeof GLASSES; beard: keyof typeof BEARDS; clothes: keyof typeof CLOTHES }

// Every part that can be chosen, with its options in the order they're offered.
// The names are saved in trees: add new ones freely, but don't rename or remove any.
export const LOOK_OPTIONS: { part: LookPart; label: string; options: [string, string][] }[] = [
  { part: 'hair', label: 'Hair', options: [
    ['short', 'Short'], ['swept', 'Swept'], ['parted', 'Side part'], ['shortwavy', 'Short and wavy'], ['curly', 'Short and curly'],
    ['natural', 'Natural'], ['balding', 'Balding'], ['bald', 'Bald'],
    ['bob', 'Bob'], ['midwavy', 'Medium and wavy'], ['midcurly', 'Medium and curly'],
    ['long', 'Long and straight'], ['softwavy', 'Long and slightly wavy'], ['wavy', 'Long and wavy'], ['longcurly', 'Long and curly'], ['bun', 'Bun'], ['headscarf', 'Headscarf'],
  ] },
  { part: 'face', label: 'Expression', options: [
    ['smile', 'Smile'], ['smirk', 'Half smile'], ['grin', 'Grin'], ['content', 'Content'], ['peaceful', 'Peaceful'], ['laugh', 'Laughing'], ['wink', 'Wink'], ['calm', 'Calm'],
  ] },
  { part: 'glasses', label: 'Glasses', options: [['none', 'No glasses'], ['round', 'Round glasses'], ['square', 'Square glasses']] },
  { part: 'beard', label: 'Facial hair', options: [['none', 'No facial hair'], ['stubble', 'Stubble'], ['mustache', 'Mustache'], ['curled', 'Curled mustache'], ['chin', 'Chin beard'], ['goatee', 'Goatee'], ['short', 'Short beard'], ['full', 'Full beard']] },
  { part: 'clothes', label: 'Clothes', options: [['tee', 'T-shirt'], ['striped', 'Striped T-shirt'], ['vneck', 'V-neck'], ['shirt', 'Shirt'], ['turtleneck', 'Turtleneck'], ['blazer', 'Blazer']] },
];

function hash(text: string) {
  let n = 7;
  for (const c of text) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return n;
}

function ageOf(person: Person) {
  const age = person.born ? (person.died ?? new Date().getFullYear()) - person.born : 35;
  return { age, old: age >= 60, child: age < 13 };
}

// Everything about how someone is drawn: what was chosen for them, and automatic picks for the rest.
export function lookOf(person: Person): Drawn {
  const seed = hash(person.id), { age, old, child } = ageOf(person);
  const pick = <T,>(options: readonly T[], salt: number) => options[(seed >>> salt) % options.length];

  let hair: Hair = pick(STYLES[person.gender || 'nonbinary'], 2);
  if (age < 4) hair = 'tuft';
  else if (child && person.gender === 'female') hair = pick(['long', 'bob'] as const, 2);
  else if (old && person.gender === 'male' && seed % 2) hair = 'balding';
  const automatic: Drawn = {
    hair,
    face: pick(pick([true, true, false], 9) ? ['smile', 'smirk', 'grin'] as const : ['content', 'peaceful', 'laugh'] as const, 11),
    glasses: (seed >>> 4) % (old ? 2 : 5) === 0 ? 'round' : 'none',
    beard: person.gender === 'male' && age >= 25 && (seed >>> 5) % 3 === 0 ? 'full' : 'none',
    clothes: pick(['vneck', 'shirt', 'turtleneck', 'striped'] as const, 7),
  };
  const known = LOOK_OPTIONS.filter(({ part, options }) => options.some(([name]) => name === person.look?.[part]));
  return { ...automatic, ...Object.fromEntries(known.map(({ part }) => [part, person.look![part]])) };
}

const VIEWS = { all: '0 0 100 100', head: '18 13 64 64', clothes: '24 50 52 52' };
export default function Character({ person, view }: { person: Person; view?: keyof typeof VIEWS }) {
  // A face would be guessing until someone picks a gender, or a look.
  return person.gender || person.look ? <Drawing {...lookOf(person)} {...ageOf(person)} view={view} /> : <Silhouette />;
}

const Silhouette = () => (
  <svg className="character silhouette" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="40" r="18" />
    <path d="M14 104C14 78 30 66 50 66C70 66 86 78 86 104Z" />
  </svg>
);

function Drawing({ hair, face, glasses, beard, clothes, old, child, view = 'all' }: Drawn & { old: boolean; child: boolean; view?: keyof typeof VIEWS }) {
  const [eyes, mouth] = FACES[face];
  return (
    <svg className={old ? 'character grey' : 'character'} viewBox={VIEWS[view]} aria-hidden="true">
      <g className="hair">{HAIR[hair].back}</g>
      <path className="cloth" d="M12 104C13 82 32 75 50 75C69 75 86 82 88 104Z" />
      <path className="face" d="M43 62C43 69 43 73 41 76C46 81 54 81 59 76C57 73 57 69 57 62Z" />
      <g className="line">{CLOTHES[clothes]}</g>
      <path className="face" d={child ? 'M30 47C30 31 39 25 50 25C62 25 70 32 70 47C70 60 61 67 50 67C38 67 30 60 30 47Z' : 'M31 45C31 31 39 24 50 24C62 24 69 32 69 45C69 60 60 69 50 69C39 69 31 60 31 45Z'} />
      <g className="blush"><ellipse cx="38.500" cy="54" rx="4" ry="2.600" /><ellipse cx="61.500" cy="54" rx="4" ry="2.600" /></g>
      {beard !== 'none' && <path fillRule="evenodd" className={beard === 'stubble' ? 'stubble' : 'beard'} d={BEARDS[beard].d} />}
      <g className="hair">{HAIR[hair].front}</g>
      <g className="line">
        {eyes}
        <path d="M39 41.500C41 40 44 40 46 41M54 41C56 40 59 40 61 41.500" />
        <path className={BEARDS[beard].around ? 'on-beard' : undefined} d={mouth} transform={beard === 'mustache' || beard === 'curled' ? 'translate(0 2.500)' : undefined} />
        {GLASSES[glasses]}
      </g>
    </svg>
  );
}
