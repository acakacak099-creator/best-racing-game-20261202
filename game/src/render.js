// render.js — everything the eye sees: the grass, the figure-8 road, the cars,
// tyre marks and dust, the speed lines, and the HUD (lap, position, speed,
// timer, minimap). The HUD lives in a slim top bar and the corners so it
// never covers the road.

import { POINTS, SAMPLES, ROAD_HALF, START_INDEX, WORLD, CROSS } from './track.js';
import { CAR_LENGTH, CAR_WIDTH } from './physics.js';

const VIEW_W = 1280;
const VIEW_H = 800;

// Grass: a pre-rendered tile so the frame stays cheap.
let grassTile = null;
function getGrass() {
  if (grassTile) return grassTile;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#2d6a2e';
  g.fillRect(0, 0, 256, 256);
  // Mow stripes.
  g.fillStyle = '#2a632b';
  for (let y = 0; y < 256; y += 64) g.fillRect(0, y, 256, 32);
  // Speckles.
  for (let i = 0; i < 500; i++) {
    g.fillStyle = Math.random() < 0.5 ? '#337a35' : '#276127';
    g.fillRect((Math.random() * 256) | 0, (Math.random() * 256) | 0, 3, 3);
  }
  grassTile = c;
  return c;
}

function traceRoad(ctx) {
  ctx.beginPath();
  ctx.moveTo(POINTS[0].x, POINTS[0].y);
  for (let i = 1; i <= SAMPLES; i++) {
    const p = POINTS[i % SAMPLES];
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

function drawTrack(ctx) {
  // Road bed: dark border, then asphalt, then edge lines and centre dashes.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#1c1c22';
  ctx.lineWidth = ROAD_HALF * 2 + 14;
  traceRoad(ctx);
  ctx.stroke();
  ctx.strokeStyle = '#3a3a42';
  ctx.lineWidth = ROAD_HALF * 2;
  traceRoad(ctx);
  ctx.stroke();
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 30]);
  traceRoad(ctx);
  ctx.stroke();
  ctx.setLineDash([]);
  // Kerbs: red/white ticks around the hairpin at the right tip (sample 0).
  for (let k = -28; k < 28; k++) {
    const p = POINTS[(((k % SAMPLES) + SAMPLES) % SAMPLES)];
    const n = POINTS[(((k + 1) % SAMPLES) + SAMPLES) % SAMPLES];
    ctx.strokeStyle = (k % 2 + 2) % 2 === 0 ? '#e5484d' : '#f5f5f5';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(n.x, n.y);
    ctx.stroke();
  }
  // Start/finish: a chequered band across the road at the start line.
  const s = POINTS[START_INDEX];
  const dx = Math.cos(s.angle);
  const dy = Math.sin(s.angle);
  const nx = -dy;
  const ny = dx;
  const rows = 2;
  const cols = 8;
  for (let r = 0; r < rows; r++) {
    for (let cIdx = 0; cIdx < cols; cIdx++) {
      const w = (ROAD_HALF * 2) / cols;
      const along = (r - 0.5) * 14;
      const across = -ROAD_HALF + cIdx * w;
      ctx.fillStyle = (r + cIdx) % 2 === 0 ? '#f5f5f5' : '#111111';
      ctx.save();
      ctx.translate(s.x + dx * along + nx * across, s.y + dy * along + ny * across);
      ctx.rotate(s.angle);
      ctx.fillRect(0, 0, 14, w + 1);
      ctx.restore();
    }
  }
  // Crossover overpass: a short deck drawn over the crossing so the figure-8
  // reads as a bridge, not a flat intersection.
  const cx = CROSS[0];
  const cy = CROSS[1];
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 10, 95, 62, 0.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawCar(ctx, racer) {
  const car = racer.car;
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(3, 5, CAR_LENGTH * 0.62, CAR_WIDTH * 0.62, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  // Drift lean: the body turns a touch more than the velocity.
  const lean = car.drifting ? car.steerVis * 0.12 : 0;
  ctx.rotate(lean);
  // Wheels.
  ctx.fillStyle = '#0d0d0f';
  const wl = CAR_LENGTH * 0.32;
  const ww = CAR_WIDTH * 0.5 + 2;
  for (const [wx, wy] of [[wl, -ww], [wl, ww], [-wl, -ww], [-wl, ww]]) {
    ctx.fillRect(wx - 6, wy - 3, 12, 6);
  }
  // Body: nose, cockpit, rear wing — a silhouette that reads at a glance.
  ctx.fillStyle = racer.color;
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, 5, 3);
  ctx.fill();
  ctx.fillStyle = '#101018';
  roundRect(ctx, -4, -CAR_WIDTH / 2 + 3, 12, CAR_WIDTH - 6, 4);
  ctx.fill();
  ctx.fillStyle = racer.color;
  ctx.fillRect(-CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 - 2, 5, CAR_WIDTH + 4);
  // Number on the roof.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(racer.number), 2, 0);
  ctx.restore();
  // "YOU" marker above the player's car.
  if (racer.isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y - CAR_WIDTH - 14);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(-7, -4);
    ctx.lineTo(7, -4);
    ctx.closePath();
    ctx.fill();
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOU', 0, -12);
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawMinimap(ctx, racers) {
  const mw = 210;
  const mh = 112;
  const mx = VIEW_W - mw - 16;
  const my = VIEW_H - mh - 16;
  ctx.save();
  ctx.fillStyle = 'rgba(10,12,16,0.78)';
  roundRect(ctx, mx - 8, my - 8, mw + 16, mh + 16, 10);
  ctx.fill();
  const sx = mw / WORLD.w;
  const sy = mh / WORLD.h;
  const s = Math.min(sx, sy);
  const ox = mx + (mw - WORLD.w * s) / 2;
  const oy = my + (mh - WORLD.h * s) / 2;
  ctx.strokeStyle = '#9aa0a6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ox + (POINTS[0].x - WORLD.x) * s, oy + (POINTS[0].y - WORLD.y) * s);
  for (let i = 1; i <= SAMPLES; i += 4) {
    const p = POINTS[i % SAMPLES];
    ctx.lineTo(ox + (p.x - WORLD.x) * s, oy + (p.y - WORLD.y) * s);
  }
  ctx.closePath();
  ctx.stroke();
  for (const r of racers) {
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(ox + (r.car.x - WORLD.x) * s, oy + (r.car.y - WORLD.y) * s, r.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (r.isPlayer) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function fmtTime(t) {
  if (!isFinite(t) || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t * 1000) % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

// state: { racers, player, phase, countdown, message, messageUntil, time,
//   bestLap, camera, tyreMarks, particles, now }
export function render(ctx, state) {
  const { camera } = state;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);

  // World pass.
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(camera.scale, camera.scale);
  ctx.translate(-camera.x, -camera.y);
  // Grass.
  const grass = getGrass();
  const pat = ctx.createPattern(grass, 'repeat');
  ctx.fillStyle = pat;
  ctx.fillRect(camera.x - VIEW_W / 2 / camera.scale - 40, camera.y - VIEW_H / 2 / camera.scale - 40,
    VIEW_W / camera.scale + 80, VIEW_H / camera.scale + 80);
  drawTrack(ctx);
  // Tyre marks.
  for (const m of state.tyreMarks) {
    ctx.strokeStyle = `rgba(15,15,18,${(m.life * 0.55).toFixed(3)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
  }
  // Dust.
  for (const p of state.particles) {
    ctx.fillStyle = `rgba(214,196,150,${(p.life * 0.5).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  // Cars, slowest first so the leader draws on top.
  const sorted = [...state.racers].sort((a, b) => a.progress - b.progress);
  for (const r of sorted) drawCar(ctx, r);
  ctx.restore();

  // Speed lines at high speed.
  const speed01 = Math.min(1, state.player.car.speed / 540);
  if (speed01 > 0.55 && state.phase === 'race') {
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${((speed01 - 0.55) * 0.5).toFixed(3)})`;
    ctx.lineWidth = 2;
    const cx = VIEW_W / 2;
    const cy = VIEW_H / 2;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + state.now * 0.002;
      const r0 = 340 + (i % 3) * 40;
      const r1 = r0 + 60 + speed01 * 60;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  // HUD top bar.
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,14,0.72)';
  ctx.fillRect(0, 0, VIEW_W, 64);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#9aa0a6';
  ctx.fillText('LAP', 20, 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`${Math.min(state.player.lap, 3)}/3`, 20, 46);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#9aa0a6';
  ctx.fillText('POSITION', 130, 20);
  ctx.fillStyle = state.player.position === 1 ? '#ffd166' : '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`${state.player.position}/5`, 130, 46);
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#9aa0a6';
  ctx.fillText('RACE TIME', VIEW_W / 2, 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(fmtTime(state.time), VIEW_W / 2, 46);
  ctx.textAlign = 'right';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#9aa0a6';
  ctx.fillText('SPEED', VIEW_W - 150, 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`${Math.round(state.player.car.speed * 0.45)}`, VIEW_W - 110, 46);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#9aa0a6';
  ctx.fillText('km/h', VIEW_W - 20, 46);
  ctx.restore();

  // Best lap, bottom-left.
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,14,0.72)';
  roundRect(ctx, 12, VIEW_H - 58, 250, 44, 8);
  ctx.fill();
  ctx.fillStyle = '#9aa0a6';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('BEST LAP', 24, VIEW_H - 36);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(fmtTime(state.bestLap), 110, VIEW_H - 36);
  ctx.restore();

  drawMinimap(ctx, state.racers);

  // Centre message (countdown / warnings / results).
  if (state.phase === 'countdown') {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const n = state.countdown;
    ctx.font = 'bold 150px sans-serif';
    ctx.fillStyle = n === 'GO!' ? '#7CFC66' : '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 24;
    ctx.fillText(n, VIEW_W / 2, VIEW_H / 2 - 40);
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('TURBO RING — 3 LAPS', VIEW_W / 2, VIEW_H / 2 + 70);
    ctx.restore();
  } else if (state.phase === 'menu') {
    ctx.save();
    ctx.fillStyle = 'rgba(8,10,14,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 84px sans-serif';
    ctx.fillText('TURBO RING', VIEW_W / 2, VIEW_H / 2 - 130);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('Figure-8 circuit GP — 3 laps, 5 cars', VIEW_W / 2, VIEW_H / 2 - 60);
    ctx.font = '22px sans-serif';
    ctx.fillStyle = '#c8ccd2';
    ctx.fillText('Arrows / WASD to drive — SPACE to drift — R to restart', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.fillStyle = '#7CFC66';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('Click or press ENTER to race', VIEW_W / 2, VIEW_H / 2 + 60);
    ctx.restore();
  } else if (state.phase === 'finished') {
    ctx.save();
    ctx.fillStyle = 'rgba(8,10,14,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const pw = 460;
    const ph = 300;
    ctx.fillStyle = '#101318';
    roundRect(ctx, VIEW_W / 2 - pw / 2, VIEW_H / 2 - ph / 2, pw, ph, 16);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(state.player.position === 1 ? 'YOU WIN!' : 'RACE OVER', VIEW_W / 2, VIEW_H / 2 - 100);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`Finished ${state.player.position} of 5`, VIEW_W / 2, VIEW_H / 2 - 40);
    ctx.font = '22px sans-serif';
    ctx.fillStyle = '#c8ccd2';
    ctx.fillText(`Total time  ${fmtTime(state.time)}`, VIEW_W / 2, VIEW_H / 2 + 10);
    ctx.fillText(`Best lap  ${fmtTime(state.bestLap)}`, VIEW_W / 2, VIEW_H / 2 + 48);
    ctx.fillStyle = '#7CFC66';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Press R to race again', VIEW_W / 2, VIEW_H / 2 + 100);
    ctx.restore();
  }

  // Transient toast (e.g. FINAL LAP).
  if (state.message && state.now < state.messageUntil) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 12;
    ctx.fillText(state.message, VIEW_W / 2, 110);
    ctx.restore();
  }
}

export { fmtTime };
