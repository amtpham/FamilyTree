import { useEffect } from 'react';
import { readViewCode } from '../lib/code';
import { setSharing } from '../lib/store';
import type { Tree } from '../types';
import { CopyRow, Dialog, useTask } from './Form';

export default function ShareDialog({ tree, onClose }: { tree: Tree; onClose: () => void }) {
  const { busy, error, run } = useTask();
  const url = `${window.location.href.split('#')[0]}#${tree.shareToken}`;
  // Trees shared before links were short get a short one too. The old link keeps working.
  const isOld = tree.shareToken !== null && !readViewCode(tree.shareToken);
  useEffect(() => { if (isOld) run(() => setSharing(true)); }, []);

  return (
    <Dialog title="Share your tree" onClose={onClose}>
      <p>Anyone with the link can see every profile, including photos, bios and where people live. They can’t change anything.</p>
      {tree.shareToken && !isOld && <CopyRow value={url} label="Share link" button="Copy link" />}
      <p className="error" role="alert">{error}</p>
      {tree.shareToken ? (
        <div className="actions">
          <button className="btn danger" disabled={busy} onClick={() => run(() => setSharing(false))}>Turn off link</button>
          <a className="btn" href={url} target="_blank" rel="noopener">Open link</a>
          <button className="btn" onClick={onClose}>Done</button>
        </div>
      ) : (
        <div className="actions">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy} onClick={() => run(() => setSharing(true))}>Create link</button>
        </div>
      )}
    </Dialog>
  );
}
