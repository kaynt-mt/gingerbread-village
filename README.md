# The Naughty List — a gingerbread mystery

A cozy detective game set in a gingerbread village, built entirely by Droid agents for the **12 Days of Guildmas** (stop O — Gingerbread Village).

## What it is

In the night, Santa's great gift sack vanished from the village square. Five residents swear they are innocent — one of them is not telling the truth. You have until dawn to watch the night, gather what the snow kept, weigh every word, and point at the right name.

A single self-contained page (`index.html`, no build step, no frameworks, no external assets) featuring:

- **Time-replay**: rewatch the night through a frosty hourglass — windows darkening, smoke, nameless silhouettes crossing the snow. 4 charges, choose your hours wisely.
- **Interrogation with liars**: question five residents. The thief lies — but so does one innocent resident hiding an embarrassing secret. Lying is not the same as guilt.
- **Physical evidence**: footprints, crumbs, fabric scraps. The herring clue is real evidence in the wrong place.
- **Deduction, not guessing**: one accusation, irreversible. The case file shows how the proof fit together — and the village remembers.
- **Daily case**: a new procedurally-generated mystery every day (`generateDailyCase`, date-seeded), plus unlimited random cases.
- Fully procedural: engine generates every case from a seed; all audio is synthesized WebAudio; all art is CSS.

## Files

- `index.html` — the complete game (scene + UI + audio in one file)
- `engine-case.js` — pure-logic case generator (`window.NAUGHTY_ENGINE`), zero DOM
- `engine-case.test.js` — node-runnable self-test (200-case validation)
- `skyline.html` — experimental alternative visual concept (gingerbread city skyline, shelved as v2)
- `DESIGN-RESEARCH.md` / `SKYLINE-RESEARCH.md` — the design research the game was built from

## How it was built

Built by a team of Droid agents working in parallel under an orchestrator, informed by deep research into detective-game design (Return of the Obra Dinn, The Case of the Golden Idol, The Sexy Brutale, Hitchcock's Rear Window, environmental storytelling, and deception writing). The research documents in this repo explain every design rule the game implements.

## Run it

It's a static page — open `index.html` in a browser, or visit the GitHub Pages deployment: **https://kaynt-mt.github.io/gingerbread-village/**
