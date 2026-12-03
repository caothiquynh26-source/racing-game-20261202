// The race itself: four cars on the circuit, laps, positions, the clock and the little
// particles that make speed visible. No drawing and no browser in here: step() advances one
// fixed step and returns what happened as bit flags, so the caller can react (a chime, a
// message) without the world knowing about screens or sound.
import { CAR, FIELD, LAPS, PLAYER, RIVALS, SAMPLES } from './config.js';
import { collideCars, createCar, offTrackDistance, stepCar } from './car.js';
import { driveToward, stepRival } from './rivals.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_OVERTAKE = 4;
export const EVENT_BOOST = 8;

const START_SAMPLE = 0;
/** A checkpoint counts once the car has passed this fraction of the lap. */
const CHECKPOINTS = [0.25, 0.5, 0.75];

function gridSlot(index) {
  // Two rows of two on the start straight, behind the line, player at the back.
  const row = index < 2 ? 0 : 1;
  const col = index % 2;
  return { x: 236 + col * 44, y: 600 - 52 + row * 104 };
}

export function createWorld(track, random) {
  const specs = [PLAYER, ...RIVALS];
  const cars = [];
  const racers = [];
  for (let i = 0; i < 4; i += 1) {
    const slot = gridSlot(i);
    const angle = track.heading[START_SAMPLE];
    const car = createCar(slot.x, slot.y, angle, specs[i].topSpeed, specs[i]);
    cars.push(car);
    racers.push({
      car,
      spec: specs[i],
      isPlayer: i === 0,
      sample: START_SAMPLE,
      lap: 1,
      progress: 0,
      totalProgress: 0,
      checkpoints: [false, false, false],
      lapStart: 0,
      lapTimes: [],
      finished: false,
      finishTime: 0,
      wrongWay: 0,
      lastSample: START_SAMPLE,
      boostCooldown: 0,
      position: i + 1,
    });
  }

  const state = {
    cars,
    racers,
    player: racers[0],
    time: 0,
    running: false,
    over: false,
    winner: null,
    bestLap: 0,
    particles: [],
    message: '',
    messageTime: 0,
  };

  function reset() {
    for (let i = 0; i < 4; i += 1) {
      const slot = gridSlot(i);
      const car = cars[i];
      car.x = slot.x;
      car.y = slot.y;
      car.angle = track.heading[START_SAMPLE];
      car.speed = 0;
      car.slide = 0;
      car.boost = 0;
      const racer = racers[i];
      racer.sample = START_SAMPLE;
      racer.lap = 1;
      racer.progress = 0;
      racer.totalProgress = 0;
      racer.checkpoints = [false, false, false];
      racer.lapStart = 0;
      racer.lapTimes = [];
      racer.finished = false;
      racer.finishTime = 0;
      racer.wrongWay = 0;
      racer.lastSample = START_SAMPLE;
      racer.boostCooldown = 0;
      racer.position = i + 1;
    }
    state.time = 0;
    state.running = false;
    state.over = false;
    state.winner = null;
    state.bestLap = 0;
    state.particles = [];
    state.message = '';
    state.messageTime = 0;
  }

  function spawnParticle(x, y, vx, vy, life, size, color) {
    if (state.particles.length > 220) return;
    state.particles.push({ x, y, vx, vy, life, maxLife: life, size, color });
  }

  function puff(car, color, count, spread) {
    for (let i = 0; i < count; i += 1) {
      // Smoke and dust trail backwards from the car, fanning out a little.
      const back = car.angle + Math.PI + (random() - 0.5) * spread;
      spawnParticle(
        car.x - Math.cos(car.angle) * 16 + (random() - 0.5) * 10,
        car.y - Math.sin(car.angle) * 16 + (random() - 0.5) * 10,
        Math.cos(back) * 40 - Math.cos(car.angle) * car.speed * 0.15,
        Math.sin(back) * 40 - Math.sin(car.angle) * car.speed * 0.15,
        0.5 + random() * 0.4,
        4 + random() * 5,
        color,
      );
    }
  }

  function updateRacerProgress(racer, dt) {
    const car = racer.car;
    const found = track.nearestSample(car.x, car.y, racer.sample);
    const prev = racer.sample;
    racer.sample = found.index;
    // Moving backwards along the road for a while means the wrong way.
    const moved = ((found.index - prev + SAMPLES * 1.5) % SAMPLES) - SAMPLES * 0.5;
    if (moved < -0.5 && Math.abs(car.speed) > 60) racer.wrongWay += dt;
    else racer.wrongWay = Math.max(0, racer.wrongWay - dt * 2);
    const frac = found.index / SAMPLES;
    // A checkpoint counts only when the car drives through its quarter of the lap: marking
    // by "frac >= threshold" would mark every checkpoint at once for a car that starts behind
    // the line (frac near 1), and the first lap would complete in under a second.
    for (let i = 0; i < CHECKPOINTS.length; i += 1) {
      if (frac >= CHECKPOINTS[i] && frac < CHECKPOINTS[i] + 0.25) racer.checkpoints[i] = true;
    }
    // Crossing the line forward, having passed every checkpoint, completes a lap.
    if (prev > SAMPLES - 24 && found.index < 24 && racer.checkpoints.every(Boolean)) {
      return true;
    }
    return false;
  }

  function rankRacers() {
    const order = [...racers].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      return b.totalProgress - a.totalProgress;
    });
    order.forEach((racer, index) => {
      racer.position = index + 1;
    });
    return order;
  }

  /**
   * One fixed step. `playerDrive` is the player's { throttle, brake, steer, handbrake } (ignored
   * while the race is not running). Returns bit flags: EVENT_LAP, EVENT_FINISH, EVENT_OVERTAKE,
   * EVENT_BOOST.
   */
  function step(dt, playerDrive) {
    let events = 0;
    if (state.over) return events;
    state.time += dt;
    if (state.messageTime > 0) state.messageTime -= dt;

    const playerBefore = state.player.position;

    for (let i = 0; i < 4; i += 1) {
      const racer = racers[i];
      const car = racer.car;
      if (racer.finished) {
        // A finished car coasts down the straight and parks.
        stepCar(car, { throttle: 0, brake: 0.4, steer: 0, handbrake: false }, true, dt);
        continue;
      }
      if (racer.isPlayer) {
        if (state.running) stepCar(car, playerDrive, track.onTrack(car.x, car.y, racer.sample), dt);
      } else {
        stepRival(track, car, racer.sample, racer.spec, state.player.totalProgress, racer.totalProgress, state.time + i * 13, dt);
      }

      // Boost pads: crossing one with the cooldown clear fires it.
      if (racer.boostCooldown > 0) racer.boostCooldown -= dt;
      if (racer.boostCooldown <= 0 && track.padSamples.has(racer.sample)) {
        car.boost = 0.9;
        racer.boostCooldown = 2;
        if (racer.isPlayer) events |= EVENT_BOOST;
      }

      // Smoke when drifting or sliding on grass, dust on the grass, speed lines at full tilt.
      if (car.drifting && Math.abs(car.speed) > 80) puff(car, 'smoke', 1, 1.2);
      else if (car.onGrass && Math.abs(car.speed) > 70) puff(car, 'dust', 1, 1.0);
      if (Math.abs(car.speed) > car.topSpeed * 0.86 && state.time % 0.09 < dt) {
        spawnParticle(
          car.x + (random() - 0.5) * FIELD.width * 0.1,
          car.y + (random() - 0.5) * 60,
          -Math.cos(car.angle) * 500, -Math.sin(car.angle) * 500,
          0.22, 2, 'speed',
        );
      }

      // Progress, laps and the finish.
      const lapped = updateRacerProgress(racer, dt);
      racer.progress = racer.sample;
      racer.totalProgress = (racer.lap - 1) * SAMPLES + racer.sample;
      if (lapped) {
        const lapTime = state.time - racer.lapStart;
        racer.lapTimes.push(lapTime);
        racer.lapStart = state.time;
        if (racer.isPlayer && lapTime > 0) {
          state.bestLap = state.bestLap === 0 ? lapTime : Math.min(state.bestLap, lapTime);
        }
        racer.checkpoints = [false, false, false];
        if (racer.lap >= LAPS) {
          racer.finished = true;
          racer.finishTime = state.time;
          if (racer.isPlayer) events |= EVENT_FINISH;
        } else {
          racer.lap += 1;
          if (racer.isPlayer) {
            events |= EVENT_LAP;
            state.message = racer.lap === LAPS ? 'FINAL LAP' : `LAP ${racer.lap}`;
            state.messageTime = 2;
          }
        }
      }
    }

    // Car-to-car contact.
    for (let i = 0; i < 4; i += 1) {
      for (let j = i + 1; j < 4; j += 1) collideCars(cars[i], cars[j]);
    }

    rankRacers();
    if (state.player.position < playerBefore) events |= EVENT_OVERTAKE;

    // Particles age.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    // The race ends when every car has finished, or when the player finished and the field
    // has had a little while to catch up.
    const finishedCount = racers.filter((r) => r.finished).length;
    if (finishedCount === 4 || (state.player.finished && state.time - state.player.finishTime > 12)) {
      state.over = true;
      state.winner = rankRacers()[0];
    }
    return events;
  }

  function start() {
    reset();
    state.running = true;
  }

  reset();
  return { state, reset, step, start, offTrackDistance: (x, y, near) => offTrackDistance(track, x, y, near) };
}
