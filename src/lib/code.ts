// Edit codes such as K7QM-4XRT-9WBD. The code is the only key to a tree, so it's always random.
// Shared by the app and the Worker.
const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 32 of them, without the lookalikes 0, O, 1 and I
const LENGTH = 12;

const random = (length: number) => [...crypto.getRandomValues(new Uint8Array(length))].map(b => LETTERS[b % 32]).join('');

export function newCode() {
  const letters = random(LENGTH);
  return letters.replace(/(.{4})(?=.)/g, '$1-');
}

// Forgives lower case, spaces and missing dashes. Returns null if it can't be a code.
export function readCode(text: string) {
  const letters = text.toUpperCase().replace(/[\s-]/g, '');
  if (letters.length !== LENGTH || [...letters].some(l => !LETTERS.includes(l))) return null;
  return letters.replace(/(.{4})(?=.)/g, '$1-');
}

// The end of a share link, such as k7qm4xrt9w: short enough to read out, and with a million billion
// possibilities, too many to guess. It only ever shows a tree.
const VIEW_LENGTH = 10;
export const newViewCode = () => random(VIEW_LENGTH).toLowerCase();
export function readViewCode(text: string) {
  const letters = text.toUpperCase().replace(/[1I]/g, 'L'); // in lower case, l is easily read as 1 or i
  return letters.length === VIEW_LENGTH && [...letters].every(l => LETTERS.includes(l)) ? letters.toLowerCase() : null;
}
