// A tiny seeded random generator (mulberry32): the same seed always gives the same stream, so
// a staged screenshot and a fresh world agree, and nothing here touches Math.random().

/** Make a `random()` that returns a float in [0, 1) from an integer seed. */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
