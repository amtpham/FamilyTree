# FamilyTree

Context for anyone, human or AI, picking up this project. Update it when a decision here changes.

## What we're building

A web app where people create, edit and share a custom family tree. It should feel **comfy, clean and easy**: simple flows, few steps, nothing that looks like office software.

It's a side project: everything should run on **free plans**. It runs on Cloudflare, live at https://minttree.amtpham.workers.dev. Prefer small, simple changes over infrastructure.

### Requirements

1. Create a tree, add and remove family members, and add relationships between them (son, daughter, mother, father, spouse, sibling and so on).
2. Share a link to the tree that others can view but not edit.
3. No accounts. Starting or editing a tree should take as little effort as possible: each tree has a secret code, and whoever has the code can edit.

## Decisions so far

**Layout and flow**
- One page: the tree. There is no Members page; its search moved to the top bar. Choosing a result finds the person in the tree and opens their profile.
- Clicking someone opens a floating popup beside their immediate family, not a side panel. The tree slides over so close relatives stay visible.
- The popup is for learning about a person: photo, dates, places, occupation, bio, gallery. It ends the facts with parents, partner, siblings and children as small buttons that jump to them. (Relatives were left out at first because the tree shows them, but in a big tree they can be far apart.)
- Editing happens in the popup by typing over the text. It must look like what viewers see, not like a form. Missing details are offered as small chips.

**Adding and moving people**
- Position means relationship: above is a parent, beside is a partner, below is a child, a top corner is a sibling.
- Adding someone places a blank circle straight away, and it grows into a card as details are filled in.
- People are added with the + buttons around a card, or by dragging "Add someone" onto the tree.
- Existing members can be dragged too. As a child or sibling they leave their old parents; as a partner or parent they keep existing ties. Their partner and children come with them. Dropping beside a sibling changes the order.
- When two people become partners, by any route, the app asks at once which children they share. Only children with one parent are listed, all ticked unless both people have some or either already had a partner (probably a stepfamily), and one Undo covers both steps.
- The quick ways to add a partner (+ Partner, dragging beside someone) allow one per person, counting anyone they share a child with, so nobody gets a second by accident. People do remarry, so choosing another parent for a child, or "Link someone", can go past that.
- A child has at most two parents. If one parent already has a partner, "+ Parent" asks whether it's them or someone else. It used to link the partner without asking, which left half-brothers and half-sisters impossible to add. A new parent is also given to brothers and sisters who only have that one parent, and the dialog names them.
- A real parent takes over a blank one. Deleting someone who holds relatives together leaves a blank card; deleting that removes it for good.
- Unlikely years get a gentle note in the editor's profile popup, never a block.
- Changes are undoable from a message instead of asking for confirmation.

**Names**
- A name is two fields, given names and surname, typed separately. **Never split or guess a name**: one box with guessing, and a middle name field, were both tried and rejected as too many assumptions. Neither part is required.
- The surname can be shown first or last (no comma). It's one setting for the whole tree, saved with it (`lastFirst`), so shared links follow it too. It's in the profile's More options.
- A nickname is optional (`nickname`, several separated by commas). The profile shows it as "Known as"; the card shows them all in quotes under the name, on up to two lines; search and the viewer's "Which one is you?" find people by it.
- Search takes words in any order and ignores accents, including letters like đ that aren't accented ones. Whole-word matches come first, because short names ("An") are inside many others.
- Trees from before the two fields had their last word saved as the surname. They aren't changed; people correct them by hand.

**Gender**
- Be inclusive. People can pick Female or Male, or type any gender. What they type is kept and shown (`genderLabel`), and counts as nonbinary everywhere else (`gender`). `readGender()` in `treeData.ts` is the only place that decides this.
- Nonbinary people get neutral family words (parent, child, sibling). Choosing a relationship never overwrites a gender already set.

**Codes and saving**
- "Start a tree" opens the editor at once. The code is made for the user, so a tree is protected from the start.
- People can replace the code with a **custom code** ("halefamily") and an optional password, in the code dialog, because random ones are hard to pass on. A tree only ever has one code: keeping the original as a master key was tried and rejected as repetitive. So a forgotten password can't be recovered, except from a device where the tree is still open. Capitals, spaces and accents don't matter.
  - Custom codes are guessable, so a device swaps one for a random key at `/api/open`, where guesses are limited per visitor and per code. Never accept a custom code directly on other routes. The database keeps only a hash of the key.
  - Passwords are stretched in the browser (`passwordKey`), since the Worker has only 10 ms, and are never sent or stored.
- The device remembers its tree. The header asks people to save the code until they've copied it. A lost code can't be recovered.
- Copying and pasting has to survive other apps: Copy buttons fall back to the older way for browsers inside chat apps, a pasted code may have changed dashes, invisible characters or the whole edit link around it, and an empty field stays open while someone switches app to copy its text.
- Edit links (`#/edit/<code>`) and view links (`#<10 characters>`) are separate, and a view link can never edit. View links were 32 characters (`#/view/<token>`) at first; those must keep working.
- Shared links show everything, including details of living people. The start screen and share dialog say so instead; keep those notices.
- Nothing may appear in search engines. The whole site is `noindex` (`index.html`, `public/_headers` and the Worker), and codes and view tokens stay after the `#`, which browsers never send to a server.
- Edits save by themselves. If the tree was also changed elsewhere, the user picks which version to keep; nothing is overwritten silently.
- There is no demo family. It was removed as unnecessary; `test/sampleFamily.ts` is only for tests.

**Backend**
- All Cloudflare: one Worker serves the app and the API, and D1 (SQLite) holds the trees. Chosen over Supabase because there are no accounts and it doesn't pause when unused.
- A tree is one row, with its people and links as JSON. Codes are stored only as hashes.
- Photos are in a second D1 database, so filling it can't stop trees saving. Chosen over R2 because it can't run up a bill; it holds roughly 1,400 photos. If that gets tight, move them to R2.
- The browser shrinks photos (about 300 KB, plus a thumbnail) because the free plan gives the Worker only 10 ms per request. The Worker enforces the limits in `src/lib/photoRules.ts`: size, JPEG only, 200 photos per tree, 450 MB in total, 30 uploads a minute.
- Photos go to and from D1 as hex, since D1's own binary format is too slow to convert in 10 ms.
- A daily job deletes photos their tree hasn't used for a day. Until then, undo can bring them back.

**Photos**
- Every card shows a main picture. Without one, a drawn character is used (liked: cozy and welcoming). Characters avoid skin tones on purpose. Never guess a gender: show a plain silhouette until one is set. Nonbinary people get the more androgynous hairstyles, and no beards.
- Characters can be edited ("Edit look"): hair, expression, glasses, facial hair and clothes, with every option open to everyone. Only what's chosen is stored (`look`); the rest stays automatic, so hair still goes grey. Never rename or remove an option in `Character.tsx`, because the names are saved in trees.
- Adding photos opens a small dialog: choose, drag in or paste (a button, or Ctrl+V). Then each photo can be cropped. The first one, which becomes the main picture, starts as a square with a circle showing what the card will use; others start whole. With several, "Skip cropping" keeps the rest whole. Only the cropped part is uploaded, so the rest can't be brought back later. Photos already in a tree have a Crop button in the enlarged view; the cropped copy takes the old one's place, and Undo brings it back.
- Albums support adding, removing (X on hover, or in the enlarged view) and drag to reorder. The first photo is the main one.

**Reading the tree**
- Cards are upright, portrait above name, because trees run out of width before height. Faces and names come first.
- The tree always opens showing everyone, on every screen size. Opening zoomed in on one family was rejected: it looks like a random spot. The one exception is a shared link where the viewer has said who they are. Zooming out hides the years and enlarges names, then shows faces only.
- The + buttons are quiet, always labelled, and never cover a card or each other. A test covers this.
- Brothers and sisters are always level, and parents one row above, however many generations each side has. Only a marriage across generations may bend this; the cards then spread apart so no line runs behind one. Tests cover both.
- The first time someone opens a shared link, it asks which person they are, or whether to show everyone. The tree is then arranged around them, and opens on their parents, siblings, partner and children, with a "You" mark. It's never asked again; a quiet "Start view" in the corner changes it. Both list everyone, including people who have died. The answer stays in their browser and is never sent anywhere.
- Arranged around someone, everyone is still there, but in order of closeness: brothers and sisters, then aunts, uncles and cousins, one parent's side on each side, with families only related by marriage at the ends. Those in-laws' lines may be long and cross others. "Everyone" keeps the tidiest order instead. Hiding distant relatives was measured and barely brought cousins closer.
- With a start view chosen, a profile says under the name who they are to that person: "Anna’s great-aunt". It names the person rather than saying "your", since viewers may pick someone else. Relatives by marriage get "-in-law" (aunt-in-law), a parent's partner who isn't a parent is a stepparent, and anyone further goes through someone in between ("Anna’s sister-in-law’s mother").
- Editors have the same "Start view", to see what a viewer sees. It starts on everyone, never asks, and is remembered in their browser. Dragging siblings always saves the usual order, not the rearranged one.
- Every family has its own space: wider gaps between families than between brothers and sisters, and lines that stay clear of the neighbours'. Where lines would cross, whole branches are kept together and an in-law's family is placed beside the couple that joins them, even if that puts someone out of birth order. Long lines run above shorter ones, so they cross a family once rather than once for each child, and a small gap shows that crossing lines don't join.
- The layout only runs again when something in `shapeOf()` changes, not on every keystroke.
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

- Photo captions, full dates instead of years.
- A quick way to add a second partner who has no children in the tree. For now, add them on their own and use "Link someone".
- A person can have at most two parents; adoptive and step-parents aren't modelled.

## Working on it

```
npm install
npm run dev        # Vite allows one dev server per checkout
npm test           # family rules, layout, saving, photos and the API
npm run build      # type-checks, then builds
npm run deploy     # tests, builds, updates the live databases, then publishes
```

In a new Git worktree, run `npm install` first. Browser data belongs to the address **and port**, so a second dev server starts with no tree.

`npm run dev` also runs the Worker, with a local database in `.wrangler/`. **Every push to `main` goes live**: Cloudflare Workers Builds runs `npm run deploy`, and a failed step leaves the current site up. Keep unfinished work on a local branch: pushing any other branch to GitHub starts a second build, which fails. The GitHub repo is public. Don't add `preview_database_id` to `wrangler.jsonc`: the Vite plugin deploys with it in place of the real database.

React and TypeScript (strict) with Vite. `localStorage` holds the tree's code and small preferences, such as light or dark and who a viewer is. Photos and trees from before the backend are copied to the server when opened, and stay in the browser as a backup.

Wrangler and its Vite plugin are pinned to versions that run on Node 22.14; newer ones need 22.19.

| Path | Purpose |
| --- | --- |
| `src/App.tsx` | Routes, dialogs, undo messages |
| `src/components/TreeScreen.tsx` | The canvas: cards, lines, panning, dragging people |
| `src/components/PersonPopup.tsx` | Profile, both viewing and editing |
| `src/lib/family.ts` | Relationship rules. Only `parent` and `spouse` links are stored; the rest is derived |
| `src/lib/relation.ts` | Who someone is to the person in the start view, in words |
| `src/lib/layout.ts` | Card positions and connector lines |
| `src/lib/space.ts` | Spreads cards out while keeping the gaps they need |
| `src/lib/placement.ts` | Spots around a card, and what a drop means |
| `src/lib/camera.ts` | Pan, zoom, keeping a family in view |
| `src/styles.css`, `src/theme.ts` | The look, and switching between light and dark |
| `src/lib/store.ts` | The open tree: saving, conflicts, codes and sharing |
| `src/lib/photos.ts`, `photoRules.ts` | Shrinking, uploading and showing photos; the limits |
| `src/components/PhotoDialog.tsx`, `src/lib/crop.ts` | Choosing, pasting and cropping photos |
| `src/lib/treeData.ts`, `code.ts` | What a saved tree and a code look like; used by the app and the Worker |
| `worker/index.ts`, `worker/photos.ts` | The API; photo storage and cleanup |
| `migrations/`, `migrations-photos/` | Tables for the two databases |

### Conventions

- Keep `src/lib` rules free of UI code and tested. Rules throw errors with messages written for users.
- When saved data changes shape, update `cleanTree()` in `treeData.ts` (it drops fields it doesn't know) and `upgrade()` in `store.ts`, so existing trees keep working. Only add fields. Then raise `FORMAT` and extend `formatNeeded()`: they stop a page left open since before an update from erasing the new details.
- Never edit a migration that has been deployed; add a new one.
- Everything must also work in the view-only shared page, on phones (drag is press-and-hold) and by keyboard.
- Interface text is short, plain and friendly, in sentence case.
- The Worker enforces who can edit. Even so, anyone holding a code or link has that access, and the project's owner can read every tree. Don't promise more privacy than that.
