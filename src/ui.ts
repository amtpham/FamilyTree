import { createContext, useContext } from 'react';
import type { Tree } from './types';

export type DialogState = { type: 'connect'; personId: string } | { type: 'share' } | { type: 'code' } | { type: 'look'; personId: string } | { type: 'parent'; personId: string }
  | { type: 'children'; couple: [string, string]; undo: () => void }; // undo: takes back becoming partners

export interface Ui {
  openDialog(dialog: DialogState): void;
  notify(message: string): void;
  edit(change: (tree: Tree) => void): void; // quiet, for typing; problems are shown as a message
  // Throws if not allowed. Making two people partners also asks about their children.
  // `undo` replaces the usual one, so one Undo can cover an earlier step as well.
  changeWithUndo(change: (tree: Tree) => void, message: () => string, undo?: () => void): void;
}

// Editor-wide actions. In the view-only screen these do nothing.
const noop = () => {};
export const UiContext = createContext<Ui>({ openDialog: noop, notify: noop, edit: noop, changeWithUndo: noop });
export const useUi = () => useContext(UiContext);

export const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Try again.');
