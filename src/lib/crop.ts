// Which part of a photo to keep. Everything is a fraction of the photo's own width and height,
// so it's the same however big the photo is drawn on screen.
import type { Size } from './camera';

export interface Crop { x: number; y: number; width: number; height: number }
export interface CropView { x: number; y: number; zoom: number } // the middle of the crop, and how far it's zoomed in

export const MAX_ZOOM = 5;
export const WHOLE: CropView = { x: .5, y: .5, zoom: 1 };
const between = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

// The largest piece with this shape (width / height) that fits in the photo, then zoomed.
export function cropOf(image: Size, shape: number, view: CropView): Crop {
  const own = image.width / image.height, zoom = between(view.zoom, 1, MAX_ZOOM);
  const width = Math.min(1, shape / own) / zoom, height = Math.min(1, own / shape) / zoom;
  return { x: between(view.x - width / 2, 0, 1 - width), y: between(view.y - height / 2, 0, 1 - height), width, height };
}

// Moves or zooms, stopping at the photo's edges, so dragging back responds at once.
export function moveCrop(image: Size, shape: number, view: CropView, by: { x?: number; y?: number; zoom?: number }): CropView {
  const zoom = between(view.zoom * (by.zoom ?? 1), 1, MAX_ZOOM);
  const crop = cropOf(image, shape, { x: view.x + (by.x ?? 0), y: view.y + (by.y ?? 0), zoom });
  return { x: crop.x + crop.width / 2, y: crop.y + crop.height / 2, zoom };
}
