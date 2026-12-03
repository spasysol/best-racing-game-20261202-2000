// shots.js — deterministic demo/shot mode for APEX GP.
// ?shot=<name>&seed=<n> auto-starts a race with the autopilot driving and
// fast-forwards the simulation (fixed 1/60 steps, no rendering) to a chosen
// moment, so screenshots are reproducible frame for frame.
//   cover     — Sunset Speedway, lap 2, just before the finish line
//   dunes     — Desert Dunes GP, mid-race sweeping corner
//   standings — a full 6-race championship simulated, standings screen
//   drift     — Forest Rally Loop time trial in the Viper, mid-drift
(function () {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  if (!shotName) return;

  const G = window.APEX_GAME;
  const game = G.game;
  const seed = parseInt(params.get('seed') || '7', 10) || 7;

  // Fixed-step fast-forward: run the race without rendering until `done`
  // is true or the step budget runs out. Deterministic: same seed, same frame.
  function fastForwardUntil(done, maxSteps) {
    const dt = 1 / 60;
    let steps = 0;
    while (steps < maxSteps) {
      if (done()) break;
      if (game.screen === 'results' || game.screen === 'standings') break;
      G.stepRace(dt);
      steps++;
    }
    G.updateCamera(1);
    return steps;
  }

  // Skip the countdown lights and put the race straight into 'racing'.
  function beginRaceNow() {
    game.screen = 'racing';
    game.raceTime = 0;
    game.race.cars.forEach((c) => { c.lapStart = 0; });
  }

  function playerProgress() {
    return game.race.cars[0].totalProgress;
  }

  function runShot() {
    game.shotMode = true;
    game.shotName = shotName;
    const trackLen = function () { return game.race.track.centre.length; };

    if (shotName === 'cover') {
      game.mode = 'quick';
      game.trackIndex = 0; // Sunset Speedway
      game.carIndex = 0;   // Comet GT
      G.startRace();
      beginRaceNow();
      // Lap 2, 88% around — the chequered line is just ahead of the pack.
      fastForwardUntil(() => playerProgress() > trackLen() + trackLen() * 0.88, 40000);
    } else if (shotName === 'dunes') {
      game.mode = 'quick';
      game.trackIndex = 3; // Desert Dunes GP
      game.carIndex = 3;   // Viper Drift
      G.startRace();
      beginRaceNow();
      fastForwardUntil(() => playerProgress() > trackLen() * 0.42, 40000);
    } else if (shotName === 'drift') {
      game.mode = 'trial';
      game.trackIndex = 4; // Forest Rally Loop
      game.carIndex = 3;   // Viper Drift
      G.startRace();
      beginRaceNow();
      // Fast-forward until the car is actually sliding through a corner
      // (or nearly a lap in, as a fallback) so the shot shows real drift.
      fastForwardUntil(() => game.race.cars[0].drifting || playerProgress() > trackLen() * 0.9, 40000);
    } else if (shotName === 'standings') {
      // Simulate the whole championship: 6 races, points after each.
      game.carIndex = 0;
      G.startChampionship();
      for (let round = 0; round < 6; round++) {
        beginRaceNow();
        fastForwardUntil(() => game.screen === 'results', 60000);
        if (round < 5) {
          G.showStandings();
          // Jump straight to the next race (skip the standings screen).
          game.trackIndex = game.champ.round;
          G.startRace();
        }
      }
      G.showStandings();
    }
    // Expose the settled state for headless verification.
    window.__apexShot = {
      shot: shotName,
      seed,
      screen: game.screen,
      raceTime: game.raceTime,
      lap: game.race ? game.race.cars[0].lap : null,
      position: game.race ? game.race.positions.get(game.race.cars[0]) : null,
      speedKmh: game.race ? window.APEX_CARS.speedKmh(Math.abs(game.race.cars[0].speed)) : null,
    };
  }

  // The main loop starts on the next animation frame; run the shot after
  // one frame so the canvas and race objects exist.
  requestAnimationFrame(() => requestAnimationFrame(runShot));
})();
