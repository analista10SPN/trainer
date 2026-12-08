/**
 * Translate what is on the screen, at the last moment before it is seen.
 *
 * `i18n.js` and the message catalogs translate strings that were given a key.
 * About six hundred strings in `app.js` never were: they sit inside multi-line
 * template literals, interleaved with markup and values, and lifting them out
 * key by key means rewriting nearly every view function. That job was parked
 * behind splitting `app.js`, and in the meantime the app was English with a
 * Spanish nav bar.
 *
 * This takes the other road. The views keep writing English, and the English
 * that reaches the page is translated there - text node by text node - from a
 * dictionary keyed by **the English itself**. Nothing in a view has to change
 * for a string to be translatable, a string nobody translated simply stays
 * English, and with the locale set to English none of this runs at all.
 *
 * Three things make a plain dictionary enough:
 *
 * 1. **Numbers are lifted out before the lookup.** "3 of 4 done this week" and
 *    "0 of 5 done this week" are one entry, `# of # done this week`, and the
 *    numbers are put back in order afterwards. That covers nearly every
 *    interpolation in the app without a single hand-written pattern.
 * 2. **A line is translated in the pieces the app joins it from.** The UI
 *    strings things together with " · " ("Aug 12 · 23 sets · 24,505 lb
 *    volume"); each piece is looked up on its own, so a date the browser already
 *    localised sits beside a translated count.
 * 3. **Names are named.** The few strings that carry a person's or a program's
 *    name use `{x}` in the key ("A week for {x}"), matched after the exact
 *    lookups so they can never shadow one.
 *
 * Pure: no DOM here. `app.js` owns the walk over the page; this owns the words.
 */

/** A run of digits with its own separators: 5, 24,505, 132.4, 1.5. */
const NUMBER = /\d+(?:[.,]\d+)*/g;

/** How the app joins the parts of a line. Kept exactly, spaces included. */
const JOINERS = /( · | → | — )/;

/** Collapse the indentation a template literal leaves inside a sentence. */
export const squash = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();

/** The dictionary key for a piece of text: squashed, with every number as `#`. */
export function keyOf(text) {
  return squash(text).replace(NUMBER, '#');
}

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Build the function that translates one piece of text.
 *
 * `dictionary` maps English to the target language. Keys are written the way
 * the text appears, with `#` for any number and `{x}` (any name) for a value
 * that is not a number. A translation may reorder numbers with `#1`, `#2`…;
 * a bare `#` takes them in order.
 */
export function makeLocalizer(dictionary = {}) {
  const exact = new Map();
  const patterns = [];

  for (const [english, translated] of Object.entries(dictionary)) {
    if (typeof translated !== 'string' || !translated) continue;
    const key = keyOf(english);

    if (/\{\w+\}/.test(key)) {
      // Matched against the text as written, so a number inside a name ("Push
      // 2") stays part of the name and a `#` in the key is its own capture.
      const slots = [];
      const source = key.split(/(\{\w+\}|#)/).map((part) => {
        if (part === '#') {
          slots.push({ kind: 'number' });
          return String.raw`(\d+(?:[.,]\d+)*)`;
        }
        const m = part.match(/^\{(\w+)\}$/);
        if (!m) return escapeRegex(part);
        slots.push({ kind: 'name', name: m[1] });
        return '(.+?)';
      }).join('');
      patterns.push({
        regex: new RegExp(`^${source}$`), slots, translated,
        weight: key.replace(/\{\w+\}|#/g, '').length,
      });
    } else {
      exact.set(key, translated);
    }
  }

  // The most literal text first, so "Send to {x}" is tried before "{x}".
  patterns.sort((a, b) => b.weight - a.weight);

  const putNumbersBack = (translated, numbers) => {
    let next = 0;
    return translated.replace(/#(\d)?/g, (whole, index) => {
      const at = index ? Number(index) - 1 : next++;
      return numbers[at] ?? whole;
    });
  };

  /** An exact phrase only. What a captured name is checked against, so a
   *  catch-all pattern can never be asked to translate its own capture. */
  const known = (text) => {
    const clean = squash(text);
    const hit = exact.get(clean.replace(NUMBER, '#'));
    return hit === undefined ? null : putNumbersBack(hit, clean.match(NUMBER) ?? []);
  };

  /**
   * A captured value that is a comma list of known words ("chest, shoulders").
   * Null unless at least one item is known, so a name with a comma in it is
   * left whole.
   */
  const listed = (text) => {
    if (!text.includes(', ')) return null;
    let any = false;
    const items = text.split(', ').map((item) => {
      const hit = known(item);
      if (hit !== null) any = true;
      return hit ?? item;
    });
    return any ? items.join(', ') : null;
  };

  /** One piece, no joiners. Null when there is no translation for it. */
  const piece = (text) => {
    const clean = squash(text);
    if (!clean) return null;

    const numbers = clean.match(NUMBER) ?? [];
    const key = clean.replace(NUMBER, '#');

    const hit = exact.get(key);
    if (hit !== undefined) return putNumbersBack(hit, numbers);

    for (const p of patterns) {
      const m = clean.match(p.regex);
      if (!m) continue;

      const literal = [];
      const values = {};
      p.slots.forEach((slot, i) => {
        const captured = m[i + 1];
        if (slot.kind === 'number') literal.push(captured);
        // A captured value that is itself a known phrase is translated too.
        else values[slot.name] = known(captured) ?? listed(captured) ?? captured;
      });

      // Numbers go back into the pattern's own text first, and names second:
      // a name may contain digits ("Push 2") that must not be read as a slot.
      const numbered = putNumbersBack(p.translated, literal);
      return numbered.replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole);
    }

    return null;
  };

  /**
   * Translate a text node's content, keeping the whitespace around it.
   *
   * Returns the input untouched when nothing in it is known - which is also
   * the answer for a name somebody typed, an email address, or anything the
   * browser already localised.
   */
  return function localize(text) {
    const raw = String(text ?? '');
    const clean = squash(raw);
    if (!clean) return raw;

    const lead = raw.match(/^\s*/)[0];
    const tail = raw.match(/\s*$/)[0];
    // A text node is laid out with its edge whitespace collapsed to one space
    // at most, so that is all that is kept.
    const edge = (ws) => (ws ? ' ' : '');

    const whole = piece(clean);
    if (whole !== null) return `${edge(lead)}${whole}${edge(tail)}`;

    if (!JOINERS.test(clean)) return raw;

    let changed = false;
    const parts = clean.split(JOINERS).map((part) => {
      if (JOINERS.test(part)) return part;
      const out = piece(part);
      if (out === null) return part;
      changed = true;
      return out;
    });

    return changed ? `${edge(lead)}${parts.join('')}${edge(tail)}` : raw;
  };
}

/** The keys in `seen` that `dictionary` cannot translate. For the coverage test. */
export function untranslated(seen = [], dictionary = {}) {
  const localize = makeLocalizer(dictionary);
  return [...new Set(seen.map(squash).filter(Boolean))]
    .filter((text) => /[A-Za-z]{2}/.test(text))
    .filter((text) => localize(text) === text)
    .sort();
}
