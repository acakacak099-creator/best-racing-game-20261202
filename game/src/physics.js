// physics.js — arcade car physics: a velocity vector, strong lateral grip on
// the road, loose grip while drifting, and slow going off the road.

export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;

// One car: position, heading, velocity vector, and race progress.
export function makeCar(x, y, angle) {
  return {
    x, y, angle,
    vx: 0, vy: 0,
    speed: 0,
    offTrack: false,
    drifting: false,
    steerVis: 0, // smoothed steering, for the drawn wheels/body lean
  };
}

// input: { throttle: 0..1, brake: 0..1, steer: -1..1, drift: bool }
// dt in seconds. Returns nothing; mutates the car.
export function stepCar(car, input, dt, onTrack) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  // Forward speed along the heading.
  let fwd = car.vx * fx + car.vy * fy;
  // Lateral speed across the heading.
  let lat = car.vx * -fy + car.vy * fx;

  const drift = input.drift && Math.abs(fwd) > 60;
  car.drifting = drift;

  // Engine and brakes.
  const topSpeed = onTrack ? 470 : 300;
  if (input.throttle > 0 && fwd < topSpeed) {
    fwd += 330 * input.throttle * dt * (onTrack ? 1 : 0.55);
  }
  if (input.brake > 0) {
    fwd -= 620 * input.brake * dt;
    if (fwd < 0) fwd = Math.max(fwd, -60); // a little reverse
  }
  // Drag and rolling resistance.
  fwd -= fwd * 0.28 * dt;
  if (Math.abs(fwd) < 4 && input.throttle === 0) fwd = 0;

  // Steering: sharper at low speed, and sharper still while drifting. The
  // tightest turns (radius ~220) need about 2.1 rad/s at full speed, so the
  // authority stays high even when fast — a car that cannot turn its corner
  // just understeers off the road.
  const steerAuthority = 3.0 * (1 - Math.min(Math.abs(fwd) / 1600, 0.3));
  const turn = input.steer * steerAuthority * (drift ? 1.45 : 1) * Math.min(Math.abs(fwd) / 90, 1);
  car.angle += turn * dt * Math.sign(fwd || 1);
  car.steerVis += (input.steer - car.steerVis) * Math.min(1, dt * 10);

  // Lateral grip: the road pulls the velocity back in line with the heading.
  // Drifting loosens it, so the tail steps out; off-track loosens it more.
  const grip = drift ? 2.6 : onTrack ? 9.5 : 5.0;
  lat -= lat * Math.min(1, grip * dt);
  if (drift) fwd -= Math.abs(fwd) * 0.35 * dt; // drift scrubs speed

  // Recompose the velocity vector from the new heading.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * fwd + -nfy * lat;
  car.vy = nfy * fwd + nfx * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.offTrack = !onTrack;
}

export function kmh(car) {
  return Math.round(car.speed * 0.45);
}
