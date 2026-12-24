import { useEffect, useState, useSyncExternalStore } from 'react';
import { restoreTree, updateTree, useAccount, useSharedTree } from './lib/store';
import { EARLIER, NEUTRAL, setLook, setTheme, type Theme, useLook, useTheme } from './theme';
import type { Tree, User } from './types';
import { type DialogState, errorText, type Ui, UiContext } from './ui';
import ConnectForm from './components/ConnectForm';
import Header from './components/Header';
import Search from './components/Search';
import ShareDialog from './components/ShareDialog';
import SignIn from './components/SignIn';
import TreeScreen from './components/TreeScreen';

// Routes: #/tree, #/signin, #/signup, #/view/<share token>
function useRoute() {
  const hash = useSyncExternalStore(
    fn => { window.addEventListener('hashchange', fn); return () => window.removeEventListener('hashchange', fn); },
    () => window.location.hash,
  );
  return hash.replace(/^#\/?/, '').split('/');
}

export default function App() {
  return <><Screen /><DesignPicker /></>;
}

function DesignPicker() {
  const theme = useTheme(), look = useLook();
  return (
    <div className="designs" role="group" aria-label="Try a design">
      {(Object.keys(NEUTRAL) as Theme[]).map(t => (
        <button key={t} aria-pressed={t === theme} onClick={() => setTheme(t)}>{NEUTRAL[t as keyof typeof NEUTRAL]}</button>
      ))}
      <select aria-label="Earlier designs" value={theme in EARLIER ? theme : ''} onChange={e => setTheme(e.target.value as Theme)}>
        <option value="" disabled>Earlier</option>
        {Object.entries(EARLIER).map(([t, label]) => <option key={t} value={t}>{label}</option>)}
      </select>
      {theme === 'hearth' && (
        <button aria-pressed={look.mode === 'dark'} onClick={() => setLook({ mode: look.mode === 'dark' ? 'light' : 'dark' })}>Dark</button>
      )}
    </div>
  );
}

function Screen() {
  const [screen, token] = useRoute();
  const { user, tree } = useAccount();
  if (screen === 'view') return <SharedView key={token} token={token} />;
  if (!user || !tree) return <SignIn key={screen} creating={screen === 'signup'} />;
  return <Editor key={user.id} user={user} tree={tree} />;
}

// Who is selected. `find` also brings them into view, even if they were already selected.
function useSelection() {
  const [selected, setSelected] = useState<string | null>(null);
  const [finds, setFinds] = useState(0);
  const find = (id: string) => { setSelected(id); setFinds(n => n + 1); };
  return { selected, setSelected, finds, find };
}

function Editor({ user, tree }: { user: User; tree: Tree }) {
  const { selected, setSelected, finds, find } = useSelection();
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.undo ? 8000 : 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const ui: Ui = {
    openDialog: setDialog,
    notify: message => setToast({ message }),
    edit(change) {
      try { updateTree(change); setToast(null); } // an older Undo would throw this edit away too
      catch (err) { setToast({ message: errorText(err) }); }
    },
    changeWithUndo(change, message) {
      const before = updateTree(change);
      setToast({ message: message(), undo: () => { restoreTree(before); setToast(null); } });
    },
  };
  const personId = dialog && 'personId' in dialog ? dialog.personId : undefined;
  const person = tree.people.find(p => p.id === personId);
  const close = () => setDialog(null);

  return (
    <UiContext value={ui}>
      <Header user={user} tree={tree} onFind={find} />
      <TreeScreen tree={tree} selected={selected} finds={finds} onSelect={setSelected} canEdit home={user.name} />
      {dialog?.type === 'connect' && person && <ConnectForm tree={tree} me={person} onClose={close} />}
      {dialog?.type === 'share' && <ShareDialog tree={tree} onClose={close} />}
      <div className="toast-area" role="status">
        {toast && (
          <div className="toast">
            {toast.message}
            {toast.undo && <button type="button" onClick={toast.undo}>Undo</button>}
          </div>
        )}
      </div>
    </UiContext>
  );
}

function SharedView({ token }: { token: string | undefined }) {
  const tree = useSharedTree(token);
  const { selected, setSelected, finds, find } = useSelection();
  if (!tree) {
    return (
      <main className="center">
        <div className="signin">
          <h1>This link isn’t available</h1>
          <p>It may have been turned off. Ask the person who shared it for a new one.</p>
          <a href="#/">Go to Family Tree</a>
        </div>
      </main>
    );
  }
  return (
    <>
      <header>
        <h1 className="title">{tree.name}</h1>
        <span className="badge">View only</span>
        {tree.people.length > 0 && <Search tree={tree} onFind={find} />}
      </header>
      <TreeScreen tree={tree} selected={selected} finds={finds} onSelect={setSelected} canEdit={false} />
    </>
  );
}
