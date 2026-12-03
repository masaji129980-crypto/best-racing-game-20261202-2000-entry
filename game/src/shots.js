// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh race, steered by an autopilot that drives the player's car the
// way a decent driver would — braking before corners, holding the racing line — so the
// frame is what a real race looks like, and the same seed always gives the same frame.

import { LAPS, STEP } from './config.js';
import { sampleAhead, turnAhead } from './track.js';
import { SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE, positions, startCountdown, stepRace } from './world.js';

const PLAY_SECONDS = 42;
const END_LIMIT_SECONDS = 600;

/** The autopilot's drive input: aim at the racing line ahead, brake for sharp corners. */
function autopilot(state) {
  const car = state.player;
  const speed = Math.hypot(car.vx, car.vy);
  const ahead = sampleAhead(state.track, car.nearIndex, 170 + speed * 0.55);
  const want = Math.atan2(ahead.y - car.y, ahead.x - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.6));
  const corner = Math.max(
    Math.abs(turnAhead(state.track, car.nearIndex, 260)),
    Math.abs(turnAhead(state.track, car.nearIndex, 520)) * 0.8,
  );
  const safeSpeed = corner < 0.12 ? Infinity : 640 - corner * 620;
  const brake = speed > safeSpeed && speed > 200 ? 1 : 0;
  return { throttle: brake ? 0 : 1, brake, steer, handbrake: false };
}

/** Run the race forward in silence, without rendering, for up to `seconds`. */
function simulate(state, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (state.screen === SCREEN_RESULTS) break;
    stepRace(state, autopilot(state), null);
  }
}

/**
 * Set `state` to the named scene (start, play or end; any other name is start) and
 * return the screen to draw over it and the best race time to show.
 */
export function stageShot(name, state) {
  if (name !== 'play' && name !== 'end') {
    state.screen = SCREEN_TITLE;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  startCountdown(state);
  // Step through the countdown, then drive.
  for (let i = 0; i < Math.ceil(3.2 / STEP); i += 1) stepRace(state, autopilot(state), null);
  if (name === 'play') {
    simulate(state, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  simulate(state, END_LIMIT_SECONDS);
  // The autopilot may still be racing after the limit: finish the race on the spot so
  // the end scene is always the results table, with the standings as they stand.
  if (state.screen !== SCREEN_RESULTS) {
    for (const car of state.cars) {
      if (!car.finished) {
        car.finished = true;
        car.finishTime = 0;
      }
    }
    state.screen = SCREEN_RESULTS;
    state.standings = positions(state);
  }
  return { screen: SCREEN_RESULTS, best: state.player.finishTime || 0 };
}
