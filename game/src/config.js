// Ember Circuit: every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window,
// so no rule below depends on the screen size. World units are roughly metres * 4.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race, and cars on the grid (the player plus five rivals). */
export const LAPS = 3;
export const GRID_CARS = 6;

/** The road is this wide, half each side of the centreline. */
export const ROAD_HALF = 95;
/** How far past the edge a car may run before the wall pushes it back. */
export const RUNOFF = 42;

/** km/h shown per world unit per second: a top speed near 640 reads as ~230 km/h. */
export const KMH_PER_SPEED = 0.36;

/**
 * The three cars the player can pick on the title screen. They play differently:
 * the Comet is balanced, the Viper is fastest but slides, the Bull grips hard but is slower.
 * Each also has its own silhouette and colour, so the field is told apart at a glance.
 */
export const CARS = [
  {
    id: 'comet',
    name: 'Comet S',
    body: 'sleek',
    color: '#ffcf3d',
    dark: '#c79a12',
    topSpeed: 640,
    accel: 430,
    brake: 760,
    reverseAccel: 260,
    grip: 9.5,
    steer: 2.9,
    blurb: 'Balanced — quick everywhere.',
  },
  {
    id: 'viper',
    name: 'Viper GT',
    body: 'long',
    color: '#ff5a4e',
    dark: '#b3271f',
    topSpeed: 690,
    accel: 470,
    brake: 700,
    reverseAccel: 240,
    grip: 7.2,
    steer: 2.6,
    blurb: 'Fastest on the straights.',
  },
  {
    id: 'bull',
    name: 'Bull 4x4',
    body: 'boxy',
    color: '#4fc3f7',
    dark: '#1d7fb8',
    topSpeed: 600,
    accel: 400,
    brake: 820,
    reverseAccel: 280,
    grip: 12.5,
    steer: 3.2,
    blurb: 'Grips hard — brake late.',
  },
];

/**
 * The circuit's centreline, as control points in a 3600 x 2400 world. The loop runs
 * clockwise: a long start straight, a sweeping right-hander, S-curves across the top,
 * a hairpin down the left side and back onto the straight. Catmull-Rom smooths it.
 */
export const TRACK_POINTS = [
  [700, 1850],
  [1500, 1900],
  [2300, 1880],
  [3000, 1720],
  [3300, 1350],
  [3250, 950],
  [2950, 620],
  [2400, 480],
  [1950, 640],
  [1650, 420],
  [1150, 380],
  [650, 560],
  [420, 950],
  [480, 1400],
  [380, 1680],
];

/** Fractions of a lap where a checkpoint gate stands; all must be passed to count a lap. */
export const CHECKPOINTS = [0.25, 0.5, 0.75];

export const PALETTE = {
  ground: '#3a2b26',
  groundDark: '#33241f',
  dune: '#4a362c',
  asphalt: '#3d3f4a',
  asphaltEdge: '#2c2e38',
  curb: '#d8443c',
  curbWhite: '#f2ede2',
  line: 'rgba(242, 237, 226, 0.4)',
  grass: '#5d6b3a',
  sand: '#c9a06a',
  panel: 'rgba(16, 14, 20, 0.78)',
  panelEdge: 'rgba(255, 207, 61, 0.55)',
  text: '#fff6e8',
  muted: '#cbb9a0',
  accent: '#ffcf3d',
  danger: '#ff5a4e',
  sky: '#1c1420',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best race time is kept between visits (this browser only). */
export const BEST_KEY = 'ember-circuit.best';
