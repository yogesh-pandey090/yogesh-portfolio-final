/**
 * Motion Design System & Micro-Interactions Engine
 * Controls custom cursor, magnetic elements, scroll reveals, and number counters
 */

const PREFERS_REDUCED_MOTION = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initMotionSystem() {
  init3DMotionToggle();
  initCustomCursor();
  initScrollReveals();
  initSectionTransitions();
  initStickyNav();
  initRoleTypingEffect();
  initMagneticButtons();
  init3DTiltCards();
  initNumberCounters();
}

function init3DMotionToggle() {
  const btn = document.getElementById('btn-toggle-3d-motion');
  const label = document.getElementById('label-3d-motion');
  if (!btn) return;

  const getEnabled = () => {
    const saved = localStorage.getItem('yr_3d_motion_opt_in');
    if (saved === 'true') return true;
    if (saved === 'false') return false;
    return !PREFERS_REDUCED_MOTION();
  };

  const syncUi = (enabled) => {
    btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    btn.classList.toggle('active', enabled);
    if (label) label.textContent = enabled ? '3D Motion: ON' : 'Enable 3D Motion';
  };

  syncUi(getEnabled());

  btn.addEventListener('click', () => {
    const next = !getEnabled();
    localStorage.setItem('yr_3d_motion_opt_in', next ? 'true' : 'false');
    syncUi(next);
    window.dispatchEvent(new CustomEvent('yr:motion-toggle', { detail: { enabled: next } }));
  });
}

/* ===== 1. Custom Desktop Cursor ===== */
function initCustomCursor() {
  if (PREFERS_REDUCED_MOTION() || window.matchMedia('(hover: none) or (pointer: coarse)').matches) {
    return; // Disable on touch devices or reduced-motion
  }

  const dot = document.createElement('div');
  dot.className = 'custom-cursor-dot';
  const ring = document.createElement('div');
  ring.className = 'custom-cursor-ring';

  document.body.appendChild(dot);
  document.body.appendChild(ring);

  let mouseX = window.innerWidth / 2;
  let mouseY = window.innerHeight / 2;
  let ringX = mouseX;
  let ringY = mouseY;
  let ringRaf = null;

  function renderRing() {
    const dx = mouseX - ringX;
    const dy = mouseY - ringY;
    if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) {
      ringX = mouseX;
      ringY = mouseY;
      ring.style.transform = `translate(${ringX}px, ${ringY}px) translate(-50%, -50%)`;
      ringRaf = null;
      return;
    }
    ringX += dx * 0.22;
    ringY += dy * 0.22;
    ring.style.transform = `translate(${ringX}px, ${ringY}px) translate(-50%, -50%)`;
    ringRaf = requestAnimationFrame(renderRing);
  }

  const onMouseMove = (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    dot.style.transform = `translate(${mouseX}px, ${mouseY}px) translate(-50%, -50%)`;
    if (!ringRaf) {
      ringRaf = requestAnimationFrame(renderRing);
    }
  };
  window.addEventListener('mousemove', onMouseMove, { passive: true });

  // Hover states for interactive elements
  const hoverTargets = document.querySelectorAll('a, button, .card, .social-pill, .prompt-pill, input, textarea');
  hoverTargets.forEach(el => {
    el.addEventListener('mouseenter', () => document.body.classList.add('cursor-hover'));
    el.addEventListener('mouseleave', () => document.body.classList.remove('cursor-hover'));
  });

  const onMouseDown = () => document.body.classList.add('cursor-active');
  const onMouseUp = () => document.body.classList.remove('cursor-active');
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  window.addEventListener('pagehide', () => {
    if (ringRaf) cancelAnimationFrame(ringRaf);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
  }, { once: true });
}

/* ===== 2. High Performance Scroll Reveals ===== */
function initScrollReveals() {
  const elements = document.querySelectorAll('.reveal-init');
  if (!elements.length) return;

  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('revealed');
        obs.unobserve(entry.target);
      }
    });
  }, {
    rootMargin: '0px 0px -60px 0px',
    threshold: 0.08
  });

  elements.forEach(el => observer.observe(el));
}

/* ===== 2b. Cinematic Section-Open Slide Transitions ===== */
function initSectionTransitions() {
  const sections = document.querySelectorAll('main > section:not(#home)');
  if (!sections.length) return;

  if (!('IntersectionObserver' in window)) {
    sections.forEach(sec => sec.classList.add('section-entered'));
    return;
  }

  // Ensure sections already at or above initial scroll position are visible immediately
  sections.forEach(sec => {
    const rect = sec.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92) {
      sec.classList.add('section-entered');
    }
  });

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('section-entered');
        entry.target.classList.add('section-active');
      } else {
        entry.target.classList.remove('section-active');
      }
    });
  }, {
    rootMargin: '-4% 0px -8% 0px',
    threshold: 0.05
  });

  sections.forEach(sec => observer.observe(sec));

  // Immediately reveal target section when jumping via nav links
  document.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener('click', () => {
      const id = link.getAttribute('href')?.slice(1);
      if (!id) return;
      const target = document.getElementById(id);
      if (target && target.matches('main > section:not(#home)')) {
        target.classList.add('section-entered', 'section-active');
      }
    });
  });
}

/* ===== 3. Sticky Navigation & Scroll Spy ===== */
function initStickyNav() {
  const navbar = document.getElementById('navbar');
  const navLinks = document.querySelectorAll('.nav-link');
  const sections = document.querySelectorAll('section[id]');
  const navToggle = document.getElementById('nav-toggle');
  const navMenu = document.getElementById('nav-menu');

  const progressBar = document.getElementById('scroll-progress-bar');

  window.addEventListener('scroll', () => {
    if (progressBar) {
      const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, (window.scrollY / maxS) * 100));
      progressBar.style.width = `${pct.toFixed(2)}%`;
    }

    if (window.scrollY > 40) {
      navbar?.classList.add('scrolled');
    } else {
      navbar?.classList.remove('scrolled');
    }

    // Scroll spy
    const scrollPos = window.scrollY + 160;
    sections.forEach(sec => {
      const top = sec.offsetTop;
      const height = sec.offsetHeight;
      const id = sec.getAttribute('id');
      if (scrollPos >= top && scrollPos < top + height) {
        navLinks.forEach(link => {
          link.classList.toggle('active', link.getAttribute('href') === `#${id}`);
        });
      }
    });
  }, { passive: true });

  // Mobile menu toggle with accessible ARIA state management
  if (navToggle && navMenu) {
    navToggle.addEventListener('click', () => {
      const isActive = navToggle.classList.toggle('active');
      navMenu.classList.toggle('active', isActive);
      navToggle.setAttribute('aria-expanded', isActive ? 'true' : 'false');
    });

    navLinks.forEach(link => {
      link.addEventListener('click', () => {
        navToggle.classList.remove('active');
        navMenu.classList.remove('active');
        navToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }
}

/* ===== 4. Hero Role Typing Effect ===== */
function initRoleTypingEffect() {
  const target = document.getElementById('hero-typed-role');
  if (!target) return;
  if (PREFERS_REDUCED_MOTION()) {
    target.textContent = 'Software Engineer';
    return;
  }

  const roles = [
    "Software Engineer",
    "AI & ML Developer",
    "Java + DSA Problem Solver",
    "Full Stack Web Developer"
  ];

  let roleIdx = 0;
  let charIdx = 0;
  let isDeleting = false;

  function tick() {
    const current = roles[roleIdx];
    if (isDeleting) {
      target.textContent = current.substring(0, charIdx - 1);
      charIdx--;
    } else {
      target.textContent = current.substring(0, charIdx + 1);
      charIdx++;
    }

    let delay = isDeleting ? 40 : 80;

    if (!isDeleting && charIdx === current.length) {
      delay = 2000; // Pause at end of text
      isDeleting = true;
    } else if (isDeleting && charIdx === 0) {
      isDeleting = false;
      roleIdx = (roleIdx + 1) % roles.length;
      delay = 400; // Pause before new word
    }

    setTimeout(tick, delay);
  }

  setTimeout(tick, 600);
}

/* ===== 5. Magnetic Buttons ===== */
function initMagneticButtons() {
  if (PREFERS_REDUCED_MOTION() || window.matchMedia('(hover: none)').matches) return;

  const magnets = document.querySelectorAll('.btn-primary, .nav-logo-monogram');
  magnets.forEach(btn => {
    btn.addEventListener('mousemove', (e) => {
      const rect = btn.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2;
      const y = e.clientY - rect.top - rect.height / 2;
      btn.style.transform = `translate(${x * 0.14}px, ${y * 0.14}px)`;
    });

    btn.addEventListener('mouseleave', () => {
      btn.style.transform = '';
    });
  });
}

/* ===== 5b. 3D Perspective Tilt Cards (Desktop Fine Pointer Only) ===== */
function init3DTiltCards() {
  if (PREFERS_REDUCED_MOTION() || window.matchMedia('(hover: none) or (pointer: coarse)').matches) {
    return;
  }

  const cards = document.querySelectorAll('.tilt-3d, .skill-category-card, .dash-metric-card, .cred-card, .project-compact-card, .timeline-node-content');
  cards.forEach(card => {
    const maxTilt = parseFloat(card.getAttribute('data-tilt-max')) || 4;
    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const relY = e.clientY - rect.top;
      card.style.setProperty('--mx', `${relX}px`);
      card.style.setProperty('--my', `${relY}px`);

      const px = relX / rect.width - 0.5;
      const py = relY / rect.height - 0.5;
      const rotateY = (px * maxTilt * 2).toFixed(2);
      const rotateX = (-py * maxTilt * 2).toFixed(2);
      card.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-3px)`;
    });

    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });
}

/* ===== 6. Number Counters ===== */
function initNumberCounters() {
  const counters = document.querySelectorAll('[data-target-count]');
  if (!counters.length) return;

  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const el = entry.target;
        const target = parseFloat(el.getAttribute('data-target-count'));
        const duration = 1600;
        const start = performance.now();
        const initial = 0;

        function updateCount(time) {
          const elapsed = time - start;
          const progress = Math.min(elapsed / duration, 1);
          // Ease-out cubic
          const eased = 1 - Math.pow(1 - progress, 3);
          const current = Math.floor(initial + (target - initial) * eased);
          el.textContent = current;
          if (progress < 1) {
            requestAnimationFrame(updateCount);
          } else {
            el.textContent = target;
          }
        }

        requestAnimationFrame(updateCount);
        obs.unobserve(el);
      }
    });
  }, { threshold: 0.2 });

  counters.forEach(c => observer.observe(c));
}
