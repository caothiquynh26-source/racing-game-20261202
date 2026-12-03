// Every tuning number, colour and the circuit shape in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on the
// screen size. Emberline Circuit: a clockwise loop with a long start straight, a tight hairpin
// on the right, a sweeping top straight, a chicane on the left and a fast left-hander home.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race: five laps of ~8 s each, a race of ~40 s. */
export const LAPS = 5;

/** Control points of the circuit centreline, in driving order. */
export const CONTROL_POINTS = [
  [300, 600], [700, 600], [1010, 592], [1128, 486], [1082, 332],
  [884, 262], [640, 222], [432, 252], [302, 342], [212, 470], [182, 560],
];

/** How many samples the centreline is resampled to (a closed Catmull-Rom loop). */
export const SAMPLES = 240;

/** Half the road width, in pixels. */
export const HALF_WIDTH = 62;

/** Where the two boost pads sit, as fractions of a lap (0..1), and how long each pad is. */
export const BOOST_PADS = [
  { at: 0.08, length: 0.045 },
  { at: 0.52, length: 0.045 },
];

export const CAR = {
  length: 34,
  width: 18,
  /** Top speed on tarmac, px/s (shown as ~270 km/h). A lap takes ~8 s, a five-lap race ~40 s. */
  topSpeed: 400,
  /** Top speed on grass. */
  grassTopSpeed: 160,
  accel: 380,
  brake: 640,
  reverseTopSpeed: 110,
  /** Steering: radians per second at full lock, scaled by speed inside car.js. */
  steerRate: 4.2,
  /** How fast sideways velocity bleeds off (grip); handbrake lowers it to drift. */
  grip: 8.5,
  driftGrip: 2.2,
  /** Extra drag at high speed so the car settles at its top speed. */
  drag: 0.35,
  grassDrag: 1.6,
  boostImpulse: 200,
};

export const RIVALS = [
  { name: 'Cobalt', color: '#3f8cff', roof: '#1c4f9e', topSpeed: 392, lookahead: 0.42, wobble: 0.010, aggression: 0.95 },
  { name: 'Solar', color: '#f2c94c', roof: '#9e7a1c', topSpeed: 382, lookahead: 0.36, wobble: 0.016, aggression: 0.9 },
  { name: 'Violet', color: '#9b6bff', roof: '#4a2a9e', topSpeed: 372, lookahead: 0.30, wobble: 0.022, aggression: 0.85 },
];

/** The player's car: red with a white stripe, the fastest of the four on a clean lap. */
export const PLAYER = { name: 'Ember', color: '#e5484d', roof: '#7a1f22', topSpeed: 400, lookahead: 0, wobble: 0, aggression: 1 };

/** Rubber-band: a rival this far behind the player gains up to this fraction of extra speed. */
export const RUBBER_BAND = 0.06;

export const PALETTE = {
  backdrop: '#0e1420',
  grass: '#3d7a3a',
  grassDark: '#356b33',
  grassLight: '#468a42',
  asphalt: '#3a3f4a',
  asphaltEdge: '#2c303a',
  kerbRed: '#d84a4a',
  kerbWhite: '#f2f0e6',
  line: '#e8e6da',
  centreDash: '#f2c94c',
  boost: '#ff8a2a',
  text: '#eef1f5',
  muted: '#9aa3b2',
  panel: '#1b2230',
  panelEdge: '#39415a',
  gold: '#f2c94c',
  smoke: 'rgba(220,220,220,0.55)',
  dust: 'rgba(210,190,140,0.5)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'emberline-gp.best';
