# FamilyTree

A React and TypeScript app for building and sharing a family tree, with a small Cloudflare backend. It's live at https://minttree.amtpham.workers.dev.

## Run it

```
npm install
npm run dev
```

Open the address it prints, then choose **Start a tree**, or **Explore the demo family** to look around.

## What's where

| Path | Purpose |
| --- | --- |
| `src/App.tsx` | Routes, dialogs and undo messages |
| `src/components/` | Screens and forms: tree editor, profiles, photos, search, sharing, codes |
| `src/lib/family.ts` | Family rules: adding, removing and validating people and relationships |
| `src/lib/layout.ts` | Card positions and connector lines |
| `src/lib/placement.ts` | The spots around a card where relatives can be added or dropped |
| `src/lib/camera.ts` | Panning, zooming and keeping a family in view |
| `src/styles.css`, `src/theme.ts` | The look, and switching between light and dark |
| `src/lib/store.ts`, `api.ts` | Opening, saving and sharing the tree |
| `worker/` | The API, a Cloudflare Worker |
| `migrations/`, `migrations-photos/` | Database tables |
| `src/lib/photos.ts`, `photoRules.ts` | Shrinks and uploads photos; the size limits |
| `src/lib/mockData.ts`, `demoArt.ts` | The demo family and its drawn pictures |

`npm test` checks the family rules, the layout, saving, photos and the API.

## Prototype limits

- Photos are shrunk to about 300 KB, with up to 200 per tree.
- Anyone with a tree's code can edit it, and a lost code can't be recovered.
- A person can have at most two parents. Adoptive and step-parents aren't modelled.
