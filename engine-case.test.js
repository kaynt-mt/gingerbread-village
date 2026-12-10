/* ============================================================================
 * Self-test for engine-case.js — plain node script, no dependencies.
 * Run: node engine-case.test.js
 * ==========================================================================*/
'use strict';

require('./engine-case.js');

var ENGINE = globalThis.NAUGHTY_ENGINE;
if (!ENGINE) {
  console.error('FAIL: NAUGHTY_ENGINE was not exported');
  process.exit(1);
}

var failures = [];
var passes = 0;

function check(cond, label) {
  if (cond) {
    passes++;
  } else {
    failures.push(label);
  }
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return a === b;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (typeof a === 'object') {
    var ka = Object.keys(a);
    var kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (var j = 0; j < ka.length; j++) {
      var k = ka[j];
      if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
      if (!deepEqual(a[k], b[k])) return false;
    }
    return true;
  }
  return false;
}

/* ------------------------------------------------------------------ *
 * Test 1: 200 cases across different seeds — all must pass validation
 * ------------------------------------------------------------------ */

var CASE_COUNT = 200;
var validationFailures = 0;
var firstFailureDetail = null;
var thiefDistribution = {};
var slotDistribution = {};
var herringDistribution = {};
var totalStatements = 0;
var generated = [];

for (var seed = 1; seed <= CASE_COUNT; seed++) {
  var c;
  try {
    c = ENGINE.generateCase(seed);
  } catch (err) {
    validationFailures++;
    if (!firstFailureDetail) firstFailureDetail = 'seed ' + seed + ' threw: ' + err.message;
    continue;
  }
  generated.push(c);
  var v = ENGINE.validateCase(c);
  if (!v.ok) {
    validationFailures++;
    if (!firstFailureDetail) firstFailureDetail = 'seed ' + seed + ': ' + v.problems.join(' | ');
  }
  if (c._valid !== true) {
    validationFailures++;
    if (!firstFailureDetail) firstFailureDetail = 'seed ' + seed + ': _valid not true despite generation';
  }
  thiefDistribution[c.thief] = (thiefDistribution[c.thief] || 0) + 1;
  slotDistribution[c.theftSlot] = (slotDistribution[c.theftSlot] || 0) + 1;
  herringDistribution[c.herringSecret.residentId] = (herringDistribution[c.herringSecret.residentId] || 0) + 1;
  ENGINE.RESIDENTS.forEach(function (r) {
    totalStatements += c.statements[r.id].length;
  });
}

check(validationFailures === 0, 'all ' + CASE_COUNT + ' generated cases pass validation' +
  (firstFailureDetail ? ' — first failure: ' + firstFailureDetail : ''));

check(generated.length === CASE_COUNT, 'all ' + CASE_COUNT + ' cases generated without throwing');

/* ------------------------------------------------------------------ *
 * Test 2: determinism — same seed twice must deep-equal
 * ------------------------------------------------------------------ */

var detA = ENGINE.generateCase(42);
var detB = ENGINE.generateCase(42);
check(deepEqual(detA, detB), 'generateCase(42) twice produces deep-equal objects');

var detC = ENGINE.generateCase(123456);
var detD = ENGINE.generateCase(123456);
check(deepEqual(detC, detD), 'generateCase(123456) twice produces deep-equal objects');

/* distinct seeds should (virtually always) differ somewhere */
var diffCount = 0;
for (var ds = 1; ds <= 50; ds++) {
  if (!deepEqual(ENGINE.generateCase(ds), ENGINE.generateCase(ds + 1000))) diffCount++;
}
check(diffCount >= 45, 'different seeds produce different cases (' + diffCount + '/50 differ)');

/* ------------------------------------------------------------------ *
 * Test 3: thief distribution hits all five residents over 200 seeds
 * ------------------------------------------------------------------ */

var allHit = ENGINE.RESIDENTS.every(function (r) { return thiefDistribution[r.id] > 0; });
check(allHit, 'thief distribution covers all 5 residents over ' + CASE_COUNT + ' seeds: ' +
  JSON.stringify(thiefDistribution));

/* ------------------------------------------------------------------ *
 * Test 4: structural invariants spot-checked across all 200 cases
 * ------------------------------------------------------------------ */

var herringIsThief = 0;
var squareViolations = 0;
var zeroLieInnocents = 0;
var validVeracities = 0;
var visualMismatches = 0;
var sceneEvidenceMislocated = 0;

generated.forEach(function (c) {
  if (c.thief === c.herringSecret.residentId) herringIsThief++;

  /* nobody but the thief at the square during the theft slot */
  var theftRow = c.timeline[c.theftSlot];
  for (var h = 1; h <= 5; h++) {
    var cell = theftRow[h];
    if (cell.state === 'out' && cell.location === 'square') {
      var who = null;
      ENGINE.RESIDENTS.forEach(function (r) { if (r.house === h) who = r.id; });
      if (who !== c.thief) squareViolations++;
    }
  }

  /* innocent non-herring non-thief residents have zero lies */
  ENGINE.RESIDENTS.forEach(function (r) {
    if (r.id === c.thief || r.id === c.herringSecret.residentId) return;
    var lies = c.statements[r.id].filter(function (s) { return s.veracity !== 'truth'; });
    if (lies.length === 0) zeroLieInnocents++;
  });

  /* veracity values are from the allowed set */
  ENGINE.RESIDENTS.forEach(function (r) {
    c.statements[r.id].forEach(function (s) {
      if (s.veracity === 'truth' || s.veracity === 'lie' || s.veracity === 'lie-innocent') validVeracities++;
    });
  });

  /* thief window dark during theft slot */
  var thiefHouse = null;
  ENGINE.RESIDENTS.forEach(function (r) { if (r.id === c.thief) thiefHouse = r.house; });
  if (c.nightVisuals[c.theftSlot].windowsLit[thiefHouse] !== false) visualMismatches++;

  /* exactly 3 scene evidence items, all at the square; 1 off-scene */
  var sceneItems = c.evidence.filter(function (e) { return e.scene; });
  var offItems = c.evidence.filter(function (e) { return !e.scene; });
  if (sceneItems.length !== 3 || offItems.length !== 1) sceneEvidenceMislocated++;
  sceneItems.forEach(function (e) { if (e.location !== 'the square') sceneEvidenceMislocated++; });
  offItems.forEach(function (e) { if (e.location === 'the square') sceneEvidenceMislocated++; });
});

check(herringIsThief === 0, 'herring is never the thief in any of ' + generated.length + ' cases');
check(squareViolations === 0, 'only the thief is ever at the square during the theft slot');
check(zeroLieInnocents === generated.length * 3, 'all innocent non-herring residents have zero lies (' +
  zeroLieInnocents + '/' + (generated.length * 3) + ')');
check(validVeracities === totalStatements, 'every statement has a valid veracity value (' +
  validVeracities + '/' + totalStatements + ')');
check(visualMismatches === 0, 'thief window always dark during the theft slot');
check(sceneEvidenceMislocated === 0, 'evidence scene/off-scene structure correct in all cases');

/* ------------------------------------------------------------------ *
 * Test 5: proof chain quality — present, 3-4 steps, names the thief
 * ------------------------------------------------------------------ */

var proofOk = 0;
generated.forEach(function (c) {
  var pc = c.solution.proofChain;
  if (!Array.isArray(pc) || pc.length < 3 || pc.length > 4) return;
  var joined = pc.join(' ');
  var thiefName = null;
  ENGINE.RESIDENTS.forEach(function (r) { if (r.id === c.thief) thiefName = r.name; });
  if (joined.indexOf(thiefName) === -1) return;
  proofOk++;
});
check(proofOk === generated.length, 'proof chains are 3-4 steps and name the thief (' +
  proofOk + '/' + generated.length + ')');

/* ------------------------------------------------------------------ *
 * Test 6: statements per resident always 3-5
 * ------------------------------------------------------------------ */

var countOk = 0;
var countTotal = 0;
generated.forEach(function (c) {
  ENGINE.RESIDENTS.forEach(function (r) {
    countTotal++;
    var n = c.statements[r.id].length;
    if (n >= 3 && n <= 5) countOk++;
  });
});
check(countOk === countTotal, 'every resident has 3-5 statements (' + countOk + '/' + countTotal + ')');

/* ------------------------------------------------------------------ *
 * Test 6b: R13 — herring lie window never intersects thief out-slots
 * ------------------------------------------------------------------ */

var r13Violations = 0;
generated.forEach(function (c) {
  var thiefRes = null;
  ENGINE.RESIDENTS.forEach(function (r) { if (r.id === c.thief) thiefRes = r; });
  var outSlots = [];
  for (var s = 0; s < 6; s++) {
    if (c.timeline[s][thiefRes.house].state === 'out') outSlots.push(s);
  }
  var hs = c.herringSecret;
  for (var x = hs.coverA; x <= hs.coverB; x++) {
    if (outSlots.indexOf(x) !== -1) { r13Violations++; break; }
  }
});
check(r13Violations === 0, 'R13: herring lie never intersects thief out-slots in any of ' +
  generated.length + ' cases (' + r13Violations + ' violations)');

/* ------------------------------------------------------------------ *
 * Test 7: daily case determinism
 * ------------------------------------------------------------------ */

var day1 = ENGINE.generateDailyCase(new Date(Date.UTC(2025, 11, 25)));
var day2 = ENGINE.generateDailyCase(new Date(Date.UTC(2025, 11, 25)));
check(deepEqual(day1, day2), 'generateDailyCase deterministic for same UTC date');
check(typeof day1.dailyDate === 'string' && day1.dailyDate === '2025-12-25',
  'daily case carries its UTC date string, got ' + day1.dailyDate);
check(ENGINE.validateCase(day1).ok, 'daily case passes validation');

/* ------------------------------------------------------------------ *
 * Summary
 * ------------------------------------------------------------------ */

console.log('--- thief distribution over ' + CASE_COUNT + ' seeds ---');
Object.keys(thiefDistribution).sort().forEach(function (id) {
  console.log('  ' + id + ': ' + thiefDistribution[id]);
});
console.log('--- theft slot distribution ---');
Object.keys(slotDistribution).sort().forEach(function (s) {
  console.log('  slot ' + s + ' (' + ENGINE.SLOT_HOURS[Number(s)] + ':00): ' + slotDistribution[s]);
});
console.log('--- herring distribution ---');
Object.keys(herringDistribution).sort().forEach(function (id) {
  console.log('  ' + id + ': ' + herringDistribution[id]);
});

console.log('');
if (failures.length === 0) {
  console.log('PASS — all ' + passes + ' checks green across ' + CASE_COUNT + ' generated cases.');
  process.exit(0);
} else {
  console.log('FAIL — ' + failures.length + ' check(s) failed, ' + passes + ' passed:');
  failures.forEach(function (f) { console.log('  ✗ ' + f); });
  process.exit(1);
}
