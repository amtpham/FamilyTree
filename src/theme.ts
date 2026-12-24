// Light or dark. Follows the device until someone chooses. The colours are in styles.css.
import { useSyncExternalStore } from 'react';

export type Mode = 'light' | 'dark';

const KEY = 'family-tree-mode'; // also read in index.html, to avoid a flash of the wrong colours on load
const device = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();
let chosen: string | null = null;
try { chosen = localStorage.getItem(KEY); } catch { /* storage unavailable: follow the device */ }

const current = (): Mode => (chosen === 'light' || chosen === 'dark' ? chosen : device.matches ? 'dark' : 'light');
function apply() {
  document.documentElement.dataset.mode = current();
  listeners.forEach(fn => fn());
}
apply();
device.addEventListener('change', apply);

export function setMode(mode: Mode) {
  chosen = mode;
  try { localStorage.setItem(KEY, mode); } catch { /* not remembered, that's fine */ }
  apply();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export const useMode = () => useSyncExternalStore(subscribe, current);
