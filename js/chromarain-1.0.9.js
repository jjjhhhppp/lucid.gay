/**
 * chromarain.js - A JS rainbow falling particle effect.
 * Version: 1.0.9
 *
 * USAGE:
 * 1. Include this script in your HTML file.
 * 2. Provide the image URL using the `data-gif` attribute.
 * 3. (Optional) Define the particle size using `data-gif-size` (defaults to 48px).
 *
 * Example:
 * <script src="chromarain.js" data-gif="https://example.com/image.gif" data-gif-size="48px"></script>
 *
 * API:
 * - window.chromarain.toggle()  : Toggles the effect on/off.
 * - window.chromarain.enable()  : Enables the effect.
 * - window.chromarain.disable() : Disables the effect.
 * - window.chromarain.enabled   : Returns a boolean indicating the current state.
 */
(function() {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (prefersReducedMotion.matches) return;

  const currentScript = document.currentScript || document.querySelector('script[data-gif]');
  const gifUrl = currentScript?.getAttribute('data-gif');
  const rawSize = currentScript?.getAttribute('data-gif-size') || '48px';

  const sizeMatch = /^(\d+(?:\.\d+)?)(px|rem|em|vw)$/.exec(rawSize);
  const size = sizeMatch ? rawSize : '48px';

  function computeDefaultHalfSize(match) {
    if (!match) return 24;
    const value = parseFloat(match[1]);
    if (match[2] === 'px') return value / 2;
    if (match[2] === 'vw') return (value / 100) * window.innerWidth / 2;
    return 24;
  }

  const defaultHalfSize = computeDefaultHalfSize(sizeMatch);

  if (!gifUrl) {
    console.error('chromarain: Missing image URL. Please add a data-gif attribute to your script tag.');
    return;
  }

  let isEnabled = true;
  try {
    isEnabled = localStorage.getItem('chromarain-disabled') !== 'true';
  } catch (e) {}

  document.head.insertAdjacentHTML('beforeend', `
    <style>
      #chromarain-container {
        position: fixed;
        top: 0; left: 0; width: 100%; height: 100vh;
        z-index: -1;
        pointer-events: none;
        overflow: hidden;
      }
      #chromarain-container.hidden {
        display: none;
      }
      .chromarain-particle {
        position: absolute;
        top: -10vh;
        animation: chromarain-fall linear infinite;
      }
      .chromarain-particle img {
        width: ${size};
        height: auto;
        opacity: 0.5;
        animation: chromarain-spin linear infinite;
        display: block;
      }
      @keyframes chromarain-fall { to { translate: 0 110vh; } }
      @keyframes chromarain-spin { to { rotate: 360deg; } }

      @media (prefers-reduced-motion: reduce) {
        #chromarain-container { display: none; }
      }
    </style>
  `);

  const PARTICLE_COUNT = 30;
  const MOUSE_RADIUS = 150;
  const MOUSE_R2 = MOUSE_RADIUS * MOUSE_RADIUS;
  const MOUSE_FORCE = 100;
  const REPULSION_RADIUS = 90;
  const REPULSION_R2 = REPULSION_RADIUS * REPULSION_RADIUS;
  const REPULSION_FORCE = 60;
  const EASE = 0.15;
  const SETTLE_EPSILON = 0.1;
  const IDLE_TIMEOUT_MS = 5000;

  const container = document.createElement('div');
  container.id = 'chromarain-container';
  container.setAttribute('aria-hidden', 'true');
  if (!isEnabled) container.classList.add('hidden');

  const hasHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const particles = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'chromarain-particle';

    const img = document.createElement('img');
    img.src = gifUrl;
    img.alt = "";

    const leftPct = Math.random() * 95;

    wrapper.style.left = `${leftPct}%`;
    wrapper.style.animationDuration = `${Math.random() * 15 + 10}s`;
    wrapper.style.animationDelay = `${Math.random() * -25}s`;

    img.style.animationDuration = `${Math.random() * 10 + 6}s`;
    img.style.animationDelay = `${Math.random() * -10}s`;
    img.style.filter = `hue-rotate(${(i * 137.5) % 360}deg)`;

    wrapper.appendChild(img);
    container.appendChild(wrapper);

    return {
      element: wrapper,
      anim: null,
      leftPct,
      x: 0, y: 0, targetX: 0, targetY: 0, pushX: 0, pushY: 0
    };
  });

  let cursor = null;
  let isRunning = false;
  let lastMove = 0;

  let innerW = window.innerWidth;
  let innerH = window.innerHeight;
  let halfW = defaultHalfSize, halfH = defaultHalfSize;

  function updateBounds() {
    const box = container.getBoundingClientRect();
    if (box.width > 0) innerW = box.width;
    if (box.height > 0) innerH = box.height;

    if (particles.length > 0) {
      const rect = particles[0].element.firstElementChild.getBoundingClientRect();
      if (rect.width > 0) halfW = rect.width / 2;
      if (rect.height > 0) halfH = rect.height / 2;
    }
  }

  let boundsPending = false;
  window.addEventListener('resize', () => {
    if (boundsPending) return;
    boundsPending = true;
    requestAnimationFrame(() => {
      boundsPending = false;
      updateBounds();
    });
  }, { passive: true });

  function wake() {
    if (isRunning || !isEnabled || !hasHover || !cursor) return;
    isRunning = true;
    requestAnimationFrame(animateEvade);
  }

  if (hasHover) {
    const deactivate = () => { cursor = null; };

    window.addEventListener('mousemove', (e) => {
      cursor = { x: e.clientX, y: e.clientY };
      lastMove = performance.now();
      wake();
    }, { passive: true });

    document.addEventListener('mouseleave', deactivate);
    window.addEventListener('blur', deactivate);
    document.addEventListener('mouseout', (e) => {
      if (!e.relatedTarget) deactivate();
    }, { passive: true });
  }

  function refreshAfterShow() {
    for (const p of particles) p.anim = null;
    updateBounds();
  }

  prefersReducedMotion.addEventListener('change', e => {
    if (e.matches) {
      cursor = null;
    } else if (isEnabled) {
      refreshAfterShow();
    }
  });

  function enable() {
    if (isEnabled) return;
    isEnabled = true;
    container.classList.remove('hidden');
    try { localStorage.removeItem('chromarain-disabled'); } catch(e) {}

    refreshAfterShow();
    if (!prefersReducedMotion.matches) wake();
  }

  function disable() {
    if (!isEnabled) return;
    isEnabled = false;
    container.classList.add('hidden');
    try { localStorage.setItem('chromarain-disabled', 'true'); } catch(e) {}

    for (const p of particles) {
      p.pushX = 0;
      p.pushY = 0;
      p.targetX = 0;
      p.targetY = 0;
      p.element.style.transform = '';
    }
  }

  function toggle() {
    isEnabled ? disable() : enable();
  }

  window.chromarain = {
    toggle,
    enable,
    disable,
    get enabled() { return isEnabled; }
  };

  function animateEvade() {
    if (!isEnabled) {
      isRunning = false;
      return;
    }

    if (cursor && performance.now() - lastMove > IDLE_TIMEOUT_MS) {
      cursor = null;
    }

    let settling = false;

    if (cursor) {
      for (const p of particles) {
        if (!p.anim) p.anim = p.element.getAnimations()[0];

        const progress = p.anim?.effect?.getComputedTiming().progress ?? 0;

        p.y = (-0.10 + progress * 1.10) * innerH + halfH;
        p.x = (p.leftPct / 100) * innerW + halfW;

        const dx = p.x - cursor.x;
        const dy = p.y - cursor.y;
        const d2 = dx * dx + dy * dy;

        if (d2 < MOUSE_R2) {
          const d = Math.sqrt(d2) || 1;
          const force = (MOUSE_RADIUS - d) / MOUSE_RADIUS;
          p.targetX = (dx / d) * force * MOUSE_FORCE;
          p.targetY = (dy / d) * force * MOUSE_FORCE;
        } else {
          p.targetX = 0;
          p.targetY = 0;
        }
      }

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p1 = particles[i];
        for (let j = i + 1; j < PARTICLE_COUNT; j++) {
          const p2 = particles[j];
          const dx = p1.x - p2.x;
          const dy = p1.y - p2.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= REPULSION_R2) continue;

          const d = Math.sqrt(d2) || 1;
          const force = (REPULSION_RADIUS - d) / REPULSION_RADIUS;
          const px = (dx / d) * force * REPULSION_FORCE;
          const py = (dy / d) * force * REPULSION_FORCE;

          p1.targetX += px;
          p1.targetY += py;
          p2.targetX -= px;
          p2.targetY -= py;
        }
      }
    } else {
      for (const p of particles) {
        p.targetX = 0;
        p.targetY = 0;
      }
    }

    for (const p of particles) {
      const idle =
        Math.abs(p.pushX) < SETTLE_EPSILON && Math.abs(p.pushY) < SETTLE_EPSILON &&
        Math.abs(p.targetX) < SETTLE_EPSILON && Math.abs(p.targetY) < SETTLE_EPSILON;

      if (idle) {
        if (p.pushX !== 0 || p.pushY !== 0) {
          p.pushX = p.pushY = 0;
          p.element.style.transform = '';
        }
        continue;
      }

      p.pushX += (p.targetX - p.pushX) * EASE;
      p.pushY += (p.targetY - p.pushY) * EASE;
      p.element.style.transform = `translate(${p.pushX}px, ${p.pushY}px)`;
      settling = true;
    }

    if (cursor || settling) {
      requestAnimationFrame(animateEvade);
    } else {
      isRunning = false;
    }
  }

  const mount = () => {
    document.body.appendChild(container);
    updateBounds();

    const firstImg = particles[0].element.firstElementChild;
    if (!firstImg.complete) {
      firstImg.addEventListener('load', updateBounds, { once: true });
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
