# Loma Air · AC repair in Tucson

A fictional US home-service page built with Astro and Three.js. The phone button opens a demo dialog. No calls, requests, tracking or data storage are connected. Prices, coverage and terms are examples.

## Walkthrough

1. Open **See inside** to remove the condenser grille, or choose one of six symptoms. The camera moves to an example component. A symptom alone cannot diagnose the equipment.
2. Compare the estimate with the repair table. Check ZIP 85719, then open the form. Both the symptom and ZIP should be filled in.
3. Choose **Use sample details** and **Preview request**. Change the details or reset the model and try another fault.

## Run locally

Use Node compatible with the Astro version in the lockfile. Run `npm ci`, `npm run dev`, then open `/ac-repair/tucson-az/`. The root redirects there.

- `npx astro check` checks types and Astro templates.
- `npm run build` writes static files to `dist/`.
- `npm run preview` serves the build.

For subdirectory hosting set `BASE_URL` to the actual mount path including leading and trailing slashes. Set `SITE_URL` to the actual origin including https at build time to emit the canonical and absolute sharing URLs. Without an origin the build omits those URLs. The demo intentionally uses `noindex` because it depicts a fictional local business.

## Design and implementation

City-specific copy, diagnostic fee and service ZIP codes live in `src/data/pages.ts`. Adding a city generates a separate route. Fault data and price ranges live in `src/data/faults.ts`. The table and finder share the same data.

The first frame and the open unit further down are WebP stills rendered from the procedural Three.js model in `src/scripts/scene.ts`. Regenerate the stills after changing the default camera or geometry. Three.js loads only when a visitor reaches for the model or a symptom. The scene renders during transitions and on resize, respects reduced motion and falls back to a highlighted SVG diagram if WebGL is unavailable. The content, table, ZIP list and FAQ remain readable without JavaScript.

For a real deployment, replace sample claims, pricing and contacts, review the copy with the contractor, implement secure submission and consent, then revisit the indexing policy.
