# FamilyTree

A React and TypeScript prototype for building and sharing a family tree. There is no backend: data is saved in your browser.

## Run it

```
npm install
npm run dev
```

Open the address it prints, then choose **Explore the demo family** for mock data, or create an account to start with an empty tree.

## What's where

| Path | Purpose |
| --- | --- |
| `src/App.tsx` | Routes, dialogs and undo messages |
| `src/components/` | Screens and forms: tree editor, profiles, photos, search, sharing, sign-in |
| `src/lib/family.ts` | Family rules: adding, removing and validating people and relationships |
| `src/lib/layout.ts` | Card positions and connector lines |
| `src/lib/placement.ts` | The spots around a card where relatives can be added or dropped |
| `src/lib/camera.ts` | Panning, zooming and keeping a family in view |
| `src/styles.css`, `src/theme.ts` | The look, and switching between light and dark |
| `src/lib/store.ts` | Fake backend (accounts, trees, share links) in `localStorage` |
| `src/lib/photos.ts` | Shrinks uploaded photos and keeps them in IndexedDB |
| `src/lib/mockData.ts`, `demoArt.ts` | The demo family and its drawn pictures |

`npm test` checks the family rules and the layout.

## Prototype limits

- Data lives in one browser, so share links don't work on other devices.
- Sign-in has no password, and view-only is enforced only by the interface. Don't enter sensitive data.
- A person can have at most two parents. Adoptive and step-parents aren't modelled.
