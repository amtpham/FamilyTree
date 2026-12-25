// Edit codes such as K7QM-4XRT-9WBD. Every tree starts with a random one.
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

// A code someone made up to replace it, such as "Hale family". Capitals, spaces, dashes and accents don't matter, so it can be passed
// on by voice. Returns null if it's too short to use.
const CUSTOM_MIN = 6, CUSTOM_MAX = 40;
export function readCustomCode(text: string) {
  const letters = text.normalize('NFKD').toLowerCase().replace(/đ/g, 'd').replace(/[^\p{L}\p{N}]/gu, '');
  const length = [...letters].length;
  return length >= CUSTOM_MIN && length <= CUSTOM_MAX ? letters : null;
}
export const PASSWORD_MIN = 6;

// Devices that open a tree with a custom code get one of these to use from then on.
export const isCustomKey = (code: string) => /^[0-9a-f]{64}$/.test(code);
export const toHex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');

// Passwords are guessable, so this is slow on purpose. It runs in the browser: the free plan gives the Worker too little
// time for it, and this way the password itself is never sent.
export async function passwordKey(password: string, customCode: string) {
  const text = new TextEncoder(), from = await crypto.subtle.importKey('raw', text.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  return toHex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(`family-tree ${customCode}`), iterations: 600_000 }, from, 256));
}
