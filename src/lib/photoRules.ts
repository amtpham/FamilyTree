// Limits on photos. Shared by the app, which shrinks photos to fit, and the Worker, which enforces them.
export const MAX_ORIGINAL = 30_000_000; // bytes, before shrinking; the original never leaves the device
export const MAX_SIDE = 1400; // pixels
export const TARGET_BYTES = 300_000; // what the app aims for
export const MAX_BYTES = 500_000; // what the Worker accepts
export const THUMB_SIDE = 240;
export const MAX_THUMB_BYTES = 40_000;
export const PHOTOS_PER_TREE = 200;
export const STORED_PER_TREE = 300; // also counts photos removed in the last day, which are kept for undo
export const MAX_TOTAL_BYTES = 450_000_000; // every tree together; the free database holds 500 MB

// The width and height in a JPEG's header, or null if the bytes aren't a JPEG.
export function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let at = 2;
  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === 0xff) { at++; continue; } // padding
    // Frame headers are C0 to CF, apart from three that mean something else.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: bytes[at + 5] * 256 + bytes[at + 6], width: bytes[at + 7] * 256 + bytes[at + 8] };
    }
    at += 2 + bytes[at + 2] * 256 + bytes[at + 3];
  }
  return null;
}

// Tries gentler settings first and stops at the first result small enough.
// `encode` makes a JPEG with the given longest side and quality.
export async function shrinkToFit<T extends { size: number }>(encode: (side: number, quality: number) => Promise<T>, longest: number, target: number): Promise<T> {
  let smallest: T | undefined;
  for (const scale of [1, 0.8, 0.6, 0.4]) {
    for (const quality of [0.85, 0.75, 0.65]) {
      const result = await encode(Math.round(longest * scale), quality);
      if (result.size <= target) return result;
      if (!smallest || result.size < smallest.size) smallest = result;
    }
  }
  return smallest!;
}
