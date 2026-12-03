// The circuit: a closed Catmull-Rom loop through the control points, resampled to evenly
// spaced points, with the geometry every other system needs — where the road is, how sharp it
// is ahead, where the boost pads sit and where the start/finish line is. Nothing here draws;
// render.js owns the pixels.
import { BOOST_PADS, CONTROL_POINTS, HALF_WIDTH, SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Wrap an index into the sample ring. */
function wrap(i) {
  return ((i % SAMPLES) + SAMPLES) % SAMPLES;
}

/** Resample the closed loop to SAMPLES evenly spaced points (chord-length parametrisation). */
function resample() {
  const dense = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let s = 0; s < 32; s += 1) dense.push(catmullRom(p0, p1, p2, p3, s / 32));
  }
  // Chord lengths, then walk them out evenly.
  const cum = [0];
  for (let i = 1; i <= dense.length; i += 1) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[dense.length];
  const points = [];
  let j = 0;
  for (let k = 0; k < SAMPLES; k += 1) {
    const target = (total * k) / SAMPLES;
    while (j < dense.length - 1 && cum[j + 1] < target) j += 1;
    const a = dense[j];
    const b = dense[(j + 1) % dense.length];
    const seg = cum[j + 1] - cum[j] || 1;
    const f = (target - cum[j]) / seg;
    points.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return { points, length: total };
}

export function createTrack() {
  const { points, length } = resample();
  // Heading (tangent angle) and curvature at each sample, from its neighbours.
  const heading = [];
  const curvature = [];
  for (let i = 0; i < SAMPLES; i += 1) {
    const a = points[wrap(i - 1)];
    const b = points[wrap(i + 1)];
    heading.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
    let d = heading[i] - (i === 0 ? Math.atan2(points[1][1] - points[SAMPLES - 1][1], points[1][0] - points[SAMPLES - 1][0]) : heading[i - 1]);
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    curvature.push(Math.abs(d) / (length / SAMPLES));
  }

  const pads = BOOST_PADS.map((pad) => {
    const start = Math.floor(pad.at * SAMPLES);
    const count = Math.max(2, Math.round(pad.length * SAMPLES));
    const cells = [];
    for (let i = 0; i < count; i += 1) cells.push(wrap(start + i));
    return { start, count, cells };
  });
  const padSamples = new Set();
  for (const pad of pads) for (const cell of pad.cells) padSamples.add(cell);

  /**
   * The sample nearest (x, y), searched only in a narrow window around `near` so progress moves
   * along the road at the car's own pace: a wide window lets a bend's far side look nearer than
   * the road under the car, and the lap counter races ahead of the car itself.
   */
  function nearestSample(x, y, near) {
    let best = wrap(near);
    let bestD = Infinity;
    for (let d = -6; d <= 6; d += 1) {
      const i = wrap(near + d);
      const p = points[i];
      const dd = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (dd < bestD) {
        bestD = dd;
        best = i;
      }
    }
    return { index: best, distance: Math.sqrt(bestD) };
  }

  /** True when (x, y) is on the tarmac (inside the road's half width, with a small margin). */
  function onTrack(x, y, near) {
    return nearestSample(x, y, near).distance <= HALF_WIDTH + 4;
  }

  /** The sharpest bend within `ahead` samples of `index`, as a curvature (1/px). */
  function sharpestAhead(index, ahead) {
    let worst = 0;
    for (let i = 0; i < ahead; i += 1) worst = Math.max(worst, curvature[wrap(index + i)]);
    return worst;
  }

  /** A point `ahead` samples past `index`, for steering targets. */
  function pointAhead(index, ahead) {
    return points[wrap(index + ahead)];
  }

  return {
    points,
    length,
    heading,
    curvature,
    pads,
    padSamples,
    nearestSample,
    onTrack,
    sharpestAhead,
    pointAhead,
    wrap,
  };
}
