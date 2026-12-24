# FamilyTree

Context for anyone, human or AI, picking up this project. Update it when a decision here changes.

## What we're building

A web app where people create, edit and share a custom family tree. It should feel **comfy, clean and easy**: simple flows, few steps, nothing that looks like office software.

It is currently a **local prototype with mock data**, for fast feedback. Prefer small, simple changes over infrastructure, and don't add a backend until asked.

### Requirements

1. Create a tree, add and remove family members, and add relationships between them (son, daughter, mother, father, spouse, sibling and so on).
2. Share a link to the tree that others can view but not edit.
3. Accounts, each with exactly one family tree.

## Decisions so far

**Layout and flow**
- One page: the tree. There is no Members page; its search moved to the top bar. Choosing a result finds the person in the tree and opens their profile.
- Clicking someone opens a floating popup beside their immediate family, not a side panel. The tree slides over so close relatives stay visible.
- The popup is for learning about a person: photo, dates, places, occupation, bio, gallery. It doesn't list relatives, because the tree already shows them.
- Editing happens in the popup by typing over the text. It must look like what viewers see, not like a form. Missing details are offered as small chips.

**Adding and moving people**
- Position means relationship: above is a parent, beside is a partner, below is a child, a top corner is a sibling.
- Adding someone places a blank circle straight away, and it grows into a card as details are filled in.
- People are added with the + buttons around a card, or by dragging "Add someone" onto the tree.
- Existing members can be dragged too. As a child or sibling they leave their old parents; as a partner or parent they keep existing ties. Their partner and children come with them. Dropping beside a sibling changes the order.
- Changes are undoable from a message instead of asking for confirmation.

**Gender**
- Be inclusive. Gender is optional free text, with Female and Male as shortcuts. Anyone else gets neutral family words (parent, child, sibling), and choosing a relationship never overwrites a gender someone has set.

**Photos**
- Every card shows a main picture. Without one, a drawn character is used (liked: cozy and welcoming). Characters avoid skin tones on purpose.
- Albums support adding, removing (X on hover, or in the enlarged view) and drag to reorder. The first photo is the main one.

**Reading the tree**
- Cards are upright, portrait above name, because trees run out of width before height. Faces and names come first.
- The tree always opens showing everyone, on every screen size. Opening zoomed in on one family was rejected: it looks like a random spot. Zooming out hides the years and enlarges names, then shows faces only.
- The + buttons are quiet, always labelled, and never cover a card or each other. A test covers this.
- People who aren't connected yet stand beside the tree.
- A profile shows years as two fields side by side, like "1988 – present". A blank second field means the person is living.

**Look**
- Direction: **neutral but cozy**, with broad appeal. A quiet frame, with soft colour coming from the people: full-colour cards, portraits and clothes. Avoid strong motifs.
- One theme, called Hearth in the history: Figtree type, a terracotta accent, and generations running coral, honey, sage, blue. The other ten designs tried are in commit `c098580`.
- Light and dark, following the device until someone uses the sun/moon switch. Dark means warm cocoa, not near-black.
- The background is warm oat with a very fine paper grain that should be felt more than seen. Rejected: plain white, leaves, flecks, linen, dots, waves, a glow, and coarser grain.
- Colour shows generation, with no legend.
- Every connector line looks the same, including between partners. A double line for marriages was rejected as unnecessary.
- Connector lines have slightly rounded corners and must never have tiny kinks. A test covers this.

## Still open

- Whether shared links should hide details about living people.
- Photo captions, cropping the main picture, full dates instead of years.
- A person can have at most two parents; adoptive and step-parents aren't modelled.

## Working on it

```
npm install
npm run dev        # Vite allows one dev server per checkout
npm test           # family rules, layout and placement
npm run build      # type-checks, then builds
```

In a new Git worktree, run `npm install` first. Browser data belongs to the address **and port**, so a second dev server starts with fresh demo data.

React and TypeScript (strict) with Vite. No backend: `localStorage` holds accounts and trees, IndexedDB holds photos.

| Path | Purpose |
| --- | --- |
| `src/App.tsx` | Routes, dialogs, undo messages |
| `src/components/TreeScreen.tsx` | The canvas: cards, lines, panning, dragging people |
| `src/components/PersonPopup.tsx` | Profile, both viewing and editing |
| `src/lib/family.ts` | Relationship rules. Only `parent` and `spouse` links are stored; the rest is derived |
| `src/lib/layout.ts` | Card positions and connector lines |
| `src/lib/placement.ts` | Spots around a card, and what a drop means |
| `src/lib/camera.ts` | Pan, zoom, keeping a family in view |
| `src/lib/store.ts`, `photos.ts` | The fake backend; swap these for a real one |
| `src/styles.css`, `src/theme.ts` | The look, and switching between light and dark |

### Conventions

- Keep `src/lib` rules free of UI code and tested. Rules throw errors with messages written for users.
- When saved data changes shape, extend `upgrade()` in `store.ts` so existing trees keep working.
- Everything must also work in the view-only shared page, on phones (drag is press-and-hold) and by keyboard.
- Interface text is short, plain and friendly, in sentence case.
- There is no real security: sign-in has no password and view-only is enforced only by the interface. Don't present it as safe for private data.
