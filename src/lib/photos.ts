// Shrinking, uploading and showing photos. Trees only hold a list of photo ids.
import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import type { Photo, Tree } from '../types';
import * as api from './api';
import type { Crop } from './crop';
import { newId } from './family';
import { MAX_ORIGINAL, MAX_SIDE, MAX_THUMB_BYTES, shrinkToFit, TARGET_BYTES, THUMB_SIDE } from './photoRules';

export type PhotoSize = 'full' | 'thumb';

// Where the tree on screen gets its photos: an edit code or a share link.
export const PhotoAccess = createContext<api.Access | null>(null);

// ---- Pictures already on this page

const urls = new Map<string, string>(); // "<size>:<photo id>" -> object URL
const loading = new Set<string>();
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
function keep(id: string, size: PhotoSize, blob: Blob) {
  const key = `${size}:${id}`;
  if (!urls.has(key)) urls.set(key, URL.createObjectURL(blob));
  listeners.forEach(fn => fn());
}
const pause = (ms: number) => new Promise(done => setTimeout(done, ms));

async function load(access: api.Access, id: string, size: PhotoSize) {
  const key = `${size}:${id}`;
  if (loading.has(key)) return;
  loading.add(key);
  try {
    for (const wait of [2000, 10_000, 0]) {
      try { return keep(id, size, await api.loadPhoto(access, id, size)); }
      catch (err) {
        if (!wait || !(err instanceof api.ApiError && err.temporary)) return; // the drawn character stays
        await pause(wait);
      }
    }
  } finally { loading.delete(key); }
}

// The image URL, or undefined while loading or if it's missing. The thumbnail stands in for a full
// photo until that arrives.
export function usePhotoUrl(photo: Photo | undefined, size: PhotoSize) {
  const access = useContext(PhotoAccess);
  const id = photo?.id;
  const url = useSyncExternalStore(subscribe, () => urls.get(`${size}:${id}`));
  const thumb = useSyncExternalStore(subscribe, () => urls.get(`thumb:${id}`));
  useEffect(() => { if (id && access && !url) load(access, id, size); }, [id, access, url, size]);
  return url ?? thumb;
}

// The photo itself at full size, for cropping. Never the thumbnail.
export async function fullPhoto(access: api.Access | null, id: string): Promise<Blob> {
  const url = urls.get(`full:${id}`);
  if (url) return (await fetch(url)).blob();
  if (!access) throw new Error('That photo isn’t available.');
  const blob = await api.loadPhoto(access, id, 'full');
  keep(id, 'full', blob);
  return blob;
}

// ---- Adding

// Redrawing a photo also drops hidden data such as GPS location.
async function shrink(original: Blob, crop: Crop = { x: 0, y: 0, width: 1, height: 1 }) {
  if (original.size > MAX_ORIGINAL) throw new Error('Photos can be up to 30 MB.');
  const image = await createImageBitmap(original).catch(() => { throw new Error('Try a JPG or PNG.'); });
  const width = image.width * crop.width, height = image.height * crop.height;
  async function encode(side: number, quality: number) {
    const scale = Math.min(1, side / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff'; // JPEG has no transparency
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, image.width * crop.x, image.height * crop.y, width, height, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', quality));
    if (!blob) throw new Error('Try a different photo.');
    return blob;
  }
  try {
    return { full: await shrinkToFit(encode, MAX_SIDE, TARGET_BYTES), thumb: await shrinkToFit(encode, THUMB_SIDE, MAX_THUMB_BYTES) };
  } finally { image.close(); }
}

// One at a time, so adding a big album doesn't use up memory or the upload limit at once.
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(task: () => Promise<T>): Promise<T> {
  const done = queue.then(task);
  queue = done.catch(() => {});
  return done;
}
async function upload(code: string, id: string, full: Blob, thumb: Blob) {
  for (let tries = 0; ; tries++) {
    try { return await api.addPhoto(code, id, full, thumb); }
    catch (err) {
      // Past the per-minute limit: wait for the next minute.
      if (!(err instanceof api.ApiError) || err.status !== 429 || tries >= 8) throw err;
      await pause(10_000);
    }
  }
}

export function savePhoto(original: Blob, access: api.Access | null, { id = newId(), crop }: { id?: string; crop?: Crop } = {}): Promise<Photo> {
  return inTurn(async () => {
    const { full, thumb } = await shrink(original, crop);
    if (access && 'code' in access) await upload(access.code, id, full, thumb);
    keep(id, 'full', full);
    keep(id, 'thumb', thumb);
    return { id };
  });
}

// ---- Photos from before there was a server, kept in this browser's IndexedDB

function openOld(): Promise<IDBDatabase | null> {
  return new Promise(resolve => {
    try {
      const req = indexedDB.open('family-tree-photos', 1);
      req.onupgradeneeded = () => req.transaction!.abort(); // there wasn't one, so don't create it
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}
const finished = <T>(req: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

// Uploads any of this tree's photos that only exist in this browser. The local copies stay as a backup.
// Throws a message for the user if some couldn't be uploaded.
const moving = new Set<string>();
export async function moveOldPhotos(code: string, tree: Tree) {
  if (moving.has(code)) return;
  moving.add(code);
  const db = await openOld();
  try {
    if (!db) return;
    const photos = () => db.transaction('photos').objectStore('photos');
    const local = new Set((await finished(photos().getAllKeys())).map(String));
    const wanted = tree.people.flatMap(p => p.photos.map(x => x.id)).filter(id => local.has(id));
    if (!wanted.length) return;
    const uploaded = new Set((await api.listPhotos(code)).ids);
    let failed = 0, reason = '';
    for (const id of wanted.filter(w => !uploaded.has(w))) {
      try { await savePhoto(await finished<Blob>(photos().get(id)), { code }, { id }); }
      catch (err) { failed++; reason = (err as Error).message; }
    }
    if (failed) throw new Error(`${failed} of your photos ${failed === 1 ? 'is' : 'are'} still only on this device. ${reason}`);
  } finally {
    db?.close();
    moving.delete(code);
  }
}
