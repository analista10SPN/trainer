/**
 * Keep the page in the chosen language, whatever wrote to it.
 *
 * `localize.js` owns the words; this owns the walk. The views write English and
 * replace `#view` wholesale, toasts set `textContent`, sheets are appended to
 * the body - and none of them should have to know a language was chosen. So the
 * page is watched instead: every text node and every label attribute that
 * appears or changes is passed through the localizer before the next paint.
 *
 * A `MutationObserver` callback runs as a microtask, after the script that
 * changed the page and before the browser draws, so there is no frame in which
 * the English shows.
 *
 * ## What is left alone
 *
 * - What somebody typed: an input's value and a `<textarea>`'s contents.
 * - `<script>` and `<style>`.
 * - Anything inside `translate="no"`, the standard attribute for exactly this.
 *
 * ## An `<option>` keeps its value
 *
 * An option with no `value` attribute submits its **text**. Translating that
 * text would silently change what the form sends, so the English is pinned as
 * the value before the words change.
 *
 * ## Stopping puts the English back
 *
 * Parts of the page are never re-rendered (the nav bar is in `index.html`), so
 * switching back to English cannot rely on a repaint. The original of every
 * node this touched is remembered and restored.
 */

const ATTRIBUTES = ['placeholder', 'aria-label', 'title', 'alt'];
const SKIPPED = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT']);

const TEXT = 3;
const ELEMENT = 1;

/**
 * Start translating `doc`. Returns the function that stops and restores it.
 *
 * `localize` is the function `makeLocalizer` builds: text in, text out, and the
 * input returned untouched when it has nothing to say.
 */
export function watchPage(doc, localize) {
  /** node -> { original, shown }. Weak, so a replaced view is simply forgotten. */
  const texts = new WeakMap();
  /** element -> Map(attribute -> { original, shown }). */
  const labels = new WeakMap();

  const left = (node) => {
    const parent = node.nodeType === TEXT ? node.parentElement : node;
    if (!parent) return true;
    if (SKIPPED.has(parent.nodeName)) return true;
    return Boolean(parent.closest?.('[translate="no"]'));
  };

  function text(node) {
    const now = node.nodeValue;
    const memo = texts.get(node);
    // Our own write coming back round through the observer.
    if (memo && memo.shown === now) return;
    if (left(node)) return;

    const shown = localize(now);
    if (shown === now) { texts.delete(node); return; }

    const option = node.parentElement;
    if (option?.nodeName === 'OPTION' && !option.hasAttribute('value')) {
      option.setAttribute('value', now.trim());
    }

    texts.set(node, { original: now, shown });
    node.nodeValue = shown;
  }

  function label(element, name) {
    if (!element.hasAttribute(name)) return;
    const now = element.getAttribute(name);
    const memo = labels.get(element)?.get(name);
    if (memo && memo.shown === now) return;
    if (left(element)) return;

    const shown = localize(now);
    if (shown === now) { labels.get(element)?.delete(name); return; }

    if (!labels.has(element)) labels.set(element, new Map());
    labels.get(element).set(name, { original: now, shown });
    element.setAttribute(name, shown);
  }

  /** Everything under `root`, itself included. */
  function each(root, onText, onElement) {
    if (root.nodeType === TEXT) { onText(root); return; }
    if (root.nodeType !== ELEMENT) return;

    const walker = doc.createTreeWalker(root, 1 | 4 /* elements and text */);
    for (let node = root; node; node = walker.nextNode()) {
      if (node.nodeType === TEXT) onText(node);
      else onElement(node);
    }
  }

  const translate = (root) => each(root, text, (element) => {
    for (const name of ATTRIBUTES) label(element, name);
  });

  const observer = new MutationObserver((changes) => {
    for (const change of changes) {
      if (change.type === 'childList') change.addedNodes.forEach(translate);
      else if (change.type === 'characterData') text(change.target);
      else label(change.target, change.attributeName);
    }
  });

  translate(doc.documentElement);
  observer.observe(doc.documentElement, {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ATTRIBUTES,
  });

  return function stop() {
    observer.disconnect();
    each(doc.documentElement, (node) => {
      const memo = texts.get(node);
      if (memo && node.nodeValue === memo.shown) node.nodeValue = memo.original;
    }, (element) => {
      const memo = labels.get(element);
      if (!memo) return;
      for (const [name, { original, shown }] of memo) {
        if (element.getAttribute(name) === shown) element.setAttribute(name, original);
      }
    });
  };
}
