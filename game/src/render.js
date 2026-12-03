// render.js — canvas drawing of the world: ground, track, decorations,
// cars, smoke, skid marks, start lights and the chequered finish line.
// Everything is drawn with plain canvas paths — no images, no assets.
(function () {
  'use strict';

  const TAU = Math.PI * 2;

  // Checkerboard ground tiles so speed is readable even off the road.
  function drawGround(ctx, track, cam) {
    const theme = track.theme;
    ctx.fillStyle = theme.ground;
    ctx.fillRect(cam.x - 40, cam.y - 40, cam.w + 80, cam.h + 80);
    const tile = 260;
    ctx.fillStyle = theme.groundAlt;
    const x0 = Math.floor((cam.x - 40) / tile) * tile;
    const y0 = Math.floor((cam.y - 40) / tile) * tile;
    for (let x = x0; x < cam.x + cam.w + 40; x += tile) {
      for (let y = y0; y < cam.y + cam.h + 40; y += tile) {
        if (((x / tile) + (y / tile)) % 2 === 0) ctx.fillRect(x, y, tile, tile);
      }
    }
  }

  function drawDecorations(ctx, track, cam) {
    for (const d of track.decorations) {
      if (d.x < cam.x - 80 || d.x > cam.x + cam.w + 80 || d.y < cam.y - 80 || d.y > cam.y + cam.h + 80) continue;
      const s = d.size;
      if (d.kind === 'pine') {
        ctx.fillStyle = '#1d3d1a';
        ctx.beginPath();
        ctx.moveTo(d.x, d.y - s);
        ctx.lineTo(d.x - s * 0.7, d.y + s * 0.6);
        ctx.lineTo(d.x + s * 0.7, d.y + s * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#2f6b2a';
        ctx.beginPath();
        ctx.moveTo(d.x, d.y - s * 0.7);
        ctx.lineTo(d.x - s * 0.5, d.y + s * 0.4);
        ctx.lineTo(d.x + s * 0.5, d.y + s * 0.4);
        ctx.closePath();
        ctx.fill();
      } else if (d.kind === 'palm') {
        ctx.strokeStyle = '#7a5a33';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 4, d.y - s); ctx.stroke();
        ctx.fillStyle = '#2f8f3a';
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU;
          ctx.beginPath();
          ctx.ellipse(d.x + 4 + Math.cos(a) * s * 0.5, d.y - s + Math.sin(a) * s * 0.35, s * 0.55, s * 0.18, a, 0, TAU);
          ctx.fill();
        }
      } else if (d.kind === 'rock') {
        ctx.fillStyle = '#8a8a86';
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, s * 0.6, s * 0.45, 0.4, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#6f6f6b';
        ctx.beginPath();
        ctx.ellipse(d.x - s * 0.15, d.y - s * 0.1, s * 0.35, s * 0.25, 0.4, 0, TAU);
        ctx.fill();
      } else if (d.kind === 'cactus') {
        ctx.fillStyle = '#3f7d3a';
        ctx.fillRect(d.x - 4, d.y - s, 8, s);
        ctx.fillRect(d.x - s * 0.5, d.y - s * 0.6, 7, s * 0.35);
        ctx.fillRect(d.x + s * 0.3, d.y - s * 0.75, 7, s * 0.4);
      } else if (d.kind === 'dune') {
        ctx.fillStyle = '#e8c078';
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, s, s * 0.4, 0.3, 0, TAU);
        ctx.fill();
      } else if (d.kind === 'building') {
        ctx.fillStyle = '#7d838d';
        ctx.fillRect(d.x - s * 0.6, d.y - s * 0.6, s * 1.2, s * 1.2);
        ctx.fillStyle = '#565b63';
        ctx.fillRect(d.x - s * 0.6, d.y - s * 0.6, s * 1.2, s * 0.25);
        ctx.fillStyle = '#ffd23e';
        for (let wy = -s * 0.25; wy < s * 0.45; wy += s * 0.3) {
          for (let wx = -s * 0.4; wx < s * 0.45; wx += s * 0.3) {
            ctx.fillRect(d.x + wx, d.y + wy, s * 0.14, s * 0.14);
          }
        }
      } else if (d.kind === 'lamp') {
        ctx.strokeStyle = '#3a3f46';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x, d.y - s); ctx.stroke();
        ctx.fillStyle = track.theme.night ? '#ffe9a8' : '#fff8d6';
        ctx.beginPath(); ctx.arc(d.x, d.y - s, 7, 0, TAU); ctx.fill();
        if (track.theme.night) {
          ctx.fillStyle = 'rgba(255,233,168,0.12)';
          ctx.beginPath(); ctx.arc(d.x, d.y - s, 46, 0, TAU); ctx.fill();
        }
      } else if (d.kind === 'container') {
        ctx.fillStyle = ['#c0392b', '#2878b5', '#d68910'][Math.floor(d.size) % 3];
        ctx.fillRect(d.x - s * 0.7, d.y - s * 0.3, s * 1.4, s * 0.6);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 2;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath(); ctx.moveTo(d.x + i * s * 0.25, d.y - s * 0.3); ctx.lineTo(d.x + i * s * 0.25, d.y + s * 0.3); ctx.stroke();
        }
      } else if (d.kind === 'crane') {
        ctx.strokeStyle = '#e67e22';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(d.x - s * 0.5, d.y + s * 0.5);
        ctx.lineTo(d.x - s * 0.5, d.y - s);
        ctx.lineTo(d.x + s * 0.8, d.y - s);
        ctx.stroke();
        ctx.beginPath(); ctx.moveTo(d.x - s * 0.5, d.y - s); ctx.lineTo(d.x - s * 0.5, d.y + s * 0.5); ctx.stroke();
      } else if (d.kind === 'grandstand') {
        ctx.fillStyle = '#8d99ae';
        ctx.fillRect(d.x - s, d.y - s * 0.5, s * 2, s);
        ctx.fillStyle = '#ef233c';
        ctx.fillRect(d.x - s, d.y - s * 0.5, s * 2, s * 0.2);
      }
    }
  }

  // The road: wide dark stroke, pale edge lines, dashed centre line.
  function drawTrack(ctx, track) {
    const pts = track.centre.points;
    const n = pts.length;
    const theme = track.theme;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= n; i++) ctx.lineTo(pts[i % n][0], pts[i % n][1]);
    ctx.closePath();
    ctx.strokeStyle = theme.road;
    ctx.lineWidth = track.roadWidth;
    ctx.stroke();
    // Edge lines.
    ctx.strokeStyle = theme.edge;
    ctx.lineWidth = 6;
    ctx.stroke();
    // Centre dashes: short segments along the polyline.
    ctx.strokeStyle = theme.dash;
    ctx.lineWidth = 5;
    ctx.setLineDash([34, 44]);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= n; i++) ctx.lineTo(pts[i % n][0], pts[i % n][1]);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    drawFinishLine(ctx, track);
  }

  // Chequered finish line across the road at centreline sample 0.
  function drawFinishLine(ctx, track) {
    const pts = track.centre.points;
    const p0 = pts[0];
    const p1 = pts[1];
    const angle = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    const half = track.roadWidth / 2;
    const cols = 8;
    const rows = 2;
    const cellW = (half * 2) / cols;
    const cellH = 26;
    ctx.save();
    ctx.translate(p0[0], p0[1]);
    ctx.rotate(angle);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
        ctx.fillRect(-half + c * cellW, -cellH + r * cellH, cellW + 1, cellH + 1);
      }
    }
    ctx.restore();
    void nx; void ny;
  }

  // One car, drawn from above: body shape per car type, windshield, stripe,
  // wheels, headlights and a name tag for AI rivals.
  function drawCar(ctx, car, isPlayer, label) {
    const def = car.def;
    const L = 46; // length
    const W = 24; // width
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle + car.slide);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(3, 5, L * 0.55, W * 0.62, 0, 0, TAU);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#141414';
    const wheelY = [-W / 2 - 2, W / 2 + 2];
    const wheelX = [-L * 0.32, L * 0.32];
    for (const wx of wheelX) for (const wy of wheelY) ctx.fillRect(wx - 8, wy - 4, 16, 8);
    // Body by silhouette.
    ctx.fillStyle = def.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (def.body === 'openwheel') {
      ctx.moveTo(-L / 2, 0);
      ctx.lineTo(-L * 0.28, -W * 0.42);
      ctx.lineTo(L * 0.3, -W * 0.42);
      ctx.lineTo(L / 2, 0);
      ctx.lineTo(L * 0.3, W * 0.42);
      ctx.lineTo(-L * 0.28, W * 0.42);
      ctx.closePath();
    } else if (def.body === 'muscle') {
      ctx.moveTo(-L / 2, -W * 0.38);
      ctx.lineTo(-L * 0.42, -W / 2);
      ctx.lineTo(L * 0.32, -W / 2);
      ctx.lineTo(L / 2, -W * 0.3);
      ctx.lineTo(L / 2, W * 0.3);
      ctx.lineTo(L * 0.32, W / 2);
      ctx.lineTo(-L * 0.42, W / 2);
      ctx.lineTo(-L / 2, W * 0.38);
      ctx.closePath();
    } else {
      ctx.roundRect(-L / 2, -W / 2, L, W, 8);
    }
    ctx.fill();
    ctx.stroke();
    // Cabin / windshield.
    ctx.fillStyle = 'rgba(20,28,40,0.9)';
    if (def.body === 'openwheel') {
      ctx.beginPath(); ctx.arc(L * 0.05, 0, 7, 0, TAU); ctx.fill();
    } else {
      ctx.beginPath();
      ctx.roundRect(-L * 0.08, -W * 0.32, L * 0.34, W * 0.64, 5);
      ctx.fill();
    }
    // Accent stripe + nose.
    ctx.fillStyle = def.accent;
    ctx.fillRect(-L * 0.42, -3, L * 0.2, 6);
    ctx.fillStyle = '#fff8c9';
    ctx.fillRect(L / 2 - 3, -W / 2 + 4, 3, 5);
    ctx.fillRect(L / 2 - 3, W / 2 - 9, 3, 5);
    // Player marker: chevron above the car.
    ctx.restore();
    if (isPlayer) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.angle + car.slide);
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(L * 0.15, -W / 2 - 16);
      ctx.lineTo(L * 0.15 + 9, -W / 2 - 6);
      ctx.lineTo(L * 0.15 - 9, -W / 2 - 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (label) {
      ctx.save();
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillText(label, car.x + 1, car.y - W - 14);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, car.x, car.y - W - 15);
      ctx.restore();
    }
  }

  // Skid marks: fading dark arcs left by drifting cars.
  function drawSkids(ctx, skids) {
    ctx.save();
    for (const s of skids) {
      ctx.globalAlpha = s.life * 0.55;
      ctx.strokeStyle = '#101010';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Smoke puffs: soft grey circles that grow and fade.
  function drawSmoke(ctx, puffs) {
    ctx.save();
    for (const p of puffs) {
      ctx.globalAlpha = Math.max(0, p.life) * 0.5;
      ctx.fillStyle = '#d8d8d8';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // Countdown lights above the player car at race start.
  function drawCountdownLights(ctx, count, cx, cy) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(10,10,14,0.85)';
    ctx.beginPath();
    ctx.roundRect(-96, -34, 192, 68, 12);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const on = count === 'GO' || count > i;
      ctx.fillStyle = on ? '#ff2e2e' : '#3a0d0d';
      if (count === 'GO') ctx.fillStyle = '#37d67a';
      ctx.beginPath();
      ctx.arc(-52 + i * 52, 0, 20, 0, TAU);
      ctx.fill();
    }
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(count === 'GO' ? 'GO!' : String(count), 0, 66);
    ctx.restore();
  }

  window.APEX_RENDER = { drawGround, drawDecorations, drawTrack, drawCar, drawSkids, drawSmoke, drawCountdownLights };
})();
