// The drivers: each rival steers at a point ahead on the centreline and brakes for the bends
// it can see coming, with its own speed, lookahead and wobble, so the four cars play
// differently. The same driver steers the player's car in the staged screenshots (the
// autopilot), so a screenshot shows a real race, not a posed one. A rival far behind the player
// gains a whisper of extra speed, so the field stays close for a whole race.
import { RUBBER_BAND, SAMPLES } from './config.js';
import { stepCar } from './car.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/** The steering and pedals for a car at `sample` heading `angle` at `speed`. */
export function driveToward(track, car, sample, spec, wobblePhase) {
  const look = Math.max(4, Math.round(6 + Math.abs(car.speed) * spec.lookahead * 0.02));
  const target = track.pointAhead(sample, look);
  const want = Math.atan2(target[1] - car.y, target[0] - car.x);
  let steer = clamp(angleDiff(want, car.angle) * 2.2, -1, 1);
  // A little wobble per driver, so no two rivals trace the same line.
  steer += Math.sin(wobblePhase * 0.7 + sample * 0.11) * spec.wobble * 4;
  steer = clamp(steer, -1, 1);

  // Brake early for a sharp bend ahead: the tighter the bend, the slower the corner.
  const sharp = track.sharpestAhead(sample, Math.round(look * 1.6));
  const cornerSpeed = sharp > 0.004 ? 200 : sharp > 0.002 ? 290 : car.topSpeed;
  const throttle = Math.abs(car.speed) < cornerSpeed ? 1 : 0;
  const brake = Math.abs(car.speed) > cornerSpeed + 40 ? 1 : 0;
  return { throttle, brake, steer, handbrake: false };
}

/** Step one rival: drive, then move, with a rubber-band nudge toward the player's progress. */
export function stepRival(track, car, sample, spec, playerProgress, progress, wobblePhase, dt) {
  const drive = driveToward(track, car, sample, spec, wobblePhase);
  const behind = playerProgress - progress;
  if (behind > SAMPLES * 0.35) car.topSpeed = spec.topSpeed * (1 + RUBBER_BAND);
  else if (behind < -SAMPLES * 0.35) car.topSpeed = spec.topSpeed * (1 - RUBBER_BAND * 0.6);
  else car.topSpeed = spec.topSpeed;
  stepCar(car, drive, track.onTrack(car.x, car.y, sample), dt);
  return drive;
}
