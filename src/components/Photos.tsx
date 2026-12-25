import {
  type Announcements, closestCenter, DndContext, type DragEndEvent, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors,
} from '@dnd-kit/core';
import { rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { type ChangeEvent, useContext, useRef, useState } from 'react';
import { addPhotos, movePhoto, removePhoto, shortName } from '../lib/family';
import { PhotoAccess, type PhotoSize, savePhoto, usePhotoUrl } from '../lib/photos';
import { updateTree } from '../lib/store';
import type { Person, Photo } from '../types';
import { errorText, useUi } from '../ui';
import Character from './Character';
import { Dialog } from './Form';

// Someone's main picture, or a drawn character once they have a name. Decorative: their name is always next to it.
export function Avatar({ person }: { person: Person }) {
  const url = usePhotoUrl(person.photos[0], 'thumb');
  return (
    <span className={url || shortName(person) ? 'avatar' : 'avatar empty'} aria-hidden="true">
      {url ? <img src={url} alt="" draggable={false} /> : shortName(person) && <Character person={person} />}
    </span>
  );
}

function PhotoImage({ photo, alt, size }: { photo: Photo; alt: string; size: PhotoSize }) {
  const url = usePhotoUrl(photo, size);
  return url ? <img src={url} alt={alt} draggable={false} /> : null;
}

// Picking and saving photos. Render `input` once, and call `pick` to open the file chooser.
export function useAddPhotos(person: Person) {
  const ui = useUi();
  const access = useContext(PhotoAccess);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function add(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = ''; // so the same file can be picked again
    if (!files.length) return;
    setBusy(true);
    const results = await Promise.allSettled(files.map(f => savePhoto(f, access)));
    setBusy(false);
    const saved = results.flatMap(r => (r.status === 'fulfilled' ? [r.value] : []));
    const failed = files.filter((_, i) => results[i].status === 'rejected').map(f => f.name);
    const reasons = new Set(results.flatMap(r => (r.status === 'rejected' ? [errorText(r.reason)] : [])));
    try {
      if (saved.length) updateTree(t => addPhotos(t, person.id, saved));
      ui.notify(failed.length
        ? `Couldn’t add ${failed.length > 3 ? `${failed.length} photos` : failed.join(', ')}. ${[...reasons].join(' ')}`
        : saved.length === 1 ? 'Photo added' : `${saved.length} photos added`);
    } catch (err) { ui.notify(errorText(err)); }
  }

  return {
    busy,
    pick: () => input.current?.click(),
    input: <input ref={input} type="file" accept="image/*" multiple hidden onChange={add} />,
  };
}

// Thumbnails of every photo; clicking one opens the viewer. Editors can add, remove and drag to reorder.
export function Gallery({ name, person, canEdit, adding }: { name: string; person: Person; canEdit: boolean; adding: ReturnType<typeof useAddPhotos> }) {
  const ui = useUi();
  const [viewing, setViewing] = useState<number | null>(null);
  const [sorting, setSorting] = useState(false);
  const { photos } = person;

  // Small thresholds, so a click still opens a photo and a swipe still scrolls.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    // Space picks a photo up; Enter is left alone because it opens the photo.
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter', 'Tab'] },
    }),
  );
  function drop({ active, over }: DragEndEvent) {
    setSorting(false);
    if (!over || over.id === active.id) return;
    const to = photos.findIndex(p => p.id === over.id);
    ui.changeWithUndo(t => movePhoto(t, person.id, String(active.id), to), () => to === 0 ? 'Main picture changed' : 'Photos reordered');
  }
  const place = (id: string | number) => `position ${photos.findIndex(p => p.id === id) + 1} of ${photos.length}`;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up the photo in ${place(active.id)}.`,
    onDragOver: ({ over }) => (over ? `Over ${place(over.id)}.` : undefined),
    onDragEnd: ({ over }) => (over ? `Dropped in ${place(over.id)}.` : 'Photo put back.'),
    onDragCancel: () => 'Photo put back.',
  };

  return (
    <>
      <DndContext sensors={sensors} collisionDetection={closestCenter}
        accessibility={{ announcements, screenReaderInstructions: { draggable: 'Press Space to pick up a photo, the arrow keys to move it, and Space again to drop it.' } }}
        onDragStart={() => setSorting(true)} onDragEnd={drop} onDragCancel={() => setSorting(false)}>
        <SortableContext items={photos} strategy={rectSortingStrategy} disabled={!canEdit}>
          <div className={sorting ? 'gallery sorting' : 'gallery'}>
            {/* Viewers already see the main picture at the top of the profile. */}
            {photos.map((photo, i) => (canEdit || i > 0) && (
              <Thumb key={photo.id} person={person} index={i} canEdit={canEdit} onView={() => setViewing(i)} />
            ))}
            {canEdit && (
              <button className="thumb add" disabled={adding.busy} onClick={adding.pick}>{adding.busy ? 'Adding…' : 'Add photos'}</button>
            )}
          </div>
        </SortableContext>
      </DndContext>
      {viewing !== null && photos.length > 0 && (
        <PhotoViewer name={name} person={person} startAt={viewing} canEdit={canEdit} onClose={() => setViewing(null)} />
      )}
    </>
  );
}

function Thumb({ person, index, canEdit, onView }: { person: Person; index: number; canEdit: boolean; onView: () => void }) {
  const ui = useUi();
  const photo = person.photos[index], position = `${index + 1} of ${person.photos.length}`;
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: photo.id });

  return (
    <div ref={setNodeRef} className={isDragging ? 'thumb-box dragged' : 'thumb-box'}
      style={{ transform: CSS.Translate.toString(transform), transition }}>
      <button className="thumb" {...(canEdit && { ...attributes, ...listeners })} aria-label={`View photo ${position}`} onClick={onView}>
        <PhotoImage photo={photo} alt="" size="thumb" />
      </button>
      {canEdit && index === 0 && person.photos.length > 1 && <span className="main-badge">Main</span>}
      {canEdit && (
        <button className="thumb-remove" title="Remove photo" aria-label={`Remove photo ${position}`}
          onClick={e => {
            e.currentTarget.closest<HTMLElement>('.popup')?.focus(); // this button is about to disappear
            ui.changeWithUndo(t => removePhoto(t, person.id, photo.id), () => 'Photo removed');
          }}>
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" /></svg>
        </button>
      )}
    </div>
  );
}

export function PhotoViewer({ name, person, startAt = 0, canEdit, onClose }: {
  name: string;
  person: Person; startAt?: number; canEdit: boolean; onClose: () => void;
}) {
  const ui = useUi();
  const [at, onMove] = useState(startAt);
  const count = person.photos.length, index = Math.min(at, count - 1), photo = person.photos[index];
  const step = (by: number) => onMove((index + by + count) % count);

  function remove() {
    ui.changeWithUndo(t => removePhoto(t, person.id, photo.id), () => 'Photo removed');
    if (count === 1) onClose();
  }

  return (
    <Dialog title={name} onClose={onClose} wide>
      <div className="viewer" onKeyDown={e => {
        if (e.key === 'ArrowLeft') step(-1);
        if (e.key === 'ArrowRight') step(1);
      }}>
        <div className="viewer-image"><PhotoImage photo={photo} size="full" alt={`${name}, photo ${index + 1} of ${count}`} /></div>
        <div className="actions">
          {count > 1 && (
            <div className="extra">
              <button className="btn" onClick={() => step(-1)}>Previous</button>
              <span>{index + 1} of {count}</span>
              <button className="btn" onClick={() => step(1)}>Next</button>
            </div>
          )}
          {canEdit && <button className="btn quiet danger" onClick={remove}>Remove photo</button>}
          {canEdit && index > 0 && (
            <button className="btn" onClick={() => {
              ui.changeWithUndo(t => movePhoto(t, person.id, photo.id, 0), () => 'Main picture changed');
              onMove(0);
            }}>Use as main picture</button>
          )}
          <button className="btn primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </Dialog>
  );
}
