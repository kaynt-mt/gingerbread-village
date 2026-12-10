/*
 * Gingerbread Village — game logic
 * 1) Ambient snowfall overlay (always on)
 * 2) "Catch the Snowflakes" 30-second mini-game
 * Pure vanilla JS, self-contained IIFE, no globals, no network calls.
 * Inlined at the end of <body> in index.html by the build.
 */
(function () {
  'use strict';

  function init() {
    // ------------------------------------------------------------------
    // Element lookup — guard everything, fail silently if markup missing
    // ------------------------------------------------------------------
    var snowLayer = document.getElementById('snow-layer');
    var gameWrap = document.getElementById('game-canvas-wrap');
    var scoreEl = document.getElementById('score');
    var startBtn = document.getElementById('start-game');
    var statusEl = document.getElementById('game-status');

    var reduceMotion = false;
    try {
      reduceMotion = !!(
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
    } catch (e) {
      /* fail silently */
    }

    function rand(min, max) {
      return min + Math.random() * (max - min);
    }

    // ==================================================================
    // Feature 1: Ambient snowfall
    // Small non-interactive flakes drifting down the scene overlay,
    // recycled when they pass the bottom. Runs on one rAF loop.
    // ==================================================================
    var ambient = {
      flakes: [],
      running: false,
      rafId: 0,
      lastTime: 0
    };

    var AMBIENT_COUNT = reduceMotion ? 14 : 40; // within the ~30-50 budget, lighter when reduced motion

    function ambientResetFlake(flake, scatterVertically) {
      var size = rand(4, 10);
      flake.size = size;
      flake.x = rand(0, 100); // percent of layer width
      flake.y = scatterVertically ? rand(-100, 0) : rand(-14, -2); // percent-ish, start above the top
      flake.speed = rand(28, 72); // px per second
      flake.driftAmp = rand(8, 34); // px horizontal sway amplitude
      flake.driftFreq = rand(0.4, 1.3); // sway cycles per second
      flake.phase = rand(0, Math.PI * 2);
      flake.opacity = rand(0.45, 0.95);

      var el = flake.el;
      el.style.width = size + 'px';
      el.style.height = size + 'px';
      el.style.opacity = flake.opacity.toFixed(2);
    }

    function ambientSpawn() {
      var el = document.createElement('div');
      el.className = 'gv-ambient-flake';
      el.style.position = 'absolute';
      el.style.top = '0';
      el.style.left = '0';
      el.style.borderRadius = '50%';
      el.style.backgroundColor = '#fff';
      el.style.pointerEvents = 'none';
      el.style.willChange = 'transform';
      var flake = { el: el };
      ambientResetFlake(flake, true);
      snowLayer.appendChild(el);
      ambient.flakes.push(flake);
    }

    function ambientFrame(now) {
      if (!ambient.running) return;
      if (!ambient.lastTime) ambient.lastTime = now;
      var dt = Math.min((now - ambient.lastTime) / 1000, 0.1); // clamp tab-switch jumps
      ambient.lastTime = now;

      var h = snowLayer.clientHeight || 1;
      var w = snowLayer.clientWidth || 1;

      for (var i = 0; i < ambient.flakes.length; i++) {
        var f = ambient.flakes[i];
        f.y += (f.speed * dt / h) * 100; // y tracked as percent of height
        f.phase += f.driftFreq * dt * Math.PI * 2;
        if (f.y > 104) {
          ambientResetFlake(f, false); // recycle at the top
        }
        var xPx = (f.x / 100) * w + Math.sin(f.phase) * f.driftAmp;
        var yPx = (f.y / 100) * h;
        f.el.style.transform = 'translate3d(' + xPx.toFixed(1) + 'px,' + yPx.toFixed(1) + 'px,0)';
      }
      ambient.rafId = window.requestAnimationFrame(ambientFrame);
    }

    function startAmbient() {
      if (!snowLayer || ambient.running) return;
      for (var i = 0; i < AMBIENT_COUNT; i++) {
        ambientSpawn();
      }
      ambient.running = true;
      ambient.lastTime = 0;
      ambient.rafId = window.requestAnimationFrame(ambientFrame);
    }

    // Keep flake drift math proportional when the viewport resizes —
    // positions are percentage-based so nothing is required, but the
    // layer may be display:none initially; guard a zero-size start.
    startAmbient();

    // ==================================================================
    // Feature 2: "Catch the Snowflakes" mini-game
    // 30-second round of large clickable flakes inside #game-canvas-wrap.
    // ==================================================================
    var ROUND_MS = 30000;
    var SPAWN_MIN_MS = 380;
    var SPAWN_MAX_MS = 850;

    var game = {
      active: false,
      score: 0,
      flakes: [],
      spawnTimer: 0,
      endTimer: 0,
      rafId: 0,
      rafRunning: false,
      lastTime: 0
    };

    function setScore(n) {
      if (scoreEl) scoreEl.textContent = 'Score: ' + n;
    }

    function setStatus(msg) {
      if (statusEl) statusEl.textContent = msg;
    }

    function resultMessage(score) {
      if (score <= 5) return 'A light dusting! Try again?';
      if (score <= 15) return 'A proper snowfall!';
      if (score <= 25) return 'Blizzard master!';
      return 'Legendary snow catcher of the Gingerbread Village!';
    }

    function removeGameFlake(flake) {
      var idx = game.flakes.indexOf(flake);
      if (idx !== -1) game.flakes.splice(idx, 1);
      if (flake.el.parentNode) flake.el.parentNode.removeChild(flake.el);
    }

    function spawnPlusOne(x, y) {
      if (!gameWrap) return;
      var el = document.createElement('div');
      el.textContent = '+1';
      el.style.position = 'absolute';
      el.style.left = x + 'px';
      el.style.top = Math.max(y - 8, 0) + 'px';
      el.style.color = '#fff';
      el.style.fontWeight = 'bold';
      el.style.fontSize = '15px';
      el.style.textShadow = '0 1px 3px rgba(0,0,0,.55)';
      el.style.pointerEvents = 'none';
      el.style.transform = 'translate(-50%,0)';
      el.style.transition = 'transform 0.7s ease-out, opacity 0.7s ease-out';
      el.style.opacity = '1';
      el.style.zIndex = '30';
      gameWrap.appendChild(el);
      // Kick off the float-up + fade on the next frame.
      window.requestAnimationFrame(function () {
        el.style.transform = 'translate(-50%,-36px)';
        el.style.opacity = '0';
      });
      window.setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 750);
    }

    function onFlakeClick(flake, ev) {
      if (!game.active || flake.caught) return;
      flake.caught = true;
      game.score += 1;
      setScore(game.score);

      if (ev && typeof ev.clientX === 'number' && gameWrap) {
        var rect = gameWrap.getBoundingClientRect();
        spawnPlusOne(ev.clientX - rect.left, ev.clientY - rect.top);
      } else {
        spawnPlusOne(flake.x, flake.y);
      }

      // Pop effect: scale up + fade, then remove. Transform composes with
      // the falling translate because the fall position lives on a wrapper.
      var inner = flake.inner;
      inner.style.transition = 'transform 0.22s ease-out, opacity 0.22s ease-out';
      inner.style.transform = 'scale(1.7)';
      inner.style.opacity = '0';
      window.setTimeout(function () {
        removeGameFlake(flake);
      }, 230);
    }

    function spawnGameFlake() {
      if (!game.active || !gameWrap) return;

      var w = gameWrap.clientWidth || 300;
      var size = Math.round(rand(18, 30));
      var margin = size;

      // Outer wrapper carries the falling translate3d; inner carries the
      // pop scale/fade so the two transforms never fight.
      var el = document.createElement('div');
      el.className = 'gv-game-flake';
      el.style.position = 'absolute';
      el.style.top = '0';
      el.style.left = '0';
      el.style.width = size + 'px';
      el.style.height = size + 'px';
      el.style.pointerEvents = 'auto';
      el.style.cursor = 'pointer';
      el.style.willChange = 'transform';
      el.style.zIndex = '20';

      var inner = document.createElement('div');
      inner.textContent = '❄';
      inner.style.width = '100%';
      inner.style.height = '100%';
      inner.style.fontSize = Math.round(size * 0.92) + 'px';
      inner.style.lineHeight = size + 'px';
      inner.style.textAlign = 'center';
      inner.style.color = '#fff';
      inner.style.textShadow = '0 0 6px rgba(160,210,255,.9), 0 1px 2px rgba(0,0,0,.35)';
      inner.style.userSelect = 'none';
      inner.style.webkitUserSelect = 'none';
      el.appendChild(inner);

      var flake = {
        el: el,
        inner: inner,
        size: size,
        x: rand(0, Math.max(w - margin, 1)),
        y: -size - rand(0, 30),
        speed: rand(70, 170), // px per second, a wide range keeps it lively
        caught: false
      };

      el.addEventListener('click', function (ev) {
        onFlakeClick(flake, ev);
      });

      el.style.transform = 'translate3d(' + flake.x.toFixed(1) + 'px,' + flake.y.toFixed(1) + 'px,0)';
      gameWrap.appendChild(el);
      game.flakes.push(flake);
    }

    function gameFrame(now) {
      if (!game.rafRunning) return;
      if (!game.lastTime) game.lastTime = now;
      var dt = Math.min((now - game.lastTime) / 1000, 0.1);
      game.lastTime = now;

      var h = gameWrap ? gameWrap.clientHeight || 300 : 300;

      // Iterate backwards so removal inside the loop is safe.
      for (var i = game.flakes.length - 1; i >= 0; i--) {
        var f = game.flakes[i];
        if (f.caught) continue; // pop animation owns removal
        f.y += f.speed * dt;
        if (f.y > h + 4) {
          removeGameFlake(f); // missed — no penalty
          continue;
        }
        f.el.style.transform = 'translate3d(' + f.x.toFixed(1) + 'px,' + f.y.toFixed(1) + 'px,0)';
      }

      if (game.rafRunning) {
        game.rafId = window.requestAnimationFrame(gameFrame);
      }
    }

    function startGameLoop() {
      if (game.rafRunning) return;
      game.rafRunning = true;
      game.lastTime = 0;
      game.rafId = window.requestAnimationFrame(gameFrame);
    }

    function stopGameLoop() {
      game.rafRunning = false;
      if (game.rafId) {
        window.cancelAnimationFrame(game.rafId);
        game.rafId = 0;
      }
    }

    function scheduleSpawn() {
      if (!game.active) return;
      game.spawnTimer = window.setTimeout(function () {
        spawnGameFlake();
        scheduleSpawn();
      }, rand(SPAWN_MIN_MS, SPAWN_MAX_MS));
    }

    function clearGameTimers() {
      if (game.spawnTimer) {
        window.clearTimeout(game.spawnTimer);
        game.spawnTimer = 0;
      }
      if (game.endTimer) {
        window.clearTimeout(game.endTimer);
        game.endTimer = 0;
      }
    }

    function endRound() {
      game.active = false;
      clearGameTimers();
      stopGameLoop();

      // Remove any flakes still on the board (caught ones finish their
      // pop fade, the rest vanish immediately).
      for (var i = game.flakes.length - 1; i >= 0; i--) {
        removeGameFlake(game.flakes[i]);
      }

      if (startBtn) {
        startBtn.disabled = false;
        startBtn.textContent = 'Play again';
      }
      setStatus(resultMessage(game.score));
    }

    function startRound() {
      if (game.active || !gameWrap) return;

      // Defensive: clear any leftover state so repeated plays never stack.
      clearGameTimers();
      stopGameLoop();
      for (var i = game.flakes.length - 1; i >= 0; i--) {
        removeGameFlake(game.flakes[i]);
      }

      game.active = true;
      game.score = 0;
      setScore(0);
      setStatus('Catch them!');

      if (startBtn) {
        startBtn.disabled = true;
      }

      startGameLoop();
      spawnGameFlake(); // one immediate flake so the board is never empty
      scheduleSpawn();
      game.endTimer = window.setTimeout(endRound, ROUND_MS);
    }

    if (startBtn) {
      startBtn.addEventListener('click', function () {
        // The button is disabled mid-round, but guard anyway in case
        // something else re-enables it.
        if (game.active) return;
        startRound();
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
