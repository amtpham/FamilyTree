// Design options to choose between. Temporary: keep the winner, then delete the picker and the rest.
import { useSyncExternalStore } from 'react';
import '@fontsource/figtree/400.css';
import '@fontsource/figtree/600.css';
import '@fontsource/source-serif-4/600.css';
import '@fontsource/marcellus/400.css';
import '@fontsource/source-sans-3/400.css';
import '@fontsource/source-sans-3/600.css';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/young-serif/400.css';
import '@fontsource/quicksand/500.css';
import '@fontsource/quicksand/700.css';
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import './themes.css';

// The current direction: neutral and cozy, for everyone.
export const NEUTRAL = { hearth: 'Hearth', clay: 'Clay', sage: 'Sage', harbor: 'Harbor', garden: 'Garden' };
// Earlier ideas, each with a stronger character. Kept for comparison.
export const EARLIER = { regal: 'Regal', quilt: 'Quilt', orchard: 'Orchard', starlight: 'Starlight', postcards: 'Postcards', current: 'Original' };
const THEMES = { ...NEUTRAL, ...EARLIER };
export type Theme = keyof typeof THEMES;

const KEY = 'family-tree-design';
const listeners = new Set<() => void>();
let theme: Theme = 'hearth';
try {
  const saved = localStorage.getItem(KEY);
  if (saved && saved in THEMES) theme = saved as Theme;
} catch { /* storage unavailable: use the default */ }
document.documentElement.dataset.theme = theme;

export function setTheme(next: Theme) {
  theme = next;
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(KEY, next); } catch { /* not remembered, that's fine */ }
  listeners.forEach(fn => fn());
}
export const useTheme = () => useSyncExternalStore(fn => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => theme);

// Light or dark follows the device until someone chooses. Only Hearth has a dark version so far.
export type Look = { mode: 'light' | 'dark' };
const LOOK_KEY = 'family-tree-look';
const system = window.matchMedia('(prefers-color-scheme: dark)');
let chosen: Partial<Look> = {};
try { chosen = JSON.parse(localStorage.getItem(LOOK_KEY) ?? '{}'); } catch { /* use the defaults */ }
let look: Look;
function applyLook() {
  look = { mode: chosen.mode ?? (system.matches ? 'dark' : 'light') };
  document.documentElement.dataset.mode = look.mode;
  listeners.forEach(fn => fn());
}
applyLook();
system.addEventListener('change', applyLook);

export function setLook(change: Partial<Look>) {
  chosen = { ...chosen, ...change };
  try { localStorage.setItem(LOOK_KEY, JSON.stringify(chosen)); } catch { /* not remembered, that's fine */ }
  applyLook();
}
export const useLook = () => useSyncExternalStore(fn => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => look);
