// One car's physics: a top-down model with a heading, a forward speed and a sideways slide.
// The velocity is split into forward and lateral parts every step; grip bleeds the lateral part
// away, so the car follows its nose on tarmac and slides wide with the handbrake down. Grass
// drags and caps the speed; a boost pad adds an impulse. No walls: leaving the road is the
// penalty, and the road is always there to come back to.
import { CAR, FIELD, HALF_WIDTH } from './config.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Make a car at (x, y) facing `angle`, with a top speed and a colour identity. */
export function createCar(x, y, angle, topSpeed, spec) {
  return {
    x,
    y,
    angle,
    speed: 0,
    slide: 0,
    topSpeed,
    spec,
    onGrass: false,
    drifting: false,
    boost: 0,
    offTrackTime: 0,
  };
}

/**
 * One fixed step. `drive` is { throttle: 0..1, brake: 0..1, steer: -1..1, handbrake: bool }.
 * `onTrack` says whether the car's centre is on tarmac. Returns nothing; the car is mutated.
 */
export function stepCar(car, drive, onTrack, dt) {
  const grass = !onTrack;
  car.onGrass = grass;
  const top = grass ? CAR.grassTopSpeed : car.topSpeed;
  const drag = CAR.drag + (grass ? CAR.grassDrag : 0);

  if (drive.throttle > 0) car.speed += CAR.accel * drive.throttle * dt * (grass ? 0.55 : 1);
  if (drive.brake > 0) {
    if (car.speed > 5) car.speed -= CAR.brake * drive.brake * dt;
    else car.speed = Math.max(-CAR.reverseTopSpeed, car.speed - CAR.accel * 0.6 * drive.brake * dt);
  }
  if (car.boost > 0) {
    car.speed += CAR.boostImpulse * dt * 2.2;
    car.boost -= dt;
  }
  // Rolling drag grows with speed, so the car settles at its top speed.
  car.speed -= car.speed * drag * dt * (car.speed > 0 ? 1 : 0.4);
  car.speed = clamp(car.speed, -CAR.reverseTopSpeed, top + (car.boost > 0 ? 160 : 0));

  // Steering bites harder at middling speed and fades near a standstill and at the very top,
  // but it never fades so far that the hairpin cannot be turned: a slow car turns tightest.
  const speedFactor = clamp(Math.abs(car.speed) / 200, 0, 1) * (1 - clamp(Math.abs(car.speed) / (top * 2.2), 0, 0.45));
  const direction = car.speed >= 0 ? 1 : -1;
  car.angle += drive.steer * CAR.steerRate * speedFactor * direction * dt;

  // Split the velocity into forward and sideways; grip kills the sideways part.
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const grip = drive.handbrake ? CAR.driftGrip : CAR.grip;
  car.slide *= Math.exp(-grip * dt);
  if (drive.handbrake && Math.abs(car.speed) > 80) {
    car.slide += drive.steer * Math.abs(car.speed) * 0.55 * dt;
    car.drifting = true;
  } else {
    car.drifting = Math.abs(car.slide) > 60;
  }
  car.slide = clamp(car.slide, -260, 260);

  const vx = forwardX * car.speed - forwardY * car.slide;
  const vy = forwardY * car.speed + forwardX * car.slide;
  car.x += vx * dt;
  car.y += vy * dt;

  // The field ends: a car that leaves it scrapes along the edge instead of driving off the
  // screen, where the player could no longer see it.
  const margin = 16;
  if (car.x < margin) {
    car.x = margin;
    car.speed *= 0.985;
  } else if (car.x > FIELD.width - margin) {
    car.x = FIELD.width - margin;
    car.speed *= 0.985;
  }
  if (car.y < margin) {
    car.y = margin;
    car.speed *= 0.985;
  } else if (car.y > FIELD.height - margin) {
    car.y = FIELD.height - margin;
    car.speed *= 0.985;
  }

  if (grass) car.offTrackTime += dt;
  else car.offTrackTime = 0;
}

/** Push two overlapping cars apart and trade a little speed, so a field stays a field. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = 36;
  if (dist >= min || dist === 0) return;
  const push = (min - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const exchange = (a.speed - b.speed) * 0.12;
  a.speed -= exchange;
  b.speed += exchange;
}

/** The road is HALF_WIDTH each side; how far outside it (x, y) sits, 0 when on it. */
export function offTrackDistance(track, x, y, near) {
  return Math.max(0, track.nearestSample(x, y, near).distance - HALF_WIDTH);
}
