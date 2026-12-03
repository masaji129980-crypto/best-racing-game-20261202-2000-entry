// The race: six cars on a grid, a three-light countdown, three laps, and a results
// table. It owns the clock, the lap and checkpoint rules, the positions and the skid
// marks and dust the cars leave behind. The renderer only paints what this holds.

import { CARS, CHECKPOINTS, LAPS, ROAD_HALF, STEP } from './config.js';
import { buildTrack, nearestSample, sampleAhead } from './track.js';
import { createCar, stepCar } from './car.js';
import { driveRival } from './rivals.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const COUNTDOWN_SECONDS = 3;
/** Seconds of driving the wrong way before the warning shows. */
const WRONG_WAY_SECONDS = 1.5;
/** Skid marks kept on the road, oldest first. */
const MAX_SKIDS = 420;
/** Dust and spark particles kept in the air. */
const MAX_PARTICLES = 240;

/**
 * A race, fresh: the track, six cars lined up behind the start line, the player in the
 * car picked on the title screen (index `carPick`), rivals in the other models.
 */
export function createRace(seed, carPick = 0) {
  const rng = createRandom(seed);
  const track = buildTrack();
  const state = {
    seed,
    track,
    screen: SCREEN_TITLE,
    cars: [],
    player: null,
    carPick,
    countdown: COUNTDOWN_SECONDS,
    countdownStep: COUNTDOWN_SECONDS,
    raceTime: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: 0,
    message: '',
    messageUntil: 0,
    wrongWay: 0,
    wrongWayShown: false,
    skids: [],
    particles: [],
    // Deterministic decoration: rocks, cacti and tents scattered off the road.
    decor: scatterDecor(rng, track),
    standings: [],
  };
  placeGrid(state);
  return state;
}

/** Put all six cars on the grid, two by two, behind the start line. */
function placeGrid(state) {
  const { track } = state;
  const start = track.samples[0];
  const models = [...CARS];
  const playerModel = models[state.carPick];
  const rivalModels = models.filter((m) => m !== playerModel);
  const paint = ['#ff5a4e', '#4fc3f7', '#b388ff', '#69d67a', '#ff8a3d', '#ffcf3d'];
  const cars = [];
  for (let i = 0; i < 6; i += 1) {
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const back = 130 + row * 95;
    const at = sampleAhead(track, 0, -back);
    const x = at.x + -at.ty * side * 48;
    const y = at.y + at.tx * side * 48;
    const angle = Math.atan2(at.ty, at.tx);
    let model;
    let color;
    if (i === 0) {
      model = playerModel;
      color = playerModel.color;
    } else {
      model = rivalModels[(i - 1) % rivalModels.length];
      color = paint[i];
    }
    const car = createCar(model, color, shade(color), model.body, x, y, angle);
    car.isPlayer = i === 0;
    car.number = i + 1;
    car.skill = 0.97 + (i % 5) * 0.012;
    car.lineOffset = (i % 3 - 1) * 34;
    car.speedScale = car.skill;
    const near = nearestSample(track, x, y, 0);
    car.nearIndex = near.index;
    car.along = near.along;
    cars.push(car);
  }
  state.cars = cars;
  state.player = cars[0];
}

/** Darken a hex colour for the car's shadow side. */
function shade(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = Math.max(0, ((n >> 16) & 255) - 70);
  const g = Math.max(0, ((n >> 8) & 255) - 70);
  const b = Math.max(0, (n & 255) - 70);
  return `rgb(${r},${g},${b})`;
}

/** Rocks, cacti and tents off the road, placed once per race from the seed. */
function scatterDecor(rng, track) {
  const items = [];
  const kinds = ['rock', 'cactus', 'tent', 'tree'];
  for (let i = 0; i < 90; i += 1) {
    const at = track.samples[Math.floor(rng.next() * track.samples.length)];
    const side = rng.next() < 0.5 ? -1 : 1;
    const out = ROAD_HALF + 90 + rng.next() * 420;
    items.push({
      kind: kinds[Math.floor(rng.next() * kinds.length)],
      x: at.x + -at.ty * side * out,
      y: at.y + at.tx * side * out,
      size: 14 + rng.next() * 26,
      rot: rng.next() * Math.PI * 2,
    });
  }
  // A grandstand and a gantry watch the start straight.
  const start = track.samples[0];
  items.push({ kind: 'stand', x: start.x + -start.ty * -260, y: start.y + start.tx * -260, size: 220, rot: Math.atan2(start.ty, start.tx) });
  return items;
}

/** Total race distance for a car: laps done plus distance along this lap. */
export function totalProgress(car, track) {
  return car.lap * track.length + car.along;
}

/** The cars in race order, best first: finishers in finish-time order, then the rest by total progress. */
export function positions(state) {
  const finished = state.cars.filter((c) => c.finished).sort((a, b) => a.finishTime - b.finishTime);
  const racing = state.cars.filter((c) => !c.finished).sort((a, b) => totalProgress(b, state.track) - totalProgress(a, state.track));
  return [...finished, ...racing];
}

/** Pick a car on the title screen and re-deal the grid around it. */
export function pickCar(state, index) {
  state.carPick = index;
  placeGrid(state);
}

/** Start the countdown from the title screen. */
export function startCountdown(state) {
  state.screen = SCREEN_COUNTDOWN;
  state.countdown = COUNTDOWN_SECONDS;
  state.countdownStep = COUNTDOWN_SECONDS;
  state.raceTime = 0;
  state.lapStart = 0;
  state.lapTimes = [];
  state.bestLap = 0;
  state.message = '';
  state.wrongWay = 0;
  state.skids = [];
  state.particles = [];
  for (const car of state.cars) {
    car.lap = 0;
    car.checkpoints = 0;
    car.finished = false;
    car.finishTime = 0;
    car.vx = 0;
    car.vy = 0;
  }
  placeGrid(state);
}

/** Flash a message over the road for `seconds`. */
function flash(state, text, seconds = 2.5) {
  state.message = text;
  state.messageUntil = state.raceTime + seconds;
}

/** Advance the race one fixed step. `drive` is the player's input; `sound` is optional. */
export function stepRace(state, drive, sound) {
  if (state.screen === SCREEN_COUNTDOWN) {
    const before = Math.ceil(state.countdown);
    state.countdown -= STEP;
    state.countdownStep = Math.max(0, Math.ceil(state.countdown));
    const after = Math.ceil(state.countdown);
    if (after < before && after > 0 && sound) sound.countdown(false);
    if (state.countdown <= 0) {
      state.screen = SCREEN_PLAY;
      state.lapStart = 0;
      if (sound) sound.countdown(true);
    }
    return;
  }
  if (state.screen !== SCREEN_PLAY) return;

  state.raceTime += STEP;
  const playerProgress = totalProgress(state.player, state.track);

  for (const car of state.cars) {
    if (car.finished) continue;
    const input = car.isPlayer
      ? drive
      : driveRival(car, state.track, playerProgress, totalProgress(car, state.track));
    const near = nearestSample(state.track, car.x, car.y, car.nearIndex);
    const prevAlong = car.along;
    stepCar(car, input, near, STEP);
    const now = nearestSample(state.track, car.x, car.y, car.nearIndex);
    car.nearIndex = now.index;
    car.along = now.along;

    // Checkpoints: each gate in order, then the start line counts as a lap.
    const frac = car.along / state.track.length;
    const nextGate = CHECKPOINTS[car.checkpoints];
    if (nextGate !== undefined && frac >= nextGate && prevAlong < nextGate * state.track.length) {
      car.checkpoints += 1;
    }
    // Crossing the line: the along-distance wraps from near the end to near the start.
    // It only counts once the car has passed at least one gate, so the start-line
    // crossing at the beginning of the race is not a missed lap.
    if (prevAlong > state.track.length * 0.75 && car.along < state.track.length * 0.25 && car.checkpoints > 0) {
      if (car.checkpoints >= CHECKPOINTS.length) {
        car.lap += 1;
        car.checkpoints = 0;
        if (car.isPlayer) {
          const lapTime = state.raceTime - state.lapStart;
          state.lapStart = state.raceTime;
          state.lapTimes.push(lapTime);
          if (!state.bestLap || lapTime < state.bestLap) state.bestLap = lapTime;
          if (car.lap < LAPS) {
            flash(state, car.lap === LAPS - 1 ? 'FINAL LAP' : `LAP ${car.lap + 1}`);
            if (sound) sound.lap();
          }
        }
        if (car.lap >= LAPS) {
          car.finished = true;
          car.finishTime = state.raceTime;
          if (car.isPlayer) {
            finishRace(state, sound);
            return;
          }
        }
      } else {
        // Cut the corner and missed a gate: the lap does not count.
        car.checkpoints = 0;
        if (car.isPlayer) flash(state, 'MISSED A CHECKPOINT — LAP NOT COUNTED');
      }
    }

    // Skid marks while drifting, dust while off the road, sparks off the wall.
    if (car.drifting) {
      const bx = car.x - Math.cos(car.angle) * 18;
      const by = car.y - Math.sin(car.angle) * 18;
      state.skids.push({ x: bx, y: by, angle: car.angle, life: 1 });
      if (state.skids.length > MAX_SKIDS) state.skids.shift();
    }
    if (car.offRoad && Math.hypot(car.vx, car.vy) > 120) {
      state.particles.push({
        x: car.x, y: car.y,
        vx: -car.vx * 0.1 + (Math.random() - 0.5) * 40,
        vy: -car.vy * 0.1 + (Math.random() - 0.5) * 40,
        life: 0.7, max: 0.7, size: 10 + Math.random() * 10, color: '200,170,120',
      });
    }
    if (car.scraping) {
      for (let i = 0; i < 3; i += 1) {
        state.particles.push({
          x: car.x, y: car.y,
          vx: (Math.random() - 0.5) * 260,
          vy: (Math.random() - 0.5) * 260,
          life: 0.35, max: 0.35, size: 3 + Math.random() * 3, color: '255,210,90',
        });
      }
    }
  }

  // The player driving backwards along the road gets a warning, not a silent lap loss.
  const p = state.player;
  const forward = p.vx * Math.cos(p.angle) + p.vy * Math.sin(p.angle);
  const alongTrack = p.vx * state.track.samples[p.nearIndex].tx + p.vy * state.track.samples[p.nearIndex].ty;
  if (forward > 60 && alongTrack < -40) {
    state.wrongWay += STEP;
    if (state.wrongWay > WRONG_WAY_SECONDS && !state.wrongWayShown) {
      state.wrongWayShown = true;
      flash(state, 'WRONG WAY!', 2);
    }
  } else {
    state.wrongWay = 0;
    state.wrongWayShown = false;
  }
  if (state.raceTime > state.messageUntil) state.message = '';

  // Fade the marks and particles.
  for (const s of state.skids) s.life -= STEP / 9;
  state.skids = state.skids.filter((s) => s.life > 0);
  for (const pt of state.particles) {
    pt.life -= STEP;
    pt.x += pt.vx * STEP;
    pt.y += pt.vy * STEP;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  if (state.particles.length > MAX_PARTICLES) state.particles.splice(0, state.particles.length - MAX_PARTICLES);

  // When every car has finished, the results are final.
  if (state.cars.every((car) => car.finished)) finishRace(state, sound);
}

/** The results screen: the standings, each with a finish time or laps behind. */
function finishRace(state, sound) {
  state.screen = SCREEN_RESULTS;
  state.standings = positions(state);
  if (sound) sound.finish();
}

/** Race again with the same car pick: a fresh grid, a fresh countdown. */
export function restartRace(state) {
  startCountdown(state);
}
