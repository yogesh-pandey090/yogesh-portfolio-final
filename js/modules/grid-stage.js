/**
 * Signature Architectural Square Grid & Cinematic Intro Engine
 * (js/modules/grid-stage.js)
 *
 * Implements the reference-video visual language:
 * - Animated geometric square grid with glowing intersections
 * - Travelling Electric Violet & Crimson light beams along grid lines
 * - Particle/energy sparks at intersections
 * - Scroll-responsive violet-to-crimson lighting shift
 * - 1.8s cinematic preloader intro with Skip button & reduced-motion support
 */

import { is3DMotionEnabled } from './scene-3d.js';

export function initIntroAndGrid() {
  const reducedMotion = !is3DMotionEnabled();
  initCinematicIntro(reducedMotion);
  initSignatureGridStage(reducedMotion);
}

/* ===== 1. Cinematic Intro Preloader (1.8s + Skip) ===== */
function initCinematicIntro(reducedMotion) {
  const loader = document.getElementById('app-loader');
  if (!loader) return;

  if (reducedMotion) {
    loader.classList.add('hidden');
    document.body.classList.add('hero-entered');
    return;
  }

  const canvas = document.getElementById('intro-grid-canvas');
  const skipBtn = document.getElementById('btn-skip-intro');
  let rafId = null;
  let dismissed = false;

  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    if (rafId) cancelAnimationFrame(rafId);
    loader.classList.add('hidden');
    document.body.classList.add('hero-entered');
    window.removeEventListener('keydown', onKeyDown);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') dismiss();
  };
  window.addEventListener('keydown', onKeyDown);
  skipBtn?.addEventListener('click', dismiss);

  // Guaranteed auto-dismiss so visitors are never trapped (1150ms for fast LCP)
  const dismissTimer = setTimeout(dismiss, 1150);

  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  let w = window.innerWidth;
  let h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);

  const cell = 52;
  const glyphs = ['01', '{}', '/>', 'λ', '&&', '[]', '::', '0x'];
  const codeParticles = Array.from({ length: 28 }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    vy: 28 + Math.random() * 48,
    glyph: glyphs[Math.floor(Math.random() * glyphs.length)],
    alpha: 0.14 + Math.random() * 0.28,
    color: Math.random() < 0.28 ? '239, 68, 68' : '168, 85, 247'
  }));

  const beams = Array.from({ length: 14 }, (_, i) => ({
    horizontal: i % 2 === 0,
    lineIndex: i % 2 === 0
      ? Math.floor(Math.random() * Math.ceil(h / cell))
      : Math.floor(Math.random() * Math.ceil(w / cell)),
    pos: Math.random() * -300,
    speed: 480 + Math.random() * 380,
    len: 160 + Math.random() * 160,
    color: i % 3 === 0 ? '#ef4444' : '#a855f7'
  }));

  const start = performance.now();

  function draw(now) {
    if (dismissed) return;
    const dt = Math.min((now - start) / 1000, 2);
    ctx.clearRect(0, 0, w, h);

    // Crisp geometric square grid
    ctx.strokeStyle = 'rgba(139, 92, 246, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= w; x += cell) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 0; y <= h; y += cell) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    // Glowing intersection nodes
    ctx.fillStyle = 'rgba(192, 132, 252, 0.35)';
    for (let x = 0; x <= w; x += cell * 2) {
      for (let y = 0; y <= h; y += cell * 2) {
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }

    // Matrix-inspired subtle floating code glyphs
    ctx.font = '600 11px "JetBrains Mono", monospace';
    for (const gp of codeParticles) {
      const py = (gp.y + dt * gp.vy) % (h + 20);
      ctx.fillStyle = `rgba(${gp.color}, ${gp.alpha})`;
      ctx.fillText(gp.glyph, gp.x, py);
    }

    // Travelling violet & crimson light trails
    const t = dt;
    for (const b of beams) {
      const travel = (b.pos + t * b.speed) % ((b.horizontal ? w : h) + b.len * 2) - b.len;
      ctx.save();
      ctx.lineWidth = 2;
      if (b.horizontal) {
        const y = b.lineIndex * cell;
        const grad = ctx.createLinearGradient(travel, y, travel + b.len, y);
        grad.addColorStop(0, 'transparent');
        grad.addColorStop(0.75, b.color);
        grad.addColorStop(1, '#ffffff');
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.moveTo(travel, y);
        ctx.lineTo(travel + b.len, y);
        ctx.stroke();
      } else {
        const x = b.lineIndex * cell;
        const grad = ctx.createLinearGradient(x, travel, x, travel + b.len);
        grad.addColorStop(0, 'transparent');
        grad.addColorStop(0.75, b.color);
        grad.addColorStop(1, '#ffffff');
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x, travel);
        ctx.lineTo(x, travel + b.len);
        ctx.stroke();
      }
      ctx.restore();
    }

    rafId = requestAnimationFrame(draw);
  }

  rafId = requestAnimationFrame(draw);

  // Safety cleanup if dismissed early
  loader.addEventListener('transitionend', () => {
    clearTimeout(dismissTimer);
    if (rafId) cancelAnimationFrame(rafId);
  }, { once: true });
}

/* ===== 2. Persistent Signature Square Grid Canvas ===== */
function initSignatureGridStage(reducedMotion) {
  const canvas = document.getElementById('grid-stage');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isMobile = window.innerWidth < 768 || window.matchMedia('(pointer: coarse)').matches;
  const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.5);
  const cell = isMobile ? 64 : 58;

  let w = window.innerWidth;
  let h = window.innerHeight;
  let cols = Math.ceil(w / cell) + 2;
  let rows = Math.ceil(h / cell) + 2;
  let motionActive = !reducedMotion;

  function drawStaticGrid() {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(139, 92, 246, 0.11)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 0; c <= cols; c++) {
      const x = c * cell;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let r = 0; r <= rows; r++) {
      const y = r * cell;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(168, 85, 247, 0.2)';
    for (let c = 0; c <= cols; c += 2) {
      for (let r = 0; r <= rows; r += 2) {
        ctx.fillRect(c * cell - 1, r * cell - 1, 2, 2);
      }
    }
  }

  function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.ceil(w / cell) + 2;
    rows = Math.ceil(h / cell) + 2;
    if (!motionActive) drawStaticGrid();
  }
  resize();

  const beamCount = isMobile ? 6 : 12;
  const beams = Array.from({ length: beamCount }, (_, i) => spawnBeam(i % 2 === 0));

  function spawnBeam(horizontal) {
    return {
      horizontal,
      index: horizontal ? Math.floor(Math.random() * rows) : Math.floor(Math.random() * cols),
      pos: -180 - Math.random() * 260,
      speed: 95 + Math.random() * 140,
      len: 110 + Math.random() * 130,
      isWarm: Math.random() < 0.34
    };
  }

  let mouseX = w * 0.5;
  let mouseY = h * 0.35;
  let smoothMX = mouseX;
  let smoothMY = mouseY;
  let scrollFrac = 0;
  let paused = false;
  let rafId = null;

  const onMouseMove = (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
  };
  const onScroll = () => {
    const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollFrac = Math.min(1, Math.max(0, window.scrollY / maxS));
  };

  let resizeTimer;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 140);
  };

  if (!isMobile) {
    window.addEventListener('mousemove', onMouseMove, { passive: true });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  onScroll();

  let last = performance.now();

  function render(now) {
    if (paused) return;
    rafId = requestAnimationFrame(render);

    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    smoothMX += (mouseX - smoothMX) * 0.08;
    smoothMY += (mouseY - smoothMY) * 0.08;

    const parallaxX = isMobile ? 0 : ((smoothMX / w) - 0.5) * -14;
    const parallaxY = isMobile ? 0 : ((smoothMY / h) - 0.5) * -14;

    ctx.clearRect(0, 0, w, h);

    // 1. Visible architectural square grid
    ctx.strokeStyle = scrollFrac > 0.48
      ? 'rgba(239, 68, 68, 0.085)'
      : 'rgba(139, 92, 246, 0.11)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 0; c <= cols; c++) {
      const x = c * cell + parallaxX;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let r = 0; r <= rows; r++) {
      const y = r * cell + parallaxY;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    // Subtle intersection dots across the grid
    ctx.fillStyle = scrollFrac > 0.48
      ? 'rgba(239, 68, 68, 0.18)'
      : 'rgba(168, 85, 247, 0.2)';
    for (let c = 0; c <= cols; c += 2) {
      const x = c * cell + parallaxX;
      for (let r = 0; r <= rows; r += 2) {
        const y = r * cell + parallaxY;
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }

    // 2. Pointer-proximity glowing intersections (desktop)
    if (!isMobile) {
      const nearCol = Math.round((smoothMX - parallaxX) / cell);
      const nearRow = Math.round((smoothMY - parallaxY) / cell);
      for (let dc = -2; dc <= 2; dc++) {
        for (let dr = -2; dr <= 2; dr++) {
          const ix = (nearCol + dc) * cell + parallaxX;
          const iy = (nearRow + dr) * cell + parallaxY;
          const dist = Math.hypot(ix - smoothMX, iy - smoothMY);
          if (dist < 150) {
            const alpha = (1 - dist / 150) * 0.48;
            ctx.fillStyle = scrollFrac > 0.45
              ? `rgba(239, 68, 68, ${alpha.toFixed(3)})`
              : `rgba(168, 85, 247, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(ix, iy, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // 3. Travelling violet & crimson light trails along grid lines
    for (let i = 0; i < beams.length; i++) {
      const b = beams[i];
      b.pos += b.speed * dt;
      const limit = b.horizontal ? w + b.len : h + b.len;
      if (b.pos > limit) {
        beams[i] = spawnBeam(b.horizontal);
        continue;
      }

      const warmBias = b.isWarm || (scrollFrac > 0.5 && i % 2 === 0);
      const tailColor = warmBias ? 'rgba(239, 68, 68, 0.85)' : 'rgba(139, 92, 246, 0.9)';
      const headColor = warmBias ? 'rgba(251, 191, 36, 1)' : 'rgba(233, 213, 255, 1)';

      ctx.lineWidth = 2.2;
      if (b.horizontal) {
        const y = b.index * cell + parallaxY;
        if (y < -10 || y > h + 10) continue;
        const grad = ctx.createLinearGradient(b.pos - b.len, y, b.pos, y);
        grad.addColorStop(0, 'transparent');
        grad.addColorStop(0.75, tailColor);
        grad.addColorStop(1, headColor);
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.moveTo(b.pos - b.len, y);
        ctx.lineTo(b.pos, y);
        ctx.stroke();

        // Head spark dot
        ctx.fillStyle = headColor;
        ctx.beginPath();
        ctx.arc(b.pos, y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const x = b.index * cell + parallaxX;
        if (x < -10 || x > w + 10) continue;
        const grad = ctx.createLinearGradient(x, b.pos - b.len, x, b.pos);
        grad.addColorStop(0, 'transparent');
        grad.addColorStop(0.75, tailColor);
        grad.addColorStop(1, headColor);
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x, b.pos - b.len);
        ctx.lineTo(x, b.pos);
        ctx.stroke();

        ctx.fillStyle = headColor;
        ctx.beginPath();
        ctx.arc(x, b.pos, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const onVisibility = () => {
    if (document.hidden) {
      paused = true;
      if (rafId) cancelAnimationFrame(rafId);
    } else if (motionActive) {
      paused = false;
      last = performance.now();
      rafId = requestAnimationFrame(render);
    }
  };

  const onMotionToggle = (e) => {
    motionActive = !!e.detail?.enabled;
    if (motionActive) {
      paused = false;
      last = performance.now();
      if (!rafId) rafId = requestAnimationFrame(render);
    } else {
      paused = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      drawStaticGrid();
    }
  };

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('yr:motion-toggle', onMotionToggle);
  if (motionActive) {
    rafId = requestAnimationFrame(render);
  } else {
    drawStaticGrid();
  }

  window.addEventListener('pagehide', () => {
    paused = true;
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('yr:motion-toggle', onMotionToggle);
    document.removeEventListener('visibilitychange', onVisibility);
  }, { once: true });
}
