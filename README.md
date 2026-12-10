# Gingerbread Village

A festive little village on the web, built entirely by Droid agents for the **12 Days of Guildmas** (stop O — Gingerbread Village).

## What it is

A single self-contained page (`index.html`, no build step, no frameworks) with:

- A cozy hand-drawn-style gingerbread village scene — houses, candy decorations, snow-covered ground.
- Ambient falling snow over the whole scene.
- A **Catch the Snowflakes** mini-game: 30 seconds to click as many falling snowflakes as you can, with a festive verdict at the end.

## How it was built

This village was assembled by a team of Droid agents working in parallel, the same way a Factory Workstream orchestrates agents:

1. **Structure agent** — built the HTML skeleton and CSS scene: layout, village-scene, house slots, candy decorations, snow ground, and the game-area contract (element IDs the other agents hook into).
2. **Game-logic agent** — wrote `game.js`: the ambient snowfall engine and the full catch-the-snowflakes game (spawn/recycle, click scoring, round timer, result tiers) against that contract, without ever touching the HTML.
3. **House-detail agent** — filled the house visuals with gingerbread walls, icing roofs, candy doors and glowing windows.
4. **Orchestrator (review + integration)** — inlined the game script into the page, verified the contracts matched, fixed any seams, and shipped it.

Each agent owned a non-overlapping piece and worked against a shared DOM contract, so the pieces snapped together without merge conflicts.

## Run it

It's a static page — open `index.html` in a browser, or visit the GitHub Pages deployment.
