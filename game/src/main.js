// main.js — the race itself: states (menu, countdown, race, finished), the
// fixed-timestep loop, lap/position tracking, the camera, tyre marks, dust,
// and the ?demo=1 autopilot that drives the player car for screenshots.

import { POINTS, SAMPLES, START_INDEX, ROAD_HALF, nearestIndex } from './track.js';
import { makeCar, stepCar, kmh } from './physics.js';
import { driveAI, driverPace } from './ai.js';
import { makeInput, driveInput } from './input.js';
import { makeAudio } from './audio.js';
import { render } from './render.js';

const LAPS = 3;
const VIEW_W = 1280;
const VIEW_H = 800;
const params = new URLSearchParams(location.search);
const DEMO = params.get('demo') === '1';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const input = makeInput();
const audio = makeAudio();
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('keydown', () => audio.unlock(), { once: true });

const COLORS = [
  { color: '#22d3ee', number: 7, isPlayer: true },
  { color: '#f97316', number: 3 },
  { color: '#ef4444', number: 12 },
  { color: '#a855f7', number: 21 },
  { color: '#22c55e', number: 44 },
];

function gridSpot(i) {
  const sample = START_INDEX - 18 - i * 16;
  const p = POINTS[((sample % SAMPLES) + SAMPLES) % SAMPLES];
  const lat = i % 2 === 0 ? -26 : 26;
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  return { x: p.x + nx * lat, y: p.y + ny * lat, angle: p.angle, sample };
}

function makeRacers() {
  return COLORS.map((c, i) => {
    const spot = gridSpot(i);
    return {
      car: makeCar(spot.x, spot.y, spot.angle),
      sample: spot.sample,
      raw: 0,
      startOffset: START_INDEX - spot.sample,
      progress: -(START_INDEX - spot.sample),
      lap: 1,
      position: i + 1,
      color: c.color,
      number: c.number,
      isPlayer: !!c.isPlayer,
      pace: driverPace(i + 1),
      offTrack: false,
      bestProgress: -(START_INDEX - spot.sample),
      finished: false,
    };
  });
}

let racers = makeRacers();
let player = racers[0];
let phase = 'menu'; // menu | countdown | race | finished
let countdownT = 0;
let lastCount = 4;
let time = 0;
let lapStart = 0;
let bestLap = Infinity;
let message = '';
let messageUntil = 0;
let menuT = 0;
const camera = { x: player.car.x, y: player.car.y, scale: 0.66 };
const tyreMarks = [];
const particles = [];
const prevRear = new Map();

function toast(text, seconds) {
  message = text;
  messageUntil = nowSec() + seconds;
}

let nowSecVal = 0;
function nowSec() {
  return nowSecVal;
}

function resetRace() {
  racers = makeRacers();
  player = racers[0];
  time = 0;
  lapStart = 0;
  bestLap = Infinity;
  tyreMarks.length = 0;
  particles.length = 0;
  prevRear.clear();
  phase = 'countdown';
  countdownT = 3.4;
  lastCount = 4;
  camera.x = player.car.x;
  camera.y = player.car.y;
}

function updateRacer(r, dt, drive) {
  const near = nearestIndex(r.car.x, r.car.y, r.sample);
  const oldSample = r.sample;
  r.sample = near.index;
  let delta = near.index - oldSample;
  if (delta > SAMPLES / 2) delta -= SAMPLES;
  if (delta < -SAMPLES / 2) delta += SAMPLES;
  r.raw += delta;
  r.progress = r.raw - r.startOffset;
  if (r.progress > r.bestProgress) r.bestProgress = r.progress;
  r.offTrack = near.dist > ROAD_HALF + 6;

  stepCar(r.car, drive, dt, !r.offTrack);

  // Tyre marks + dust from the rear wheels while sliding or off the road.
  const rearX = r.car.x - Math.cos(r.car.angle) * 12;
  const rearY = r.car.y - Math.sin(r.car.angle) * 12;
  const prev = prevRear.get(r);
  const sliding = r.car.drifting || (Math.abs(drive.steer) > 0.7 && r.car.speed > 300);
  // Tyre marks only on the road: a long black arc across the grass reads as
  // a rendering bug, not a skid. Off-track sliding kicks up dust instead.
  if (sliding && r.car.speed > 120 && !r.offTrack) {
    if (prev) {
      tyreMarks.push({ x1: prev.x, y1: prev.y, x2: rearX, y2: rearY, life: 1 });
      if (tyreMarks.length > 500) tyreMarks.splice(0, tyreMarks.length - 500);
    }
    if (Math.random() < 0.5) {
      particles.push({
        x: rearX + (Math.random() - 0.5) * 10,
        y: rearY + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 30,
        vy: (Math.random() - 0.5) * 30,
        size: 3 + Math.random() * 5,
        life: 0.8,
      });
    }
  }
  if (r.offTrack && r.car.speed > 80 && Math.random() < 0.6) {
    particles.push({
      x: rearX, y: rearY,
      vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
      size: 4 + Math.random() * 6, life: 0.9,
    });
  }
  prevRear.set(r, { x: rearX, y: rearY });
}

function updatePositions() {
  const order = [...racers].sort((a, b) => b.progress - a.progress);
  order.forEach((r, i) => {
    r.position = i + 1;
  });
}

function update(dt) {
  // Menu.
  if (phase === 'menu') {
    menuT += dt;
    if (DEMO && menuT > 0.6) resetRace();
    if (input.enter || input.clicked) {
      input.enter = false;
      input.clicked = null;
      resetRace();
    }
    return;
  }

  // Countdown: cars hold still, numbers tick.
  if (phase === 'countdown') {
    countdownT -= dt;
    const n = Math.ceil(countdownT);
    if (n !== lastCount && n >= 0) {
      lastCount = n;
      audio.beep(n === 0);
    }
    if (countdownT <= 0) {
      phase = 'race';
      lapStart = 0;
      audio.beep(true);
    }
    return;
  }

  if (phase === 'finished') {
    if (input.restart || input.enter) {
      input.restart = false;
      input.enter = false;
      resetRace();
    }
    // AI cars keep circulating behind the results panel.
    for (const r of racers) {
      if (r.isPlayer) continue;
      updateRacer(r, dt, driveAI(r, player, dt));
    }
    updatePositions();
    return;
  }

  // Race.
  time += dt;
  if (input.restart) {
    input.restart = false;
    resetRace();
    return;
  }

  const playerDrive = DEMO
    ? driveAI(player, null, dt)
    : driveInput(input);
  updateRacer(player, dt, playerDrive);
  for (const r of racers) {
    if (r.isPlayer) continue;
    updateRacer(r, dt, driveAI(r, player, dt));
  }
  updatePositions();

  // Laps.
  const lap = Math.min(Math.floor(player.progress / SAMPLES) + 1, LAPS);
  if (lap > player.lap) {
    const lapTime = time - lapStart;
    if (lapTime > 5) {
      if (lapTime < bestLap) bestLap = lapTime;
      lapStart = time;
    }
    player.lap = lap;
    if (lap === LAPS) toast('FINAL LAP', 2.5);
  }
  if (player.progress >= LAPS * SAMPLES) {
    player.finished = true;
    phase = 'finished';
    audio.update(0, false, false);
  }

  // Wrong way warning.
  if (player.progress < player.bestProgress - 80) {
    toast('WRONG WAY — TURN AROUND', 1.2);
  }

  // Camera follows the player.
  const tx = player.car.x;
  const ty = player.car.y;
  const k = 1 - Math.exp(-4.5 * dt);
  camera.x += (tx - camera.x) * k;
  camera.y += (ty - camera.y) * k;

  // Decay marks and dust.
  for (let i = tyreMarks.length - 1; i >= 0; i--) {
    tyreMarks[i].life -= dt * 0.12;
    if (tyreMarks[i].life <= 0) tyreMarks.splice(i, 1);
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) particles.splice(i, 1);
  }

  audio.update(Math.min(1, player.car.speed / 540), player.car.drifting, true);
}

function draw() {
  const countdownText =
    phase === 'countdown'
      ? countdownT > 0.4
        ? String(Math.max(1, Math.ceil(countdownT - 0.4)))
        : 'GO!'
      : '';
  render(ctx, {
    racers,
    player,
    phase,
    countdown: countdownText,
    message,
    messageUntil,
    time,
    bestLap,
    camera,
    tyreMarks,
    particles,
    now: nowSecVal,
  });
}

// Fixed timestep, 120 Hz. The loop is driven by setTimeout, not
// requestAnimationFrame: under headless virtual time only timers advance,
// so an rAF loop freezes on the menu. In a real browser 16 ms timers still
// give a smooth 60 fps.
let last = performance.now();
let acc = 0;
function frame(t) {
  const dtMs = Math.min(5000, t - last);
  last = t;
  nowSecVal = t / 1000;
  acc += dtMs / 1000;
  const step = 1 / 120;
  let n = 0;
  while (acc >= step && n < 600) {
    update(step);
    acc -= step;
    n++;
  }
  if (n === 600) acc = 0;
  draw();
  setTimeout(() => frame(performance.now()), 16);
}
setTimeout(() => frame(performance.now()), 16);
