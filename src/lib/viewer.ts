// Who someone said they are when they first opened a shared link. Kept only in their browser.
// Editors can look through someone's eyes too. That's kept under OWN_TREE, never under the tree's secret code.
export const OWN_TREE = 'own';
const key = (token: string) => `family-tree-viewer-${token}`;
const EVERYONE = 'everyone';

// A person's id, null to start with the whole tree, or undefined if they haven't been asked.
export function readViewer(token: string): string | null | undefined {
  try {
    const saved = localStorage.getItem(key(token));
    return saved === null ? undefined : saved === EVERYONE ? null : saved;
  } catch { return undefined; }
}
export function saveViewer(token: string, id: string | null) {
  try { localStorage.setItem(key(token), id ?? EVERYONE); } catch { /* they'll be asked again next time */ }
}
