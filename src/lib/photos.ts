// Stand-in for file storage. Image data lives in IndexedDB because localStorage is too small;
// people only hold a list of photo ids. Swap this file for real uploads along with store.ts.
import { useEffect, useState } from 'react';
import type { Photo } from '../types';
import { newId } from './family';

const MAX_SIDE = 1400;
const urls = new Map<string, string>(); // photo id -> object URL, once loaded

let opening: Promise<IDBDatabase> | undefined;
function open() {
  return opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('family-tree-photos', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('photos');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { opening = undefined; reject(req.error); };
  });
}
async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('photos', mode);
    const req = action(tx.objectStore('photos'));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}

// Shrinks and saves an image. Redrawing it also drops hidden data such as GPS location.
export async function savePhoto(file: File): Promise<Photo> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // JPEG has no transparency
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.85));
  if (!blob) throw new Error('The image could not be saved.');
  const id = newId();
  await run('readwrite', s => s.put(blob, id));
  return { id };
}

// Deletes stored images that no one refers to any more.
export async function discardUnusedPhotos(used: Set<string>) {
  for (const id of await run('readonly', s => s.getAllKeys())) {
    if (!used.has(String(id))) await run('readwrite', s => s.delete(id));
  }
}

async function load(id: string) {
  const blob = await run<Blob | undefined>('readonly', s => s.get(id));
  if (blob && !urls.has(id)) urls.set(id, URL.createObjectURL(blob));
  return Boolean(blob);
}

// The image URL, or undefined while loading or if it's missing.
export function usePhotoUrl(photo: Photo | undefined) {
  const [, refresh] = useState(0);
  const id = photo?.id;
  const url = photo && (photo.src ?? urls.get(photo.id));
  useEffect(() => {
    if (!id || url) return;
    let current = true;
    load(id).then(found => { if (found && current) refresh(n => n + 1); }, () => {});
    return () => { current = false; };
  }, [id, url]);
  return url;
}
