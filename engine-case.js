/* ============================================================================
 * The Naughty List — Case Engine
 * ----------------------------------------------------------------------------
 * Pure procedural-generation logic for the Christmas detective game set in a
 * gingerbread village. This file NEVER touches the DOM, performs no network
 * I/O and uses no libraries. It exposes `window.NAUGHTY_ENGINE` (or
 * `globalThis.NAUGHTY_ENGINE` under Node.js) for the UI layer.
 *
 * Fairness contract: a perfect player must ALWAYS be able to identify the
 * thief with certainty. Every generated case is validated by an internal
 * solver before it is returned, and `_valid` is set true only when every
 * check passes.
 *
 * Data shapes
 * -----------
 * timeline[slotIndex][houseNumber] = { state, location }
 *   state:    'asleep' | 'awake-home' | 'out'
 *   location: null, or a place string when state === 'out'
 *   ('square' is the crime scene; everything else is flavor)
 *
 * nightVisuals[slotIndex] = { windowsLit, smoke, silhouettes }
 *   windowsLit[h] — true only when the resident of house h is awake-home
 *   smoke[h]      — true when the resident is home (awake or asleep; the
 *                   fire stays banked all night), false when they are out
 *   silhouettes   — [{ residentId, from, to }] for every resident who is out
 *
 * statements[residentId] = [{ text, veracity, tags, ... }]
 *   veracity: 'truth' | 'lie' (thief) | 'lie-innocent' (herring)
 * ==========================================================================*/
(function (root) {
  'use strict';

  var MAX_REROLLS = 30;

  /* ------------------------------------------------------------------ *
   * 1. The world — fixed
   * ------------------------------------------------------------------ */

  var RESIDENTS = [
    { id: 'greta', name: 'Baker Greta',       house: 1, shoeSize: 38, snack: 'gingerbread',     fabric: 'blue-wool',    persona: 'warm, flour-dusted, night owl kneading dough' },
    { id: 'noel',  name: 'Toymaker Noel',     house: 2, shoeSize: 44, snack: 'candied nuts',    fabric: 'red-plaid',    persona: 'kind, half-blind toymaker, early sleeper' },
    { id: 'carol', name: 'Carol the Singer',  house: 3, shoeSize: 36, snack: 'peppermint',      fabric: 'green-velvet', persona: 'dramatic singer, out caroling late' },
    { id: 'frost', name: 'Elder Frost',       house: 4, shoeSize: 42, snack: 'pickled herring', fabric: 'grey-felt',    persona: 'grumpy village elder, suspicious of everyone' },
    { id: 'tim',   name: 'Little Tim',        house: 5, shoeSize: 30, snack: 'sugarplums',      fabric: 'patchwork',    persona: 'mischievous kid, sneaks snacks at midnight' }
  ];

  var SLOT_HOURS = [21, 22, 23, 0, 1, 2];
  var SLOT_COUNT = 6;
  var EVIDENCE_TYPES = ['footprints', 'crumbs', 'fabric'];
  var SCENE_LOCATION = 'square';

  var FABRIC_LABEL = {
    'blue-wool': 'blue wool',
    'red-plaid': 'red plaid',
    'green-velvet': 'green velvet',
    'grey-felt': 'grey felt',
    'patchwork': 'patched homespun'
  };

  /* ------------------------------------------------------------------ *
   * 2. Written content — motives, herring secrets
   * ------------------------------------------------------------------ */

  var MOTIVES = {
    greta: [
      'Jealousy — her gingerbread never wins the village contest, and for one foolish night she wanted every present in the sack to be hers to judge.',
      'Desperation — her bakery is failing, and she told herself the gifts would only be borrowed until spring. She was wrong to believe it.'
    ],
    noel: [
      'Loneliness — the toys he makes leave with other people\'s children every year. He only wanted the gifts in his workshop one night, to feel needed again.',
      'A misunderstanding — he truly believed the sack held broken toys sent back for repair, and he meant to mend every one before morning.'
    ],
    carol: [
      'A bet with the traveling minstrels — they swore she wouldn\'t dare, and Carol has never once let a dare pass her by. She regrets the price now.',
      'Pride — she wanted one legendary midnight verse about "the singer who outran Santa" before her voice grows old. Foolish, foolish vanity.'
    ],
    frost: [
      'Bitterness — he believes the village forgot HIM this year, the way they forget every year, and he wanted someone else to feel that emptiness for once.',
      'A misguided lesson — he only meant to hide the sack until dawn, to teach the village not to take its blessings for granted. It went too far.'
    ],
    tim: [
      'A dare from the miller\'s boys — but he only meant to peek inside one gift, honestly. Then the sack was so light, and the night so quiet...',
      'Curiosity that got away from him — he wanted to know what Santa had wrapped this year. Just one peek. Then another. Then it was too late.'
    ]
  };

  var HERRING_SECRETS = {
    greta: [
      'Greta slips to the bakery in the small hours to bake a surprise birthday loaf for Little Tim — a secret she guards with her life, because the whole village would coo about it for a month.',
      'Greta secretly delivers warm bread to the widow on Mill Lane, and she would rather be suspected of anything than have her charity known.'
    ],
    noel: [
      'Noel sneaks to his dark workshop in the night to finish a carved wooden train — his own gift for the sack, which Santa never thought to ask him for.',
      'Noel walks out to the old oak on the far hill to talk to his late wife, as he has done every winter since she passed. He tells no one.'
    ],
    carol: [
      'Carol secretly practices a tender solo she is far too shy to sing in front of anyone — the dramatic diva of the village, afraid of a simple love song.',
      'Carol slips away to leave a small wreath on the old bridge where her mother once taught her to sing. She has never told a soul.'
    ],
    frost: [
      'Frost sleepwalks toward the village bell, a habit from his years as bellkeeper that his legs never forgot — he wakes at his own door with snow in his boots and no explanation he is willing to give.',
      'Frost, who growls at every child by day, secretly leaves peppermints on doorsteps in the dead of night. Being caught would ruin forty years of reputation.'
    ],
    tim: [
      'Tim sneaks out to the candy store to pinch sugarplums — his own favorite — a habit he knows is naughty and cannot quite stop.',
      'Tim sneaks out to the frozen pond to skate by moonlight, strictly forbidden since the ice cracked last year. The moonlit ice is worth it. Probably.'
    ]
  };

  /* Per-secret evidence + outing tables, keyed by resident id then secret
   * index. ev.type: which scene-evidence type the herring partially
   * imitates — always with the HERRING's own profile value, never the
   * thief's, and always at a location away from the scene itself.
   * Frost's bell secret is dynamic ('bell'): the slots are chosen at
   * generation time so they never overlap the thief's own out-slots.    */
  var HERRING_EVIDENCE = {
    greta: [
      { type: 'crumbs',     location: 'the bakery back door',  slots: [1, 2], outings: [{ from: 1, to: 2, loc: 'the bakery' }] },
      { type: 'footprints', location: 'the mill lane gate',    slots: [0, 1], outings: [{ from: 0, to: 1, loc: 'mill lane' }] }
    ],
    noel: [
      { type: 'fabric',     location: 'the workshop door',     slots: [4, 5], outings: [{ from: 4, to: 5, loc: 'his workshop' }] },
      { type: 'footprints', location: 'the old oak hill',      slots: [2, 3], outings: [{ from: 2, to: 3, loc: 'the old oak hill' }] }
    ],
    carol: [
      { type: 'fabric',     location: 'the bakery eaves',      slots: [2, 3], outings: [{ from: 2, to: 3, loc: 'the bakery eaves' }] },
      { type: 'crumbs',     location: 'the old bridge',        slots: [4, 5], outings: [{ from: 4, to: 5, loc: 'the old bridge' }] }
    ],
    frost: [
      { type: 'footprints', location: 'the lane by the bell',  slots: 'bell', outings: 'bell' },
      { type: 'crumbs',     location: 'the lane doorsteps',    slots: [3, 4], outings: [{ from: 3, to: 4, loc: 'the lane doorsteps' }] }
    ],
    tim: [
      { type: 'crumbs',     location: 'near the candy store',  slots: [2, 3], outings: [{ from: 2, to: 3, loc: 'the candy store' }] },
      { type: 'footprints', location: 'the frozen pond',       slots: [3, 4], outings: [{ from: 3, to: 4, loc: 'the frozen pond' }] }
    ]
  };

  /* Candidate slot-pairs for Frost's sleepwalking bell secret. The first
   * option that does not collide with the thief's out-slots is used.
   * (The thief is out in at most 2 consecutive slots, so at least one of
   * these three spread pairs is always clear.)                          */
  var BELL_OPTIONS = [
    { slots: [2, 3], outings: [{ from: 2, to: 3, loc: 'square' }] },
    { slots: [0, 1], outings: [{ from: 0, to: 1, loc: 'square' }] },
    { slots: [3, 4], outings: [{ from: 3, to: 4, loc: 'square' }] }
  ];

  /* ------------------------------------------------------------------ *
   * 3. Seeded RNG (mulberry32) + stable string hashing
   * ------------------------------------------------------------------ */

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* FNV-1a string hash -> uint32, stable across platforms and runs.
   * Used to pick written-content variants deterministically from the
   * case seed, so re-rolling inner parameters never rewrites prose.   */
  function hashString(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function detPick(key, variants) {
    return variants[hashString(key) % variants.length];
  }

  function pickIndex(rng, len) {
    return Math.floor(rng() * len);
  }

  function pickUniform(rng, arr) {
    return arr[pickIndex(rng, arr.length)];
  }

  function shuffleInPlace(rng, arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  /* ------------------------------------------------------------------ *
   * 4. Small world helpers
   * ------------------------------------------------------------------ */

  function residentById(id) {
    for (var i = 0; i < RESIDENTS.length; i++) {
      if (RESIDENTS[i].id === id) return RESIDENTS[i];
    }
    return null;
  }

  function residentIdAtHouse(house) {
    for (var i = 0; i < RESIDENTS.length; i++) {
      if (RESIDENTS[i].house === house) return RESIDENTS[i].id;
    }
    return null;
  }

  function cellOut(loc) {
    return { state: 'out', location: loc };
  }
  function cellAsleep() {
    return { state: 'asleep', location: null };
  }
  function cellAwake() {
    return { state: 'awake-home', location: null };
  }
  function isOut(cell) {
    return cell !== null && typeof cell === 'object' && cell.state === 'out';
  }

  function fmtHour(slotIdx) {
    return SLOT_HOURS[slotIdx] + ':00';
  }
  function fmtHourAfter(slotIdx) {
    return (SLOT_HOURS[slotIdx] + 1) + ':00';
  }

  function slotOverlaps(a, b) {
    for (var i = 0; i < a.length; i++) if (b.indexOf(a[i]) !== -1) return true;
    return false;
  }

  /* ------------------------------------------------------------------ *
   * 5. Timeline generation
   * ------------------------------------------------------------------ */

  function basePattern(rng, id) {
    var s, i;
    if (id === 'greta') {
      /* Night owl: kneading late, usually asleep after 1:00. */
      s = [];
      for (i = 0; i < SLOT_COUNT; i++) {
        if (i <= 2) s.push(rng() < 0.85 ? cellAwake() : cellAsleep());
        else if (i === 3) s.push(rng() < 0.4 ? cellAwake() : cellAsleep());
        else s.push(cellAsleep());
      }
      return s;
    }
    if (id === 'noel') {
      /* Early sleeper, sometimes pottering past nine. */
      s = [];
      for (i = 0; i < SLOT_COUNT; i++) {
        if (i === 0) s.push(rng() < 0.75 ? cellAwake() : cellAsleep());
        else s.push(cellAsleep());
      }
      return s;
    }
    if (id === 'carol') {
      /* Out caroling for one contiguous evening block, home by 1:00. */
      s = [];
      var len = rng() < 0.7 ? 2 : 3;
      var latestStart = 4 - len;
      var start = pickIndex(rng, latestStart + 1);
      for (i = 0; i < SLOT_COUNT; i++) {
        if (i >= start && i < start + len) {
          s.push(cellOut(pickUniform(rng, [
            'caroling on the lane',
            'caroling by the square edge',
            'caroling under the bakery eaves'
          ])));
        } else if (i < start) {
          s.push(rng() < 0.6 ? cellAwake() : cellAsleep());
        } else {
          s.push(cellAsleep());
        }
      }
      return s;
    }
    if (id === 'frost') {
      /* Brief early pipe, then asleep like a sensible person. */
      s = [];
      for (i = 0; i < SLOT_COUNT; i++) {
        if (i <= 1) s.push(rng() < 0.4 ? cellAwake() : cellAsleep());
        else s.push(cellAsleep());
      }
      return s;
    }
    /* tim — early sleeper with an occasional innocent midnight wander. */
    s = [];
    for (i = 0; i < SLOT_COUNT; i++) {
      if (i === 0) s.push(rng() < 0.5 ? cellAwake() : cellAsleep());
      else s.push(cellAsleep());
    }
    if (rng() < 0.3) {
      var w = 2 + pickIndex(rng, 3); /* slots 2..4 */
      s[w] = cellOut(pickUniform(rng, ['the frozen pond edge', 'the candy store window', 'the lane']));
    }
    return s;
  }

  /* Applies the thief's excursion onto their otherwise-normal night.
   * Normal habits are KEPT — the thief tries to look perfectly ordinary
   * except for the 1-2 slots of the excursion itself.                 */
  function applyThiefExcursion(pattern, theftSlot, variant, escortHouse) {
    var p = pattern.slice();
    if (variant === 2 && theftSlot - 1 >= 0) {
      p[theftSlot - 1] = cellOut('the lane near house ' + escortHouse);
    }
    p[theftSlot] = cellOut(SCENE_LOCATION);
    if (variant === 1 && theftSlot + 1 < SLOT_COUNT) {
      p[theftSlot + 1] = cellOut('the lane near house ' + escortHouse);
    }
    return p;
  }

  function thiefOutSlots(theftSlot, variant) {
    var slots = [theftSlot];
    if (variant === 1 && theftSlot + 1 < SLOT_COUNT) slots.push(theftSlot + 1);
    if (variant === 2 && theftSlot - 1 >= 0) slots.push(theftSlot - 1);
    return slots;
  }

  /* ------------------------------------------------------------------ *
   * 6. nightVisuals — replay-ready, no further logic needed downstream
   * ------------------------------------------------------------------ */

  function buildVisuals(timeline) {
    var slots = [];
    for (var s = 0; s < SLOT_COUNT; s++) {
      var windowsLit = {};
      var smoke = {};
      var silhouettes = [];
      for (var h = 1; h <= 5; h++) {
        var cell = timeline[s][h];
        windowsLit[h] = (cell.state === 'awake-home');
        smoke[h] = (cell.state !== 'out');
        if (cell.state === 'out') {
          silhouettes.push({ residentId: residentIdAtHouse(h), from: h, to: cell.location });
        }
      }
      slots.push({ windowsLit: windowsLit, smoke: smoke, silhouettes: silhouettes });
    }
    return slots;
  }

  /* ------------------------------------------------------------------ *
   * 7. Statement generation
   * ------------------------------------------------------------------ */

  function truthStmt(text, tags) {
    return { text: text, veracity: 'truth', tags: tags || [] };
  }
  function lieStmt(text, tags) {
    return { text: text, veracity: 'lie', tags: tags || [] };
  }
  function lieInnocentStmt(text, tags) {
    return { text: text, veracity: 'lie-innocent', tags: tags || [] };
  }

  function stateDuring(timeline, house, a, b) {
    var states = [];
    for (var s = a; s <= b; s++) states.push(timeline[s][house]);
    return states;
  }
  function allAsleep(states) {
    for (var i = 0; i < states.length; i++) if (states[i].state !== 'asleep') return false;
    return true;
  }
  function allAwakeHome(states) {
    for (var i = 0; i < states.length; i++) if (states[i].state !== 'awake-home') return false;
    return true;
  }

  /* Honest first-person description of what the resident did between
   * slots a..b inclusive. ALWAYS truthful — built from the real timeline.
   * Never use this for slots covering the thief's excursion.           */
  function firstPersonAlibi(r, timeline, coverA, coverB, seedKey) {
    var states = stateDuring(timeline, r.house, coverA, coverB);
    var span = fmtHour(coverA) + ' and ' + fmtHourAfter(coverB);
    var key = seedKey + '|' + r.id + '|alibi|' + coverA + '|' + coverB;

    var allA = allAsleep(states);
    var allH = allAwakeHome(states);
    var variants;

    if (allA || allH) {
      var asleep = allA;
      if (r.id === 'greta') {
        variants = asleep ? [
          'Honestly? Between ' + span + ' I was dead asleep in my bed upstairs. Even bakers have to sleep sometime, though my knees complain about it.',
          'I was asleep between ' + span + ', dear. Stone asleep. The only thing I kneaded was my pillow.'
        ] : [
          'Between ' + span + ' I was right here at my kneading table, flour up to my elbows. Dough doesn\'t wait for anyone, not even Santa.',
          'Home and baking between ' + span + ', as always. You could set the village clock by my oven, love.'
        ];
      } else if (r.id === 'noel') {
        variants = asleep ? [
          'Between ' + span + ' I was asleep, same as always. These old eyes are no good past nine o\'clock — never have been.',
          'Fast asleep between ' + span + '. I keep early hours. The toys don\'t carve themselves, but they don\'t carve at night either.'
        ] : [
          'I was home between ' + span + ', pottering about the workshop side of the house. Can\'t sleep sometimes, so I sit with the wood shavings.',
          'Home between ' + span + ', though wide awake. I was polishing a wooden duck, if you must know.'
        ];
      } else if (r.id === 'carol') {
        variants = asleep ? [
          'Between ' + span + ' I was ASLEEP, darling. Even a voice like mine must rest — beauty sleep is not optional at my level of artistry.',
          'Asleep between ' + span + '! The stage of the village square would simply have to wait for morning.'
        ] : [
          'I was home between ' + span + ', resting my voice with honey tea. A singer\'s instrument is sacred, you know.',
          'Home between ' + span + ', wrapped in my shawl, humming scales so quietly even the mice leaned in.'
        ];
      } else if (r.id === 'frost') {
        variants = asleep ? [
          'Asleep. Between ' + span + '. In bed like any sensible person. Next question.',
          'I was asleep between ' + span + '. Unlike some in this village, I keep proper hours.'
        ] : [
          'Home between ' + span + '. Awake, worse luck. Sat by my own fire with my own pipe minding my own business.',
          'I was home and awake between ' + span + '. Someone has to keep an eye on this village while it sleeps.'
        ];
      } else {
        variants = asleep ? [
          'Between ' + span + ' I was asleep, cross my heart! I\'m just a kid, kids need sleep, everyone says so.',
          'Sleeping between ' + span + ', honest! Mum even checked on me. Well. She would have. If she\'d been awake.'
        ] : [
          'Between ' + span + ' I was home, wide awake, reading my adventure annual under the blanket. Not a crime, is it?',
          'Home between ' + span + ' — I couldn\'t sleep so I counted sugarplums in my head till I nearly starved.'
        ];
      }
      return [detPick(key, variants)];
    }

    /* Mixed slots — honest slot-by-slot account. */
    var parts = [];
    for (var s = coverA; s <= coverB; s++) {
      var cell = timeline[s][r.house];
      var hr = fmtHour(s);
      if (cell.state === 'asleep') parts.push('asleep at ' + hr);
      else if (cell.state === 'awake-home') parts.push('home awake at ' + hr);
      else parts.push('out at ' + hr + ' — ' + cell.location);
    }
    var desc = parts.join(', ');
    var mkey = seedKey + '|' + r.id + '|mixed|' + coverA + '|' + coverB;
    var mv;
    if (r.id === 'greta') {
      mv = [
        'Let me think, love — I was ' + desc + '. A baker\'s night is never one thing start to finish.',
        'Truthfully? I was ' + desc + '. I\'d never hear the end of it from the dough otherwise.'
      ];
    } else if (r.id === 'noel') {
      mv = [
        'As best as these old eyes remember, I was ' + desc + '. My nights are quiet ones.',
        'I was ' + desc + ', near as I can recollect. Nothing exciting ever happens in a toymaker\'s night.'
      ];
    } else if (r.id === 'carol') {
      mv = [
        'Darling, my night was a PERFORMANCE in acts: I was ' + desc + '. Even my rest has structure.',
        'I was ' + desc + ' — the evening simply demanded variety of me.'
      ];
    } else if (r.id === 'frost') {
      mv = [
        'I was ' + desc + '. Write it down exactly like that, and don\'t twist it.',
        'Hmph. I was ' + desc + '. That\'s the whole of it.'
      ];
    } else {
      mv = [
        'Umm, let me think — I was ' + desc + '. Well. MOSTLY asleep. That\'s the honest truth, cross my heart!',
        'I was ' + desc + '! And before you ask, yes, I know I\'m not supposed to be out that late. Sorry. Sort of.'
      ];
    }
    return [detPick(mkey, mv)];
  }

  /* Truthful neighbor sightings of Carol out caroling. At most one per
   * witness. Returns [{ witness, slot, text }].                        */
  function sightingsOfCarol(timeline, thiefId, herringId, seedKey) {
    var out = [];
    var used = {};
    var carolHouse = 3;
    for (var s = 0; s < SLOT_COUNT; s++) {
      var cell = timeline[s][carolHouse];
      if (!isOut(cell) || !/caroling/.test(cell.location)) continue;
      for (var h = 1; h <= 5; h++) {
        if (h === carolHouse || Math.abs(h - carolHouse) !== 1) continue;
        var witnessId = residentIdAtHouse(h);
        if (!witnessId || witnessId === thiefId || witnessId === herringId) continue;
        if (used[witnessId]) continue;
        if (timeline[s][h].state !== 'awake-home') continue;
        out.push({ witness: witnessId, slot: s, text: sightingText(witnessId, s, seedKey) });
        used[witnessId] = true;
        break;
      }
    }
    return out;
  }

  function sightingText(witnessId, slot, seedKey) {
    var hr = fmtHour(slot);
    var key = seedKey + '|sight|' + witnessId + '|' + slot;
    var variants;
    if (witnessId === 'noel') {
      variants = [
        'I did hear Carol singing passing my window around ' + hr + ' — even with these old ears you can\'t mistake that voice, and I mean that kindly.',
        'Carol went by singing near ' + hr + '. I may be half-blind, but there is nothing wrong with my hearing, worse luck some nights.'
      ];
    } else if (witnessId === 'frost') {
      variants = [
        'Carol was out caterwauling — fine, CAROLING — past my window around ' + hr + '. Loud enough to wake the herring in the barrel.',
        'Heard the singer woman at ' + hr + ', yes. The whole lane heard her. Ask anyone with ears.'
      ];
    } else if (witnessId === 'greta') {
      variants = [
        'Oh, I heard Carol go past about ' + hr + ', singing fit to lift the roof off. Lovely voice, though my loaves do jump.',
        'Carol was out singing around ' + hr + ', love — she passed right under my window, brave as brass.'
      ];
    } else {
      variants = [
        'I heard Carol singing at like ' + hr + '! You can hear her from ANYWHERE. She\'s brilliant. Don\'t tell her I said that.',
        'Carol went past at ' + hr + ' singing SO loud. I pretended to be asleep but honestly everyone was awake for that.'
      ];
    }
    return detPick(key, variants);
  }

  function reactionStatement(r, seedKey) {
    var key = seedKey + '|react|' + r.id;
    var variants;
    if (r.id === 'greta') {
      variants = [
        'Santa\'s sack, stolen — in OUR village? Whoever did it must be hurting something fierce, love. People don\'t do this when their hearts are full.',
        'I keep thinking about the children\'s faces when they hear. Whoever took that sack, I hope they couldn\'t sleep either.'
      ];
    } else if (r.id === 'noel') {
      variants = [
        'I keep turning it over in my mind. Every gift in that sack was made for somebody. Whoever took it took the somebodies too.',
        'It\'s a sad business. I\'ve made toys for forty years and I can\'t imagine wanting one back that badly. Not even lonely as I am.'
      ];
    } else if (r.id === 'carol') {
      variants = [
        'STOLEN?! On the night of MY caroling?! The scandal of it — darling, the DRAMA — no no, it\'s awful, truly. The poor children.',
        'Whoever did this has no MUSIC in their soul. A person with music could never. I shall write a ballad about it — a sad one.'
      ];
    } else if (r.id === 'frost') {
      variants = [
        'Bah. I\'ve said for years this village trusts too easy. Locks exist for a reason. Now perhaps you\'ll listen.',
        'Doesn\'t surprise me. Nothing about this village surprises me anymore. Find who did it and be quick about it.'
      ];
    } else {
      variants = [
        'Everyone\'s acting like the village is ENDING. It\'s just a sack! ...Sorry. I know it isn\'t just a sack. Can I help look?',
        'I didn\'t do it! What? Nobody even asked me yet — well, they LOOKED like they were going to ask.'
      ];
    }
    return detPick(key, variants);
  }

  /* Honest suspicion/opinion — texture, never a factual claim. */
  function suspicionStatement(r, targetName, seedKey) {
    var key = seedKey + '|susp|' + r.id;
    var variants;
    if (r.id === 'greta') {
      variants = [
        'I don\'t like pointing fingers, love, but ' + targetName + ' has been acting oddly all week. Jumpy as a cat near water.',
        'If you ask me — and nobody ever does — I\'d keep an eye on ' + targetName + '. Something\'s not sitting right there.'
      ];
    } else if (r.id === 'noel') {
      variants = [
        'I don\'t suspect anyone, truly. But ' + targetName + ' did seem restless lately. Then again, so do we all, come winter.',
        'My eyes are poor but my instincts aren\'t bad, and they keep drifting toward ' + targetName + '. I hope I\'m wrong.'
      ];
    } else if (r.id === 'carol') {
      variants = [
        'Darling, I hate to say it — no I don\'t, I LOVE to say it — ' + targetName + ' is hiding something. I can SMELL secrets, me.',
        'If this were an opera, and everything is an opera, ' + targetName + ' would be the one with the guilty aria.'
      ];
    } else if (r.id === 'frost') {
      variants = [
        targetName + '. That\'s who I\'d look at. I look at everyone, but I\'d look at ' + targetName + ' twice.',
        'Don\'t trust any of them. Especially don\'t trust ' + targetName + '. There, I\'ve said my piece.'
      ];
    } else {
      variants = [
        'I bet it was ' + targetName + '! ...Okay I don\'t actually bet that. But it WOULD be dramatic, right?',
        'Everyone suspects ME because I\'m small and fast. Well, maybe it was ' + targetName + '! Did anyone think of THAT?'
      ];
    }
    return detPick(key, variants);
  }

  /* The thief's mandatory direct lie about the theft slot. */
  function thiefDirectLie(r, theftSlot, seedKey) {
    var hr = fmtHour(theftSlot);
    var key = seedKey + '|lie|' + r.id;
    var variants;
    if (r.id === 'greta') {
      variants = [
        'At ' + hr + '? Asleep in my bed, love, and I never stirred till morning. You know how the baking tires me out.',
        'Oh, I was dead to the world at ' + hr + ', dear. Out cold. Ask anyone — well, there\'s no one to ask, but it\'s true.'
      ];
    } else if (r.id === 'noel') {
      variants = [
        'At ' + hr + ' I was sound asleep, same as every night. These old bones are in bed long before that hour.',
        'Asleep at ' + hr + '? Oh yes. I sleep like a carved log, always have. Never left my bed the whole night through.'
      ];
    } else if (r.id === 'carol') {
      variants = [
        'At ' + hr + ' I was HOME, darling — asleep, resting the instrument. A diva does NOT wander the night like a common alleycat.',
        'Home and in bed at ' + hr + '! My beauty sleep is sacred. I would never, EVER gallivant about at such an hour.'
      ];
    } else if (r.id === 'frost') {
      variants = [
        'Asleep at ' + hr + '. In my own bed. Same as every night for forty years. Anyone says otherwise is a liar.',
        'I was in bed asleep at ' + hr + ', and I don\'t care who asks. I don\'t skulk. Skulking is for other people.'
      ];
    } else {
      variants = [
        'At ' + hr + ' I was totally asleep! Dead asleep! You can even ask — well, no one saw me, but I PROMISE I was asleep.',
        'Me? At ' + hr + '? In bed, snoring! Kids my age can\'t even stay awake that late, everyone knows that.'
      ];
    }
    return detPick(key, variants);
  }

  /* Optional reinforcing lie — claims never to have gone out all night.
   * Always contradicted by the replay (silhouette during the excursion). */
  function thiefReinforcingLie(r, seedKey) {
    var key = seedKey + '|lie2|' + r.id;
    var variants;
    if (r.id === 'greta') {
      variants = [
        'I didn\'t set one foot outside my door all night, love. Not one. My flour-dusted boots never left the mat.',
        'The whole night through I never went out — why would I? Everything I need is in my kitchen.'
      ];
    } else if (r.id === 'noel') {
      variants = [
        'I never leave the house at night — my eyes, you see. I couldn\'t find the square in the dark if my life depended on it.',
        'Outside? Me? Never after dark. I haven\'t been out past nine in twenty years.'
      ];
    } else if (r.id === 'carol') {
      variants = [
        'I did not step OUTSIDE once all night, darling. Once I am home, I am HOME. The stage calls, but so does the eiderdown.',
        'Out in the cold? At night? Without an audience? Certainly not. I was within my own four walls the entire evening.'
      ];
    } else if (r.id === 'frost') {
      variants = [
        'Never went out. Not once. I keep my door shut and my business my own — unlike some I could name.',
        'I didn\'t leave this house all night. Whoever says they saw me outside is blind, drunk, or lying.'
      ];
    } else {
      variants = [
        'I never went outside at ALL that night! Not even once! Why would I, it\'s freezing!',
        'Me, outside? Nuh-uh. I\'m scared of the dark. Well — not SCARED. But I didn\'t go out.'
      ];
    }
    return detPick(key, variants);
  }

  /* The herring's single innocent lie, covering only the secret outing. */
  function herringLie(r, coverA, coverB, seedKey) {
    var span = coverA === coverB ? fmtHour(coverA)
      : fmtHour(coverA) + ' and ' + fmtHour(coverB);
    var key = seedKey + '|hlie|' + r.id;
    var variants;
    if (r.id === 'greta') {
      variants = [
        'Around ' + span + '? Asleep, love. Fast asleep in my own bed, not a toe out from under the quilt.',
        'Oh, I never left my bed all night — certainly not near ' + span + '. Sleeping like a lump of dough, I was.'
      ];
    } else if (r.id === 'noel') {
      variants = [
        'At ' + span + ' I was asleep, of course. I sleep the whole night through, always have. Never stir once.',
        'In bed asleep at ' + span + ', same as every hour that night. These old eyes demand it.'
      ];
    } else if (r.id === 'carol') {
      variants = [
        'At ' + span + '? HOME, darling, home and resting. I certainly wasn\'t lurking about anywhere — what a notion.',
        'I was in my house at ' + span + ', fast asleep. Where else would a star be at such an hour?'
      ];
    } else if (r.id === 'frost') {
      variants = [
        'Asleep at ' + span + '. Like every night. I don\'t go wandering — wandering is for the guilty.',
        'In bed at ' + span + '. All night, in fact. I\'ve nothing to hide and nowhere to be.'
      ];
    } else {
      variants = [
        'At ' + span + ' I was asleep! Totally, completely asleep. I didn\'t go ANYWHERE. Why does everyone keep asking?',
        'Me? ' + span + '? In bed! Snoring! I never even woke up once the whole entire night.'
      ];
    }
    return detPick(key, variants);
  }

  /* Truthful silhouette sighting of the thief, when an innocent neighbor
   * is awake-home adjacent to the thief's house during the theft slot. */
  /* The thief's honest-window statement must not contradict the reinforcing
   * lie ("never went out all night") — so when that lie exists, the honest
   * line is only safe if the thief was never innocently out (e.g. carol
   * caroling before the theft). Returns the filtered lines.            */
  function honestAlibiForThief(r, timeline, run, seedKey, hasReinforcingLie) {
    /* scan the whole night for innocent outings */
    var innocentOuting = false;
    for (var s = 0; s < SLOT_COUNT; s++) {
      var cell = timeline[s][r.house];
      if (isOut(cell) && cell.location !== SCENE_LOCATION &&
          cell.location.indexOf('the lane near house') !== 0) {
        innocentOuting = true;
        break;
      }
    }
    if (innocentOuting && hasReinforcingLie) return [];
    return firstPersonAlibi(r, timeline, run[0], run[1], seedKey);
  }

  function thiefObservation(observer, timeline, theftSlot, thief, seedKey) {
    if (Math.abs(observer.house - thief.house) > 1) return null;
    if (timeline[theftSlot][observer.house].state !== 'awake-home') return null;
    var hr = fmtHour(theftSlot);
    var key = seedKey + '|obs|' + observer.id;
    var variants;
    if (observer.id === 'greta') {
      variants = [
        'I did think I saw a shape moving on the lane around ' + hr + ', love — but the snow was falling and I was half asleep over the dough. I couldn\'t swear who it was.',
        'There was someone out on the lane near ' + hr + ', I\'m sure of that much. A shadow between the houses. Whose shadow, I couldn\'t tell you.'
      ];
    } else if (observer.id === 'noel') {
      variants = [
        'My eyes being what they are, I can only say I saw a blur pass my window around ' + hr + '. A person-shaped blur, mind. More than that I cannot honestly claim.',
        'Something moved outside near ' + hr + ' — a silhouette, I think. With these eyes it might as easily have been a walking pine tree, but I don\'t believe it was a pine tree.'
      ];
    } else if (observer.id === 'carol') {
      variants = [
        'I saw a FIGURE, darling — slinking, positively SLINKING past the houses at ' + hr + '. Whoever it was, they did not want to be seen. Dramatic? Yes. True? Also yes.',
        'Around ' + hr + ' there was someone creeping along the lane. I know creeping when I see it — the stage teaches you these things.'
      ];
    } else if (observer.id === 'frost') {
      variants = [
        'Someone was out on the lane at ' + hr + '. Saw them with my own eyes, which unlike most things in this village still work properly. Couldn\'t tell you who — it was dark and they kept their head down.',
        'Aye, I saw movement out there around ' + hr + '. One person, keeping low. Make of that what you will.'
      ];
    } else {
      variants = [
        'I totally saw someone sneaking around at ' + hr + '! A real sneaky sneak! I don\'t know who it was though. It was dark and they were far away. But I SAW them.',
        'There was somebody outside around ' + hr + ', cross my heart. A shadow person! I nearly hid under the blanket.'
      ];
    }
    return detPick(key, variants);
  }

  /* Find the longest run of consecutive slots where the resident is NOT
   * out, and return up to `len` of them as [start, end]. Used to give the
   * thief an honest alibi window that never touches their excursion.   */
  function longestHonestRun(timeline, house) {
    var bestStart = 0, bestLen = 0, curStart = 0, curLen = 0;
    for (var s = 0; s < SLOT_COUNT; s++) {
      if (timeline[s][house].state !== 'out') {
        if (curLen === 0) curStart = s;
        curLen++;
        if (curLen > bestLen) { bestLen = curLen; bestStart = curStart; }
      } else {
        curLen = 0;
      }
    }
    if (bestLen === 0) return null;
    var end = bestStart + Math.min(bestLen, 2) - 1;
    return [bestStart, end];
  }

  /* ------------------------------------------------------------------ *
   * 8. Evidence construction
   * ------------------------------------------------------------------ */

  function profileValue(resident, type) {
    if (type === 'footprints') return resident.shoeSize;
    if (type === 'crumbs') return resident.snack;
    return resident.fabric;
  }

  function buildSceneEvidence(thief, theftSlot) {
    return [
      {
        type: 'footprints',
        description: 'Footprints in the snow, size ' + thief.shoeSize + ', leading up to the sack stand and away again.',
        matches: thief.id, value: thief.shoeSize,
        location: 'the square', slot: theftSlot, scene: true
      },
      {
        type: 'crumbs',
        description: 'Scattered ' + thief.snack + ' crumbs dropped right where the sack stood.',
        matches: thief.id, value: thief.snack,
        location: 'the square', slot: theftSlot, scene: true
      },
      {
        type: 'fabric',
        description: 'A torn scrap of ' + (FABRIC_LABEL[thief.fabric] || thief.fabric) + ' caught on a nail of the sack stand.',
        matches: thief.id, value: thief.fabric,
        location: 'the square', slot: theftSlot, scene: true
      }
    ];
  }

  function buildHerringEvidence(herring, evType, location, slot) {
    var value = profileValue(herring, evType);
    var noun = evType === 'footprints' ? 'Footprints in the snow, size ' + value
             : evType === 'crumbs' ? 'A sprinkle of ' + value + ' crumbs'
             : 'A snagged thread of ' + (FABRIC_LABEL[value] || value);
    return {
      type: evType,
      description: noun + ' — found at ' + location + ', away from the square.',
      matches: herring.id, value: value,
      location: location, slot: slot, scene: false
    };
  }

  /* ------------------------------------------------------------------ *
   * 9. Solver + validator
   * ------------------------------------------------------------------ */

  /* Value-based scene evidence match counts: for each resident, how many
   * of the three scene evidence types match THEIR profile value. The
   * ideal player reasons from values, not hidden attributions.         */
  function sceneValueMatchCounts(caseObj) {
    var counts = {};
    var i, e;
    for (i = 0; i < RESIDENTS.length; i++) counts[RESIDENTS[i].id] = 0;
    var sceneTypes = {};
    for (i = 0; i < caseObj.evidence.length; i++) {
      e = caseObj.evidence[i];
      if (!e.scene) continue;
      if (sceneTypes[e.type]) continue;
      sceneTypes[e.type] = true;
      for (var j = 0; j < RESIDENTS.length; j++) {
        if (profileValue(RESIDENTS[j], e.type) === e.value) {
          counts[RESIDENTS[j].id]++;
        }
      }
    }
    return counts;
  }

  /* Simulate the perfect player: a suspect is fully consistent with being
   * the thief iff (a) all three scene evidence types match their profile
   * values AND (b) they have a lie covering the theft slot that the
   * visual timeline contradicts (they were provably out).              */
  function solverCandidates(caseObj) {
    var counts = sceneValueMatchCounts(caseObj);
    var theftSlot = caseObj.solution.theftSlot;
    var out = [];
    for (var i = 0; i < RESIDENTS.length; i++) {
      var r = RESIDENTS[i];
      if (counts[r.id] !== EVIDENCE_TYPES.length) continue;
      var outAtTheft = isOut(caseObj.timeline[theftSlot][r.house]);
      var hasCoveringLie = false;
      var stmts = caseObj.statements[r.id] || [];
      for (var j = 0; j < stmts.length; j++) {
        if (stmts[j].veracity === 'lie' && stmts[j].coversTheftSlot === true) {
          hasCoveringLie = true;
          break;
        }
      }
      if (outAtTheft && hasCoveringLie) out.push(r.id);
    }
    return out;
  }

  function validateCase(caseObj) {
    var problems = [];
    var i, j, s, h;

    if (!caseObj || typeof caseObj !== 'object') {
      return { ok: false, problems: ['case object missing'] };
    }

    var thief = residentById(caseObj.thief);
    if (!thief) problems.push('thief is not a valid resident id');
    var herringId = caseObj.herringSecret && caseObj.herringSecret.residentId;
    var herring = residentById(herringId);
    if (!herring) problems.push('herring resident invalid');
    if (thief && herring && thief.id === herring.id) {
      problems.push('herring must never be the thief');
    }

    var theftSlot = caseObj.solution ? caseObj.solution.theftSlot : -1;

    /* --- timeline shape + square exclusivity --- */
    if (!Array.isArray(caseObj.timeline) || caseObj.timeline.length !== SLOT_COUNT) {
      problems.push('timeline must have exactly ' + SLOT_COUNT + ' slots');
    } else {
      for (s = 0; s < SLOT_COUNT; s++) {
        var squareOuts = [];
        for (h = 1; h <= 5; h++) {
          var cell = caseObj.timeline[s][h];
          if (!cell || typeof cell !== 'object' || !cell.state) {
            problems.push('timeline slot ' + s + ' house ' + h + ' malformed');
            continue;
          }
          if (cell.state === 'out' && cell.location === SCENE_LOCATION) {
            squareOuts.push(residentIdAtHouse(h));
          }
        }
        if (squareOuts.length > 1) {
          problems.push('slot ' + s + ': more than one resident out at the square');
        }
        for (i = 0; i < squareOuts.length; i++) {
          if (s === theftSlot) {
            if (squareOuts[i] !== caseObj.thief) {
              problems.push('non-thief at the square during the theft slot');
            }
          } else if (!herring || squareOuts[i] !== herring.id) {
            problems.push('non-herring non-thief at the square in slot ' + s);
          }
        }
      }
      if (thief && theftSlot >= 0 && theftSlot < SLOT_COUNT) {
        var tc = caseObj.timeline[theftSlot][thief.house];
        if (!(isOut(tc) && tc.location === SCENE_LOCATION)) {
          problems.push('thief is not out at the square in the theft slot');
        }
      } else {
        problems.push('theft slot out of range');
      }
    }

    /* --- evidence rules --- */
    if (!Array.isArray(caseObj.evidence)) {
      problems.push('evidence missing');
    } else {
      var sceneCount = 0, herringEvCount = 0;
      var sceneTypes = {};
      for (i = 0; i < caseObj.evidence.length; i++) {
        var e = caseObj.evidence[i];
        if (e.scene) {
          sceneCount++;
          sceneTypes[e.type] = (sceneTypes[e.type] || 0) + 1;
          if (thief && e.value !== profileValue(thief, e.type)) {
            problems.push('scene evidence ' + e.type + ' value does not match thief profile');
          }
          if (e.location !== 'the square') {
            problems.push('scene evidence not located at the square');
          }
        } else {
          herringEvCount++;
          if (herring) {
            if (e.value !== profileValue(herring, e.type)) {
              problems.push('herring evidence value inconsistent with herring profile');
            }
            if (e.matches !== herring.id) {
              problems.push('non-scene evidence not attributed to the herring');
            }
          }
          if (thief && e.value === profileValue(thief, e.type)) {
            problems.push('herring evidence duplicates thief\'s ' + e.type + ' value');
          }
          if (e.location === 'the square') {
            problems.push('herring evidence must not be at the scene itself');
          }
        }
      }
      if (sceneCount !== 3) problems.push('expected exactly 3 scene evidence items, got ' + sceneCount);
      for (i = 0; i < EVIDENCE_TYPES.length; i++) {
        if ((sceneTypes[EVIDENCE_TYPES[i]] || 0) !== 1) {
          problems.push('scene evidence must have exactly one item of type ' + EVIDENCE_TYPES[i]);
        }
      }
      if (herringEvCount !== 1) problems.push('expected exactly 1 herring evidence item, got ' + herringEvCount);
    }

    /* --- statement rules --- */
    if (!caseObj.statements) {
      problems.push('statements missing');
    } else {
      for (i = 0; i < RESIDENTS.length; i++) {
        var r = RESIDENTS[i];
        var stmts = caseObj.statements[r.id] || [];
        if (stmts.length < 3 || stmts.length > 5) {
          problems.push(r.id + ' has ' + stmts.length + ' statements (need 3-5)');
        }
        var lies = 0, innocentLies = 0, theftCoveringLies = 0;
        for (j = 0; j < stmts.length; j++) {
          if (stmts[j].veracity === 'lie') {
            lies++;
            if (stmts[j].coversTheftSlot) theftCoveringLies++;
          } else if (stmts[j].veracity === 'lie-innocent') {
            innocentLies++;
          } else if (stmts[j].veracity !== 'truth') {
            problems.push(r.id + ' statement with unknown veracity');
          }
        }
        if (thief && r.id === thief.id) {
          if (lies < 1 || lies > 2) problems.push('thief must lie 1-2 times, got ' + lies);
          if (innocentLies !== 0) problems.push('thief must not carry innocent lies');
          if (theftCoveringLies < 1) problems.push('thief needs at least one lie covering the theft slot');
        } else if (herring && r.id === herring.id) {
          if (lies !== 0) problems.push('herring must not carry thief-style lies');
          if (innocentLies !== 1) problems.push('herring must lie-innocent exactly once, got ' + innocentLies);
        } else {
          if (lies !== 0 || innocentLies !== 0) {
            problems.push('innocent non-herring ' + r.id + ' has ' + (lies + innocentLies) + ' lies, expected zero');
          }
        }
      }
    }

    /* --- herring lie covers their real outing --- */
    if (herring && caseObj.herringSecret && Array.isArray(caseObj.timeline) && caseObj.timeline.length === SLOT_COUNT) {
      var coverA = caseObj.herringSecret.coverA;
      var hc = caseObj.timeline[coverA] && caseObj.timeline[coverA][herring.house];
      if (!isOut(hc)) {
        problems.push('herring is not actually out at cover slot ' + coverA);
      }
    }

    /* --- R13: the herring's innocent lie must never intersect the thief's
       out-slots (theft window + escort slots) — an innocent lie about the
       theft hour is replay-indistinguishable from the thief's own lie --- */
    if (herring && thief && caseObj.herringSecret &&
        Array.isArray(caseObj.timeline) && caseObj.timeline.length === SLOT_COUNT) {
      var thiefOutList = [];
      for (var rs = 0; rs < SLOT_COUNT; rs++) {
        if (isOut(caseObj.timeline[rs][thief.house])) thiefOutList.push(rs);
      }
      var hA = caseObj.herringSecret.coverA;
      var hB = caseObj.herringSecret.coverB != null ? caseObj.herringSecret.coverB : hA;
      for (var hs = hA; hs <= hB; hs++) {
        if (thiefOutList.indexOf(hs) !== -1) {
          problems.push('herring lie window [' + hA + ',' + hB + '] overlaps thief out-slot ' + hs + ' (R13)');
          break;
        }
      }
    }

    /* --- thief lie contradicts observable facts --- */
    if (thief && theftSlot >= 0 && Array.isArray(caseObj.timeline) && caseObj.timeline.length === SLOT_COUNT) {
      var theftCell = caseObj.timeline[theftSlot][thief.house];
      var liePresent = false;
      var tstmts = (caseObj.statements && caseObj.statements[thief.id]) || [];
      for (j = 0; j < tstmts.length; j++) {
        if (tstmts[j].veracity === 'lie' && tstmts[j].coversTheftSlot) liePresent = true;
      }
      if (!(isOut(theftCell) && liePresent)) {
        problems.push('thief lie does not contradict observable facts');
      }
    }

    /* --- nightVisuals consistency --- */
    if (!Array.isArray(caseObj.nightVisuals) || caseObj.nightVisuals.length !== SLOT_COUNT) {
      problems.push('nightVisuals must have exactly ' + SLOT_COUNT + ' slots');
    } else if (Array.isArray(caseObj.timeline) && caseObj.timeline.length === SLOT_COUNT) {
      for (s = 0; s < SLOT_COUNT; s++) {
        var nv = caseObj.nightVisuals[s];
        for (h = 1; h <= 5; h++) {
          var cell2 = caseObj.timeline[s][h];
          if (!cell2) continue;
          var expectLit = (cell2.state === 'awake-home');
          if (nv.windowsLit[h] !== expectLit) {
            problems.push('nightVisuals slot ' + s + ' house ' + h + ' windowsLit mismatch');
          }
          var expectSmoke = (cell2.state !== 'out');
          if (nv.smoke[h] !== expectSmoke) {
            problems.push('nightVisuals slot ' + s + ' house ' + h + ' smoke mismatch');
          }
        }
      }
    }

    /* --- solver: exactly one fully-consistent suspect --- */
    if (caseObj.solution && Array.isArray(caseObj.evidence) && caseObj.statements &&
        Array.isArray(caseObj.timeline) && caseObj.timeline.length === SLOT_COUNT) {
      var cands = solverCandidates(caseObj);
      if (cands.length !== 1) {
        problems.push('solver found ' + cands.length + ' candidates, expected exactly 1');
      } else if (thief && cands[0] !== thief.id) {
        problems.push('solver candidate ' + cands[0] + ' is not the thief');
      }

      /* the herring must be exonerated: they cannot match all three scene
       * evidence types by value */
      if (herring) {
        var counts = sceneValueMatchCounts(caseObj);
        if (counts[herring.id] >= EVIDENCE_TYPES.length) {
          problems.push('herring matches all scene evidence — red herring fatal');
        }
      }
    }

    return { ok: problems.length === 0, problems: problems };
  }

  /* ------------------------------------------------------------------ *
   * 10. The generator
   * ------------------------------------------------------------------ */

  function generateCase(seed) {
    var baseSeed = (typeof seed === 'number' && isFinite(seed)) ? Math.floor(seed) : 1;
    var lastValidation = null;
    for (var attempt = 0; attempt <= MAX_REROLLS; attempt++) {
      var built = buildCase(baseSeed, baseSeed + attempt);
      var v = validateCase(built);
      lastValidation = v;
      if (v.ok) {
        built._valid = true;
        return built;
      }
    }
    var diag = lastValidation ? lastValidation.problems.join('; ') : 'unknown';
    throw new Error('generateCase: unable to build a valid case after ' +
      (MAX_REROLLS + 1) + ' attempts for seed ' + baseSeed + '. Diagnostics: ' + diag);
  }

  function buildCase(caseSeed, innerSeed) {
    var rng = mulberry32(innerSeed >>> 0);
    var seedKey = 'case:' + caseSeed;
    var i;

    /* thief + motive */
    var thief = RESIDENTS[pickIndex(rng, RESIDENTS.length)];
    var motive = detPick(seedKey + '|motive|' + thief.id, MOTIVES[thief.id]);

    /* theft slot: any of the six hours */
    var theftSlot = pickIndex(rng, SLOT_COUNT);

    /* excursion variant: 0 = theft slot only, 1 = lingers one slot after,
     * 2 = slips out one slot before */
    var variant = pickIndex(rng, 3);
    if (theftSlot === SLOT_COUNT - 1 && variant === 1) variant = 0;
    if (theftSlot === 0 && variant === 2) variant = 0;

    /* herring: one other resident */
    var others = [];
    for (i = 0; i < RESIDENTS.length; i++) {
      if (RESIDENTS[i].id !== thief.id) others.push(RESIDENTS[i]);
    }
    shuffleInPlace(rng, others);
    var herring = others[0];

    /* herring secret — deterministic by case seed */
    var secretIdx = hashString(seedKey + '|herring-secret|' + herring.id) % 2;
    var secretText = HERRING_SECRETS[herring.id][secretIdx];
    var evInfo = HERRING_EVIDENCE[herring.id][secretIdx];

    var outSlots = thiefOutSlots(theftSlot, variant);
    var herringSlots, herringOutings;
    if (evInfo.slots === 'bell') {
      var chosen = null;
      for (i = 0; i < BELL_OPTIONS.length; i++) {
        if (!slotOverlaps(BELL_OPTIONS[i].slots, outSlots)) {
          chosen = BELL_OPTIONS[i];
          break;
        }
      }
      if (!chosen) chosen = BELL_OPTIONS[0]; /* unreachable, defensive */
      herringSlots = chosen.slots;
      herringOutings = chosen.outings;
    } else {
      herringSlots = evInfo.slots;
      herringOutings = evInfo.outings;
    }
    /* R13 — the herring's secret outing must never overlap the thief's
       own out-slots: an innocent lie about the theft hour is replay-
       indistinguishable from the thief's lie about it. Non-bell secrets
       have fixed slot pairs, so when a collision would occur the secret
       outing is shifted sideways to the nearest clear window, keeping the
       same shape (length) and location. The evidence table above is laid
       out so a clear window always exists for any 1-2 slot excursion. */
    if (slotOverlaps(herringSlots, outSlots)) {
      var outingLen = herringSlots.length;
      var candidates = [];
      var c, ci;
      for (c = 0; c + outingLen - 1 < SLOT_COUNT; c++) {
        var win = [];
        for (ci = 0; ci < outingLen; ci++) win.push(c + ci);
        candidates.push(win);
      }
      candidates.sort(function (a, b) {
        var da = Math.abs(a[0] - herringSlots[0]);
        var db = Math.abs(b[0] - herringSlots[0]);
        if (da !== db) return da - db;
        return a[0] - b[0];
      });
      var shifted = null;
      for (ci = 0; ci < candidates.length; ci++) {
        if (!slotOverlaps(candidates[ci], outSlots)) {
          shifted = candidates[ci];
          break;
        }
      }
      if (shifted) {
        herringSlots = shifted;
        herringOutings = [{ from: shifted[0], to: shifted[shifted.length - 1], loc: herringOutings[0].loc }];
      }
    }
    var herringCoverA = herringSlots[0];
    var herringCoverB = herringSlots[herringSlots.length - 1];
    var herringEvSlot = herringSlots[0];

    /* base habits for everyone */
    var patterns = {};
    for (i = 0; i < RESIDENTS.length; i++) {
      patterns[RESIDENTS[i].id] = basePattern(rng, RESIDENTS[i].id);
    }

    /* thief excursion overlay (habits otherwise kept — they play normal) */
    var escortHouse = others[others.length - 1].house;
    patterns[thief.id] = applyThiefExcursion(patterns[thief.id], theftSlot, variant, escortHouse);

    /* herring secret overlay */
    for (var oi = 0; oi < herringOutings.length; oi++) {
      var outing = herringOutings[oi];
      for (var os = outing.from; os <= outing.to; os++) {
        patterns[herring.id][os] = cellOut(outing.loc);
      }
    }
    /* Tim's random wander is his secret when he is the herring — suppress
     * any other stray wander so he has exactly one reason to be out.   */
    if (herring.id === 'tim') {
      for (var ts = 0; ts < SLOT_COUNT; ts++) {
        if (ts < herringCoverA || ts > herringCoverB) {
          if (isOut(patterns.tim[ts]) && patterns.tim[ts].location !== SCENE_LOCATION &&
              !/caroling/.test(patterns.tim[ts].location)) {
            patterns.tim[ts] = cellAsleep();
          }
        }
      }
    }

    /* assemble timeline */
    var timeline = [];
    for (var s = 0; s < SLOT_COUNT; s++) {
      var row = {};
      for (var h = 1; h <= 5; h++) {
        row[h] = patterns[residentIdAtHouse(h)][s];
      }
      timeline.push(row);
    }

    /* evidence + visuals */
    var evidence = buildSceneEvidence(thief, theftSlot);
    evidence.push(buildHerringEvidence(herring, evInfo.type, evInfo.location, herringEvSlot));
    var nightVisuals = buildVisuals(timeline);

    /* ---- statements ---- */
    var statements = {};
    var carolSightings = sightingsOfCarol(timeline, thief.id, herring.id, seedKey);

    for (i = 0; i < RESIDENTS.length; i++) {
      var r = RESIDENTS[i];
      var list = [];

      if (r.id === thief.id) {
        /* 1. the mandatory direct lie about the theft slot */
        var stmt1 = lieStmt(thiefDirectLie(r, theftSlot, seedKey), ['alibi']);
        stmt1.coversTheftSlot = true;
        list.push(stmt1);

        /* decide the optional reinforcing lie first — it constrains what
         * the thief can truthfully say about the rest of the night */
        var hasReinforcingLie = rng() < 0.5;

        /* 2. honest statement about a stretch of the night that never
         *    touches the excursion — smart thieves tell the truth when
         *    it is safe. Omitted when it would contradict the lie. */
        var run = longestHonestRun(timeline, r.house);
        if (run) {
          var honestLines = honestAlibiForThief(r, timeline, run, seedKey, hasReinforcingLie);
          for (var hl = 0; hl < honestLines.length; hl++) {
            list.push(truthStmt(honestLines[hl], ['alibi']));
          }
        }

        /* 3. the reinforcing lie itself — always contradicted by the
         *    replay silhouette during the excursion */
        if (hasReinforcingLie) {
          var stmt2 = lieStmt(thiefReinforcingLie(r, seedKey), ['alibi']);
          stmt2.coversTheftSlot = false;
          list.push(stmt2);
        }
      } else if (r.id === herring.id) {
        /* the single innocent lie over the secret slots */
        var hstmt = lieInnocentStmt(herringLie(r, herringCoverA, herringCoverB, seedKey), ['alibi']);
        hstmt.coverA = herringCoverA;
        hstmt.coverB = herringCoverB;
        list.push(hstmt);

        /* honest statement about a window far from the secret */
        var otherA = 0, otherB = 1;
        if (herringCoverA <= 1) { otherA = 4; otherB = 5; }
        var hlines = firstPersonAlibi(r, timeline, otherA, otherB, seedKey);
        for (var hli = 0; hli < hlines.length; hli++) {
          list.push(truthStmt(hlines[hli], ['alibi']));
        }
      } else {
        /* innocents: a fully honest account of their night, up to 3 slots */
        var endA = Math.min(2, SLOT_COUNT - 1);
        var ilines = firstPersonAlibi(r, timeline, 0, endA, seedKey);
        for (var ili = 0; ili < ilines.length; ili++) {
          list.push(truthStmt(ilines[ili], ['alibi']));
        }
        /* and, if awake in the deep night, an honest word about that too */
        if (timeline[3][r.house].state !== 'asleep' || timeline[4][r.house].state !== 'asleep') {
          var late = firstPersonAlibi(r, timeline, 3, 4, seedKey);
          for (var lli = 0; lli < late.length; lli++) {
            list.push(truthStmt(late[lli], ['alibi']));
          }
        }
      }

      /* truthful sightings of carol attached to their witness */
      for (var si = 0; si < carolSightings.length; si++) {
        if (carolSightings[si].witness === r.id) {
          list.push(truthStmt(carolSightings[si].text, ['about-others']));
        }
      }

      /* truthful silhouette observation, innocents only */
      if (r.id !== thief.id && r.id !== herring.id) {
        var obs = thiefObservation(r, timeline, theftSlot, thief, seedKey);
        if (obs) list.push(truthStmt(obs, ['about-others']));
      }

      /* an honest opinion — some residents point at the herring, which is
       * exactly what makes the red herring dangerous */
      if (list.length < 4 && hashString(seedKey + '|givesusp|' + r.id) % 2 === 0) {
        var targetName = (herring.id !== r.id) ? herring.name : others[1].name;
        list.push(truthStmt(suspicionStatement(r, targetName, seedKey), ['opinion']));
      }

      /* reaction — always */
      if (list.length < 5) {
        list.push(truthStmt(reactionStatement(r, seedKey), ['reaction']));
      }

      /* pad to minimum with a second honest window */
      while (list.length < 3) {
        var extra = firstPersonAlibi(r, timeline, 4, 5, seedKey);
        var added = false;
        for (var ei = 0; ei < extra.length && list.length < 3; ei++) {
          list.push(truthStmt(extra[ei], ['alibi']));
          added = true;
        }
        if (!added) break;
      }

      if (list.length > 5) list = list.slice(0, 5);
      statements[r.id] = list;
    }

    /* ---- solution ---- */
    var proofChain = buildProofChain(thief, herring, theftSlot, evInfo);

    return {
      seed: caseSeed,
      thief: thief.id,
      motive: motive,
      theftSlot: theftSlot,
      timeline: timeline,
      evidence: evidence,
      statements: statements,
      nightVisuals: nightVisuals,
      solution: {
        thief: thief.id,
        theftSlot: theftSlot,
        proofChain: proofChain
      },
      herringSecret: {
        residentId: herring.id,
        explanation: secretText,
        coverA: herringCoverA,
        coverB: herringCoverB,
        evidenceType: evInfo.type,
        evidenceLocation: evInfo.location
      },
      _valid: false
    };
  }

  function buildProofChain(thief, herring, theftSlot, evInfo) {
    var hr = fmtHour(theftSlot);
    var distanceNote = evInfo.location === 'the lane by the bell'
      ? 'on the lane, not at the sack stand where the real clues lay'
      : 'far from the square';
    return [
      'The footprints at the square are size ' + thief.shoeSize + ', the crumbs are ' + thief.snack +
        ', and the torn scrap is ' + (FABRIC_LABEL[thief.fabric] || thief.fabric) +
        ' — all three point to ' + thief.name + ', and no one else in the village matches even two of them.',
      thief.name + ' claims to have been asleep at ' + hr + ', but the replay shows house ' + thief.house +
        ' dark and cold at that hour, with a silhouette slipping out toward the square. The night itself proves the lie.',
      herring.name + ' also lied — but only about being out near ' + evInfo.location +
        ', which is exactly where the stray ' + evInfo.type + ' clue was found, ' + distanceNote + '.' +
        ' One matching clue in the wrong place is not proof of theft.',
      'Everyone else told the truth all night, and none of them fits the scene evidence. Only ' +
        thief.name + ' is contradicted by the night itself AND matches all three clues left at the square.'
    ];
  }

  /* ------------------------------------------------------------------ *
   * 11. Daily case — same case worldwide per UTC date
   * ------------------------------------------------------------------ */

  function generateDailyCase(dateObj) {
    var d = dateObj instanceof Date ? dateObj : new Date();
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth() + 1;
    var day = d.getUTCDate();
    var seed = y * 10000 + m * 100 + day;
    var c = generateCase(seed);
    c.dailyDate = y + '-' + (m < 10 ? '0' + m : '') + m + '-' + (day < 10 ? '0' + day : '') + day;
    return c;
  }

  /* ------------------------------------------------------------------ *
   * 12. Export
   * ------------------------------------------------------------------ */

  root.NAUGHTY_ENGINE = {
    generateCase: generateCase,
    generateDailyCase: generateDailyCase,
    validateCase: validateCase,
    RESIDENTS: RESIDENTS,
    SLOT_HOURS: SLOT_HOURS
  };

})(typeof window !== 'undefined' ? window : globalThis);
