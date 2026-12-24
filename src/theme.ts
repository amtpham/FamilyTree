// Design options to choose between. Temporary: keep the winner, then delete the picker and the rest.
import { useSyncExternalStore } from 'react';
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

export const THEMES = { regal: 'Regal', quilt: 'Quilt', orchard: 'Orchard', starlight: 'Starlight', postcards: 'Postcards', current: 'Original' };
export type Theme = keyof typeof THEMES;

const KEY = 'family-tree-design';
const listeners = new Set<() => void>();
let theme: Theme = 'regal';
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
