import type { ReactNode } from 'react';
import type { Person } from '../types';

// A little drawn person for anyone without a photo, or a plain silhouette until their gender is set.
// Each one is picked from their id, so it never changes at random, but it does respond to details:
// children look younger, and older people go grey.
// Drawn in theme colours rather than skin tones, so it doesn't guess at what someone looks like.

type Hair = 'short' | 'swept' | 'long' | 'bob' | 'bun' | 'curly' | 'balding' | 'pigtails' | 'tuft';

const FRINGE = 'M31 44C31 27 44 21 51 23C62 21 70 29 69 44C64 40 57 36 52 29C47 36 39 41 31 44Z';
// Hair over the whole top of the head, down to a hairline drawn from (69, 43) to (31, 43). Use it whenever
// the back hair rises above the head; a fringe alone leaves a strip of bare scalp in between.
const cap = (hairline: string) => (
  <>
    <path style={{ stroke: 'none' }} d={`M31 43C26 13 74 13 69 43${hairline}Z`} />
    <path style={{ fill: 'none' }} d={`M69 43${hairline}`} />
  </>
);
const HAIR: Record<Hair, { back?: ReactNode; front?: ReactNode }> = {
  short: { front: <path d="M31 45C27 25 42 18 52 19C67 19 73 32 69 46C67 38 63 34 57 33C48 37 39 34 35 36C33 38 32 41 31 45Z" /> },
  swept: { front: <path d="M31 45C28 30 35 20 48 20C52 14 68 17 70 29C71 35 70 41 69 45C67 38 64 35 60 34C50 35 40 33 37 31C35 35 32 39 31 45Z" /> },
  long: { back: <path d="M30 45C25 16 75 16 70 45C70 57 73 68 76 77C68 82 60 80 57 78L43 78C39 81 31 81 24 77C28 68 30 57 30 45Z" />, front: <path d={FRINGE} /> },
  bob: { back: <path d="M29 46C23 10 77 10 71 46C73 53 73 60 70 66C64 68 36 68 30 66C27 60 27 53 29 46Z" />, front: cap('C61 41 49 37 43 27C42 34 37 39 31 43') },
  bun: { back: <path d="M42 18C40 8 59 6 59 17C60 25 43 26 42 18Z" />, front: <path d={FRINGE} /> },
  curly: {
    back: <path d="M30 50C22 49 21 39 27 36C23 28 32 21 38 23C41 14 54 13 57 19C65 15 75 22 72 31C80 35 79 47 70 50Z" />,
    front: cap('C66 38 63 38 61 35C57 38 53 36 51 34C47 38 43 37 41 35C38 38 34 38 31 43'),
  },
  balding: { front: <path d="M31 48C27 43 28 37 32 34C34 39 33 44 31 48ZM69 48C73 43 72 37 68 34C66 39 67 44 69 48Z" /> },
  pigtails: { back: <path d="M31 40C20 36 15 46 21 53C15 58 20 66 25 63C29 58 27 50 31 46ZM69 40C80 36 85 46 79 53C85 58 80 66 75 63C71 58 73 50 69 46Z" />, front: <path d={FRINGE} /> },
  tuft: { front: <path d="M44 27C41 20 47 16 50 21C51 14 59 16 55 25C52 28 47 29 44 27Z" /> },
};
const STYLES = {
  female: ['long', 'bob', 'bun', 'curly', 'swept'], male: ['short', 'swept', 'curly', 'short'], nonbinary: ['swept', 'curly', 'bob', 'short'],
} as const;

const MOUTHS = ['M43 57C46 61 54 61 57 57', 'M44 57C47 60 52 60 55 56', 'M43 56C46 63 54 63 57 56Z'];
const CLOTHES: ReactNode[] = [
  <path key="collar" d="M40 76L50 86L60 76" />,
  <path key="buttons" d="M50 80V100M54 86h.1M54 94h.1" />,
  <path key="scarf" d="M37 75C44 82 57 82 63 75C66 79 65 83 62 84C54 88 45 88 38 84C35 82 35 78 37 75ZM56 86L59 98" />,
  <path key="stripes" d="M22 88C40 82 60 82 78 88M18 96C40 90 60 90 82 96" />,
];

function hash(text: string) {
  let n = 7;
  for (const c of text) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return n;
}

interface Look { hair: Hair; old: boolean; child: boolean; beard: boolean; glasses: boolean; clothes: number; openEyes: boolean; mouth: number }

function lookOf(person: Person): Look {
  const seed = hash(person.id);
  const pick = <T,>(options: readonly T[], salt: number) => options[(seed >>> salt) % options.length];
  const age = person.born ? (person.died ?? new Date().getFullYear()) - person.born : 35;
  const old = age >= 60, child = age < 13;

  let hair: Hair = pick(STYLES[person.gender || 'nonbinary'], 2);
  if (age < 4) hair = 'tuft';
  else if (child && person.gender === 'female') hair = pick(['pigtails', 'bob'] as const, 2);
  else if (old && person.gender === 'male' && seed % 2) hair = 'balding';
  const beard = person.gender === 'male' && age >= 25 && (seed >>> 5) % 3 === 0;
  const glasses = (seed >>> 4) % (old ? 2 : 5) === 0;

  return { hair, old, child, beard, glasses, clothes: (seed >>> 7) % CLOTHES.length, openEyes: pick([true, true, false], 9), mouth: (seed >>> 11) % MOUTHS.length };
}

export default function Character({ person }: { person: Person }) {
  // A face would be guessing until someone picks a gender.
  return person.gender ? <Drawing {...lookOf(person)} /> : <Silhouette />;
}

const Silhouette = () => (
  <svg className="character silhouette" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="40" r="18" />
    <path d="M14 104C14 78 30 66 50 66C70 66 86 78 86 104Z" />
  </svg>
);

function Drawing({ hair, old, child, beard, glasses, clothes, openEyes, mouth }: Look) {
  return (
    <svg className={old ? 'character grey' : 'character'} viewBox="0 0 100 100" aria-hidden="true">
      <g className="hair">{HAIR[hair].back}</g>
      <path className="cloth" d="M12 104C13 82 32 75 50 75C69 75 86 82 88 104Z" />
      <path className="face" d="M43 62C43 69 43 73 41 76C46 81 54 81 59 76C57 73 57 69 57 62Z" />
      <path className="face" d={child ? 'M30 47C30 31 39 25 50 25C62 25 70 32 70 47C70 60 61 67 50 67C38 67 30 60 30 47Z' : 'M31 45C31 31 39 24 50 24C62 24 69 32 69 45C69 60 60 69 50 69C39 69 31 60 31 45Z'} />
      <g className="blush"><ellipse cx="38.500" cy="54" rx="4" ry="2.600" /><ellipse cx="61.500" cy="54" rx="4" ry="2.600" /></g>
      {beard && <path className="hair" style={{ stroke: 'none' }} d="M32 50C33 66 41 74 50 74C60 74 67 66 68 50C64 55 59 54 56 53C52 51 48 51 44 53C41 54 36 55 32 50Z" />}
      <g className="hair">{HAIR[hair].front}</g>
      <g className="line">
        {CLOTHES[clothes]}
        {openEyes
          ? <path className="eyes" d="M43 47h.1M57 47h.1" />
          : <path d="M40 48C41 45.500 45 45.500 46 48M54 48C55 45.500 59 45.500 60 48" />}
        <path d="M39 41.500C41 40 44 40 46 41M54 41C56 40 59 40 61 41.500" />
        <path className={beard ? 'on-beard' : undefined} d={MOUTHS[mouth]} />
        {glasses && <path d="M36 47C36 41 47 41 47 47C47 53 36 53 36 47ZM53 47C53 41 64 41 64 47C64 53 53 53 53 47ZM47 46.500C49 45 51 45 53 46.500" />}
      </g>
    </svg>
  );
}
