# Loma Air

A sample service page for an air conditioning company: AC repair in one US city. Loma Air is fictional. The phone number, prices and form are not real, and the form sends nothing.

The visitor picks what the AC is doing. The camera moves to the part that usually causes it, the panel comes off and the part turns red. The choice goes into the booking form.

## How it is built

- Astro, static output, no UI framework.
- The first screen is a three.js scene made in code, without downloaded models or photos. It loads after the text. Without WebGL the page shows a drawing instead.
- With reduced motion the scene changes without animation.
- A city page is one entry in `src/data/pages.ts`. Repairs, prices and advice are in `src/data/faults.ts`.

## Run

```
npm install
npm run dev
npm run build
```
