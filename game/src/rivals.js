// The rivals: each one steers at a point ahead on its own racing line, brakes before
// the corners that need it, and runs a little faster or slower so the field stays close:
// a rival falling behind the player gains speed, one pulling away loses it. That is what
// keeps a whole race a race instead of a parade.

import { sampleAhead, turnAhead } from './track.js';

/** How far ahead, in world units, a rival aims at its current speed. */
function lookAheadDistance(speed) {
  return 170 + speed * 0.55;
}

/**
 * The drive input for one rival this step: throttle, brake, steer and handbrake.
 * `playerProgress` is the player's total race distance, for the rubber band.
 */
export function driveRival(car, track, playerProgress, myProgress) {
  const speed = Math.hypot(car.vx, car.vy);
  const ahead = sampleAhead(track, car.nearIndex, lookAheadDistance(speed));
  // Aim at the racing line: the centreline shifted by this rival's preferred offset.
  const tx = ahead.x + -ahead.ty * car.lineOffset;
  const ty = ahead.y + ahead.tx * car.lineOffset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Brake early for the corner ahead: the sharper the turn coming, the slower the
  // approach. A rival that brakes late slides wide, just like a player who does.
  const turn = Math.abs(turnAhead(track, car.nearIndex, 260));
  const turnFar = Math.abs(turnAhead(track, car.nearIndex, 520));
  const corner = Math.max(turn, turnFar * 0.8);
  const safeSpeed = corner < 0.12 ? Infinity : 640 - corner * 620;
  const brake = speed > safeSpeed && speed > 200 ? 1 : 0;

  // Rubber band: within a window around the player, speed follows the gap. A rival
  // a lap ahead still cannot run away, and one a lap behind is never left for dead.
  const gap = playerProgress - myProgress;
  const band = Math.max(-0.09, Math.min(0.09, gap / 2600));
  car.speedScale = 1 + band;

  return {
    throttle: brake ? 0 : 1,
    brake,
    steer,
    handbrake: false,
  };
}
