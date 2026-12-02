// track.js — the circuit: a figure-8 (lemniscate) sampled analytically, so
// the two branches cross once, in the middle, at right angles — never
// parallel, never sharing road. That matters: the lap tracker and the AI
// both follow the centreline by nearest sample, and a clean crossing keeps
// them on the right branch.
//
//   x(t) = cx + RX * cos(t)
//   y(t) = cy + RY * sin(t) * cos(t)        t in [0, 2π)
// The lobes sit left and right of the crossover at the centre. The right
// tip is the hairpin; the bottom arcs are the long straights.

// Control points are kept for reference only; the centreline is analytic.
export const CROSS = [950, 550];
export const ROAD_HALF = 58; // half the road width, world units
export const SAMPLES = 720; // samples around the loop
export const WORLD = { x: 60, y: 90, w: 1820, h: 950 };

const CX = 950;
const CY = 550;
const RX = 700;
const RY = 620;

// The sampled centreline: [{x, y, angle, curve}] — angle is the driving
// direction, curve is the signed turn rate (for brake hints and AI).
export const POINTS = [];
for (let i = 0; i < SAMPLES; i++) {
  const t = (i / SAMPLES) * Math.PI * 2;
  const x = CX + RX * Math.cos(t);
  const y = CY + RY * Math.sin(t) * Math.cos(t);
  POINTS.push({ x, y, angle: 0, curve: 0 });
}
for (let i = 0; i < SAMPLES; i++) {
  const a = POINTS[i];
  const b = POINTS[(i + 1) % SAMPLES];
  const c = POINTS[(i + 2) % SAMPLES];
  a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  const turn = Math.atan2(c.y - b.y, c.x - b.x) - a.angle;
  a.curve = Math.atan2(Math.sin(turn), Math.cos(turn));
}

export const TRACK_LENGTH = (() => {
  let len = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const a = POINTS[i];
    const b = POINTS[(i + 1) % SAMPLES];
    len += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return len;
})();

// Start line: the bottom of the right lobe (its long straight), heading
// west along the bottom. Grid spots sit just behind it, by the hairpin.
export const START_INDEX = (() => {
  let best = 0;
  let bestY = -Infinity;
  for (let i = 0; i < SAMPLES; i++) {
    const p = POINTS[i];
    if (p.x > CX && p.y > bestY) {
      bestY = p.y;
      best = i;
    }
  }
  return best;
})();

// Nearest centreline sample to (x, y), searching only a window around `hint`
// so the crossover never snaps a car onto the wrong branch. The branches
// meet at right angles, so their samples near the crossing are hundreds of
// indices apart — far outside this window.
export function nearestIndex(x, y, hint) {
  const W = 70;
  let best = hint;
  let bestD = Infinity;
  for (let k = -W; k <= W; k++) {
    const i = (((hint + k) % SAMPLES) + SAMPLES) % SAMPLES;
    const p = POINTS[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// Signed lateral offset from the centreline at sample i (+ = left of travel).
export function lateralOffset(x, y, i) {
  const p = POINTS[i];
  const dx = x - p.x;
  const dy = y - p.y;
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  return dx * nx + dy * ny;
}

// Point on the centreline `ahead` samples past index i.
export function pointAhead(i, ahead) {
  return POINTS[(((i + ahead) % SAMPLES) + SAMPLES) % SAMPLES];
}
