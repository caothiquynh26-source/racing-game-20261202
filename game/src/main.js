// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, countdown, play, paused and race over. On the title the
// field races itself as a backdrop; the countdown holds the cars on the grid for 3-2-1-GO.
//
// ?seed=N fixes the race. ?shot=race|start|drift|finish (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, LAPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createWorld, EVENT_FINISH, EVENT_LAP, EVENT_OVERTAKE } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { driveToward } from './rivals.js';
import { PLAYER } from './config.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;
/** Seconds of countdown: 3, 2, 1, then GO. */
const COUNTDOWN_SECONDS = 3.2;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = createTrack();
const world = createWorld(track, createRandom(seed));
const renderer = createRenderer(canvas, track);
const audio = createAudio();

/** The player's autopilot, for the title backdrop: the rivals' driver, a touch cautious. */
function autopilot() {
  const spec = { ...PLAYER, topSpeed: 380, lookahead: 0.36, wobble: 0.012 };
  return driveToward(track, world.state.player.car, world.state.player.sample, spec, world.state.time);
}

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, track);
  // A handle for playtests: the screen and the world, nothing more.
  window.__emberline = { get screen() { return scene.screen; }, world, track };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, 'GO');
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      window.__shotState = {
        screen: scene.screen,
        lap: world.state.player.lap,
        position: world.state.player.position,
        speed: Math.round(Math.abs(world.state.player.car.speed) * 0.68),
        time: Math.round(world.state.time * 10) / 10,
        over: world.state.over,
        particles: world.state.particles.length,
        lapTimes: world.state.player.lapTimes.map((t) => Math.round(t * 10) / 10),
      };
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let countdown = 0;
  let countdownShown = '';
  let accumulator = 0;
  let last = performance.now();

  // The title backdrop: the field races itself until the player starts.
  world.state.running = true;

  // Screen readers (and anyone watching the page's text) hear the screen changes and the laps.
  function announce(message) {
    status.textContent = message;
  }

  function beginCountdown() {
    world.reset();
    countdown = COUNTDOWN_SECONDS;
    countdownShown = '';
    screen = SCREEN_COUNTDOWN;
    announce('Get ready. Three, two, one, go.');
  }

  function startRace() {
    world.start();
    screen = SCREEN_PLAY;
    announce(`Go. Lap 1 of ${LAPS}.`);
  }

  function endRace() {
    screen = SCREEN_OVER;
    if (world.state.time < best || best === 0) {
      best = world.state.time;
      saveBest(best);
    }
    announce(`Race over. You finished ${world.state.player.position === 1 ? 'first' : `in position ${world.state.player.position}`}. Total time ${world.state.time.toFixed(1)} seconds.`);
  }

  function handleEvents(events) {
    if (events & EVENT_LAP) {
      audio.lap();
      announce(`Lap ${world.state.player.lap} of ${LAPS}.`);
    }
    if (events & EVENT_OVERTAKE) audio.overtake();
    if (events & EVENT_FINISH) {
      audio.finish();
      world.state.message = 'FINISH!';
      world.state.messageTime = 2.5;
      announce('Finished.');
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions) audio.unlock();
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_OVER)) {
      beginCountdown();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) beginCountdown();
    else if (actions & ACTION_CONFIRM && screen === SCREEN_OVER) beginCountdown();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function countdownWord() {
    if (countdown > 2.4) return '3';
    if (countdown > 1.6) return '2';
    if (countdown > 0.8) return '1';
    return 'GO';
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The backdrop race: the player drives itself; a finished field starts over.
      const events = world.step(STEP, autopilot());
      void events;
      if (world.state.over) world.reset();
      return;
    }
    if (screen === SCREEN_COUNTDOWN) {
      countdown -= STEP;
      const word = countdownWord();
      if (word !== countdownShown) {
        countdownShown = word;
        audio.count(word === 'GO');
      }
      if (countdown <= 0) startRace();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const drive = input.drive();
    const events = world.step(STEP, drive);
    handleEvents(events);
    audio.engine(world.state.player.car.speed, world.state.player.car.topSpeed, world.state.player.car.drifting);
    if (world.state.over) endRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP) {
      step();
      accumulator -= STEP;
    }
    renderer.draw(world.state, screen, best, countdownShown);
  }

  // Leaving the tab pauses a running race rather than letting the field drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A handle for playtests: the screen and the world, nothing more.
  window.__emberline = { get screen() { return screen; }, world, track };
  announce('Emberline Grand Prix. Press Enter or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
