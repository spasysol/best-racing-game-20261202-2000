// tracks.js — the six circuits of APEX GP.
// Each track is a closed loop of control points. A Catmull-Rom spline turns them
// into a smooth centreline; the road is drawn by stroking that centreline.
// No track data is copied from anywhere: every shape below was laid out here.
(function () {
  'use strict';

  // A small deterministic RNG so track decoration is identical on every load.
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Catmull-Rom interpolation of one segment, p1..p2 with neighbours p0, p3.
  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return [
      0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
    ];
  }

  // Sample a closed control-point loop into a dense centreline polyline.
  // Returns { points, cum, length } where cum[i] is the distance along the
  // loop up to points[i] and length is the full loop length in world units.
  function sampleCentreline(control, samplesPerSegment) {
    const points = [];
    const n = control.length;
    for (let i = 0; i < n; i++) {
      const p0 = control[(i - 1 + n) % n];
      const p1 = control[i];
      const p2 = control[(i + 1) % n];
      const p3 = control[(i + 2) % n];
      for (let s = 0; s < samplesPerSegment; s++) {
        points.push(catmullRom(p0, p1, p2, p3, s / samplesPerSegment));
      }
    }
    const cum = [0];
    let length = 0;
    for (let i = 1; i <= points.length; i++) {
      const a = points[i - 1];
      const b = points[i % points.length];
      length += Math.hypot(b[0] - a[0], b[1] - a[1]);
      cum.push(length);
    }
    return { points, cum, length };
  }

  // Decorations (trees, rocks, dunes, lamps) scattered beside the road.
  // Each item is {x, y, kind, size}; kept clear of the racing line.
  function scatterDecorations(track, seed, count, kinds) {
    const rand = mulberry32(seed);
    const items = [];
    const pts = track.centre.points;
    const roadHalf = track.roadWidth / 2;
    let tries = 0;
    while (items.length < count && tries < count * 12) {
      tries++;
      const x = rand() * track.bounds.w + track.bounds.x;
      const y = rand() * track.bounds.h + track.bounds.y;
      // Keep decorations off the road: nearest centreline sample must be far.
      let minDist = Infinity;
      for (let i = 0; i < pts.length; i += 3) {
        const d = Math.hypot(pts[i][0] - x, pts[i][1] - y);
        if (d < minDist) minDist = d;
      }
      if (minDist < roadHalf + 70) continue;
      items.push({ x, y, kind: kinds[Math.floor(rand() * kinds.length)], size: 14 + rand() * 26 });
    }
    return items;
  }

  function makeTrack(def) {
    const centre = sampleCentreline(def.control, 28);
    const xs = def.control.map((p) => p[0]);
    const ys = def.control.map((p) => p[1]);
    const bounds = {
      x: Math.min.apply(null, xs) - 500,
      y: Math.min.apply(null, ys) - 500,
      w: Math.max.apply(null, xs) - Math.min.apply(null, xs) + 1000,
      h: Math.max.apply(null, ys) - Math.min.apply(null, ys) + 1000,
    };
    const track = {
      id: def.id,
      name: def.name,
      tagline: def.tagline,
      roadWidth: def.roadWidth,
      laps: def.laps,
      theme: def.theme,
      centre,
      bounds,
      bestLap: def.bestLap,
      decorations: [],
    };
    track.decorations = scatterDecorations(track, def.seed, def.decorCount, def.decorKinds);
    return track;
  }

  const TRACK_DEFS = [
    {
      id: 'sunset-oval',
      name: 'Sunset Speedway',
      tagline: 'Flat-out oval — pure top speed, one brave lift per lap.',
      roadWidth: 230,
      laps: 3,
      bestLap: 18.2,
      seed: 11,
      decorCount: 26,
      decorKinds: ['palm', 'grandstand'],
      theme: { ground: '#3f7a3a', groundAlt: '#37702f', road: '#3a3f46', edge: '#f2f2f2', dash: '#ffd23e', night: false, sky: '#ff9a3c' },
      control: [
        [600, 500], [1500, 380], [2600, 420], [3300, 700],
        [3400, 1400], [2900, 2000], [1800, 2150], [800, 1950], [420, 1300],
      ],
    },
    {
      id: 'harbor-street',
      name: 'Harbor Street GP',
      tagline: 'Concrete canyons, 90-degree corners and a chicane that bites.',
      roadWidth: 200,
      laps: 3,
      bestLap: 20.1,
      seed: 23,
      decorCount: 34,
      decorKinds: ['building', 'lamp'],
      theme: { ground: '#5c6068', groundAlt: '#54585f', road: '#2e3238', edge: '#e8e8e8', dash: '#ffffff', night: false, sky: '#7fb2d9' },
      control: [
        [500, 600], [1400, 520], [2300, 560], [3100, 500],
        [3300, 1100], [2900, 1500], [3300, 1900], [2600, 2100],
        [1700, 1950], [1100, 2150], [600, 1800], [750, 1200], [450, 950],
      ],
    },
    {
      id: 'alpine-hairpins',
      name: 'Alpine Hairpins',
      tagline: 'Six switchbacks up the mountain — brake late, live dangerously.',
      roadWidth: 190,
      laps: 3,
      bestLap: 23.0,
      seed: 37,
      decorCount: 40,
      decorKinds: ['pine', 'rock'],
      theme: { ground: '#2e5d3a', groundAlt: '#285233', road: '#33373d', edge: '#f2f2f2', dash: '#ffd23e', night: false, sky: '#a8c8e8' },
      control: [
        [500, 1900], [1300, 2050], [2100, 1850], [2900, 2000],
        [3300, 1500], [2600, 1300], [3200, 900], [2400, 700],
        [3000, 400], [2000, 450], [1200, 650], [600, 500], [450, 1200],
      ],
    },
    {
      id: 'desert-dunes',
      name: 'Desert Dunes GP',
      tagline: 'Long sweeping curves over the sand — hold the drift, keep the speed.',
      roadWidth: 220,
      laps: 3,
      bestLap: 18.8,
      seed: 51,
      decorCount: 30,
      decorKinds: ['cactus', 'dune', 'rock'],
      theme: { ground: '#d9a75f', groundAlt: '#cf9c52', road: '#4a4038', edge: '#fff3d6', dash: '#ffffff', night: false, sky: '#ffd98a' },
      control: [
        [600, 700], [1600, 500], [2700, 650], [3350, 1200],
        [3000, 1900], [2100, 2100], [1300, 1750], [900, 2050], [450, 1400],
      ],
    },
    {
      id: 'forest-rally',
      name: 'Forest Rally Loop',
      tagline: 'A narrow ribbon through the pines — no runoff, no mercy.',
      roadWidth: 180,
      laps: 3,
      bestLap: 24.0,
      seed: 67,
      decorCount: 70,
      decorKinds: ['pine', 'pine', 'rock'],
      theme: { ground: '#2a4d2a', groundAlt: '#244423', road: '#3b332a', edge: '#e8e0c8', dash: '#ffd23e', night: false, sky: '#8fb573' },
      control: [
        [500, 800], [1200, 550], [2100, 700], [2900, 550],
        [3350, 1100], [2800, 1600], [3200, 2050], [2200, 2100],
        [1500, 1800], [900, 2100], [500, 1600], [850, 1200],
      ],
    },
    {
      id: 'neon-harbor',
      name: 'Neon Harbor Nights',
      tagline: 'Floodlit docks after dark — the fastest lap under the cranes.',
      roadWidth: 205,
      laps: 3,
      bestLap: 18.9,
      seed: 83,
      decorCount: 36,
      decorKinds: ['lamp', 'container', 'crane'],
      theme: { ground: '#1c2233', groundAlt: '#181e2c', road: '#2a2f3d', edge: '#7df9ff', dash: '#ff5fa2', night: true, sky: '#0d1020' },
      control: [
        [550, 650], [1500, 480], [2500, 600], [3250, 900],
        [3000, 1600], [3350, 1950], [2400, 2100], [1500, 1900],
        [700, 2050], [480, 1300],
      ],
    },
  ];

  const TRACKS = TRACK_DEFS.map(makeTrack);

  // Nearest centreline sample to (x, y): returns { index, dist, along }.
  // `hint` is the previous nearest index — the search starts there and walks
  // a window, which keeps this cheap and stable lap after lap.
  function nearestOnTrack(track, x, y, hint) {
    const pts = track.centre.points;
    const n = pts.length;
    const window = 60;
    let best = -1;
    let bestD = Infinity;
    const start = hint === undefined ? 0 : hint;
    for (let k = -window; k <= window; k++) {
      const i = (((start + k) % n) + n) % n;
      const dx = pts[i][0] - x;
      const dy = pts[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    // If the hint was stale (teleport / first frame), fall back to a full scan.
    if (bestD > 90000) {
      for (let i = 0; i < n; i++) {
        const dx = pts[i][0] - x;
        const dy = pts[i][1] - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    return { index: best, dist: Math.sqrt(bestD), along: track.centre.cum[best] };
  }

  // Start-line pose: position + heading at centreline sample 0.
  function startPose(track) {
    const pts = track.centre.points;
    const p0 = pts[0];
    const p1 = pts[1];
    return { x: p0[0], y: p0[1], angle: Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) };
  }

  // Grid slot pose: `slot` rows back from the line, alternating left/right.
  function gridPose(track, slot) {
    const start = startPose(track);
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const back = 70 + row * 64;
    const lateral = side * 52;
    const dx = Math.cos(start.angle);
    const dy = Math.sin(start.angle);
    return {
      x: start.x - dx * back - dy * lateral,
      y: start.y - dy * back + dx * lateral,
      angle: start.angle,
    };
  }

  window.APEX_TRACKS = { TRACKS, nearestOnTrack, startPose, gridPose, mulberry32 };
})();
