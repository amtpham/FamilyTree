import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { readViewCode } from './lib/code';
import { childrenToShare, isBlank, shortName } from './lib/family';
import { OWN_TREE, readViewer, saveViewer } from './lib/viewer';
import { moveOldPhotos, PhotoAccess } from './lib/photos';
import { openFirst, openRemembered, type State, updateTree, useSharedTree, useStore } from './lib/store';
import type { Tree } from './types';
import { type DialogState, errorText, type Ui, UiContext } from './ui';
import ChildrenDialog from './components/ChildrenDialog';
import CodeDialog from './components/CodeDialog';
import ConnectForm from './components/ConnectForm';
import Header from './components/Header';
import LookDialog from './components/LookDialog';
import ParentDialog from './components/ParentDialog';
import ModeToggle from './components/ModeToggle';
import Search from './components/Search';
import SaveProblem from './components/SaveProblem';
import ShareDialog from './components/ShareDialog';
import { Notice, OpenLink, Start } from './components/Start';
import TreeScreen from './components/TreeScreen';
import WhoDialog from './components/WhoDialog';

// Routes: #/ (your tree, or the start screen), #/edit/<code>, #<share code>, or #/view/<share token> in older links
function useRoute() {
  const hash = useSyncExternalStore(
    fn => { window.addEventListener('hashchange', fn); return () => window.removeEventListener('hashchange', fn); },
    () => window.location.hash,
  );
  const parts = hash.replace(/^#\/?/, '').split('/');
  const viewCode = parts.length === 1 && readViewCode(parts[0]);
  return viewCode ? ['view', viewCode] : parts;
}

export default function App() {
  const [screen, token] = useRoute();
  const store = useStore();
  const isMain = screen !== 'view' && screen !== 'edit';
  useEffect(() => { if (isMain) openFirst(); }, [isMain]);

  if (screen === 'view') return <SharedView key={token} token={token} />;
  if (screen === 'edit') return <OpenLink key={token} code={token ?? ''} />;
  if (store.status === 'loading') return <Notice title="Opening your tree…" />;
  if (store.status === 'unreachable') {
    return <Notice title="Your tree couldn’t be opened" text={store.message}><button className="btn primary" onClick={openRemembered}>Try again</button></Notice>;
  }
  if (store.status === 'start' || !store.tree) return <Start message={store.message} />;
  return <Editor key={store.session} store={store} tree={store.tree} />;
}

// Who is selected. `find` also brings them into view, even if they were already selected.
function useSelection() {
  const [selected, setSelected] = useState<string | null>(null);
  const [finds, setFinds] = useState(0);
  const find = (id: string) => { setSelected(id); setFinds(n => n + 1); };
  return { selected, setSelected, finds, find };
}

// Whose eyes the tree is seen through, and the quiet button that changes it. `asks` asks straight away, once.
function useStartView(tree: Tree | undefined, token: string, asks: boolean, onChange: () => void) {
  const [viewer, setViewer] = useState(() => readViewer(token));
  const [asking, setAsking] = useState(asks && viewer === undefined);
  const people = tree?.people.filter(p => !isBlank(p)) ?? [];
  const me = tree?.people.find(p => p.id === viewer); // they may have been removed since
  function choose(id: string | null) {
    saveViewer(token, id);
    setViewer(id);
    setAsking(false);
    onChange();
  }
  const control = tree && people.length > 1 && (
    <>
      <button className={asks ? 'start-view' : 'start-view editing'} onClick={() => setAsking(true)}>Start view: {me ? shortName(me) || (asks ? 'you' : 'unnamed') : 'everyone'}</button>
      {asking && <WhoDialog tree={tree} people={people} editing={!asks} onChoose={choose} onClose={() => (asks && viewer === undefined ? choose(null) : setAsking(false))} />}
    </>
  );
  return { viewer: me?.id, control };
}

function Editor({ store, tree }: { store: State; tree: Tree }) {
  const { selected, setSelected, finds, find } = useSelection();
  const { viewer, control } = useStartView(tree, OWN_TREE, false, () => setSelected(null));
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.undo ? 8000 : 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const { code } = store;
  const access = useMemo(() => (code ? { code } : null), [code]);
  useEffect(() => {
    if (code) moveOldPhotos(code, tree).catch(err => setToast({ message: errorText(err) }));
  }, []); // once for each tree opened

  const ui: Ui = {
    openDialog: setDialog,
    notify: message => setToast({ message }),
    edit(change) {
      try { updateTree(change); setToast(null); } // an older Undo would throw this edit away too
      catch (err) { setToast({ message: errorText(err) }); }
    },
    changeWithUndo(change, message, earlierUndo) {
      let couple: [string, string] | undefined;
      const undoThis = updateTree(t => {
        const before = t.links.slice();
        change(t);
        const added = t.links.find(l => l.type === 'spouse' && !before.includes(l));
        if (added && childrenToShare(t, added.from, added.to).length) couple = [added.from, added.to];
      });
      const undo = earlierUndo ?? undoThis;
      if (couple) setDialog({ type: 'children', couple, undo });
      setToast({
        message: message(),
        undo: () => {
          try { undo(); setToast(null); }
          catch (err) { setToast({ message: errorText(err) }); }
        },
      });
    },
  };
  const personId = dialog && 'personId' in dialog ? dialog.personId : undefined;
  const person = tree.people.find(p => p.id === personId);
  const close = () => setDialog(d => (d === dialog ? null : d)); // unless it has already led to another one

  return (
    <PhotoAccess value={access}><UiContext value={ui}>
      <Header store={store} tree={tree} onFind={find} />
      <SaveProblem store={store} />
      <TreeScreen tree={tree} selected={selected} finds={finds} onSelect={setSelected} canEdit viewer={viewer} />
      {control}
      {dialog?.type === 'connect' && person && <ConnectForm tree={tree} me={person} onClose={close} />}
      {dialog?.type === 'parent' && person && <ParentDialog tree={tree} child={person} onAdded={setSelected} onClose={close} />}
      {dialog?.type === 'look' && person && <LookDialog tree={tree} person={person} onClose={close} />}
      {dialog?.type === 'children' && <ChildrenDialog tree={tree} couple={dialog.couple} undo={dialog.undo} onClose={close} />}
      {dialog?.type === 'share' && <ShareDialog tree={tree} onClose={close} />}
      {dialog?.type === 'code' && store.code && <CodeDialog code={store.code} custom={tree.custom ?? null} onClose={close} />}
      <div className="toast-area" role="status">
        {toast && (
          <div className="toast">
            {toast.message}
            {toast.undo && <button type="button" onClick={toast.undo}>Undo</button>}
          </div>
        )}
      </div>
    </UiContext></PhotoAccess>
  );
}

function SharedView({ token }: { token: string | undefined }) {
  const { status, tree, retry } = useSharedTree(token);
  const access = useMemo(() => ({ viewToken: token ?? '' }), [token]);
  const { selected, setSelected, finds, find } = useSelection();
  const { viewer, control } = useStartView(tree, token ?? '', true, () => setSelected(null));
  if (status === 'loading') return <Notice title="Opening the tree…" />;
  if (status === 'unreachable') {
    return <Notice title="The tree couldn’t be opened" text="Check your internet and try again."><button className="btn primary" onClick={retry}>Try again</button></Notice>;
  }
  if (!tree) {
    return (
      <Notice title="This link isn’t available" text="It may have been turned off. Ask the person who shared it for a new one.">
        <a href="#/">Go to Family Tree</a>
      </Notice>
    );
  }
  return (
    <PhotoAccess value={access}>
      <header>
        <h1 className="title">{tree.name}</h1>
        <span className="badge">View only</span>
        {tree.people.length > 0 && <Search tree={tree} onFind={find} />}
        <ModeToggle />
      </header>
      <TreeScreen tree={tree} selected={selected} finds={finds} onSelect={setSelected} canEdit={false} viewer={viewer} />
      {control}
    </PhotoAccess>
  );
}
