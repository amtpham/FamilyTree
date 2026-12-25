import { type PointerEvent, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Size } from '../lib/camera';
import { type Crop, cropOf, type CropView, MAX_ZOOM, moveCrop, WHOLE } from '../lib/crop';
import { MAX_ORIGINAL } from '../lib/photoRules';
import { fullPhoto, PhotoAccess, savePhoto } from '../lib/photos';
import type { Photo } from '../types';
import { errorText } from '../ui';
import { Dialog, useTask } from './Form';

export interface PickedPhoto { file: File; crop?: Crop } // no crop keeps the whole photo
type Shape = 'square' | 'original';
interface Cropping { url: string; size?: Size; shape?: Shape; view: CropView }
interface Item extends Cropping { file: File }

const PASTE_KEYS = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘V' : 'Ctrl+V';
const canReadClipboard = typeof navigator.clipboard?.read === 'function';

async function copiedPhotos() {
  const files: File[] = [];
  for (const item of await navigator.clipboard.read()) {
    const type = item.types.find(t => t.startsWith('image/'));
    if (type) files.push(new File([await item.getType(type)], 'Pasted photo', { type }));
  }
  return files;
}

// Adding photos: choose, drop or paste them, then crop each one.
export default function PhotoDialog({ hasMain, onAdd, onClose }: {
  hasMain: boolean; // if not, the first photo becomes the main picture
  onAdd: (photos: PickedPhoto[]) => void; onClose: () => void;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [at, setAt] = useState(0);
  const [error, setError] = useState('');
  const [dropping, setDropping] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach(url => URL.revokeObjectURL(url)), []);

  const count = items.length, item = items[at], last = at === count - 1;

  function take(files: File[], none: string) {
    const photos = files.filter(f => !f.type || f.type.startsWith('image/')); // some phones leave the type out
    const usable = photos.filter(f => f.size <= MAX_ORIGINAL);
    setError(!photos.length ? none : usable.length < photos.length ? 'Photos can be up to 30 MB.' : '');
    setAt(0);
    setItems(usable.map(file => {
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      return { file, url, view: WHOLE };
    }));
  }
  const NOT_COPIED = 'There’s no photo to paste yet. Copy one first.';
  async function paste() {
    let files: File[];
    try { files = await copiedPhotos(); }
    catch { return setError(`Your browser didn’t allow that. Press ${PASTE_KEYS}, or choose the photo instead.`); }
    take(files, NOT_COPIED);
  }

  // Anywhere on the page counts, so a near miss doesn't make the browser open the photo instead.
  useEffect(() => {
    const picking = !count;
    const onPaste = (e: ClipboardEvent) => {
      if (!picking) return;
      e.preventDefault();
      take([...(e.clipboardData?.files ?? [])], NOT_COPIED);
    };
    const onDragOver = (e: DragEvent) => { e.preventDefault(); setDropping(picking); };
    const onDragLeave = (e: DragEvent) => { if (!e.relatedTarget) setDropping(false); };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      setDropping(false);
      if (picking) take([...(e.dataTransfer?.files ?? [])], 'That didn’t come through as a photo. Try copying and pasting it.');
    };
    window.addEventListener('paste', onPaste);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [count]);

  if (!item) {
    return (
      <Dialog title="Add photos" onClose={onClose}>
        <button type="button" className={dropping ? 'drop-zone over' : 'drop-zone'} onClick={() => input.current?.click()}>
          <svg viewBox="0 0 32 32" aria-hidden="true"><rect x="4" y="6" width="24" height="20" rx="4" /><circle cx="11.5" cy="13" r="2.2" /><path d="M5 23l7-6 4.5 4 4.5-5 6.5 6" /></svg>
          <strong>{dropping ? 'Drop to add' : 'Choose photos'}</strong>
          <small className="for-mouse">or drag them here</small>
        </button>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={e => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ''; // so the same file can be picked again
          if (files.length) take(files, 'That isn’t a photo. Try a JPG or PNG.');
        }} />
        {canReadClipboard
          ? <button type="button" className="btn paste" onClick={paste}>Paste a copied photo <small className="for-mouse">{PASTE_KEYS}</small></button>
          : <p className="hint for-mouse">You can also paste a copied photo with {PASTE_KEYS}.</p>}
        <p className="error" role="alert">{error}</p>
        <div className="actions"><button type="button" className="btn" onClick={onClose}>Cancel</button></div>
      </Dialog>
    );
  }

  const isMain = !hasMain && at === 0;
  const shapeOf = (i: number): Shape => items[i].shape ?? (!hasMain && i === 0 ? 'square' : 'original');
  const change = (fields: Partial<Item>) => setItems(all => all.map((x, i) => (i === at ? { ...x, ...fields } : x)));
  // Photos past `cropped` are kept whole.
  function finish(cropped: number) {
    onAdd(items.map(({ file, size, view }, i) => ({
      file, crop: size && i < cropped ? cropOf(size, ratio(size, shapeOf(i)), view) : undefined,
    })));
    onClose();
  }
  function unreadable() {
    setItems(all => all.filter(x => x !== item));
    setAt(Math.max(0, Math.min(at, count - 2)));
    setError(`Couldn’t open ${item.file.name}. Try a JPG or PNG.`);
  }

  return (
    <Dialog title={count > 1 ? `Crop photo ${at + 1} of ${count}` : 'Crop photo'} onClose={onClose}>
      <Cropper key={item.url} item={item} shape={shapeOf(at)} circle={isMain} onChange={change} onError={unreadable} />
      <CropHint circle={isMain} />
      <p className="error" role="alert">{error}</p>
      <div className="actions">
        <button type="button" className="btn quiet extra" onClick={() => { setError(''); if (at) setAt(at - 1); else setItems([]); }}>Back</button>
        {!last && <button type="button" className="btn" onClick={() => finish(at)}>Skip cropping</button>}
        <button type="button" className="btn primary" disabled={!item.size}
          onClick={() => { if (last) finish(count); else { setError(''); setAt(at + 1); } }}>
          {!last ? 'Next' : count > 1 ? `Add ${count} photos` : 'Add photo'}
        </button>
      </div>
    </Dialog>
  );
}

// Cropping a photo that's already in the tree. It's saved as a new one, so Undo can bring back the old.
export function CropDialog({ photo, isMain, onSave, onClose }: { photo: Photo; isMain: boolean; onSave: (photo: Photo) => void; onClose: () => void }) {
  const access = useContext(PhotoAccess);
  const [blob, setBlob] = useState<Blob>();
  const [item, setItem] = useState<Cropping>();
  const [problem, setProblem] = useState('');
  const { busy, error, run } = useTask();
  useEffect(() => {
    let url = '', left = false;
    fullPhoto(access, photo.id).then(full => {
      if (left) return;
      url = URL.createObjectURL(full);
      setBlob(full);
      setItem({ url, view: WHOLE });
    }).catch(err => { if (!left) setProblem(errorText(err)); });
    return () => { left = true; URL.revokeObjectURL(url); };
  }, [access, photo.id]);

  const shape = item?.shape ?? (isMain ? 'square' : 'original');
  const crop = item?.size && cropOf(item.size, ratio(item.size, shape), item.view);
  const isWhole = !crop || (crop.width > .999 && crop.height > .999);
  return (
    <Dialog title="Crop photo" onClose={onClose}>
      {item
        ? <Cropper key={item.url} item={item} shape={shape} circle={isMain} onChange={fields => setItem(now => now && { ...now, ...fields })}
            onError={() => setProblem('Couldn’t open that photo.')} />
        : <div className="crop-area" />}
      <CropHint circle={isMain} />
      <p className="error" role="alert">{problem || error}</p>
      <div className="actions">
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" disabled={busy || isWhole} onClick={() => run(async () => onSave(await savePhoto(blob!, access, { crop })))}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </Dialog>
  );
}

const CropHint = ({ circle }: { circle: boolean }) => <p className="hint">Drag the photo to move it.{circle && ' The circle is what shows on their card.'}</p>;
const ratio = (size: Size, shape: Shape) => (shape === 'square' ? 1 : size.width / size.height);
const EDGE = 14; // room around the frame, showing what's cut off
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

// The frame stays still, and the photo moves behind it: drag to move, and scroll, pinch or use the slider to zoom.
function Cropper({ item, shape, circle, onChange, onError }: {
  item: Cropping; shape: Shape; circle: boolean; onChange: (fields: Partial<Cropping>) => void; onError: () => void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<Size>({ width: 0, height: 0 });
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  // Several moves can arrive before the next render, so they build on the latest view.
  const view = useRef(item.view);

  useLayoutEffect(() => {
    const el = area.current!, measure = () => setRoom({ width: el.clientWidth, height: el.clientHeight });
    const watcher = new ResizeObserver(measure);
    measure();
    watcher.observe(el);
    el.focus({ preventScroll: true });
    return () => watcher.disconnect();
  }, []);

  const { size } = item, wanted = size ? ratio(size, shape) : 1;
  const inside = { width: Math.max(1, room.width - EDGE * 2), height: Math.max(1, room.height - EDGE * 2) };
  const frameWidth = Math.min(inside.width, inside.height * wanted), frameHeight = frameWidth / wanted;
  const left = (room.width - frameWidth) / 2, top = (room.height - frameHeight) / 2;
  const crop = size && cropOf(size, wanted, item.view);

  function show(next: CropView) { view.current = next; onChange({ view: next }); }
  // In screen pixels, the way the frame should travel over the photo.
  function move(x: number, y: number, zoom = 1) {
    if (!size) return;
    const now = cropOf(size, wanted, view.current);
    show(moveCrop(size, wanted, view.current, { x: x * now.width / frameWidth, y: y * now.height / frameHeight, zoom }));
  }
  const latest = useRef(move);
  useLayoutEffect(() => { latest.current = move; });
  useEffect(() => {
    const el = area.current!;
    const onWheel = (e: WheelEvent) => { e.preventDefault(); latest.current(0, 0, Math.exp(-e.deltaY * (e.deltaMode ? .03 : .0015))); };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  function onPointerMove(e: PointerEvent) {
    const held = fingers.current, before = held.get(e.pointerId);
    if (!before) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...held].find(([id]) => id !== e.pointerId)?.[1];
    held.set(e.pointerId, now);
    const apart = (p: typeof now) => Math.max(1, Math.hypot(p.x - other!.x, p.y - other!.y));
    // With two fingers, each moves the photo half as much.
    const share = other ? .5 : 1;
    move((before.x - now.x) * share, (before.y - now.y) * share, other ? apart(now) / apart(before) : 1);
  }
  const lift = (e: PointerEvent) => fingers.current.delete(e.pointerId);

  return (
    <div className="cropper">
      <div ref={area} className="crop-area" tabIndex={0} role="group" aria-label="Photo. Use the arrow keys to move it."
        onPointerDown={e => {
          if (e.button || fingers.current.size > 1) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={onPointerMove} onPointerUp={lift} onPointerCancel={lift}
        onKeyDown={e => {
          const arrow = ARROWS[e.key];
          if (!arrow) return;
          e.preventDefault();
          move(arrow[0] * 12, arrow[1] * 12);
        }}>
        <img src={item.url} alt="" draggable={false} onError={onError}
          onLoad={e => {
            const { naturalWidth: width, naturalHeight: height } = e.currentTarget;
            if (width && height) onChange({ size: { width, height } }); else onError();
          }}
          style={crop ? {
            width: frameWidth / crop.width, height: frameHeight / crop.height,
            left: left - crop.x * frameWidth / crop.width, top: top - crop.y * frameHeight / crop.height,
          } : { visibility: 'hidden' }} />
        {crop && (
          <div className="crop-frame" style={{ left, top, width: frameWidth, height: frameHeight }}>
            {circle && <span style={{ width: Math.min(frameWidth, frameHeight) }} />}
          </div>
        )}
      </div>
      <div className="crop-tools">
        <label>Zoom
          <input type="range" min={1} max={MAX_ZOOM} step={.01} value={item.view.zoom} disabled={!size}
            onChange={e => move(0, 0, Number(e.target.value) / view.current.zoom)} />
        </label>
        <div className="choices" role="group" aria-label="Shape">
          {([['square', 'Square'], ['original', 'Original']] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={shape === value} onClick={() => {
              onChange({ shape: value });
              if (size) show(moveCrop(size, ratio(size, value), view.current, {}));
            }}>{label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
