# Loma Air: AC repair page for Tucson, AZ

A landing page for a fictional HVAC company, built with Astro and three.js. [Open the demo](https://egorov-tech.github.io/loma-air/ac-repair/tucson-az/).

The page opens at 104° and cools down as you scroll. The outdoor unit comes apart, each part shows its price, and the symptom you pick leads to a close-up of the likely fault. The booking form waits at 74° with that symptom filled in.

```
npm install
npm run dev
npx astro check
npm run build
```

## Where things are

| Path | What it holds |
|---|---|
| `src/data/pages.ts` | One entry per city. A new entry builds a new page |
| `src/data/faults.ts` | Symptoms, causes, prices and repair times |
| `src/scene/unit.ts` | The 3D unit, made in code |
| `src/scene/poses.ts` | Camera position for every chapter |
| `src/scene/stage.ts` | Lights, shadows and drawing |
| `src/scripts/story.ts` | Scroll, temperature, selected symptom |
| `tools/stills.html` | Renders the WebP stills in `public/` from the same scene |

## Decisions

- The first frame is an image. three.js loads after the first movement, tap or scroll, so it does not delay the page.
- One frame is one pass while the camera moves. Once it rests, extra light samples build up soft shadows and then drawing stops.
- Without WebGL the same chapters use stills. Without JavaScript they become ordinary sections.
- With reduced motion the chapters switch without a camera flight.
- `noindex` is on because the company, phone number and prices are made up. The form sends nothing.

Set `SITE_URL` for canonical and Open Graph links, and `BASE_URL` to serve the site from a subfolder.
