// Edit codes such as K7QM-4XRT-9WBD. The code is the only key to a tree, so it's always random.
// Shared by the app and the Worker.
const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 32 of them, without the lookalikes 0, O, 1 and I
const LENGTH = 12;

export function newCode() {
  const letters = [...crypto.getRandomValues(new Uint8Array(LENGTH))].map(b => LETTERS[b % 32]).join('');
  return letters.replace(/(.{4})(?=.)/g, '$1-');
}

// Forgives lower case, spaces and missing dashes. Returns null if it can't be a code.
export function readCode(text: string) {
  const letters = text.toUpperCase().replace(/[\s-]/g, '');
  if (letters.length !== LENGTH || [...letters].some(l => !LETTERS.includes(l))) return null;
  return letters.replace(/(.{4})(?=.)/g, '$1-');
}
