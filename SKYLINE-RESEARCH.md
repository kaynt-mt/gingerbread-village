# City Skyline Concept — Research Brief

> Research conducted 2026-12-10. Companion to DESIGN-RESEARCH.md (which covers deduction gameplay). This document covers what is DIFFERENT about the city-skyline visual concept: its visual language, emotional register, observation mechanics, and sensory design. Sources: Hitchcock's Rear Window analyses, Wong Kar-wai visual atmosphere (BFI), pixel-art lighting technique (pixel-editor.com), CSS-art city technique (Alvaro Montoro), film noir lighting language, Do Not Feed the Monkeys / voyeur-game design.

---

## 1. The core insight: windows ARE the game

Rear Window is the definitive reference. Hitchcock built the entire film on one principle: **the architecture itself is the framing device**. Each window is a proscenium stage. The audience (Jeff, and by extension the viewer) can ONLY know the characters through what is visible in their window frames.

Key extraction for our game:

- **Windows must be individually readable stages.** Not a grid of identical lights — each window is a tiny scene. When a resident is visible, the player should read posture/activity, not just "a silhouette."
- **Occlusion is information.** In Rear Window, suspense peaks when characters step OUT of the window frame — behind walls, out of sight. The player knows something is happening but cannot see it. For our replay mode: silhouettes should be able to leave windows. A window going dark mid-action is a clue, not a dead end.
- **The heat justifies the voyeurism.** Hitchcock needed a reason all windows were open. We need the same justification for why interiors are visible at all: it's a gingerbread city — windows are candy-glass, thin and translucent when lit. This is diegetic consistency with the candy theme AND solves the "why can I see inside" problem elegantly.

## 2. Emotional register: cozy loneliness (Wong Kar-wai)

The gingerbread village was communal warmth. The city skyline's emotional power is different: **warmed loneliness**. Wong Kar-wai's visual language extracts:

- **People alone in lit rooms, close but not connecting.** The defining image: separate windows, separate lives, all visible simultaneously but mutually unaware. This IS the detective's vantage — and it is inherently melancholic-beautiful.
- **Repetition and routine as characterization.** Wong Kar-wai uses repeated images (the same stairway, the same curtain) to show inner states. For us: each resident should have a *visible routine* in the replay — the baker kneading, someone watering a plant, someone pacing. Routine disruption = emotional signal. When the player notices a routine broken, they feel it before they deduce it.
- **Details over events.** "A curtain fluttering in the wind" — tiny sensory details carry the mood. Budget 20% of visual effort on tiny non-mechanical details: a cat on a windowsill, steam from a cup, a plant.
- **Warm light in cold space.** His palette: saturated warm interiors against blue-green urban night. Exactly our palette requirement (warm ambers vs deep blue-purple). This contrast IS the emotional content: warmth exists but is locked inside separate boxes.

## 3. Lighting technique (pixel-art lighting research, directly transferable to CSS)

From the pixel-editor.com lighting guide — these rules transfer 1:1 to CSS gradients:

- **Three separate jobs: source, glow, illumination.** Most CSS-art windows only do "source" (the bright rectangle). What sells light is (a) a small bright core, (b) a dimmer larger glow around it, and crucially (c) **illumination on nearby surfaces** — the wall/ceiling INSIDE the window should catch light, and light should spill onto the building face or balcony outside the window. A lit window with no spill looks pasted-on.
- **The brightest pixel is tiny.** Core = small and bright; glow = large and dim. Do NOT make the whole window uniform bright yellow — it reads flat. Use radial-gradient with a small hot core (lamp position) falling off to warm amber at edges.
- **Cast shadows connect objects to light.** If a silhouette stands in a lit window, part of the window should be darkened BEHIND/AROUND the figure — the figure blocks light. This single detail makes silhouettes read as 3D presences instead of stickers.
- **Dimmer patches farther away.** Light falloff: window glass brightest, interior wall glow dimmer, exterior spill dimmest. Three steps minimum.
- **Dark halo optional.** A thin dark frame around a glowing window actually helps it pop against a lighter building face — use building-material contrast instead.

Palette extracted (warm night): deep shadow `#111725`, unlit wall `#263249`, dim spill `#513343`, outer light `#9d4d3e`, source `#ec8645`, inner light `#f5c875`, core `#fff2cc`. These are for pixel art — for CSS, translate to gradient stops, and keep gingerbread browns for building bodies with these warm lights inside windows.

## 4. CSS-art technique (Alvaro Montoro's CSS city)

Practical extraction:

- **Absolute pixel units, not relative.** Half-pixel rounding ruins CSS art. Fixed-size stage (e.g., 1500px wide), absolutely positioned children.
- **Build from a fixed anchor point outward** (bottom-center), not ad-hoc.
- **Gradients do everything**: repeating-linear-gradient for brick/gingerbread texture, multiple background layers on single elements instead of many divs. Performance matters — heavy box-shadows and many pseudo-elements caused him perf issues; use them on key elements only.
- **Animation budget**: he commented out most animations for performance. Keep ambient animations few and cheap: smoke, steam, one flickering lamp, snow. Nothing else moves except in replay mode.

## 5. Voyeur-game design extraction (Do Not Feed the Monkeys / Beholder)

What those games prove about observation mechanics:

- **Simultaneity creates the core tension.** In DNFTM, multiple cages are active at once and you cannot watch all of them. The anxiety of missing something IS the gameplay. → Directly validates our R6 rule (≥3 simultaneous events in replay) — in the city version this is even stronger because all windows are visible in one frame, so the player's eye genuinely cannot track everything. This is a feature: honest information overload.
- **Routine-baseline deviation detection.** The monkey cages work because you learn each subject's routine, then notice deviations. → Each city resident needs a *visual* routine in replay mode (not just abstract position data): who's usually at which window doing what. The theft night is when the routine breaks.
- **The ethics of watching.** These games lean into discomfort. Our game is cozy, so we soften this: the detective is invited (the village/city asked for help). But a light touch of "I'm looking into people's homes" adds emotional texture — one resident can close their curtains during interrogation after being accused wrongly. Small, powerful.

## 6. Film noir — what to borrow, what to reject

Noir's visual language (chiaroscuro, venetian-blind shadows, rain-slicked streets) is the default "detective city" look. For a GINGERBREAD city at Christmas, borrow selectively:

- **Borrow**: strong directional light pools (streetlamps), light as the primary compositional force, steam/atmosphere catching light.
- **Reject**: hard venetian shadows, rain, despair. Ours is post-snowfall stillness, not rain-slicked menace.
- **The exception — one noir accent**: a single flickering streetlamp. In noir, flicker = unease. In our cozy city, a flickering candy-cane lamp is charm with a hint of mystery. Exactly the genre blend we want.

## 7. City-specific soundscape (procedural audio, extends DESIGN-RESEARCH §7)

City night ≠ village night. The ambient bed changes:

- **Low city hum**: filtered brown noise + a very low sine (~55-60Hz) at low gain — the distant-traffic-fruit of a city that never fully sleeps.
- **Occasional distant events**: every 20-45s, a randomized distant sound — a far-off horn (two detuned triangle blips, lowpass filtered heavily), a siren doppler-shifting past (barely audible), a trash-can clatter. Web Audio noise + filters can synthesize all of these acceptably. They must be RARE and QUIET — presence, not intrusion.
- **No wind dominant** (that's the village). City wind is channeled: occasional gusts whistling between buildings (bandpass-filtered noise, narrow Q, slowly wandering center frequency).
- **Replay mode**: same tape-flutter treatment as the village concept, plus muffle everything (lowpass sweep down) — the past sounds underwater.

## 8. What the skyline must PROVE to beat the village

The gingerbread village is already charming. The skyline concept wins only if it delivers things the village cannot:

1. **Verticality.** Village windows are all on one plane. City windows stack 2-4 floors — the same building can show action on multiple floors simultaneously, and floor position becomes information ("the light on the THIRD floor went out").
2. **Density of vignettes.** More windows per building = more simultaneous micro-scenes = richer replay. This is the skyline's killer feature for the observation mechanic.
3. **The detective's vantage.** In the village, you float omnisciently. In the city, the player can have a diegetic vantage — you watch from YOUR own darkened window across the street (a framing device: the whole scene IS your view through the detective's window, binocular vignette optional). This is Rear Window's exact trick and it makes observation feel like a role, not a UI.
4. **Depth layers.** Far skyline silhouette → mid buildings → foreground street. 3+ parallax-ish layers vs the village's flatter composition.

If the demo cannot clearly deliver these four, the village wins and we shelve skyline.

## 9. Hard requirements extracted for the builder (summary)

- Windows are stages: interior glow with hot core + falloff + spill on adjacent surfaces; silhouettes that can leave frame; occlusion as information.
- Each resident gets a visual routine in at least 2 distinct windows/activities (for replay baseline).
- Warm-inside/cold-outside palette discipline (Wong Kar-wai). No rainbow candy saturation in the city — candy details stay in the warm family.
- Candy-glass window justification: interiors visible because windows are sugar-glass — diegetic, charming, functional.
- 3 depth layers: far silhouette skyline (dark, scattered tiny lit dots), main street row, foreground street details.
- Verticality exploited: multi-floor action readable at a glance.
- Fixed pixel-anchored layout, gradient-driven texture, tight animation budget.
- Demo must include the 6-frame night timeline (21:00→02:00) with window states + silhouettes changing per frame, proving the replay concept visually.
- Noir accent: exactly one flickering candy-cane streetlamp. Cozy base: steam, snow, warm pools.
- Optional but powerful: slight binocular/telescope vignette framing to sell the detective vantage.
