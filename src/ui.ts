import { createContext, useContext } from 'react';
import type { Role, Tree } from './types';

export type DialogState =
  | { type: 'person'; personId?: string } // no personId: add someone new
  | { type: 'relative'; personId: string; role: Role }
  | { type: 'share' };

export interface Ui {
  openDialog(dialog: DialogState): void;
  select(personId: string | null): void;
  notify(message: string): void;
  changeWithUndo(change: (tree: Tree) => void, message: string): void;
}

// Editor-wide actions. In the view-only screen these do nothing.
const noop = () => {};
export const UiContext = createContext<Ui>({ openDialog: noop, select: noop, notify: noop, changeWithUndo: noop });
export const useUi = () => useContext(UiContext);

export const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
export const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Try again.');
