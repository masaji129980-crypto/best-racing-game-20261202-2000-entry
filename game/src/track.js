// The circuit: a closed Catmull-Rom spline through the control points, sampled every few
// world units so the physics, the AI and the renderer all share one centreline. Each sample
// knows its position, its tangent and how far along the lap it sits.

import { TRACK_POINTS } from './config.js';

/** Target spacing between samples, in world units. */
const SAMPLE_SPACING = 5;

/** One Catmull-Rom point between p1 and p2, pulled by p0 and p3. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline once; everything else reads it, never the raw points. */
export function buildTrack() {
  const points = TRACK_POINTS;
  const n = points.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(4, Math.ceil(segLen / SAMPLE_SPACING));
    for (let s = 0; s < steps; s += 1) raw.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  // Resample to an even spacing so "samples ahead" always means the same distance.
  const samples = [];
  let dist = 0;
  let carry = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let d = carry;
    while (d < seg) {
      const t = seg === 0 ? 0 : d / seg;
      samples.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, dist });
      dist += SAMPLE_SPACING;
      d += SAMPLE_SPACING;
    }
    carry = d - seg;
  }
  const total = samples.length;
  for (let i = 0; i < total; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % total];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    a.tx = (b.x - a.x) / len;
    a.ty = (b.y - a.y) / len;
    a.dist = i * SAMPLE_SPACING;
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    if (s.x < minX) minX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.x > maxX) maxX = s.x;
    if (s.y > maxY) maxY = s.y;
  }
  return { samples, length: total * SAMPLE_SPACING, bounds: { minX, minY, maxX, maxY } };
}

/**
 * The sample nearest (x, y). `hint` is the last known index: the search walks a window
 * around it first (a car moves only a few samples a frame), and only scans the whole
 * loop when the hint is stale, such as after a reset.
 */
export function nearestSample(track, x, y, hint) {
  const { samples } = track;
  const total = samples.length;
  let best = 0;
  let bestD = Infinity;
  const scan = (from, count) => {
    for (let k = 0; k < count; k += 1) {
      const i = ((from + k) % total + total) % total;
      const s = samples[i];
      const dx = s.x - x;
      const dy = s.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  };
  if (Number.isInteger(hint)) scan(hint - 160, 321);
  else scan(0, total);
  // If the window's best is at its edge, the car may have jumped further: scan all.
  if (!Number.isInteger(hint) || Math.abs(((best - hint + total + total / 2) % total) - total / 2) > 140) scan(0, total);
  const s = samples[best];
  const dx = x - s.x;
  const dy = y - s.y;
  // Signed distance across the road: positive to the left of travel.
  const across = dx * -s.ty + dy * s.tx;
  return { index: best, dist: Math.sqrt(bestD), across, along: s.dist, tx: s.tx, ty: s.ty };
}

/** The sample `distance` world units ahead of `index`, wrapping around the loop. */
export function sampleAhead(track, index, distance) {
  const steps = Math.round(distance / SAMPLE_SPACING);
  const i = (((index + steps) % track.samples.length) + track.samples.length) % track.samples.length;
  return track.samples[i];
}

/** How sharply the road turns `distance` ahead of `index`, in radians (positive = left). */
export function turnAhead(track, index, distance) {
  const a = track.samples[index];
  const b = sampleAhead(track, index, distance);
  const cross = a.tx * b.ty - a.ty * b.tx;
  const dot = a.tx * b.tx + a.ty * b.ty;
  return Math.atan2(cross, dot);
}
