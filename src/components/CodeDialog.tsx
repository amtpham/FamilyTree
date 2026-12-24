import { closeTree, noteCode, replaceCode } from '../lib/store';
import { CopyRow, Dialog, useTask } from './Form';

export default function CodeDialog({ code, onClose }: { code: string; onClose: () => void }) {
  const { busy, error, run } = useTask();
  const url = `${window.location.href.split('#')[0]}#/edit/${code}`;

  function replace() {
    if (window.confirm('Get a new code? The current code and edit link will stop working everywhere.')) run(replaceCode);
  }
  function close() {
    if (window.confirm('Close this tree on this device? You’ll need its code to open it again.')) run(closeTree);
  }
  return (
    <Dialog title="Your tree’s code" onClose={onClose}>
      <p>Use this code to open your tree on another device. Keep it somewhere safe, because a lost code can’t be recovered.</p>
      <CopyRow value={code} label="Code" button="Copy code" onCopied={noteCode} />
      <p>Or save this private link, which opens the tree directly.</p>
      <CopyRow value={url} label="Edit link" button="Copy link" onCopied={noteCode} />
      <p className="hint">Anyone with the code or this link can change your tree. To let people only look, use Share.</p>
      <p className="error" role="alert">{error}</p>
      <div className="actions">
        <button className="btn" disabled={busy} onClick={replace}>Get a new code</button>
        <button className="btn" disabled={busy} onClick={close}>Close tree</button>
        <button className="btn" onClick={onClose}>Done</button>
      </div>
    </Dialog>
  );
}
