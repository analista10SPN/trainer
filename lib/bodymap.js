/**
 * Which muscles a day works, as a picture.
 *
 * A day card lists its lifts by name, which says what you will do and leaves
 * you to work out what that trains. A body with the worked muscles lit says it
 * directly - and says at a glance what a week is leaving out, which a list of
 * exercise names never does.
 *
 * The outlines are **data** in `bodypaths.js`, from MuscleMap under the MIT
 * licence. This module is the mapping from this app's eleven muscle groups onto
 * those outlines, and the SVG that draws the result. It is a pure function of
 * its input: no DOM, no state, the same string for the same muscles.
 *
 * ## Two levels, not a heat map
 *
 * A muscle is trained directly, trained as a helper, or not trained. Volume
 * shading was considered and left out: it needs a scale, a scale needs a
 * legend, and a legend on a 60px drawing is a paragraph nobody can read. Two
 * levels can be told apart without one.
 */

import { BODY_PATHS } from './bodypaths.js';

/**
 * Which outlines each of this app's muscle groups lights.
 *
 * "back" is the widest: the app files lats, mid-back, lower back and traps
 * under one group, so all of them light. That is a statement about how coarse
 * the group is, not about the lift - a pulldown does not train the lower back
 * much - and it is the honest picture of what the app knows.
 */
export const GROUP_PARTS = {
  chest: { front: ['chest'], back: [] },
  back: { front: ['trapezius'], back: ['trapezius', 'upperBack', 'lowerBack'] },
  shoulders: { front: ['deltoids'], back: ['deltoids'] },
  triceps: { front: ['triceps'], back: ['triceps'] },
  biceps: { front: ['biceps'], back: [] },
  forearms: { front: ['forearm'], back: ['forearm'] },
  quads: { front: ['quadriceps'], back: [] },
  hamstrings: { front: [], back: ['hamstring'] },
  glutes: { front: [], back: ['gluteal'] },
  calves: { front: ['calves', 'tibialis'], back: ['calves'] },
  core: { front: ['abs', 'obliques'], back: [] },
};

const known = (list) => (Array.isArray(list) ? list : [...(list instanceof Set ? list : [])])
  .filter((g) => typeof g === 'string' && GROUP_PARTS[g]);

/**
 * The groups a list of day slots trains: directly, and as helpers.
 *
 * A group trained directly by any lift is primary, whatever another lift calls
 * it - a curl makes biceps primary on a day where the row lists it as a helper.
 */
export function musclesWorked(slots = [], library = []) {
  const byId = new Map((Array.isArray(library) ? library : []).map((e) => [e?.id, e]));
  const primary = new Set();
  const helped = new Set();

  for (const slot of Array.isArray(slots) ? slots : []) {
    const lift = byId.get(slot?.exerciseId);
    if (!lift) continue;
    if (GROUP_PARTS[lift.muscleGroup]) primary.add(lift.muscleGroup);
    for (const g of lift.secondary ?? []) if (GROUP_PARTS[g]) helped.add(g);
  }

  return { primary, secondary: new Set([...helped].filter((g) => !primary.has(g))) };
}

function side(name, levels) {
  const { viewBox, parts } = BODY_PATHS[name];

  const drawn = Object.entries(parts).map(([part, d]) => {
    const level = levels.get(`${name}.${part}`);
    return `<path data-part="${part}" class="bm-part${level ? ` is-${level}` : ''}" d="${d}"/>`;
  }).join('');

  return `<svg viewBox="${viewBox}" class="bm-side bm-${name}" aria-hidden="true">${drawn}</svg>`;
}

/**
 * The front and back of a body with the given groups lit.
 *
 * The pair is one image to a screen reader, labelled with the muscles in
 * words; the two drawings inside are hidden from it, because "path, path,
 * path" forty times is not a description of anything.
 */
export function bodyMapSvg({ primary = [], secondary = [] } = {}) {
  const main = known(primary);
  const helping = known(secondary).filter((g) => !main.includes(g));

  const levels = new Map();
  for (const [groups, level] of [[helping, 'secondary'], [main, 'primary']]) {
    for (const g of groups) {
      for (const name of ['front', 'back']) {
        for (const part of GROUP_PARTS[g][name]) levels.set(`${name}.${part}`, level);
      }
    }
  }

  const said = main.length || helping.length
    ? [main.length ? `Trains ${main.join(', ')}` : null, helping.length ? `also ${helping.join(', ')}` : null]
      .filter(Boolean).join('; ')
    : 'No muscles marked';

  return `<span class="bodymap" role="img" aria-label="${said}">${side('front', levels)}${side('back', levels)}</span>`;
}
