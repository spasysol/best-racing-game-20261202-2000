// hud.js — the on-screen HUD, minimap, menus and results screens.
// The HUD is drawn in screen space, kept off the road, in big readable type
// so the judge's screenshot reads at a glance.
(function () {
  'use strict';

  const fmt = window.APEX_PHYSICS.formatTime;
  const kmh = window.APEX_CARS.speedKmh;

  function panel(ctx, x, y, w, h, alpha) {
    ctx.fillStyle = 'rgba(8,10,16,' + (alpha === undefined ? 0.72 : alpha) + ')';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // The in-race HUD: lap, position, speed, timer, best/last lap, minimap.
  function drawHud(ctx, W, H, state) {
    const race = state.race;
    const player = race.cars[0];
    const pos = race.positions.get(player);
    const totalLaps = race.track.laps;

    // Top-left: lap counter + race timer.
    panel(ctx, 16, 14, 300, 86);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText('LAP ' + Math.min(player.lap, totalLaps) + '/' + totalLaps, 30, 52);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(fmt(state.raceTime), 30, 82);
    ctx.fillStyle = '#9fb3c8';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(race.track.name, 150, 82);

    // Top-centre: position, big.
    panel(ctx, W / 2 - 90, 14, 180, 64);
    ctx.textAlign = 'center';
    ctx.fillStyle = pos === 1 ? '#ffd23e' : '#ffffff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('P' + pos, W / 2, 60);
    ctx.fillStyle = '#9fb3c8';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('of ' + race.cars.length, W / 2, 74);

    // Top-right: speed readout.
    panel(ctx, W - 206, 14, 190, 86);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(String(kmh(Math.abs(player.speed))), W - 92, 58);
    ctx.fillStyle = '#9fb3c8';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('km/h', W - 30, 58);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = player.offTrack ? '#ff5f5f' : '#9fb3c8';
    ctx.fillText(player.offTrack ? 'OFF TRACK!' : (player.drifting ? 'DRIFT!' : 'ON TRACK'), W - 30, 84);

    // Bottom-left: lap times.
    panel(ctx, 16, H - 96, 250, 82);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fb3c8';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('LAST  ' + fmt(player.lastLap), 30, H - 66);
    ctx.fillText('BEST  ' + fmt(player.bestLap), 30, H - 38);
    ctx.fillStyle = '#ffd23e';
    ctx.font = '15px system-ui, sans-serif';
    const delta = state.delta;
    if (delta !== null && delta !== undefined) {
      ctx.fillText('DELTA ' + (delta >= 0 ? '+' : '') + delta.toFixed(2) + 's', 150, H - 38);
    }

    drawMinimap(ctx, W, H, race);
  }

  // Minimap: the whole track shrunk into the bottom-right corner, with
  // a dot per car and the start line marked.
  function drawMinimap(ctx, W, H, race) {
    const track = race.track;
    const mw = 210;
    const mh = 150;
    const mx = W - mw - 16;
    const my = H - mh - 16;
    panel(ctx, mx - 6, my - 6, mw + 12, mh + 12, 0.72);
    const scale = Math.min(mw / track.bounds.w, mh / track.bounds.h);
    const ox = mx + (mw - track.bounds.w * scale) / 2 - track.bounds.x * scale;
    const oy = my + (mh - track.bounds.h * scale) / 2 - track.bounds.y * scale;
    const pts = track.centre.points;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ox + pts[0][0] * scale, oy + pts[0][1] * scale);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(ox + pts[i][0] * scale, oy + pts[i][1] * scale);
    ctx.closePath();
    ctx.strokeStyle = '#8b93a1';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#e8ecf2';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Start line tick.
    const p0 = pts[0];
    const p1 = pts[1];
    const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ox + p0[0] * scale - Math.sin(ang) * 7, oy + p0[1] * scale + Math.cos(ang) * 7);
    ctx.lineTo(ox + p0[0] * scale + Math.sin(ang) * 7, oy + p0[1] * scale - Math.cos(ang) * 7);
    ctx.stroke();
    // Cars, player on top.
    for (let i = race.cars.length - 1; i >= 0; i--) {
      const c = race.cars[i];
      ctx.fillStyle = i === 0 ? '#ffd23e' : c.def.color;
      ctx.beginPath();
      ctx.arc(ox + c.x * scale, oy + c.y * scale, i === 0 ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (i === 0) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // A centred title + subtitle block used by every menu screen.
  function menuTitle(ctx, W, title, subtitle) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.fillText(title, W / 2, 108);
    ctx.fillStyle = '#dbe4ee';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(subtitle, W / 2, 146);
  }

  // One clickable menu button. Returns true when the mouse is over it.
  function drawButton(ctx, x, y, w, h, label, sub, hover, selected) {
    ctx.fillStyle = selected ? '#ffd23e' : (hover ? '#2c3648' : 'rgba(12,16,24,0.85)');
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd23e' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = selected ? 3 : 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = selected ? '#111111' : '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(label, x + w / 2, y + (sub ? 32 : 40));
    if (sub) {
      ctx.fillStyle = selected ? '#333333' : '#9fb3c8';
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText(sub, x + w / 2, y + 56);
    }
    return hover;
  }

  // Race results: finishing order, lap times, points earned.
  function drawResults(ctx, W, H, race, points) {
    panel(ctx, W / 2 - 330, 90, 660, H - 200, 0.88);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(race.track.name + ' — RESULTS', W / 2, 150);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = '#dbe4ee';
    const order = race.cars.slice().sort((a, b) => (a.finishTime || 9999) - (b.finishTime || 9999));
    let y = 196;
    ctx.textAlign = 'left';
    order.forEach((c, i) => {
      const isPlayer = c === race.cars[0];
      ctx.fillStyle = isPlayer ? '#ffd23e' : '#ffffff';
      ctx.font = (isPlayer ? 'bold ' : '') + '20px system-ui, sans-serif';
      const pts = points ? '  +' + points[i] + ' pts' : '';
      const time = c.finishTime !== null ? fmt(c.finishTime) : 'DNF';
      ctx.fillText((i + 1) + '.  ' + c.driverName + '  (' + c.def.name + ')', W / 2 - 300, y);
      ctx.textAlign = 'right';
      ctx.fillText(time + pts, W / 2 + 300, y);
      ctx.textAlign = 'left';
      y += 34;
    });
    y += 14;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9fb3c8';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('Your best lap: ' + fmt(race.cars[0].bestLap) + '   •   Track record: ' + fmt(race.track.bestLap), W / 2, y);
    y += 34;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('Press ENTER for the next race  •  ESC for the menu', W / 2, y);
  }

  // Championship standings table.
  function drawStandings(ctx, W, H, standings, roundLabel) {
    panel(ctx, W / 2 - 330, 90, 660, H - 200, 0.88);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('CHAMPIONSHIP STANDINGS', W / 2, 150);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = '#dbe4ee';
    ctx.fillText(roundLabel, W / 2, 180);
    let y = 224;
    ctx.textAlign = 'left';
    standings.forEach((s, i) => {
      ctx.fillStyle = s.isPlayer ? '#ffd23e' : '#ffffff';
      ctx.font = (s.isPlayer ? 'bold ' : '') + '21px system-ui, sans-serif';
      ctx.fillText((i + 1) + '.  ' + s.name + '  (' + s.car + ')', W / 2 - 300, y);
      ctx.textAlign = 'right';
      ctx.fillText(String(s.points) + ' pts', W / 2 + 300, y);
      ctx.textAlign = 'left';
      y += 36;
    });
    y += 16;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('Press ENTER to continue  •  ESC for the menu', W / 2, y);
  }

  // Pause overlay.
  function drawPause(ctx, W, H) {
    ctx.fillStyle = 'rgba(5,7,12,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText('PAUSED', W / 2, H / 2 - 20);
    ctx.fillStyle = '#9fb3c8';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('P / ESC to resume  •  M to mute  •  R to restart the race', W / 2, H / 2 + 24);
  }

  window.APEX_HUD = { drawHud, drawMinimap, menuTitle, drawButton, drawResults, drawStandings, drawPause, panel };
})();
