import { closeTree, resolveConflict, type State } from '../lib/store';
import { useTask } from './Form';

// Shown under the header only when changes aren't being saved.
export default function SaveProblem({ store }: { store: State }) {
  const { busy, error, run } = useTask();
  if (store.save === 'saved' || store.save === 'saving') return null;
  return (
    <div className="save-problem" role="alert">
      {store.save === 'offline' && <span>Your changes aren’t saved yet. Keep this page open and we’ll keep trying.</span>}
      {store.save === 'refused' && <span>Your changes couldn’t be saved. {store.message}</span>}
      {store.save === 'conflict' && (
        <>
          <span>This tree was also changed somewhere else. Which version do you want to keep?</span>
          <button className="btn" disabled={busy} onClick={() => run(() => resolveConflict('theirs'))}>The other one</button>
          <button className="btn" disabled={busy} onClick={() => run(() => resolveConflict('mine'))}>This one</button>
        </>
      )}
      {store.save === 'lost' && (
        <>
          <span>This tree’s code has changed, so new changes aren’t being saved.</span>
          <button className="btn" onClick={() => closeTree({ discard: true })}>Enter the new code</button>
        </>
      )}
      {error && <span className="error">{error}</span>}
    </div>
  );
}
