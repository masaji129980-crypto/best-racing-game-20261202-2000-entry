// One car: the arcade physics the player and every rival share. The car has a heading and
// a velocity; the engine pushes along the heading, the tyres grip sideways, and steering
// turns the heading. At speed, hard steering (or the handbrake) breaks the grip and the
// car drifts: it slides sideways, leaves skid marks and scrubs speed.

import { ROAD_HALF, RUNOFF } from './config.js';

/** How far the lateral velocity decays each second when the tyres are gripping. */
const GRIP_DECAY = 9;
/** The same, while drifting: the car keeps sliding sideways. */
const DRIFT_DECAY = 1.6;
/** Rolling drag, a fraction of speed lost each second. */
const DRAG = 0.12;
/** Extra drag per second while the wheels are off the asphalt. */
const OFFROAD_DRAG = 1.6;

/** A car on the grid: model, paint, place on the road and a blank physics state. */
export function createCar(model, color, dark, body, x, y, angle) {
  return {
    model,
    color,
    dark,
    body,
    x,
    y,
    angle,
    vx: 0,
    vy: 0,
    // Set by the race: which sample of the centreline is nearest, and how far across.
    nearIndex: 0,
    nearDist: 0,
    nearAcross: 0,
    // Race progress: laps done, distance along the current lap, checkpoints passed.
    lap: 0,
    along: 0,
    checkpoints: 0,
    finished: false,
    finishTime: 0,
    // Feel: drifting now, off the road now, scraping the wall now.
    drifting: false,
    offRoad: false,
    scraping: false,
    // Rubber-banding and skill: the race scales this car's top speed around 1.
    speedScale: 1,
    // The AI's preferred line, in world units left (+) or right (-) of the centreline.
    lineOffset: 0,
  };
}

/**
 * Advance one car a fixed step. `drive` is { throttle 0..1, brake 0..1, steer -1..1,
 * handbrake } and `near` is the fresh nearest-sample reading from track.js.
 * Returns nothing; the car's state and feel flags are updated in place.
 */
export function stepCar(car, drive, near, dt) {
  const model = car.model;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let forward = car.vx * fx + car.vy * fy;
  let latX = car.vx - forward * fx;
  let latY = car.vy - forward * fy;
  const speed = Math.abs(forward);
  const topSpeed = model.topSpeed * car.speedScale;

  const drifting = (drive.handbrake && speed > 120) || (Math.abs(drive.steer) > 0.9 && speed > 430);
  car.drifting = drifting;

  // Steering: full lock at low speed, gentler as the car gets faster; a drifting car
  // turns a little sharper, which is what lets a slide rotate the car.
  const authority = model.steer / (1 + speed / 380) * (drifting ? 1.3 : 1);
  car.angle += drive.steer * authority * dt * (forward >= 0 ? 1 : -1);

  // Recompute the forward axis after the turn, then the engine and the brakes.
  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  forward = car.vx * nx + car.vy * ny;
  if (drive.throttle > 0 && forward < topSpeed) {
    forward += model.accel * drive.throttle * dt * Math.max(0, 1 - forward / topSpeed);
  }
  if (drive.brake > 0) {
    if (forward > 0) forward -= model.brake * drive.brake * dt;
    else forward -= model.reverseAccel * drive.brake * dt;
    if (forward < -model.topSpeed * 0.35) forward = -model.topSpeed * 0.35;
  }
  // Drag, and the heavy drag of grass and sand off the road.
  const offRoad = near.dist > ROAD_HALF;
  car.offRoad = offRoad;
  forward -= forward * (DRAG + (offRoad ? OFFROAD_DRAG : 0)) * dt;
  if (drifting) forward -= forward * 0.35 * dt;

  // The tyres: lateral velocity decays fast when gripping, slowly while drifting.
  const decay = Math.exp(-(drifting ? DRIFT_DECAY : model.grip * GRIP_DECAY / 9) * dt);
  latX *= decay;
  latY *= decay;

  car.vx = nx * forward + latX;
  car.vy = ny * forward + latY;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // The wall: past the runoff the car is pushed back onto the road, its outward speed
  // killed and a chunk of its forward speed scrubbed off. It reads as a scrape.
  car.scraping = false;
  if (near.dist > ROAD_HALF + RUNOFF) {
    const over = near.dist - (ROAD_HALF + RUNOFF);
    const tx = -near.ty;
    const ty = near.tx;
    // `across` is signed left of travel; pull the car back toward the road.
    const pull = near.across > 0 ? -over : over;
    car.x += tx * pull;
    car.y += ty * pull;
    const outward = car.vx * tx + car.vy * ty;
    const sign = near.across > 0 ? 1 : -1;
    if (outward * sign > 0) {
      // Kill only the outward part: the car slides along the wall instead of
      // stopping dead, and the off-road drag (above) does the slowing.
      car.vx -= tx * outward;
      car.vy -= ty * outward;
      car.scraping = true;
    }
  }

  car.nearIndex = near.index;
  car.nearDist = near.dist;
  car.nearAcross = near.across;
}

/** km/h for the speedometer, from the car's forward speed. */
export function carSpeedKmh(car) {
  const forward = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  return Math.max(0, Math.round(forward * 0.36));
}

/** How sideways the car is travelling, 0 when straight, for the drift smoke and sound. */
export function slipAngle(car) {
  const forward = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  const lateral = -car.vx * Math.sin(car.angle) + car.vy * Math.cos(car.angle);
  return Math.atan2(Math.abs(lateral), Math.abs(forward) + 1);
}
