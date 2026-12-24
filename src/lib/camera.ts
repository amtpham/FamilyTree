// { x, y, k } maps a layout point p to the screen point p * k + (x, y).
import type { Box } from './placement';

export interface Camera { x: number; y: number; k: number }
export interface Size { width: number; height: number }

export const POPUP_WIDTH = 340;
export const POPUP_GAP = 16;
const PAD = 24;

export const isNarrow = (stage: Size) => stage.width <= 760; // the popup docks to the bottom half
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// Room left for the tree once the popup is beside it.
export const roomBeside = (stage: Size) => (isNarrow(stage) ? stage.width : stage.width - POPUP_WIDTH - 2 * POPUP_GAP) - PAD;

export function fit(stage: Size, { left, right, top, bottom }: Box): Camera {
  const w = right - left, h = bottom - top;
  const k = clamp(Math.min((stage.width - 64) / (w || 1), (stage.height - 100) / (h || 1)), 0.2, 1);
  return { k, x: (stage.width - w * k) / 2 - left * k, y: Math.max(32, (stage.height - h * k) / 2 - 20) };
}

// Smallest zoom at which faces and names are comfortable to read.
export const COMFORTABLE = 0.8;

// The opening view: the whole tree if it's comfortable to read, otherwise close up on one family.
export function open(stage: Size, whole: Box, family: Box): Camera {
  const all = fit(stage, whole);
  if (all.k >= COMFORTABLE) return all;
  const close = fit(stage, family);
  const k = Math.max(close.k, COMFORTABLE);
  return { k, x: stage.width / 2 - (family.left + family.right) / 2 * k, y: stage.height / 2 - 10 - (family.top + family.bottom) / 2 * k };
}

export function zoomAt(cam: Camera, factor: number, cx: number, cy: number): Camera {
  const k = clamp(cam.k * factor, 0.2, 2);
  return { k, x: cx - (cx - cam.x) * k / cam.k, y: cy - (cy - cam.y) * k / cam.k };
}

// Smallest shift that moves [start, end] inside [lo, hi]; centres it if it's too big.
function nudge(start: number, end: number, lo: number, hi: number) {
  if (end - start > hi - lo) return (lo + hi) / 2 - (start + end) / 2;
  return start < lo ? lo - start : end > hi ? hi - end : 0;
}

// Slide just enough to show `box`, leaving space for the popup on whichever side is nearer.
export function frame(cam: Camera, stage: Size, box: Box, withPopup: boolean): Camera {
  const { k } = cam, narrow = isNarrow(stage);
  const room = narrow && withPopup ? stage.height / 2 : stage.height;
  const side = withPopup && !narrow ? POPUP_WIDTH + 2 * POPUP_GAP : 0;
  const l = cam.x + box.left * k, r = cam.x + box.right * k;
  const popupRight = nudge(l, r, PAD, stage.width - Math.max(side, PAD));
  const popupLeft = nudge(l, r, Math.max(side, PAD), stage.width - PAD);
  return {
    k,
    x: cam.x + (Math.abs(popupLeft) < Math.abs(popupRight) ? popupLeft : popupRight),
    y: cam.y + nudge(cam.y + box.top * k, cam.y + box.bottom * k, PAD, room - PAD),
  };
}
