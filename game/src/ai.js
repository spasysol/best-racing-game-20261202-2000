// ai.js — the seven rival drivers of APEX GP.
// Each AI chases a lookahead point on the centreline, brakes for sharp
// corners ahead, and carries its own skill (top-speed factor + wobble) so
// the field spreads out instead of driving in a train.
(function () {
  'use strict';

  const clamp = window.APEX_PHYSICS.clamp;
  const wrapAngle = window.APEX_PHYSICS.wrapAngle;

  function makeAiDriver(skill, seed) {
    // skill 0..1: 1 is the fastest rival. wobble makes lines imperfect.
    const rand = window.APEX_TRACKS.mulberry32(seed);
    return {
      skill,
      wobblePhase: rand() * Math.PI * 2,
      wobbleAmp: 0.04 + (1 - skill) * 0.10,
      aggression: 0.75 + skill * 0.25,
      targetSpeed: 0,
    };
  }

  // Corner speed from curvature: the radius of the bend ahead gives the
  // fastest speed the tyres can hold (v = sqrt(lateral grip * radius)).
  // Gentle sweepers stay flat-out; hairpins demand real braking. The radius
  // is measured over a short step so tight bends are not underestimated.
  function cornerSpeedAt(track, index, step, lateralGrip) {
    const pts = track.centre.points;
    const n = pts.length;
    const a = pts[index];
    const b = pts[(index + step) % n];
    const c = pts[(index + step * 2) % n];
    const a1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const a2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    const turn = Math.abs(wrapAngle(a2 - a1));
    if (turn < 0.05) return Infinity;
    const arc = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const radius = Math.max(50, arc / turn);
    return Math.sqrt(lateralGrip * radius);
  }

  // One AI decision per step. Returns a driving input like the player's.
  function aiInput(driver, car, track, raceTime) {
    const pts = track.centre.points;
    const n = pts.length;
    const speed = Math.abs(car.speed);
    // Off the road, aim at the nearest centreline point to rejoin quickly;
    // on the road, aim ahead so the line flows through corners.
    const lookahead = car.offTrack ? 4 : Math.round(10 + speed * 0.045);
    const targetIdx = (car.trackIndex + lookahead) % n;
    const tx = pts[targetIdx][0];
    const ty = pts[targetIdx][1];

    // A touch of wobble so no two rivals take the identical line.
    const wob = Math.sin(raceTime * 0.9 + driver.wobblePhase) * driver.wobbleAmp;
    const desired = Math.atan2(ty - car.y, tx - car.x) + wob;
    const steerErr = wrapAngle(desired - car.angle);
    const steer = clamp(steerErr * 1.9, -1, 1);

    // Brake for the corner ahead: the sharper the bend, the slower the target.
    const near = cornerSpeedAt(track, car.trackIndex, 6, 1200);
    const far = cornerSpeedAt(track, car.trackIndex, 16, 1200);
    const cornerSpeed = Math.min(near, far);
    const target = Math.min(car.def.topSpeed, cornerSpeed) * (0.88 + driver.skill * 0.12) * driver.aggression;
    driver.targetSpeed = target;

    const input = { throttle: 0, brake: 0, steer, drift: false };
    if (car.speed < target) input.throttle = 1;
    else if (car.speed > target + 25) input.brake = 0.85;
    // AI drifts on fast sweepers when its car likes sliding.
    if (car.def.drift > 0.55 && Math.abs(steer) > 0.7 && speed > 380 && cornerSpeed > 420) {
      input.drift = true;
    }
    // If the AI is pointing the wrong way (spun around), reverse out.
    if (Math.abs(wrapAngle(desired - car.angle)) > 2.4 && speed < 60) {
      input.throttle = 0;
      input.brake = 1;
      input.steer = -steer;
    }
    return input;
  }

  // The autopilot used by demo/shot mode: the same brain, slightly faster,
  // so the player car drives a clean competitive line on its own.
  function autopilotInput(car, track, raceTime) {
    const driver = car._autoDriver || (car._autoDriver = makeAiDriver(0.92, 4242));
    return aiInput(driver, car, track, raceTime);
  }

  window.APEX_AI = { makeAiDriver, aiInput, autopilotInput, cornerSpeedAt };
})();
