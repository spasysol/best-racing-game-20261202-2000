// physics.js — arcade car physics for APEX GP.
// One velocity vector along the heading plus a drift slide angle. No lateral
// velocity model: drift is a visible slide + smoke + a grip penalty, which
// keeps the feel readable and the code small.
(function () {
  'use strict';

  const TAU = Math.PI * 2;

  function wrapAngle(a) {
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function makeCarState(carDef, pose) {
    return {
      def: carDef,
      x: pose.x,
      y: pose.y,
      angle: pose.angle,
      speed: 0,
      slide: 0,          // sideways drift angle (radians), decays with grip
      steer: 0,          // smoothed steering input -1..1
      drifting: false,
      offTrack: false,
      trackIndex: 0,     // nearest centreline sample (hint for next frame)
      along: 0,          // distance along the loop at the nearest sample
      lap: 1,
      lapStart: 0,       // race clock when the current lap began
      lastLap: null,
      bestLap: null,
      lapTimes: [],
      totalProgress: 0,  // (lap-1)*length + along — the position ranking key
      finished: false,
      finishTime: null,
      smokeTimer: 0,
    };
  }

  // One fixed step of driving. `input` is { throttle, brake, steer, drift }
  // with throttle/brake 0..1, steer -1..1, drift boolean. `track` is the
  // current APEX_TRACKS entry. Returns nothing; mutates `car`.
  function stepCar(car, input, track, dt) {
    const def = car.def;
    const roadHalf = track.roadWidth / 2;

    // Steering: sharper at low speed, lazier at the top end, grip scales it.
    const speedFactor = 1 - Math.min(Math.abs(car.speed) / 1400, 0.35);
    const steerTarget = clamp(input.steer, -1, 1);
    car.steer += (steerTarget - car.steer) * Math.min(1, dt * 9);
    const turnRate = 3.4 * speedFactor * (0.55 + def.grip * 0.45);
    car.angle += car.steer * turnRate * dt * Math.sign(car.speed || 1) * clamp(Math.abs(car.speed) / 120, 0, 1);
    car.angle = wrapAngle(car.angle);

    // Longitudinal: throttle, brake, reverse, drag, off-track penalty.
    const near = window.APEX_TRACKS.nearestOnTrack(track, car.x, car.y, car.trackIndex);
    car.trackIndex = near.index;
    car.along = near.along;
    car.offTrack = near.dist > roadHalf + 6;
    const surface = car.offTrack ? 0.42 : 1;

    if (input.throttle > 0) {
      car.speed += def.accel * surface * input.throttle * dt * (1 - Math.max(car.speed, 0) / (def.topSpeed * surface));
    }
    if (input.brake > 0) {
      if (car.speed > 5) car.speed -= def.brake * input.brake * dt;
      else car.speed -= def.accel * 0.5 * input.brake * dt; // reverse
    }
    // Rolling drag + a little extra when sliding sideways.
    car.speed -= car.speed * (0.12 + Math.abs(car.slide) * 0.55) * dt;
    if (car.speed < -190) car.speed = -190;
    if (car.speed > def.topSpeed * surface + 40) car.speed = def.topSpeed * surface + 40;

    // Drift: hard steering at speed with the drift key (or a big steering
    // flick) builds a slide angle; grip bleeds it away.
    const wantDrift = input.drift && Math.abs(car.speed) > 260 && Math.abs(car.steer) > 0.35;
    const slideTarget = wantDrift ? car.steer * 0.5 * def.drift : 0;
    car.slide += (slideTarget - car.slide) * Math.min(1, dt * (wantDrift ? 4 : 3 + def.grip * 4));
    car.drifting = Math.abs(car.slide) > 0.12 && Math.abs(car.speed) > 280;

    // Integrate: heading plus the slide offset.
    const moveAngle = car.angle + car.slide;
    car.x += Math.cos(moveAngle) * car.speed * dt;
    car.y += Math.sin(moveAngle) * car.speed * dt;

    // Soft wall: past the verge the car is pushed back, scrubbed a little
    // speed, and — crucially — steered back toward the road's direction,
    // so a car that runs wide recovers instead of grinding along the wall.
    const after = window.APEX_TRACKS.nearestOnTrack(track, car.x, car.y, car.trackIndex);
    car.trackIndex = after.index;
    car.along = after.along;
    const verge = roadHalf + 34;
    if (after.dist > verge) {
      const pts = track.centre.points;
      const p = pts[after.index];
      const dx = car.x - p[0];
      const dy = car.y - p[1];
      const d = Math.hypot(dx, dy) || 1;
      const push = after.dist - verge;
      car.x -= (dx / d) * push;
      car.y -= (dy / d) * push;
      car.speed *= 0.97;
      car.slide *= 0.4;
      const q = pts[(after.index + 1) % pts.length];
      const tangent = Math.atan2(q[1] - p[1], q[0] - p[0]);
      car.angle += wrapAngle(tangent - car.angle) * Math.min(1, dt * 3.5);
    }

    // Smoke puffs while drifting or spinning the wheels off the line.
    car.smokeTimer -= dt;
    if (car.drifting && car.smokeTimer <= 0) {
      car.smokeTimer = 0.045;
      return true; // caller spawns a smoke puff at the rear wheels
    }
    return false;
  }

  // Circle-vs-circle bump between two cars: push apart, and the trailing
  // car yields (loses more speed) so a pair cannot lock together nose to
  // tail and drag each other around the track.
  function collideCars(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    const min = 46;
    if (d >= min || d === 0) return;
    const push = (min - d) / 2;
    const nx = dx / d;
    const ny = dy / d;
    a.x -= nx * push; a.y -= ny * push;
    b.x += nx * push; b.y += ny * push;
    const behind = a.totalProgress <= b.totalProgress ? a : b;
    const ahead = behind === a ? b : a;
    behind.speed *= 0.82;
    ahead.speed *= 0.97;
  }

  // Lap bookkeeping. Call every step with the race clock. Returns the string
  // 'lap' when a lap completed, 'finish' when the race distance is done, else null.
  function updateLap(car, track, raceTime, totalLaps) {
    // Cars gridded behind the line sit at along ~0.97L; until they cross it
    // their progress is negative (along - L), so the field ranks correctly.
    car.totalProgress = (car.lap - 1) * track.centre.length + car.along;
    if (car.lap === 1 && car.along > track.centre.length * 0.85) {
      car.totalProgress = car.along - track.centre.length;
    }
    // Crossing the start line: along wraps from near-full to near-zero.
    // We detect it by the along value jumping backwards past 85% of the loop.
    if (car._prevAlong === undefined) car._prevAlong = car.along;
    const wrapped = car._prevAlong > track.centre.length * 0.85 && car.along < track.centre.length * 0.15;
    car._prevAlong = car.along;
    if (!wrapped) return null;
    const lapTime = raceTime - car.lapStart;
    if (lapTime < 5) return null; // ignore the start-line wobble on lap 1
    car.lapTimes.push(lapTime);
    car.lastLap = lapTime;
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lap += 1;
    car.lapStart = raceTime;
    if (car.lap > totalLaps) {
      car.finished = true;
      car.finishTime = raceTime;
      return 'finish';
    }
    return 'lap';
  }

  // Race position (1-based) from totalProgress, highest first.
  function racePositions(cars) {
    const order = cars.slice().sort((a, b) => b.totalProgress - a.totalProgress);
    const pos = new Map();
    order.forEach((c, i) => pos.set(c, i + 1));
    return pos;
  }

  function formatTime(seconds) {
    if (seconds === null || seconds === undefined || !isFinite(seconds)) return '--:--.---';
    const m = Math.floor(seconds / 60);
    const s = seconds - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3);
  }

  window.APEX_PHYSICS = { makeCarState, stepCar, collideCars, updateLap, racePositions, formatTime, wrapAngle, clamp };
})();
