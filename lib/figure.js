/**
 * A person doing the lift, drawn from a skeleton.
 *
 * The row glyphs in `index.html` answered "which movement is this" at 24px with
 * five strokes: a bar, a head, a few lines. They were icons. What was asked for
 * was what Hevy's rows have - **a figure mid-exercise**, so the lift can be
 * recognised from the picture before the title is read - and what the body map
 * already had: the working muscles lit.
 *
 * Photographs were looked at first and turned down. The one large "public
 * domain" set (free-exercise-db) is a commercial site's photo library with an
 * Unlicense file put on top of it by somebody who did not take the pictures.
 * Nothing here is copied from anywhere.
 *
 * ## One mannequin, posed
 *
 * A drawing per exercise is ninety drawings and none for the lift somebody adds
 * at the rack. So there is **one** mannequin - head, torso, upper arm, forearm,
 * thigh, shin, foot, as rounded capsules - and each movement is two sets of
 * joint positions: the start of a rep and the end of it. Everything else is
 * derived:
 *
 * - the **far-side limbs**, drawn fainter behind the body, are the near ones
 *   unless a frame says otherwise (a lunge has two different legs);
 * - a **front view** gives one side and is mirrored about the centre line;
 * - the **implement** follows the hand: a bar seen end-on, a pair of dumbbells,
 *   a cable from a fixed anchor;
 * - the **animation** is the same paths interpolated from one frame to the
 *   other and back. Two frames is what an exercise GIF is, too.
 *
 * ## Which muscles are lit
 *
 * From the lift's own muscle group, so two lifts that share a movement still
 * differ: a row lights the torso, a curl the upper arm. The figure says what
 * the movement is; the colour says what it is for.
 *
 * Pure. Strings in, an SVG string out; no DOM.
 */

import { poseOf } from './poses.js';

/** The floor every standing figure stands on. */
const FLOOR = 92;

/**
 * A neutral standing body, side view, facing right. Poses override what moves.
 * H head, S shoulder, E elbow, W wrist, P hip, K knee, F ankle.
 */
const STAND = { H: [50, 13], S: [50, 26], E: [51, 40], W: [52, 54], P: [50, 54], K: [50, 73], F: [49, 90] };

/** The same body from the front. One side is given; the other is its mirror. */
const FRONT = { H: [50, 13], S: [38, 27], E: [35, 41], W: [34, 55], P: [43, 55], K: [43, 73], F: [42, 90] };

const side = (a, b, extra = {}) => ({ view: 'side', frames: [{ ...STAND, ...a }, { ...STAND, ...b }], ...extra });
const front = (a, b, extra = {}) => ({ view: 'front', frames: [{ ...FRONT, ...a }, { ...FRONT, ...b }], ...extra });

/**
 * Every movement `poses.js` can name, as a start frame and an end frame.
 *
 * `held` is what is in the hands; `gear` is what the body is on or against, as
 * `[x1, y1, x2, y2, width]` segments that do not move.
 */
export const FIGURES = {
  squat: side(
    { E: [44, 34], W: [47, 25] },
    { H: [52, 31], S: [48, 42], E: [43, 49], W: [45, 40], P: [38, 66], K: [58, 68] },
    { held: 'bar' },
  ),

  hinge: side(
    { E: [51, 40], W: [52, 55] },
    { H: [71, 37], S: [61, 45], E: [60, 58], W: [59, 71], P: [38, 56], K: [47, 73] },
    { held: 'bar' },
  ),

  lunge: side(
    { K2: [50, 73], F2: [49, 90] },
    { H: [50, 23], S: [50, 36], E: [50, 50], W: [50, 63], P: [50, 63], K: [64, 70], F: [63, 90], K2: [42, 84], F2: [28, 86] },
    { held: 'db' },
  ),

  bench: side(
    { H: [22, 61], S: [32, 64], P: [60, 64], K: [74, 62], F: [77, 88], E: [42, 57], W: [35, 51] },
    { H: [22, 61], S: [32, 64], P: [60, 64], K: [74, 62], F: [77, 88], E: [33, 49], W: [34, 34] },
    { held: 'bar', gear: [[16, 71, 68, 71, 5], [24, 73, 24, FLOOR, 3], [60, 73, 60, FLOOR, 3]] },
  ),

  overhead: side(
    { H: [50, 23], S: [50, 35], P: [50, 59], K: [50, 76], E: [57, 46], W: [55, 33] },
    { H: [50, 23], S: [50, 35], P: [50, 59], K: [50, 76], E: [54, 25], W: [52, 12] },
    { held: 'bar' },
  ),

  pulldown: side(
    { H: [47, 27], S: [46, 39], P: [45, 65], K: [62, 65], F: [63, 89], E: [51, 25], W: [55, 11] },
    { H: [46, 27], S: [45, 39], P: [45, 65], K: [62, 65], F: [63, 89], E: [53, 51], W: [57, 37] },
    { held: 'cable', anchor: [57, 0], gear: [[36, 71, 56, 71, 5], [46, 73, 46, FLOOR, 3], [56, 58, 68, 58, 5]] },
  ),

  row: side(
    { H: [44, 31], S: [43, 43], P: [38, 70], K: [56, 61], F: [72, 70], E: [56, 50], W: [69, 54] },
    { H: [38, 30], S: [38, 43], P: [38, 70], K: [56, 61], F: [72, 70], E: [33, 57], W: [47, 54] },
    { held: 'cable', anchor: [94, 54], gear: [[26, 77, 50, 77, 5], [76, 58, 76, 82, 5]] },
  ),

  curl: side(
    { E: [50, 41], W: [53, 55] },
    { E: [50, 41], W: [59, 30] },
    { held: 'db' },
  ),

  pushdown: side(
    { H: [53, 14], S: [51, 27], E: [53, 42], W: [63, 34] },
    { H: [53, 14], S: [51, 27], E: [53, 42], W: [58, 57] },
    { held: 'cable', anchor: [68, 0] },
  ),

  raise: front(
    { E: [35, 41], W: [34, 55] },
    { E: [23, 29], W: [9, 28] },
    { held: 'db' },
  ),

  fly: front(
    { E: [23, 31], W: [10, 25] },
    { E: [36, 41], W: [47, 46] },
    { held: 'cable', anchor: [2, 8] },
  ),

  shrug: front(
    { S: [38, 28], E: [35, 42], W: [34, 56] },
    { S: [38, 22], E: [35, 36], W: [34, 50] },
    { held: 'db' },
  ),

  core: side(
    { H: [14, 80], S: [26, 84], P: [52, 84], K: [66, 67], F: [79, 87], E: [24, 73], W: [16, 72] },
    { H: [24, 60], S: [33, 71], P: [52, 84], K: [66, 67], F: [79, 87], E: [35, 60], W: [27, 54] },
    { held: 'none' },
  ),

  calf: side(
    { F: [47, 86], T: [57, 86] },
    { H: [50, 7], S: [50, 20], E: [51, 34], W: [52, 48], P: [50, 48], K: [50, 67], F: [47, 80], T: [57, 86] },
    { held: 'db', gear: [[50, 89, 66, 89, 6]] },
  ),

  legext: side(
    { H: [37, 22], S: [36, 35], P: [40, 61], K: [59, 60], F: [61, 84], E: [38, 49], W: [45, 60] },
    { H: [37, 22], S: [36, 35], P: [40, 61], K: [59, 60], F: [82, 57], E: [38, 49], W: [45, 60] },
    { held: 'none', gear: [[30, 67, 58, 67, 5], [29, 67, 25, 32, 5], [44, 69, 44, FLOOR, 3]] },
  ),

  legcurl: side(
    { H: [15, 55], S: [26, 60], P: [52, 60], K: [70, 62], F: [89, 62], E: [20, 68], W: [11, 66] },
    { H: [15, 55], S: [26, 60], P: [52, 60], K: [70, 62], F: [75, 41], E: [20, 68], W: [11, 66] },
    { held: 'none', gear: [[12, 68, 68, 68, 5], [22, 70, 22, FLOOR, 3], [58, 70, 58, FLOOR, 3]] },
  ),
};

/** Which capsules a muscle group lights. */
const HOT = {
  chest: ['torso'],
  back: ['torso'],
  core: ['torso'],
  shoulders: ['upper'],
  biceps: ['upper'],
  triceps: ['upper'],
  forearms: ['fore'],
  quads: ['thigh'],
  hamstrings: ['thigh'],
  glutes: ['thigh'],
  calves: ['shin'],
};

const WIDTH = { torso: 12, upper: 7, fore: 6, thigh: 9, shin: 7, foot: 5 };

const r = (n) => Math.round(n * 10) / 10;
const pt = ([x, y]) => `${r(x)} ${r(y)}`;
const mirror = ([x, y]) => [100 - x, y];

/**
 * One frame as named segments: `{ name, part, d, far }`.
 *
 * The same names in the same order for both frames, which is what lets one be
 * interpolated into the other.
 */
function segments(frame, view) {
  const f = frame;
  const line = (a, b) => `M${pt(a)}L${pt(b)}`;
  const toe = (ankle, given) => given ?? [ankle[0] + 8, ankle[1] + 1];
  const out = [];

  if (view === 'front') {
    const sides = [[(p) => p, 'r'], [mirror, 'l']];
    const mid = (a) => [50, a[1]];
    out.push({ name: 'torso', part: 'torso', d: line(mid(f.S), mid(f.P)), wide: 2 });
    for (const [m, tag] of sides) {
      out.push({ name: `upper-${tag}`, part: 'upper', d: line(m(f.S), m(f.E)) });
      out.push({ name: `fore-${tag}`, part: 'fore', d: line(m(f.E), m(f.W)) });
      out.push({ name: `thigh-${tag}`, part: 'thigh', d: line(m(f.P), m(f.K)) });
      out.push({ name: `shin-${tag}`, part: 'shin', d: line(m(f.K), m(f.F)) });
    }
    return out;
  }

  // Side view. The far limbs first, so the body is drawn over them.
  const far = { E: f.E2 ?? f.E, W: f.W2 ?? f.W, K: f.K2 ?? f.K, F: f.F2 ?? f.F };
  const split = Boolean(f.K2 || f.F2 || f.E2 || f.W2);
  if (split) {
    out.push({ name: 'thigh-far', part: 'thigh', d: line(f.P, far.K), far: true });
    out.push({ name: 'shin-far', part: 'shin', d: line(far.K, far.F), far: true });
    out.push({ name: 'foot-far', part: 'foot', d: line(far.F, toe(far.F)), far: true });
  }
  out.push({ name: 'thigh', part: 'thigh', d: line(f.P, f.K) });
  out.push({ name: 'shin', part: 'shin', d: line(f.K, f.F) });
  out.push({ name: 'foot', part: 'foot', d: line(f.F, toe(f.F, f.T)) });
  out.push({ name: 'torso', part: 'torso', d: line(f.S, f.P) });
  out.push({ name: 'upper', part: 'upper', d: line(f.S, f.E) });
  out.push({ name: 'fore', part: 'fore', d: line(f.E, f.W) });
  return out;
}

/** What is in the hands, for one frame, as `{ name, d, kind }` pieces. */
function implement(spec, frame, view) {
  const hands = view === 'front' ? [frame.W, mirror(frame.W)] : [frame.W];
  const anchors = view === 'front' && spec.anchor ? [spec.anchor, mirror(spec.anchor)] : [spec.anchor];
  const out = [];

  hands.forEach((hand, i) => {
    const [x, y] = hand;
    if (spec.held === 'bar') {
      // End-on: the plate is a circle round the hand.
      out.push({ name: `plate-${i}`, kind: 'plate', cx: x, cy: y });
    } else if (spec.held === 'db') {
      out.push({ name: `bell-${i}`, kind: 'bell', d: `M${pt([x - 5, y])}L${pt([x + 5, y])}` });
    } else if (spec.held === 'cable' && anchors[i]) {
      out.push({ name: `cable-${i}`, kind: 'cable', d: `M${pt(anchors[i])}L${pt(hand)}` });
      out.push({ name: `grip-${i}`, kind: 'grip', d: `M${pt([x - 3, y])}L${pt([x + 3, y])}` });
    }
  });
  return out;
}

const SPLINE = 'calcMode="spline" keyTimes="0;0.45;1" keySplines="0.4 0 0.2 1;0.4 0 0.2 1"';

/** An attribute that moves between two values and back, or just sits at one. */
function moving(attribute, from, to, animate) {
  if (!animate || from === to) return '';
  return `<animate attributeName="${attribute}" values="${from};${to};${from}" dur="2.6s" repeatCount="indefinite" ${SPLINE}/>`;
}

/**
 * The figure for a movement, as an SVG string. Empty when there is none.
 *
 * @param pose        an id from `poses.js`
 * @param muscleGroup the lift's group, which decides what is lit
 * @param animate     interpolate between the two frames, forever. Off by
 *                    default: a list of thirty moving figures is a nuisance,
 *                    and a caller that honours reduced motion passes false.
 * @param frame       which frame a still figure shows. The end of the rep by
 *                    default, because that is the one that looks like the lift.
 */
export function figureSvg(pose, { muscleGroup = null, animate = false, frame = 1, label = '' } = {}) {
  const spec = FIGURES[pose];
  if (!spec) return '';

  const [a, b] = spec.frames;
  const still = frame === 0 ? a : b;
  const hot = new Set(HOT[String(muscleGroup ?? '').toLowerCase()] ?? []);

  const from = animate ? a : still;
  const to = animate ? b : still;

  const fromSegments = segments(from, spec.view);
  const toSegments = segments(to, spec.view);

  const limbs = fromSegments.map((s, i) => {
    const width = WIDTH[s.part] * (s.wide ?? 1);
    const cls = ['fig-limb', hot.has(s.part) ? 'fig-hot' : '', s.far ? 'fig-far' : ''].filter(Boolean).join(' ');
    return `<path class="${cls}" stroke-width="${width}" d="${s.d}">${moving('d', s.d, toSegments[i].d, animate)}</path>`;
  });

  const head = `<circle class="fig-head" r="7.5" cx="${r(from.H[0])}" cy="${r(from.H[1])}">${
    moving('cx', r(from.H[0]), r(to.H[0]), animate)}${moving('cy', r(from.H[1]), r(to.H[1]), animate)}</circle>`;

  const fromKit = implement(spec, from, spec.view);
  const toKit = implement(spec, to, spec.view);
  const kit = fromKit.map((k, i) => {
    const next = toKit[i];
    if (k.kind === 'plate') {
      return `<circle class="fig-plate" r="9" cx="${r(k.cx)}" cy="${r(k.cy)}">${
        moving('cx', r(k.cx), r(next.cx), animate)}${moving('cy', r(k.cy), r(next.cy), animate)}</circle>`
        + `<circle class="fig-hub" r="2.2" cx="${r(k.cx)}" cy="${r(k.cy)}">${
          moving('cx', r(k.cx), r(next.cx), animate)}${moving('cy', r(k.cy), r(next.cy), animate)}</circle>`;
    }
    return `<path class="fig-${k.kind}" d="${k.d}">${moving('d', k.d, next.d, animate)}</path>`;
  });

  const gear = (spec.gear ?? [])
    .map(([x1, y1, x2, y2, w]) => `<path class="fig-gear" stroke-width="${w}" d="M${pt([x1, y1])}L${pt([x2, y2])}"/>`);

  // Behind the body: the far limbs and whatever it is lying or sitting on.
  const behind = limbs.filter((_, i) => fromSegments[i].far);
  const body = limbs.filter((_, i) => !fromSegments[i].far);
  const cables = kit.filter((_, i) => fromKit[i].kind === 'cable');
  const inHand = kit.filter((_, i) => fromKit[i].kind !== 'cable');

  const said = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';

  return `<svg class="fig fig-${spec.view}${animate ? ' fig-moving' : ''}" viewBox="0 0 100 100" ${said}>`
    + `<path class="fig-floor" d="M6 ${FLOOR + 3}H94"/>`
    + gear.join('') + cables.join('') + behind.join('')
    + body.slice(0, -2).join('') + head + body.slice(-2).join('')
    + inHand.join('')
    + '</svg>';
}

/** The figure for a lift: a library record or a plan entry. Empty when unknown. */
export function figureFor(exercise, options = {}) {
  const pose = poseOf(exercise);
  if (!pose) return '';
  return figureSvg(pose, { muscleGroup: exercise?.muscleGroup ?? null, ...options });
}
