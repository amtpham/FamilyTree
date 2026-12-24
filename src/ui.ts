import { createContext, useContext } from 'react';
import type { Tree } from './types';

export type DialogState = { type: 'connect'; personId: string } | { type: 'share' } | { type: 'code' };

export interface Ui {
  openDialog(dialog: DialogState): void;
  notify(message: string): void;
  edit(change: (tree: Tree) => void): void; // quiet, for typing; problems are shown as a message
  changeWithUndo(change: (tree: Tree) => void, message: () => string): void; // throws if not allowed
}

// Editor-wide actions. In the view-only screen these do nothing.
const noop = () => {};
export const UiContext = createContext<Ui>({ openDialog: noop, notify: noop, edit: noop, changeWithUndo: noop });
export const useUi = () => useContext(UiContext);

export const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
export const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Try again.');
