/**
 * fallback.js - Live-first resource loading with local mirrors.
 *
 * USAGE:
 * 1. Load this script in <head>, blocking. Do not add defer or async; the
 *    listener must be registered before the parser reaches <body>.
 * 2. Add data-fb="<local mirror>" to any <img> or <script> that loads from a
 *    remote host. If the remote copy fails, the mirror is used instead.
 *
 * SPECIAL CASES:
 * - <img data-fb> (empty value): no mirror exists. The image, and the link
 *   wrapping it if there is one, are replaced by its alt text in a
 *   <span class="prompt">. Nothing is left clickable.
 * - <script data-fb-cat="..."> : sets data-cat on the fallback script, for
 *   libraries that resolve assets relative to their own src (oneko).
 * - data-fb-box on any element: no mirror exists. If an <img> or <script>
 *   inside it fails, the whole element is removed. This also covers what
 *   the script writes into it (the view counter document.writes a second
 *   script).
 *
 * NOTES:
 * - Capture phase is required; error events on img and script do not bubble.
 * - data-fb is removed before retrying, so a dead mirror cannot loop.
 * - e.target is window for uncaught runtime errors, hence the dataset guard.
 */
addEventListener('error', function (e) {
  var el = e.target, d = el.dataset;
  if (!d) return;

  var box = el.closest('[data-fb-box]');
  if (box) { box.remove(); return; }

  if (d.fb === undefined) return;

  var fb = d.fb;
  delete d.fb;

  if (el.tagName === 'IMG') {
    if (fb) { el.src = fb; return; }
    var span = document.createElement('span');
    span.className = 'prompt';
    span.textContent = el.alt;
    (el.closest('a') || el).replaceWith(span);
  } else {
    var s = document.createElement('script');
    s.src = fb;
    if (d.fbCat) s.dataset.cat = d.fbCat;
    document.body.appendChild(s);
  }
}, true);
