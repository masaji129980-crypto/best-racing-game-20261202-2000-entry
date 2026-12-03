// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, countdown, play, paused and results.
//
// ?seed=N fixes the rivals and the decoration. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRace, pickCar, restartRace, startCountdown, stepRace, SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createSound } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createRace(seed, 0);
const renderer = createRenderer(canvas);
const sound = createSound();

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
  const scene = stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  /** A click on the title screen: a car card picks that car, anywhere else starts. */
  function titleClick(point) {
    if (!point) return false;
    const boxes = renderer.carCardBoxes();
    for (let i = 0; i < boxes.length; i += 1) {
      const b = boxes[i];
      if (point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) {
        pickCar(state, i);
        sound.unlock();
        announce(`${state.player.model.name} picked. Press Enter to race.`);
        return true;
      }
    }
    return false;
  }

  function handleActions() {
    const actions = input.takeActions();
    const pick = input.takePick();
    if (pick >= 0 && state.screen === SCREEN_TITLE) {
      pickCar(state, pick);
      sound.unlock();
      announce(`${state.player.model.name} picked. Press Enter to race.`);
    }
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    const click = input.takeClick();
    if (state.screen === SCREEN_TITLE) {
      if (click && titleClick(click)) return;
      if (click || actions & ACTION_CONFIRM) {
        sound.unlock();
        startCountdown(state);
        announce('Lights out in three…');
      }
    } else if (state.screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        state.screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (state.screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        state.screen = SCREEN_PLAY;
        announce('Racing.');
      }
    } else if (state.screen === SCREEN_RESULTS) {
      if (actions & ACTION_RESTART) {
        restartRace(state);
        announce('Lights out in three…');
      } else if (actions & ACTION_CONFIRM || click) {
        state.screen = SCREEN_TITLE;
        announce('Ember Circuit. Pick a car, press Enter to race.');
      }
    }
  }

  function step() {
    if (state.screen === SCREEN_PLAY || state.screen === SCREEN_COUNTDOWN) {
      const before = state.screen;
      stepRace(state, input.drive(), sound);
      if (state.screen === SCREEN_RESULTS && before !== SCREEN_RESULTS) {
        if (state.player.finishTime > 0 && (!best || state.player.finishTime < best)) {
          best = state.player.finishTime;
          saveBest(best);
        }
        announce(`Race complete. You finished ${state.standings.indexOf(state.player) + 1} of ${state.cars.length}.`);
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP && (state.screen === SCREEN_PLAY || state.screen === SCREEN_COUNTDOWN)) {
      step();
      accumulator -= STEP;
    }
    if (state.screen !== SCREEN_PLAY && state.screen !== SCREEN_COUNTDOWN) accumulator = 0;
    // The engine hum follows the player's revs while racing.
    if (state.screen === SCREEN_PLAY) {
      const player = state.player;
      const revs = Math.min(1, Math.hypot(player.vx, player.vy) / player.model.topSpeed);
      sound.update(revs, player.drifting, true);
    } else {
      sound.update(0, false, false);
    }
    renderer.draw(state, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.screen === SCREEN_PLAY) {
      state.screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Circuit. Pick a car, press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

// A tiny debug hook the maker uses to play-test headlessly: the race's live summary.
window.__raceState = () => ({
  screen: state.screen,
  lap: state.player.lap,
  along: Math.round(state.player.along),
  speed: Math.round(Math.hypot(state.player.vx, state.player.vy)),
  raceTime: Math.round(state.raceTime * 10) / 10,
  standings: state.standings.map((c) => c.number),
});
