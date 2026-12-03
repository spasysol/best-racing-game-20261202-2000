// main.js — APEX GP: game flow, menus, race loop and camera.
// Screens: title -> mode select -> track select -> garage -> countdown ->
// race -> results -> (championship: standings -> next race).
// Keyboard: arrows/WASD drive, P pause, M mute, R restart, ENTER advance.
// Mouse: every menu is clickable.
(function () {
  'use strict';

  const TRACKS = window.APEX_TRACKS.TRACKS;
  const CARS = window.APEX_CARS.CARS;
  const PHYS = window.APEX_PHYSICS;
  const AI = window.APEX_AI;
  const RENDER = window.APEX_RENDER;
  const HUD = window.APEX_HUD;
  const AUDIO = window.APEX_AUDIO;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
  const RIVAL_NAMES = ['Vex', 'Mara', 'Kiko', 'Dario', 'Sable', 'Rook', 'Ivy'];

  const game = {
    screen: 'title',
    mode: 'quick',          // 'quick' | 'trial' | 'champ'
    trackIndex: 0,
    carIndex: 0,
    race: null,
    raceTime: 0,
    countdown: 0,
    countdownShown: 4,
    paused: false,
    delta: null,            // time-trial live delta vs best lap
    champ: null,            // { round, points: [{name, car, points, isPlayer}] }
    hover: { x: -1, y: -1 },
    clicks: [],
    keys: {},
    cam: { x: 0, y: 0, scale: 0.85 },
    smoke: [],
    skids: [],
    flash: null,            // { text, until } centre-screen flash message
    muted: false,
    shotMode: false,
  };

  // ---------------------------------------------------------- input

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'drift', ShiftLeft: 'drift', ShiftRight: 'drift',
  };

  window.addEventListener('keydown', (e) => {
    if (KEYMAP[e.code]) {
      game.keys[KEYMAP[e.code]] = true;
      e.preventDefault();
    }
    if (e.code === 'KeyM') game.muted = AUDIO.toggleMute();
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (game.screen === 'racing') game.paused = !game.paused;
      else if (game.screen === 'results' || game.screen === 'standings') backToTitle();
    }
    if (e.code === 'KeyR' && (game.screen === 'racing' || game.paused)) restartRace();
    if (e.code === 'Enter') advance();
    AUDIO.unlock();
  });
  window.addEventListener('keyup', (e) => {
    if (KEYMAP[e.code]) game.keys[KEYMAP[e.code]] = false;
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    game.hover.x = (e.clientX - r.left) * (W / r.width);
    game.hover.y = (e.clientY - r.top) * (H / r.height);
  });
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    game.clicks.push({
      x: (e.clientX - r.left) * (W / r.width),
      y: (e.clientY - r.top) * (H / r.height),
    });
    AUDIO.unlock();
  });

  function clickedIn(x, y, w, h) {
    for (let i = 0; i < game.clicks.length; i++) {
      const c = game.clicks[i];
      if (c.x >= x && c.x <= x + w && c.y >= y && c.y <= y + h) {
        game.clicks.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  function hoverIn(x, y, w, h) {
    return game.hover.x >= x && game.hover.x <= x + w && game.hover.y >= y && game.hover.y <= y + h;
  }

  // ---------------------------------------------------------- race setup

  function buildRivals(playerCar) {
    const rivals = [];
    const pool = CARS.slice();
    for (let i = 0; i < 7; i++) {
      const def = pool[(i + 1) % pool.length];
      const skill = 0.62 + (i % 5) * 0.08 + (i === 0 ? 0.10 : 0);
      rivals.push({
        def,
        name: RIVAL_NAMES[i],
        driver: AI.makeAiDriver(Math.min(0.97, skill), 1000 + i * 77),
      });
    }
    return rivals;
  }

  function startRace() {
    const track = TRACKS[game.trackIndex];
    const playerCar = CARS[game.carIndex];
    const cars = [];
    const player = PHYS.makeCarState(playerCar, window.APEX_TRACKS.gridPose(track, 0));
    player.driverName = 'YOU';
    cars.push(player);
    const rivals = buildRivals(playerCar);
    rivals.forEach((r, i) => {
      const c = PHYS.makeCarState(r.def, window.APEX_TRACKS.gridPose(track, i + 1));
      c.driverName = r.name;
      c._ai = r.driver;
      cars.push(c);
    });
    if (game.mode === 'trial') {
      // Time trial: just you and the clock.
      cars.length = 1;
    }
    game.race = {
      track,
      cars,
      mode: game.mode,
      positions: new Map(),
      finishedCount: 0,
      resultsShown: false,
    };
    game.raceTime = 0;
    game.countdown = 3.6;
    game.countdownShown = 4;
    game.paused = false;
    game.delta = null;
    game.smoke = [];
    game.skids = [];
    game.screen = 'countdown';
    updateCamera(1);
  }

  function restartRace() {
    startRace();
  }

  function backToTitle() {
    game.race = null;
    game.champ = null;
    game.screen = 'title';
  }

  // ENTER advances results/standings; on the title screen it opens modes.
  function advance() {
    if (game.screen === 'results') {
      if (game.mode === 'champ') showStandings();
      else backToTitle();
    } else if (game.screen === 'standings') {
      nextChampRace();
    } else if (game.screen === 'title') {
      game.screen = 'mode';
    }
  }

  // ---------------------------------------------------------- championship

  function startChampionship() {
    game.mode = 'champ';
    game.champ = {
      round: 0,
      table: [
        { name: 'YOU', car: CARS[game.carIndex].name, points: 0, isPlayer: true },
      ].concat(RIVAL_NAMES.map((n, i) => ({
        name: n,
        car: buildRivals(CARS[game.carIndex])[i].def.name,
        points: 0,
        isPlayer: false,
      }))),
    };
    game.trackIndex = 0;
    startRace();
  }

  function applyRacePoints() {
    const order = game.race.cars.slice().sort((a, b) => (a.finishTime || 9999) - (b.finishTime || 9999));
    order.forEach((c, i) => {
      const row = game.champ.table.find((t) => t.name === c.driverName);
      if (row) row.points += POINTS[i] || 0;
    });
    game.champ.table.sort((a, b) => b.points - a.points);
  }

  function showStandings() {
    applyRacePoints();
    game.champ.round += 1;
    const label = game.champ.round >= 6
      ? 'FINAL STANDINGS — after 6 rounds'
      : 'After round ' + game.champ.round + ' of 6 — next: ' + TRACKS[game.champ.round].name;
    game.standingsLabel = label;
    game.screen = 'standings';
  }

  function nextChampRace() {
    if (game.champ.round >= 6) { backToTitle(); return; }
    game.trackIndex = game.champ.round;
    startRace();
  }

  // ---------------------------------------------------------- race step

  function playerInput() {
    return {
      throttle: game.keys.up ? 1 : 0,
      brake: game.keys.down ? 1 : 0,
      steer: (game.keys.left ? -1 : 0) + (game.keys.right ? 1 : 0),
      drift: !!game.keys.drift,
    };
  }

  function stepRace(dt) {
    const race = game.race;
    game.raceTime += dt;
    const track = race.track;

    for (const car of race.cars) {
      if (car.finished) continue;
      let input;
      if (car === race.cars[0]) {
        input = game.shotMode ? AI.autopilotInput(car, track, game.raceTime) : playerInput();
        // The drift shot holds the slide open so the smoke and skid arcs
        // are in frame at capture time.
        if (game.shotName === 'drift' && Math.abs(car.speed) > 300) input.drift = true;
      } else {
        input = AI.aiInput(car._ai, car, track, game.raceTime);
      }
      const rearX = car.x - Math.cos(car.angle) * 20;
      const rearY = car.y - Math.sin(car.angle) * 20;
      const puff = PHYS.stepCar(car, input, track, dt);
      if (puff) {
        game.smoke.push({ x: rearX, y: rearY, size: 14, life: 1.0 });
        // Skid marks join consecutive drift puffs into visible arcs.
        if (car._lastSkid) {
          game.skids.push({ x1: car._lastSkid.x, y1: car._lastSkid.y, x2: rearX, y2: rearY, life: 1 });
        }
        car._lastSkid = { x: rearX, y: rearY };
        if (game.skids.length > 400) game.skids.splice(0, game.skids.length - 400);
      }
      // Only clear the skid chain when the slide actually ends, not between
      // puffs — stepCar returns false on most frames between smoke puffs.
      if (!car.drifting) car._lastSkid = null;
      const res = PHYS.updateLap(car, track, game.raceTime, track.laps);
      if (res === 'lap' && car === race.cars[0]) {
        flash('LAP ' + Math.min(car.lap, track.laps) + ' — ' + PHYS.formatTime(car.lastLap));
        if (game.mode === 'trial') game.delta = car.lastLap - track.bestLap;
      }
      if (res === 'finish') {
        race.finishedCount += 1;
        if (car === race.cars[0]) flash('FINISH!  ' + PHYS.formatTime(car.finishTime));
      }
    }
    // Car-vs-car bumps.
    for (let i = 0; i < race.cars.length; i++) {
      for (let j = i + 1; j < race.cars.length; j++) {
        PHYS.collideCars(race.cars[i], race.cars[j]);
      }
    }
    race.positions = PHYS.racePositions(race.cars);

    // Particles age.
    for (const p of game.smoke) { p.life -= dt * 1.4; p.size += dt * 26; }
    game.smoke = game.smoke.filter((p) => p.life > 0);
    for (const s of game.skids) s.life -= dt * 0.05;
    game.skids = game.skids.filter((s) => s.life > 0.15);

    // Time-trial live delta: lap time so far vs the record pace at the
    // same point of the lap (record * progress fraction), not the full lap.
    if (game.mode === 'trial' && race.cars[0].lapStart !== undefined) {
      const lapSoFar = game.raceTime - race.cars[0].lapStart;
      const frac = Math.min(1, Math.max(0, race.cars[0].along / track.centre.length));
      game.delta = lapSoFar - track.bestLap * frac;
    }

    // Race ends when the player finishes. Rivals still on track get a
    // projected finish time from their remaining distance and current pace,
    // so the results table shows the whole field instead of DNFs.
    const playerDone = race.cars[0].finished;
    if (playerDone || race.finishedCount >= race.cars.length) {
      if (playerDone) {
        const L = track.centre.length;
        for (const c of race.cars) {
          if (c.finished) continue;
          const remaining = (track.laps - c.lap) * L + (L - c.along);
          const pace = Math.max(Math.abs(c.speed), 220);
          c.finished = true;
          c.finishTime = game.raceTime + remaining / pace;
        }
      } else {
        race.cars.forEach((c) => { if (!c.finished) { c.finished = true; c.finishTime = null; } });
      }
      game.screen = 'results';
      AUDIO.updateEngine(0, 1, false, false);
    }
  }

  function flash(text) {
    game.flash = { text, until: game.raceTime + 2.2 };
  }

  // ---------------------------------------------------------- camera

  function updateCamera(dt) {
    if (!game.race) return;
    const p = game.race.cars[0];
    const targetX = p.x - W / 2 / game.cam.scale;
    const targetY = p.y - H / 2 / game.cam.scale;
    const k = Math.min(1, dt * 4);
    game.cam.x += (targetX - game.cam.x) * k;
    game.cam.y += (targetY - game.cam.y) * k;
  }

  // ---------------------------------------------------------- drawing

  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (game.screen === 'title') return drawTitle();
    if (game.screen === 'mode') return drawModeSelect();
    if (game.screen === 'track') return drawTrackSelect();
    if (game.screen === 'garage') return drawGarage();
    if (game.screen === 'results') return drawRaceResults();
    if (game.screen === 'standings') return drawStandingsScreen();
    // countdown / racing / paused: draw the world.
    const race = game.race;
    const track = race.track;
    ctx.save();
    ctx.scale(game.cam.scale, game.cam.scale);
    ctx.translate(-game.cam.x, -game.cam.y);
    const cam = { x: game.cam.x, y: game.cam.y, w: W / game.cam.scale, h: H / game.cam.scale };
    RENDER.drawGround(ctx, track, cam);
    RENDER.drawDecorations(ctx, track, cam);
    RENDER.drawTrack(ctx, track);
    RENDER.drawSkids(ctx, game.skids);
    // Cars, farthest first so the player draws on top.
    const sorted = race.cars.slice().sort((a, b) => b.totalProgress - a.totalProgress);
    for (const car of sorted) {
      const isPlayer = car === race.cars[0];
      RENDER.drawCar(ctx, car, isPlayer, isPlayer ? null : car.driverName);
    }
    RENDER.drawSmoke(ctx, game.smoke);
    ctx.restore();

    // Night tracks get a subtle dark vignette over the world.
    if (track.theme.night) {
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
      g.addColorStop(0, 'rgba(5,8,20,0)');
      g.addColorStop(1, 'rgba(5,8,20,0.42)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    if (game.screen === 'countdown') {
      const count = Math.ceil(game.countdown - 0.6);
      RENDER.drawCountdownLights(ctx, count <= 0 ? 'GO' : count, W / 2, 130);
    } else {
      HUD.drawHud(ctx, W, H, game);
    }
    if (game.flash && game.raceTime < game.flash.until) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillText(game.flash.text, W / 2 + 2, 212);
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(game.flash.text, W / 2, 210);
    }
    if (game.paused) HUD.drawPause(ctx, W, H);
  }

  function drawTitle() {
    // Animated backdrop: the oval with cars circulating behind the title.
    const track = TRACKS[0];
    ctx.save();
    ctx.scale(0.42, 0.42);
    ctx.translate(300, 200);
    RENDER.drawGround(ctx, track, { x: -400, y: -400, w: 4200, h: 3000 });
    RENDER.drawTrack(ctx, track);
    ctx.restore();
    ctx.fillStyle = 'rgba(5,8,14,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('APEX GP', W / 2, 220);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('6 TRACKS  •  5 CARS  •  3 MODES', W / 2, 268);
    ctx.fillStyle = '#dbe4ee';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Top-down arcade racing — out-drive 7 rivals, chase the record, take the crown.', W / 2, 306);
    const bw = 340, bh = 72;
    const bx = W / 2 - bw / 2;
    const by = 380;
    HUD.drawButton(ctx, bx, by, bw, bh, 'START RACING', 'Quick Race, Time Trial or Championship', hoverIn(bx, by, bw, bh), false);
    if (clickedIn(bx, by, bw, bh)) game.screen = 'mode';
    ctx.fillStyle = '#9fb3c8';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('Arrows / WASD to drive  •  SPACE to drift  •  P pause  •  M mute', W / 2, 500);
    ctx.fillText('Click START or press ENTER', W / 2, 530);
    game.clicks.length = 0;
  }

  function drawModeSelect() {
    HUD.menuTitle(ctx, W, 'CHOOSE YOUR MODE', 'Three ways to race — pick your fight');
    const modes = [
      { id: 'quick', label: 'QUICK RACE', sub: '1 race vs 7 rivals • 3 laps' },
      { id: 'trial', label: 'TIME TRIAL', sub: 'Solo • chase the track record' },
      { id: 'champ', label: 'CHAMPIONSHIP', sub: '6 races • points • one champion' },
    ];
    const bw = 420, bh = 84, gap = 22;
    const x = W / 2 - bw / 2;
    let y = 220;
    for (const m of modes) {
      const hov = hoverIn(x, y, bw, bh);
      HUD.drawButton(ctx, x, y, bw, bh, m.label, m.sub, hov, game.mode === m.id);
      if (clickedIn(x, y, bw, bh)) {
        game.mode = m.id;
        game.screen = 'track';
      }
      y += bh + gap;
    }
    drawBackButton(640);
    game.clicks.length = 0;
  }

  function drawTrackSelect() {
    HUD.menuTitle(ctx, W, 'PICK A TRACK', 'Six circuits, six personalities');
    const bw = 380, bh = 96, gap = 18;
    const cols = 3;
    const x0 = W / 2 - (cols * bw + (cols - 1) * gap) / 2;
    TRACKS.forEach((t, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = x0 + col * (bw + gap);
      const y = 200 + row * (bh + gap);
      const hov = hoverIn(x, y, bw, bh);
      HUD.drawButton(ctx, x, y, bw, bh, t.name.toUpperCase(), t.tagline, hov, game.trackIndex === i);
      if (clickedIn(x, y, bw, bh)) {
        game.trackIndex = i;
        game.screen = 'garage';
      }
    });
    // Mini track preview: draw the selected track small under the grid.
    const t = TRACKS[game.trackIndex];
    const pts = t.centre.points;
    const pw = 260, ph = 130;
    const px = W / 2 - pw / 2, py = 470;
    ctx.save();
    ctx.translate(px, py);
    const sc = Math.min(pw / t.bounds.w, ph / t.bounds.h);
    ctx.translate((pw - t.bounds.w * sc) / 2, (ph - t.bounds.h * sc) / 2);
    ctx.scale(sc, sc);
    ctx.translate(-t.bounds.x, -t.bounds.y);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.strokeStyle = t.theme.road;
    ctx.lineWidth = t.roadWidth * 0.9;
    ctx.stroke();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9fb3c8';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Record ' + PHYS.formatTime(t.bestLap) + '  •  ' + t.laps + ' laps  •  ' + t.name, W / 2, 630);
    drawBackButton(660);
    game.clicks.length = 0;
  }

  function drawGarage() {
    HUD.menuTitle(ctx, W, 'THE GARAGE', 'Five cars — pick the one that fits your right foot');
    const bw = 220, bh = 210, gap = 16;
    const x0 = W / 2 - (5 * bw + 4 * gap) / 2;
    CARS.forEach((c, i) => {
      const x = x0 + i * (bw + gap);
      const y = 190;
      const sel = game.carIndex === i;
      const hov = hoverIn(x, y, bw, bh);
      ctx.fillStyle = sel ? '#ffd23e' : (hov ? '#2c3648' : 'rgba(12,16,24,0.85)');
      ctx.beginPath(); ctx.roundRect(x, y, bw, bh, 12); ctx.fill();
      ctx.strokeStyle = sel ? '#ffd23e' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = sel ? 3 : 1;
      ctx.stroke();
      // Car preview, top-down, large.
      ctx.save();
      ctx.translate(x + bw / 2, y + 78);
      ctx.rotate(Math.PI / 2);
      ctx.scale(1.9, 1.9);
      RENDER.drawCar(ctx, { def: c, x: 0, y: 0, angle: 0, slide: 0 }, false, null);
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.fillStyle = sel ? '#111111' : '#ffffff';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(c.name.toUpperCase(), x + bw / 2, y + 140);
      ctx.fillStyle = sel ? '#333333' : '#9fb3c8';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText('TOP ' + window.APEX_CARS.speedKmh(c.topSpeed) + ' km/h', x + bw / 2, y + 164);
      ctx.fillText('ACCEL ' + bar(c.accel, 560) + '  GRIP ' + bar(c.grip, 1), x + bw / 2, y + 186);
      if (clickedIn(x, y, bw, bh)) game.carIndex = i;
    });
    const c = CARS[game.carIndex];
    ctx.textAlign = 'center';
    ctx.fillStyle = '#dbe4ee';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(c.desc, W / 2, 440);
    const bw2 = 340, bh2 = 72;
    const bx = W / 2 - bw2 / 2, by = 480;
    HUD.drawButton(ctx, bx, by, bw2, bh2, 'RACE THIS CAR', c.name + ' on ' + TRACKS[game.trackIndex].name, hoverIn(bx, by, bw2, bh2), false);
    if (clickedIn(bx, by, bw2, bh2)) {
      if (game.mode === 'champ') startChampionship();
      else startRace();
    }
    drawBackButton(600);
    game.clicks.length = 0;
  }

  function bar(v, max) {
    const n = Math.round((v / max) * 5);
    return '▮'.repeat(n) + '▯'.repeat(5 - n);
  }

  function drawBackButton(y) {
    const bw = 160, bh = 48;
    const x = 24;
    HUD.drawButton(ctx, x, y, bw, bh, '← BACK', null, hoverIn(x, y, bw, bh), false);
    if (clickedIn(x, y, bw, bh)) {
      if (game.screen === 'mode') game.screen = 'title';
      else if (game.screen === 'track') game.screen = 'mode';
      else if (game.screen === 'garage') game.screen = 'track';
    }
  }

  function drawRaceResults() {
    // Keep the world visible behind the results panel.
    const race = game.race;
    ctx.save();
    ctx.scale(game.cam.scale, game.cam.scale);
    ctx.translate(-game.cam.x, -game.cam.y);
    const cam = { x: game.cam.x, y: game.cam.y, w: W / game.cam.scale, h: H / game.cam.scale };
    RENDER.drawGround(ctx, race.track, cam);
    RENDER.drawTrack(ctx, race.track);
    for (const car of race.cars) RENDER.drawCar(ctx, car, car === race.cars[0], null);
    ctx.restore();
    ctx.fillStyle = 'rgba(5,8,14,0.45)';
    ctx.fillRect(0, 0, W, H);
    HUD.drawResults(ctx, W, H, race, game.mode === 'champ' ? POINTS : null);
  }

  function drawStandingsScreen() {
    HUD.drawStandings(ctx, W, H, game.champ.table, game.standingsLabel);
  }

  // ---------------------------------------------------------- main loop

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 1 / 20);
    last = now;

    if (game.screen === 'countdown') {
      game.countdown -= dt;
      const shown = Math.ceil(game.countdown - 0.6);
      if (shown !== game.countdownShown) {
        game.countdownShown = shown;
        AUDIO.countdownBeep(shown <= 0);
      }
      if (game.countdown <= 0) {
        game.screen = 'racing';
        game.race.cars.forEach((c) => { c.lapStart = 0; });
      }
    } else if (game.screen === 'racing' && !game.paused) {
      stepRace(dt);
      updateCamera(dt);
      const p = game.race.cars[0];
      AUDIO.updateEngine(p.speed, p.def.topSpeed, p.drifting, true);
    } else if (game.screen === 'racing' && game.paused) {
      AUDIO.updateEngine(0, 1, false, false);
    }
    draw();
    game.clicks.length = 0;
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------- public API (used by shots.js + tests)

  window.APEX_GAME = {
    game,
    startRace,
    startChampionship,
    backToTitle,
    advance,
    stepRace,
    updateCamera,
    showStandings,
    applyRacePoints,
    TRACKS,
    CARS,
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.screen === 'racing') game.paused = true;
  });

  requestAnimationFrame(frame);
})();
