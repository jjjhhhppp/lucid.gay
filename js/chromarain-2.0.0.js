/*
 * chromarain 2.0.0: arrows fall and spin behind the page, in every colour,
 * and move out of the cursor's way. written for lucid.gay by a friend; 2.0.0
 * is a smaller rewrite of their 1.0.9, without its toggle api.
 *
 *   <script src="js/chromarain-2.0.0.js" data-gif="images/ddr_arrow.gif" data-gif-size="150px"></script>
 *
 * goes at the end of <body>. data-gif-size is in px, default 48. the gif
 * should be square. off for visitors who ask for reduced motion.
 */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const tag = document.currentScript;
  const gif = tag.dataset.gif;
  const size = parseFloat(tag.dataset.gifSize) || 48;

  const COUNT = 60;
  const REACH = 150, PUSH = 100; // the cursor pushes arrows within REACH px, by up to PUSH px
  const SPACE = 90, NUDGE = 60;  // meanwhile arrows closer than SPACE px push each other apart
  const EASE = 0.15;             // share of the way to its pushed spot an arrow moves per frame
  const IDLE = 5000;             // ms the cursor rests before the arrows stop dodging it

  document.head.insertAdjacentHTML('beforeend', `<style>
    #chromarain { position: fixed; inset: 0; z-index: -1; pointer-events: none; overflow: hidden }
    #chromarain img { position: absolute; top: 0; left: 0; width: ${size}px; opacity: .5 }
    @keyframes chromarain-spin { to { rotate: 360deg } }
    @media (prefers-reduced-motion: reduce) { #chromarain { display: none } }
  </style>`);

  const box = document.createElement('div');
  box.id = 'chromarain';
  box.setAttribute('aria-hidden', 'true');

  const arrows = Array.from({ length: COUNT }, (_, i) => {
    const img = new Image();
    img.src = gif;
    img.alt = '';
    img.style.filter = `hue-rotate(${i * 137.5 % 360}deg)`;
    img.style.animation = `chromarain-spin ${6 + Math.random() * 10}s ${-Math.random() * 10}s linear infinite`;
    box.append(img);
    return {
      img,
      left: Math.random() * 0.95,     // share of the width
      fall: 10 + Math.random() * 15,  // seconds from top to bottom
      start: Math.random(),           // how far down it starts
      x: 0, y: 0, toX: 0, toY: 0, pushX: 0, pushY: 0,
    };
  });
  document.body.append(box);

  // only a real mouse: on touch screens a tap would scatter them
  let cursor = null, moved = 0;
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    addEventListener('mousemove', e => {
      cursor = { x: e.clientX, y: e.clientY };
      moved = performance.now();
    }, { passive: true });
    const forget = () => { cursor = null; };
    document.documentElement.addEventListener('mouseleave', forget);
    addEventListener('blur', forget);
  }

  // a push away from something dx, dy px off: strongest up close, none past reach
  function away(dx, dy, reach, strength) {
    const d = Math.hypot(dx, dy) || 1;
    if (d >= reach) return [0, 0];
    const f = (reach - d) / reach * strength / d;
    return [dx * f, dy * f];
  }

  function frame(now) {
    if (cursor && now - moved > IDLE) cursor = null;
    const w = box.clientWidth, h = box.clientHeight, half = size / 2;

    for (const a of arrows) {
      const p = (now / 1000 / a.fall + a.start) % 1;
      a.x = a.left * w;
      a.y = (-0.1 + 1.1 * p) * h;
      [a.toX, a.toY] = cursor ? away(a.x + half - cursor.x, a.y + half - cursor.y, REACH, PUSH) : [0, 0];
    }

    if (cursor) {
      for (let i = 0; i < COUNT; i++) {
        for (let j = i + 1; j < COUNT; j++) {
          const a = arrows[i], b = arrows[j];
          const [fx, fy] = away(a.x - b.x, a.y - b.y, SPACE, NUDGE);
          a.toX += fx; a.toY += fy;
          b.toX -= fx; b.toY -= fy;
        }
      }
    }

    for (const a of arrows) {
      a.pushX += (a.toX - a.pushX) * EASE;
      a.pushY += (a.toY - a.pushY) * EASE;
      // translate, not transform: it applies after the spin, so the arrow turns in place
      a.img.style.translate = `${a.x + a.pushX}px ${a.y + a.pushY}px`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
