import { useRef, useState } from 'react';
import { startSharing, stopSharing } from '../lib/store';
import type { Tree } from '../types';
import { Dialog } from './Form';

export default function ShareDialog({ tree, onClose }: { tree: Tree; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [copyLabel, setCopyLabel] = useState('Copy link');
  const url = `${window.location.href.split('#')[0]}#/view/${tree.shareToken}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopyLabel('Copied');
    } catch {
      input.current?.select();
      setCopyLabel('Press Ctrl+C');
    }
  }

  return (
    <Dialog title="Share your tree" onClose={onClose}>
      <p>Anyone with the link can see every profile, including photos, bios and where people live. They can’t change anything.</p>
      {tree.shareToken ? (
        <>
          <div className="copy">
            <input ref={input} readOnly value={url} aria-label="Share link" onFocus={e => e.target.select()} />
            <button className="btn primary" onClick={copy}>{copyLabel}</button>
          </div>
          <p className="hint">Prototype: data lives in this browser, so the link only works here for now.</p>
          <div className="actions">
            <button className="btn danger" onClick={() => { stopSharing(); setCopyLabel('Copy link'); }}>Turn off link</button>
            <a className="btn" href={url} target="_blank" rel="noopener">Open link</a>
            <button className="btn" onClick={onClose}>Done</button>
          </div>
        </>
      ) : (
        <div className="actions">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" onClick={startSharing}>Create link</button>
        </div>
      )}
    </Dialog>
  );
}
