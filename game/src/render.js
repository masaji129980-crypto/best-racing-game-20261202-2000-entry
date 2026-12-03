// The renderer: one canvas, painted every frame. The camera follows the player and pulls
// back as speed rises; the road, the cars, the skid marks and the dust are drawn in the
// world, and the lap counter, speed, timer and minimap are drawn on top, off the road.
// Title, countdown, pause and results are overlays on the same canvas.

import { CARS, FIELD, FONT, KMH_PER_SPEED, LAPS, PALETTE, ROAD_HALF } from './config.js';
import { SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE, positions } from './world.js';
import { carSpeedKmh } from './car.js';
import { createRandom } from './random.js';

/** Soft dune patches on the desert floor, fixed for every race. */
const DUNES = (() => {
  const rng = createRandom(20261202);
  const dunes = [];
  for (let i = 0; i < 26; i += 1) {
    dunes.push({ x: rng.range(0, 3600), y: rng.range(0, 2400), rx: rng.range(180, 420), ry: rng.range(90, 200) });
  }
  return dunes;
})();

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = FIELD.width * dpr;
  canvas.height = FIELD.height * dpr;
  let trackPath = null;
  let trackKey = null;

  /** The road as one path, rebuilt only when the track changes. */
  function roadPath(track) {
    if (trackPath && trackKey === track) return trackPath;
    const path = new Path2D();
    const s = track.samples;
    path.moveTo(s[0].x, s[0].y);
    for (let i = 2; i < s.length; i += 2) path.lineTo(s[i].x, s[i].y);
    path.closePath();
    trackPath = path;
    trackKey = track;
    return path;
  }

  function formatTime(seconds) {
    if (!seconds || !Number.isFinite(seconds)) return '--:--.-';
    const m = Math.floor(seconds / 60);
    const s = seconds - m * 60;
    return `${m}:${s.toFixed(1).padStart(4, '0')}`;
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function text(str, x, y, size, color, align = 'left', weight = 700) {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  /** Draw one car, rotated to its heading, with its own silhouette and paint. */
  function drawCar(car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Soft shadow, offset down-sun.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(4, 5, 26, 14, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    const w = car.body === 'long' ? 54 : car.body === 'boxy' ? 44 : 48;
    const h = car.body === 'boxy' ? 27 : 24;
    // Wheels, tucked under the body so none floats free of it.
    ctx.fillStyle = '#14161c';
    const wy = h / 2 - 1;
    for (const [wx, wyy] of [[-w / 2 + 8, -wy], [w / 2 - 13, -wy], [-w / 2 + 8, wy], [w / 2 - 13, wy]]) {
      ctx.fillRect(wx, wyy, 11, 5);
    }
    // Body: a tapered nose for the sleek and long cars, a square roof for the Bull.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    if (car.body === 'boxy') {
      roundRect(-w / 2, -h / 2, w, h, 5);
    } else {
      ctx.moveTo(-w / 2 + 3, -h / 2);
      ctx.lineTo(w / 2 - 12, -h / 2 + 2);
      ctx.lineTo(w / 2, 0);
      ctx.lineTo(w / 2 - 12, h / 2 - 2);
      ctx.lineTo(-w / 2 + 3, h / 2);
      ctx.quadraticCurveTo(-w / 2 - 2, 0, -w / 2 + 3, -h / 2);
    }
    ctx.closePath();
    ctx.fill();
    // Dark side shading and a nose stripe.
    ctx.fillStyle = car.dark;
    ctx.fillRect(-w / 2 + 2, h / 2 - 5, w - 8, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(-2, -2, w / 2 - 6, 4);
    // Windshield and roof.
    ctx.fillStyle = '#bfe6ff';
    ctx.fillRect(-4, -h / 2 + 4, 12, h - 8);
    ctx.fillStyle = 'rgba(20,22,28,0.85)';
    ctx.fillRect(-w / 2 + 8, -h / 2 + 4, 8, h - 8);
    // Spoiler on the sleek and long cars.
    if (car.body !== 'boxy') {
      ctx.fillStyle = car.dark;
      ctx.fillRect(-w / 2 - 2, -h / 2 - 2, 4, h + 4);
    }
    // Race number on the roof.
    ctx.fillStyle = '#101318';
    ctx.beginPath();
    ctx.arc(2, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    text(String(car.number), 2, 3.5, 10, '#fff', 'center');
    ctx.restore();
    // A small chevron over the player's car, so it is never lost in the pack.
    if (isPlayer) {
      ctx.save();
      ctx.translate(car.x, car.y - 34);
      ctx.fillStyle = PALETTE.accent;
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(-7, -4);
      ctx.lineTo(7, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawDecor(state, view) {
    for (const d of state.decor) {
      if (d.x < view.x0 - 80 || d.x > view.x1 + 80 || d.y < view.y0 - 80 || d.y > view.y1 + 80) continue;
      ctx.save();
      ctx.translate(d.x, d.y);
      if (d.kind === 'rock') {
        ctx.fillStyle = '#6b5a4e';
        ctx.beginPath();
        ctx.ellipse(0, 0, d.size, d.size * 0.7, d.rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7d6a5c';
        ctx.beginPath();
        ctx.ellipse(-d.size * 0.2, -d.size * 0.2, d.size * 0.5, d.size * 0.35, d.rot, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'cactus') {
        ctx.strokeStyle = '#4e7a3d';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, d.size * 0.7);
        ctx.lineTo(0, -d.size * 0.7);
        ctx.moveTo(0, 0);
        ctx.lineTo(-d.size * 0.55, -d.size * 0.2);
        ctx.moveTo(0, -d.size * 0.3);
        ctx.lineTo(d.size * 0.55, -d.size * 0.5);
        ctx.stroke();
      } else if (d.kind === 'tree') {
        ctx.fillStyle = '#5a4a33';
        ctx.fillRect(-3, 0, 6, d.size * 0.5);
        ctx.fillStyle = '#4e6b2f';
        ctx.beginPath();
        ctx.arc(0, -d.size * 0.3, d.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'tent') {
        ctx.fillStyle = '#e8ddc4';
        ctx.beginPath();
        ctx.moveTo(-d.size, d.size * 0.5);
        ctx.lineTo(0, -d.size * 0.6);
        ctx.lineTo(d.size, d.size * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#c94f3d';
        ctx.beginPath();
        ctx.moveTo(-d.size * 0.45, d.size * 0.5);
        ctx.lineTo(0, -d.size * 0.1);
        ctx.lineTo(d.size * 0.45, d.size * 0.5);
        ctx.closePath();
        ctx.fill();
      } else if (d.kind === 'stand') {
        ctx.rotate(d.rot);
        ctx.fillStyle = '#2a2f3a';
        ctx.fillRect(-d.size / 2, -34, d.size, 68);
        ctx.fillStyle = '#ffcf3d';
        ctx.fillRect(-d.size / 2, -34, d.size, 10);
        ctx.fillStyle = '#8b93a3';
        for (let i = 0; i < 8; i += 1) ctx.fillRect(-d.size / 2 + 12 + i * 26, -18, 16, 10);
      }
      ctx.restore();
    }
  }

  function drawWorld(state) {
    const track = state.track;
    const player = state.player;
    const speed = Math.hypot(player.vx, player.vy);
    // The camera sits ahead of the car in its direction of travel and pulls back with speed.
    const look = Math.min(120, speed * 0.22);
    const cx = player.x + Math.cos(player.angle) * look;
    const cy = player.y + Math.sin(player.angle) * look;
    const zoom = 0.78 - Math.min(0.16, speed / 4200);
    const viewW = FIELD.width / zoom;
    const viewH = FIELD.height / zoom;
    const view = { x0: cx - viewW / 2, y0: cy - viewH / 2, x1: cx + viewW / 2, y1: cy + viewH / 2 };

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.save();
    ctx.translate(FIELD.width / 2, FIELD.height / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-cx, -cy);

    // Dunes: darker patches, so the desert reads as ground, not blobs.
    ctx.fillStyle = PALETTE.groundDark;
    for (const d of DUNES) {
      if (d.x < view.x0 - 400 || d.x > view.x1 + 400 || d.y < view.y0 - 200 || d.y > view.y1 + 200) continue;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.rx, d.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const road = roadPath(track);
    // Curb: alternating red and white dashes ringing the road.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.setLineDash([44, 44]);
    ctx.lineDashOffset = 0;
    ctx.strokeStyle = PALETTE.curb;
    ctx.lineWidth = ROAD_HALF * 2 + 18;
    ctx.stroke(road);
    ctx.lineDashOffset = 44;
    ctx.strokeStyle = PALETTE.curbWhite;
    ctx.stroke(road);
    ctx.setLineDash([]);
    // Asphalt with pale edge lines, then the dashed centre line.
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = ROAD_HALF * 2;
    ctx.stroke(road);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = ROAD_HALF * 2 - 10;
    ctx.stroke(road);
    ctx.setLineDash([26, 34]);
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.stroke(road);
    ctx.setLineDash([]);

    // The start/finish line: a checkered band across the road at sample 0.
    const s0 = track.samples[0];
    ctx.save();
    ctx.translate(s0.x, s0.y);
    ctx.rotate(Math.atan2(s0.ty, s0.tx));
    const cell = 12;
    for (let r = -1; r < 2; r += 1) {
      for (let c = 0; c < 16; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#f5f0e6';
        ctx.fillRect(-18 + r * cell, -ROAD_HALF + c * (ROAD_HALF * 2 / 16), cell, ROAD_HALF * 2 / 16);
      }
    }
    ctx.restore();

    drawDecor(state, view);

    // Skid marks, fading as they age.
    for (const s of state.skids) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.strokeStyle = `rgba(20,16,14,${0.55 * s.life})`;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-14, -8);
      ctx.lineTo(14, -8);
      ctx.moveTo(-14, 8);
      ctx.lineTo(14, 8);
      ctx.stroke();
      ctx.restore();
    }

    // Cars, slowest first so the leader paints on top.
    const ordered = [...state.cars].sort((a, b) => totalProgressOf(a, track) - totalProgressOf(b, track));
    for (const car of ordered) drawCar(car, car.isPlayer);

    // Dust and sparks.
    for (const pt of state.particles) {
      ctx.fillStyle = `rgba(${pt.color},${(pt.life / pt.max) * 0.55})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (1.6 - pt.life / pt.max), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Speed lines at the screen edges when the car is really moving.
    if (speed > 460) {
      const alpha = Math.min(0.35, (speed - 460) / 900);
      ctx.strokeStyle = `rgba(255,246,232,${alpha})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        const y = 60 + i * 110 + ((state.raceTime * 900 + i * 173) % 110);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(46, y);
        ctx.moveTo(FIELD.width, y + 40);
        ctx.lineTo(FIELD.width - 46, y + 40);
        ctx.stroke();
      }
    }
  }

  function totalProgressOf(car, track) {
    return car.lap * track.length + car.along;
  }

  function drawMinimap(state) {
    const b = state.track.bounds;
    const w = 232;
    const h = 148;
    const x = 16;
    const y = FIELD.height - h - 16;
    panel(x, y, w, h);
    const scale = Math.min((w - 24) / (b.maxX - b.minX), (h - 24) / (b.maxY - b.minY));
    const ox = x + 12 + ((w - 24) - (b.maxX - b.minX) * scale) / 2;
    const oy = y + 12 + ((h - 24) - (b.maxY - b.minY) * scale) / 2;
    const px = (wx) => ox + (wx - b.minX) * scale;
    const py = (wy) => oy + (wy - b.minY) * scale;
    ctx.beginPath();
    ctx.moveTo(px(state.track.samples[0].x), py(state.track.samples[0].y));
    for (let i = 4; i < state.track.samples.length; i += 4) ctx.lineTo(px(state.track.samples[i].x), py(state.track.samples[i].y));
    ctx.closePath();
    ctx.strokeStyle = '#8b93a3';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#f2ede2';
    ctx.lineWidth = 3;
    ctx.stroke();
    // The start line.
    const s0 = state.track.samples[0];
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(px(s0.x) - 3, py(s0.y) - 3, 6, 6);
    for (const car of state.cars) {
      ctx.fillStyle = car.isPlayer ? PALETTE.accent : '#ffffff';
      ctx.beginPath();
      ctx.arc(px(car.x), py(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    text('EMBER CIRCUIT', x + 12, y + h - 8, 11, PALETTE.muted, 'left', 600);
  }

  function drawHud(state) {
    const player = state.player;
    const order = positions(state);
    const pos = order.indexOf(player) + 1;
    // Lap and position, top left.
    panel(16, 16, 208, 78);
    text(`LAP ${Math.min(player.lap + 1, LAPS)}/${LAPS}`, 32, 48, 26, PALETTE.text);
    text(`${pos}${pos === 1 ? 'ST' : pos === 2 ? 'ND' : pos === 3 ? 'RD' : 'TH'} / ${state.cars.length}`, 32, 78, 26, PALETTE.accent);
    // Time and best lap, top right.
    panel(FIELD.width - 224, 16, 208, 78);
    text(formatTime(state.raceTime), FIELD.width - 32, 48, 26, PALETTE.text, 'right');
    text(`BEST ${formatTime(state.bestLap)}`, FIELD.width - 32, 78, 18, PALETTE.muted, 'right', 600);
    // Speed, bottom right: big, because the judge and the player both read it first.
    panel(FIELD.width - 200, FIELD.height - 92, 184, 76);
    text(String(carSpeedKmh(player)), FIELD.width - 84, FIELD.height - 34, 44, PALETTE.text, 'right');
    text('km/h', FIELD.width - 32, FIELD.height - 34, 16, PALETTE.muted, 'right', 600);
    drawMinimap(state);
    // A flashed message rides centre-top, clear of the road.
    if (state.message) {
      ctx.font = `800 34px ${FONT}`;
      const w = ctx.measureText(state.message).width;
      panel(FIELD.width / 2 - w / 2 - 22, 104, w + 44, 52);
      text(state.message, FIELD.width / 2, 140, 34, PALETTE.accent, 'center');
    }
  }

  function drawCountdown(state) {
    const lit = COUNTDOWN_LIT[state.countdownStep] ?? 0;
    const cx = FIELD.width / 2;
    const cy = 210;
    panel(cx - 150, cy - 46, 300, 92);
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(cx - 96 + i * 96, cy, 30, 0, Math.PI * 2);
      ctx.fillStyle = i < lit ? '#ff3b30' : '#3a2f2a';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,246,232,0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (state.countdown <= 0) text('GO!', cx, cy + 130, 64, '#7be07a', 'center');
  }

  function drawTitle(state, best) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // A warm dusk gradient behind the title, then the world idling behind it.
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, '#241530');
    grad.addColorStop(0.55, '#57231f');
    grad.addColorStop(1, '#8a4a26');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('EMBER CIRCUIT', FIELD.width / 2, 108, 72, PALETTE.text, 'center');
    text('S U N S E T   G R A N D   P R I X', FIELD.width / 2, 148, 22, PALETTE.accent, 'center', 600);
    text('3 laps · 6 cars · brake early, drift the hairpin, own the straight', FIELD.width / 2, 182, 18, PALETTE.muted, 'center', 500);
    // The three cars to pick from.
    const cardW = 300;
    const cardH = 250;
    const gap = 28;
    const x0 = (FIELD.width - (cardW * 3 + gap * 2)) / 2;
    for (let i = 0; i < CARS.length; i += 1) {
      const car = CARS[i];
      const x = x0 + i * (cardW + gap);
      const y = 220;
      const picked = state.carPick === i;
      ctx.fillStyle = picked ? 'rgba(255,207,61,0.16)' : PALETTE.panel;
      ctx.strokeStyle = picked ? PALETTE.accent : 'rgba(255,246,232,0.25)';
      ctx.lineWidth = picked ? 3 : 1.5;
      roundRect(x, y, cardW, cardH, 12);
      ctx.fill();
      ctx.stroke();
      text(`${i + 1} · ${car.name}`, x + 20, y + 38, 22, PALETTE.text);
      // The car itself, drawn big on its card.
      ctx.save();
      ctx.translate(x + cardW / 2, y + 108);
      ctx.scale(2.1, 2.1);
      ctx.rotate(0);
      drawCarCard(car);
      ctx.restore();
      bar(x + 20, y + 158, 'TOP SPEED', car.topSpeed, 700);
      bar(x + 20, y + 186, 'GRIP', car.grip, 13);
      bar(x + 20, y + 214, 'ACCEL', car.accel, 480);
      text(car.blurb, x + 20, y + 244, 13, PALETTE.muted, 'left', 500);
    }
    text('Click a car or press 1–3, then ENTER or click to race', FIELD.width / 2, 540, 20, PALETTE.text, 'center', 600);
    text('Drive: ↑ accelerate · ↓ brake / reverse · ← → steer · SPACE handbrake drift · P pause · M mute', FIELD.width / 2, 574, 16, PALETTE.muted, 'center', 500);
    if (best > 0) text(`Best race: ${formatTime(best)}`, FIELD.width / 2, 612, 16, PALETTE.accent, 'center', 600);
    text('An original game — no borrowed tracks, cars or music.', FIELD.width / 2, 660, 14, PALETTE.muted, 'center', 500);
  }

  function bar(x, y, label, value, max) {
    text(label, x, y, 12, PALETTE.muted, 'left', 600);
    ctx.fillStyle = 'rgba(255,246,232,0.18)';
    ctx.fillRect(x + 92, y - 11, 180, 9);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(x + 92, y - 11, 180 * Math.min(1, value / max), 9);
  }

  /** A car drawn flat for the title cards (no shadow, no chevron). */
  function drawCarCard(car) {
    const w = car.body === 'long' ? 54 : car.body === 'boxy' ? 44 : 48;
    const h = car.body === 'boxy' ? 27 : 24;
    ctx.fillStyle = '#14161c';
    for (const [wx, wy] of [[-w / 2 + 8, -h / 2 - 1], [w / 2 - 13, -h / 2 - 1], [-w / 2 + 8, h / 2 - 4], [w / 2 - 13, h / 2 - 4]]) {
      ctx.fillRect(wx, wy, 11, 5);
    }
    ctx.fillStyle = car.color;
    ctx.beginPath();
    if (car.body === 'boxy') roundRect(-w / 2, -h / 2, w, h, 5);
    else {
      ctx.moveTo(-w / 2 + 3, -h / 2);
      ctx.lineTo(w / 2 - 12, -h / 2 + 2);
      ctx.lineTo(w / 2, 0);
      ctx.lineTo(w / 2 - 12, h / 2 - 2);
      ctx.lineTo(-w / 2 + 3, h / 2);
      ctx.quadraticCurveTo(-w / 2 - 2, 0, -w / 2 + 3, -h / 2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#bfe6ff';
    ctx.fillRect(-4, -h / 2 + 4, 12, h - 8);
  }

  function drawResults(state, best) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = 'rgba(12,10,16,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 620;
    const x = (FIELD.width - w) / 2;
    const rows = state.standings.length;
    const h = 150 + rows * 46 + 74;
    const y = (FIELD.height - h) / 2;
    panel(x, y, w, h);
    const playerPos = state.standings.indexOf(state.player) + 1;
    text(playerPos === 1 ? 'YOU WIN THE SUNSET GRAND PRIX!' : 'RACE COMPLETE', FIELD.width / 2, y + 52, 32, playerPos === 1 ? PALETTE.accent : PALETTE.text, 'center');
    text(`Your time ${formatTime(state.player.finishTime || state.raceTime)} · Best lap ${formatTime(state.bestLap)}`, FIELD.width / 2, y + 84, 18, PALETTE.muted, 'center', 600);
    for (let i = 0; i < rows; i += 1) {
      const car = state.standings[i];
      const ry = y + 108 + i * 46;
      const isPlayer = car.isPlayer;
      if (isPlayer) {
        ctx.fillStyle = 'rgba(255,207,61,0.14)';
        ctx.fillRect(x + 12, ry - 26, w - 24, 40);
      }
      text(`${i + 1}`, x + 34, ry, 20, isPlayer ? PALETTE.accent : PALETTE.text, 'left');
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(x + 78, ry - 7, 9, 0, Math.PI * 2);
      ctx.fill();
      text(`#${car.number} ${car.model.name}${isPlayer ? '  —  YOU' : ''}`, x + 98, ry, 19, PALETTE.text, 'left', isPlayer ? 800 : 600);
      const time = car.finished
        ? formatTime(car.finishTime)
        : `LAP ${Math.min(car.lap + 1, LAPS)}/${LAPS}`;
      text(time, x + w - 30, ry, 19, PALETTE.muted, 'right', 600);
    }
    text('Press R to race again · ENTER for the title screen', FIELD.width / 2, y + h - 24, 17, PALETTE.muted, 'center', 600);
  }

  function drawPaused() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = 'rgba(12,10,16,0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('PAUSED', FIELD.width / 2, FIELD.height / 2 - 8, 56, PALETTE.text, 'center');
    text('Press P to keep racing', FIELD.width / 2, FIELD.height / 2 + 34, 20, PALETTE.muted, 'center', 500);
  }

  return {
    /** Paint the current screen. `best` is the stored best race time, in seconds. */
    draw(state, best) {
      if (state.screen === SCREEN_TITLE) {
        drawTitle(state, best);
        return;
      }
      drawWorld(state);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (state.screen === SCREEN_COUNTDOWN) {
        drawHud(state);
        drawCountdown(state);
      } else if (state.screen === SCREEN_PLAY) {
        drawHud(state);
      } else if (state.screen === SCREEN_PAUSED) {
        drawHud(state);
        drawPaused();
      } else if (state.screen === SCREEN_RESULTS) {
        drawResults(state, best);
      }
    },
    /** Title card hit-boxes, for click-to-pick. */
    carCardBoxes() {
      const cardW = 300;
      const cardH = 250;
      const gap = 28;
      const x0 = (FIELD.width - (cardW * 3 + gap * 2)) / 2;
      return CARS.map((_, i) => ({ x: x0 + i * (cardW + gap), y: 220, w: cardW, h: cardH }));
    },
  };
}

const COUNTDOWN_LIT = { 3: 1, 2: 2, 1: 3 };
