# The Naughty List — Research & Design Bible

> Research conducted 2026-12-10. Sources: GMTK (Mark Brown), gamedeveloper.com postmortems (Golden Idol, Obra Dinn), gamedesignskills.com environmental storytelling guide (Brandon Dolinski), behindthedraft.com character-writing, web.dev Web Audio game guide (Boris Smus), The Sexy Brutale narrative analysis (Nadia Orenes Ruiz), reddit r/gamedesign mystery-design threads, ACM paper on deceptive NPCs.
>
> **Purpose: this is the implementation contract for the polish pass. Every numbered rule below must be verifiable in the shipped game.**

---

## 1. The core problem we are solving

Detective games fail in predictable ways (r/gamedesign consensus + GMTK):

1. **Brute-forceable answers** — player guesses instead of deduces, robbing the fantasy.
2. **Pixel-hunting / moon logic** — the solution exists but the path to it is unfair.
3. **Designer-knows-best blindness** — the designer cannot un-know the answer, so difficulty is miscalibrated. Golden Idol playtested **5–7 separate times** for this reason.
4. **No feedback loop** — player forms a hypothesis, acts on it, gets no signal whether they're warm or cold, quits.
5. **Accusation with no consequence** — wrong guesses are free, so there's no tension.

Our design already addresses most of these structurally. The research below sharpens execution.

---

## 2. Rules for the deduction core (non-negotiable)

### R1. Never prompt or lead the player (GMTK "tester" rule)
- Questions during interrogation must be **generic topics** (Where were you at midnight? / What did you eat? / What are you wearing?) never leading ones ("Did YOU take the cookie?").
- No UI element may glow, pulse, or highlight the correct line of inquiry. Hotspots exist but their *meaning* is never labeled.

### R2. Brute-force must cost more than it pays
- Obra Dinn's batch-of-3 confirmation exists because individual guesses are cheap. We have **one accusation per case** — the ultimate batch. But deductions along the way need the same protection:
- The **notebook auto-logs everything**, so brute-force "re-interrogate everyone about everything" is possible but tedious; that's acceptable. What must NOT be possible: accusing everyone in sequence across cases without reading anything. → Mitigated by meta-progression (the village remembers false accusations; see §6).

### R3. Multiple independent paths to the truth (Golden Idol)
Every case must be solvable through **at least 2 of 3 independent evidence channels**:
- **Replay observation** (watching silhouettes/windows)
- **Physical evidence** (footprints/crumbs/fabric)
- **Testimony contradiction** (statement vs. replay or statement vs. evidence)

The engine's `validateCase` must verify this per case, not just overall solvability. If a case is only solvable by noticing one specific footprint, it's fragile — regenerate.

### R4. Contradictions are the lie-detector, not tells (writing research)
Hollywood lie-detection tropes (shifty eyes, stammering) are unreliable and lazy. Real detection comes from **internal contradiction**:
- The thief's lie contradicts physical evidence or replay (player-verifiable).
- The herring resident's lie is **internally consistent** with everything except the one detail they're hiding (their embarrassing secret). This is what makes "lying ≠ guilty" readable: the herring lie never contradicts the theft timeline, it contradicts only their own privacy.

### R5. "Two or fewer slots incorrect" — progress signal without answer leak
Golden Idol's brilliant compromise: tell the player *how close* they are, not *where they're wrong*. Our equivalent:
- After the player pins evidence to a suspect in the notebook, show a warmth indicator ("The case against X: strong/weak/circumstantial") computed from how many independent evidence channels actually point there. Never say WHICH channel is wrong.

---

## 3. Time-replay design (Sexy Brutale lessons)

The Sexy Brutale is the closest reference to our hourglass mechanic. What it teaches:

### R6. Repetition is the teacher
The player re-watches the same night multiple times. This is a feature: each pass, they notice something new. Design nightVisuals so that **no single viewing can absorb everything** — at least 3 simultaneous events worth watching in different houses per slot. This forces prioritization and makes the hourglass budget (4 slots) a meaningful choice.

### R7. Cues must be audible AND visible
Sexy Brutale uses sound effects audible across the mansion so players orient themselves. Our equivalent in a visual-only-or-mostly medium: **window-light changes and chimney smoke are visible at all times** in replay mode, even in houses you're not focused on. The player should be able to notice "wait, house 3's light just went out" in peripheral vision while watching house 1.

### R8. Failure must not feel like loss
In Sexy Brutale, running out of time just means re-living the day with everything you've learned. In our game, running out of hourglass charges must never block progress: the player can still accuse with incomplete information. Information is the resource, and partial information still enables a reasoned guess. (We keep this forgiving for a casual Guildmas audience.)

### R9. The map/timeline is a memory aid, not a spoiler
Sexy Brutale gives a time-map so players can verify observations. Our notebook's replay-log does the same: after watching a slot, the notebook records objective facts ("21:00 — 2 silhouettes crossed the square; house 4 light off"). This is fair because the player *earned* it by watching. Never auto-fill anything the player hasn't observed.

---

## 4. Writing the liars (character-writing research)

### R10. The thief lies with economy, the herring lies with emotion
From the deception-writing research:
- **Skilled liars (the thief)** lie as little as possible. Their lies are small, specific, and plausible. They use **misdirection and ambiguity** rather than fabrication ("I was in the kitchen" — technically true, omits when). They never volunteer extra detail. Their tone is *too consistent* — a rehearsed quality.
- **The herring resident** lies badly about their secret and truthfully about everything else. Their lie has **emotional texture**: hesitation, over-explanation, defensiveness. This contrast is what lets a thoughtful player distinguish "hiding something" from "hiding THE thing."

### R11. Every liar needs a legible motivation
- Thief motive must be **human, not evil**: hunger, loneliness, wanting to give a gift they can't afford, paying a debt. This pays off in the resolution (emotional consequence).
- Herring secret must be **embarrassing but sympathetic**: sneaking extra candy at midnight, secretly knitting gifts, practicing carols badly, eating pickled herring in secret because others find it gross. The reveal should make the player smile, not feel tricked.

### R12. Voice differentiation (5 residents, 5 voices)
Each resident's statement style must be distinguishable without names:
- **greta** (baker, house 1): warm, precise about times and measurements, uses baking metaphors.
- **noel** (house 2): hearty, tangential, self-deprecating humor.
- **carol** (house 3): formal, clipped, slightly defensive baseline.
- **frost** (house 4): dry, minimal, literal-minded, no humor.
- **tim** (house 5): young, eager, over-shares, uncertain.
Statements are generated with templates — the templates must carry these voices in their phrasing, not just their content.

### R13. The herring lie never contradicts the theft
This is the structural fairness rule. If the herring's false statement could *also* explain the theft evidence, the case is broken — the player has no way to distinguish. Engine validation must enforce: herring lie concerns only times/places orthogonal to the theft window.

---

## 5. Hint ladder (hint-system research)

### R14. Hints are opt-in, graded, and never free-auto
From hint-system research (7-stage disclosure model):
1. Stage 1: nudge attention ("Have you checked everywhere in the square?")
2. Stage 2: narrow the space ("One of the statements doesn't match what you can see in the replay.")
3. Stage 3: name the mechanism, not the answer ("Compare what Carol says about midnight with what the windows show at midnight.")
4. Never stage 4 (the answer). The game never accuses for you.

### R15. Hints live in the hourglass character, not the UI chrome
The hourglass is our narrator-device. Hints diegetically delivered through it ("The sand remembers what you may have missed…") keep tone and avoid achievement-style UI breaking the mystery mood.

### R16. Hints cost nothing but are countable
Research says hints should be free. But we can still log hint usage for the case-file epilogue ("Solved with 2 hints") as flavor, not punishment. Never gate content behind hint-free play.

---

## 6. Consequence & emotion (the ending layer)

### R17. Accusation must have irreversible emotional weight
- Correct accusation: confession scene. The thief explains *why* — the human motive (R11). Village responds with mercy, not punishment (it's a gingerbread village at Christmas; the genre is cozy-mystery). The stolen item is recovered or replaced communally.
- Wrong accusation: the accused's house window goes dark. They don't answer the door the next day. The real thief's window stays warm. The village remembers (localStorage). This is the emotional engine of consequence.

### R18. The case file epilogue (proofChain)
Every resolution shows a case-file summary: the evidence chain the player assembled, the contradictions found, hints used, slots watched. This is the "review the tape" satisfaction moment and doubles as shareable proof for Guildmas.

### R19. Designer hugs (environmental storytelling research)
Small non-mechanical details that make the village feel lived-in:
- A tiny snowman outside house 5 (tim built it; it's lopsided).
- Frost's house 4 has one window slightly ajar even in the cold.
- The candy store's missing-candy shelf has a small sign: "Back soon — G."
These cost nothing mechanically and do more for emotional engagement than any system.

---

## 7. Sensory implementation (audio/visual implementation research)

### R20. Audio palette (Web Audio, procedural, no assets)
From web.dev game-audio guide:
- **Ambient bed**: filtered noise (brown noise through lowpass) for wind, gain-modulated slowly. Loop-free because noise never repeats.
- **UI feedback**: short sine/triangle blips with exponential decay. Collecting evidence = warm major-third interval. Contradiction found = dissonant minor-second sting, very quiet.
- **Replay mode**: lower everything 6dB, add a subtle tape-like wow/flutter (LFO on playbackRate) — sells "watching the past."
- **Accusation moment**: silence everything for 500ms before the verdict sound. Silence is the strongest juice.
- **Master chain**: dynamics compressor before destination, always. Vary playbackRate ±5% on repeated sounds (footsteps, knocks) to avoid machine-gun monotony.
- Pause audio when tab hidden (page visibility API).

### R21. Visual juice for interactions
- Evidence hotspot click: brief particle puff (3-5 divs, CSS animation, removed after) + the evidence card slides into the notebook. Never just "log updated silently."
- Contradiction detection: the two contradicting items in the notebook gently pulse the same color once. This is feedback, not a hint — it only fires on items the player already connected.
- Replay mode: desaturate the scene ~30%, add a vignette, slow the snowfall. The visual mode-shift sells the mechanic before a single tutorial word.

### R22. Environmental storytelling in the scene itself
From the gamedesignskills framework — embedded storytelling type:
- The square has worn paths in the snow between specific houses (visualizes relationships: who's close to whom).
- Chimney smoke density varies by resident personality (frost barely heats; tim overheats).
- These are always-on, pre-theft details. The theft night *disrupts* one of them (a window dark that shouldn't be) — and that's the whole game, told environmentally.

---

## 8. Meta-progression (the village remembers)

### R23. localStorage persistence schema
- `nl_cases_solved`, `nl_false_accusations` (array of residentIds), `nl_unlocked_backstories`, `nl_daily_streak`, `nl_seed_history`.
- Wrongly-accused residents greet the player coldly in later cases ("…what do you want."). One line, huge payoff, nearly free.

### R24. Daily case + twist cadence
- Daily seed from date (already in engine spec). The twist case ("the night with no thief" — stolen item was lost, not stolen; everyone telling the truth; the mystery is figuring out there IS no thief) should appear as case 4-5 for returning players. It's the reward for mastering the contradiction-detection skill: the twist only lands if the player has internalized what a contradiction feels like, because here there are none.

### R25. Backstories as unlocks, not exposition
- Never front-load resident lore. Each solved case unlocks one backstory card. The player constructs the village's emotional map as a side-effect of playing detective. This is Golden Idol's "trust the player" principle applied to narrative.

---

## 9. Anti-goals (what we must NOT build)

1. **No dialogue trees.** Generic question topics only (R1). Branching dialogue is scope explosion and invites brute-force.
2. **No inventory puzzles.** Evidence is auto-collected and auto-organized. The game is deduction, not adventure-game item combination.
3. **No red highlighting of suspects.** Ever. Any UI that visually ranks suspects by suspicion leaks the answer.
4. **No fail-state that locks content.** Wrong accusation has emotional cost but never blocks replay or future cases.
5. **No more than 5 residents.** Research is clear that deduction depth comes from interconnection, not cast size. 5 residents × 6 time slots is already 30 data points per case.

---

## 10. Validation checklist for the polish pass

Run every generated case through these gates (extend `validateCase`):

- [ ] Solvable via ≥2 independent evidence channels (R3)
- [ ] Herring lie never intersects theft window (R13)
- [ ] Thief tells ≤2 lies, each small and specific (R10)
- [ ] ≥3 simultaneous watchable events in ≥2 replay slots (R6)
- [ ] Window-light changes visible in peripheral vision during replay (R7)
- [ ] Thief motive is sympathetic, stated in confession (R11)
- [ ] Herring secret is embarrassing-sympathetic, revealed in resolution (R11)
- [ ] 200-case determinism test passes; no degenerate cases (engine spec)
- [ ] First-case experience: tutorial hints exist at stage-1 level only, dismissable (R14)
- [ ] Accusation screen requires selecting evidence, not just a name — forces engagement with the chain (R2)

---

## Open questions (unresolved)

1. **Exact hourglass charge count**: 4 slots of 6 available is the current spec. Playtesting may show 5 is kinder for a casual audience. Decide after first end-to-end playtest.
2. **Twist case trigger**: fixed position (case 4-5) vs. random chance per daily seed. Fixed is more reliable for the emotional beat; random is more surprising. Lean fixed.
3. **Mobile layout for replay mode**: silhouettes may be too small on phones. May need tap-to-focus zoom on a house during replay. Verify on real device after deploy.
