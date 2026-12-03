// The screenshot scenes behind ?shot=race|start|drift|finish. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by the same driver the rivals
// use (and, for the drift scene, by a wilder one that holds the handbrake through the hairpin),
// so a frame is what a real race looks like and the same seed always gives the same frame.
import { PLAYER, SAMPLES, STEP } from './config.js';
import { EVENT_FINISH } from './world.js';
import { driveToward } from './rivals.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** The player's autopilot: the rivals' driver, a touch more cautious, so it trails the leader. */
function autopilot(track, racer, time) {
  const spec = { ...PLAYER, topSpeed: 380, lookahead: 0.36, wobble: 0.012 };
  return driveToward(track, racer.car, racer.sample, spec, time);
}

/** The same driver, but it holds the handbrake through sharp bends to slide the car. */
function wildAutopilot(track, racer, time) {
  const drive = autopilot(track, racer, time);
  const sharp = track.sharpestAhead(racer.sample, 14);
  if (sharp > 0.0035 && Math.abs(racer.car.speed) > 220) {
    drive.handbrake = true;
    drive.throttle = 1;
  }
  return drive;
}

function simulate(world, track, seconds, playerDriver, stopWhen) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, playerDriver(track, world.state.player, world.state.time));
    if (stopWhen && stopWhen(world.state, events)) break;
    if (world.state.over) break;
  }
}

/** The hairpin is the bend on the right of the circuit, roughly samples 55 to 90. */
function inHairpin(sample) {
  return sample >= 52 && sample <= 92;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best time to
 * show. Any other name stages the title.
 */
export function stageShot(name, world, track) {
  world.reset();
  world.state.running = true;
  if (name === 'start') {
    simulate(world, track, 6, autopilot);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'drift') {
    // Race until the player is sliding through the hairpin with smoke in the air.
    simulate(world, track, 120, wildAutopilot, (state) => {
      const player = state.player;
      return inHairpin(player.sample) && player.car.drifting && state.particles.length > 4;
    });
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'finish') {
    simulate(world, track, 400, autopilot, (state, events) => events & EVENT_FINISH || state.over);
    // Let the field settle for a breath so the panel sits over a finished race.
    if (!world.state.over) simulate(world, track, 14, autopilot);
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.bestLap };
  }
  // The cover: lap 2, on the start straight, fast, the finish line right there.
  simulate(world, track, 160, autopilot, (state) => {
    const player = state.player;
    return player.lap === 2 && player.sample < 26 && Math.abs(player.car.speed) > 280;
  });
  return { screen: SCREEN_PLAY, best: 0 };
}

export { SAMPLES };
