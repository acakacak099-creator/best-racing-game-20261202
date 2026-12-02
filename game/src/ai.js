// ai.js — rival drivers: chase a point ahead on the centreline, brake for
// corners, and rubber-band gently so the field stays close all race.

import { POINTS, SAMPLES, nearestIndex, pointAhead } from './track.js';

// Per-driver pace: top speed and aggression multipliers, so the cars play
// differently. Seeded per driver id, fixed for the race.
export function driverPace(id) {
  const s = (id * 2654435761) % 1000 / 1000;
  return {
    topSpeed: 0.94 + s * 0.09,
    aggression: 0.9 + s * 0.2,
  };
}

// Drive one car: returns an input shaped like the player's {throttle, brake,
// steer, drift}. `self` is the racer record (car + progress), `player` the
// player's racer record, used only for the rubber band.
export function driveAI(self, player, dt) {
  const car = self.car;
  const pace = self.pace;

  // Where am I on the track? Search near the last known sample. Read-only
  // here: the physics step owns the sample and the race progress, and two
  // writers made the progress stall (a lap that never counted).
  const near = nearestIndex(car.x, car.y, self.sample);
  const sample = near.index;
  self.offTrack = near.dist > 58;

  // Look ahead: further on fast straights, closer in the twisty bits.
  const ahead = 22 + Math.round(Math.min(car.speed / 40, 14));
  const target = pointAhead(sample, ahead);

  // Steer toward the target point.
  const dx = target.x - car.x;
  const dy = target.y - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.angle;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Brake for corners: the road bends at most ~0.025 rad a sample, and the
  // tightest turns (radius ~220) only hold about 420 u/s, so cap the speed
  // by the sharpest bend in the next stretch of road.
  let curveAhead = 0;
  for (let k = 4; k <= 45; k += 5) {
    curveAhead = Math.max(curveAhead, Math.abs(pointAhead(sample, k).curve));
  }
  const cornerSpeed = curveAhead > 0.004 ? Math.min(470, 10.6 / curveAhead) : 470;
  const needBrake = car.speed > cornerSpeed + 15;

  // Rubber band: the field stays close. If I am well ahead of the player I
  // ease off; if I am behind I push a little harder. Small enough that the
  // player still decides the race.
  const gap = self.progress - (player ? player.progress : 0);
  const band = Math.max(0.9, Math.min(1.1, 1 - gap / 9000));

  const throttle = needBrake ? 0 : Math.min(1, pace.topSpeed * band);
  return {
    throttle,
    brake: needBrake ? 0.9 : 0,
    steer,
    drift: curveAhead > 0.016 && Math.abs(diff) > 0.55 && car.speed > 260,
  };
}
