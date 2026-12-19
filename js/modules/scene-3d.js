/**
 * Lazy-Loaded 3D WebGL Atmospheric Stage (js/modules/scene-3d.js)
 *
 * Reference-inspired Obsidian + Electric Violet + Crimson-Amber depth stage:
 * - Single shared WebGL context (#webgl-stage)
 * - Lazy-loaded Three.js after first paint; zero blocking on initial render
 * - Adaptive particle counts & DPR based on device capability
 * - Smooth scroll-driven violet -> crimson-amber polarity shift
 * - Full graceful fallback to CSS ambient atmosphere on reduced-motion,
 *   WebGL unavailability, or CDN failure
 */

const THREE_CDN_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
const MOTION_OPT_IN_KEY = 'yr_3d_motion_opt_in';

export function is3DMotionEnabled() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saved = localStorage.getItem(MOTION_OPT_IN_KEY);
  if (saved === 'true') return true;
  if (saved === 'false') return false;
  return !reduced;
}

export function schedule3DScene() {
  if (typeof window === 'undefined') return;

  const start = () => {
    init3DScene().catch((err) => {
      console.warn('[3D Stage] Three.js initialization failed — activating CSS fallback:', err?.message || err);
      document.documentElement.classList.add('webgl-fallback');
    });
  };

  // Yield past initial critical Hero paint to avoid blocking LCP
  requestAnimationFrame(() => {
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(start, { timeout: 350 });
    } else {
      setTimeout(start, 60);
    }
  });
}

function getDeviceTier() {
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  const isCoarse = window.matchMedia('(pointer: coarse)').matches;
  const isSmall = window.innerWidth < 768;

  if (isCoarse || isSmall || cores <= 2 || mem <= 2) {
    return {
      tier: 'low',
      particleCount: 180,
      dpr: Math.min(window.devicePixelRatio || 1, 1.25),
      showCore: false
    };
  }
  if (cores <= 4 || mem <= 4) {
    return {
      tier: 'mid',
      particleCount: 420,
      dpr: Math.min(window.devicePixelRatio || 1, 1.5),
      showCore: true
    };
  }
  return {
    tier: 'high',
    particleCount: 720,
    dpr: Math.min(window.devicePixelRatio || 1, 1.75),
    showCore: true
  };
}

function createGlowSpriteTexture(THREE) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.25, 'rgba(255, 255, 255, 0.75)');
  grad.addColorStop(0.6, 'rgba(255, 255, 255, 0.18)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

async function init3DScene() {
  const canvas = document.getElementById('webgl-stage');
  if (!canvas) {
    console.warn('[3D Stage] #webgl-stage canvas element not found in DOM.');
    return;
  }

  const THREE = await import(THREE_CDN_URL);
  const config = getDeviceTier();
  let motionActive = is3DMotionEnabled();
  console.info(`[3D Stage] Three.js r170 loaded (tier=${config.tier}, motion=${motionActive ? 'animated' : 'static-reduced-motion'})`);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: config.tier === 'high',
      powerPreference: 'high-performance'
    });
  } catch (err) {
    console.warn('[3D Stage] WebGL context creation failed — activating CSS fallback:', err?.message || err);
    document.documentElement.classList.add('webgl-fallback');
    return;
  }

  renderer.setPixelRatio(config.dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0, 8);

  const spriteTex = createGlowSpriteTexture(THREE);

  // 1. Primary Electric Violet & Secondary Crimson-Amber Particle Field
  const count = config.particleCount;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const speeds = new Float32Array(count);

  const cViolet = new THREE.Color('#8b5cf6');
  const cVioletBright = new THREE.Color('#a855f7');
  const cCrimson = new THREE.Color('#ef4444');
  const cAmber = new THREE.Color('#f59e0b');

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    positions[i3] = (Math.random() - 0.5) * 22;
    positions[i3 + 1] = (Math.random() - 0.5) * 16;
    positions[i3 + 2] = (Math.random() - 0.5) * 14 - 2;
    speeds[i] = 0.15 + Math.random() * 0.45;

    const r = Math.random();
    const chosen = r < 0.62 ? cViolet : r < 0.82 ? cVioletBright : r < 0.92 ? cCrimson : cAmber;
    colors[i3] = chosen.r;
    colors[i3 + 1] = chosen.g;
    colors[i3 + 2] = chosen.b;
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const particleMat = new THREE.PointsMaterial({
    size: config.tier === 'low' ? 0.16 : 0.13,
    map: spriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);

  // 2. Hero 3D Holographic Polyhedron + Dual Orbital Rings + Perspective Floor Grid
  let coreGroup = null;
  let outerWireMat = null;
  let innerWireMat = null;
  let ringMat = null;
  let ring2Mat = null;
  let ring2Mesh = null;
  let floorGrid = null;
  let outerGeo = null;
  let innerGeo = null;
  let ringGeo = null;
  let ring2Geo = null;
  let deepRingMesh = null;
  let deepRingGeo = null;
  let deepRingMat = null;

  if (config.showCore) {
    coreGroup = new THREE.Group();
    coreGroup.position.set(0.35, 0.2, 0.8);

    outerGeo = new THREE.IcosahedronGeometry(1.75, 1);
    outerWireMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      wireframe: true,
      transparent: true,
      opacity: 0.52
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerWireMat);

    innerGeo = new THREE.OctahedronGeometry(0.95, 0);
    innerWireMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      wireframe: true,
      transparent: true,
      opacity: 0.55
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerWireMat);

    ringGeo = new THREE.TorusGeometry(2.35, 0.032, 12, 80);
    ringMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.48
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI * 0.36;
    ringMesh.rotation.y = Math.PI * 0.14;

    ring2Geo = new THREE.TorusGeometry(2.75, 0.022, 12, 80);
    ring2Mat = new THREE.MeshBasicMaterial({
      color: 0x8b5cf6,
      transparent: true,
      opacity: 0.42
    });
    ring2Mesh = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2Mesh.rotation.x = -Math.PI * 0.28;
    ring2Mesh.rotation.y = -Math.PI * 0.22;

    coreGroup.add(outerMesh);
    coreGroup.add(innerMesh);
    coreGroup.add(ringMesh);
    coreGroup.add(ring2Mesh);
    scene.add(coreGroup);

    // 3D Perspective Floor Grid
    floorGrid = new THREE.GridHelper(38, 36, 0xa855f7, 0x5b21b6);
    floorGrid.position.set(0, -3.0, -2);
    floorGrid.material.transparent = true;
    floorGrid.material.opacity = 0.34;
    scene.add(floorGrid);

    // Deep-Space Dimensional Ring (stays subtly active across all lower chapters)
    deepRingGeo = new THREE.TorusGeometry(4.4, 0.018, 12, 96);
    deepRingMat = new THREE.MeshBasicMaterial({
      color: 0x8b5cf6,
      transparent: true,
      opacity: 0.22
    });
    deepRingMesh = new THREE.Mesh(deepRingGeo, deepRingMat);
    deepRingMesh.position.set(0, -0.4, -5.2);
    deepRingMesh.rotation.x = Math.PI * 0.42;
    scene.add(deepRingMesh);
  }

  // Dimensional Camera Waypoints across scroll [0..1]
  // [camX, camY, camZ, lookX, lookY, gridTiltX, ringColorHex]
  const WAYPOINTS = [
    [0.0,  0.0,  8.0,  0.0,  0.0,  0.00, 0x8b5cf6], // Home
    [-1.1, -0.3, 7.2, -0.3, -0.2,  0.04, 0x38bdf8], // About
    [0.9,  0.2,  6.9,  0.2, -0.4, -0.04, 0xa855f7], // Education / Skills
    [0.0, -0.5,  6.3,  0.0, -0.6,  0.06, 0xef4444], // Projects (close HUD push)
    [-0.8, -0.7, 7.0, -0.2, -0.8, -0.03, 0x38bdf8], // Coding / Journey
    [0.0,  0.1,  7.5,  0.0, -0.4,  0.02, 0xf59e0b]  // Certifications / Contact
  ];
  const lerpColor = new THREE.Color();

  function sampleWaypoint(t) {
    const scaled = Math.min(1, Math.max(0, t)) * (WAYPOINTS.length - 1);
    const idx = Math.min(WAYPOINTS.length - 2, Math.floor(scaled));
    const frac = scaled - idx;
    const ease = 0.5 - 0.5 * Math.cos(Math.PI * frac);
    const a = WAYPOINTS[idx];
    const b = WAYPOINTS[idx + 1];
    return {
      camX: a[0] + (b[0] - a[0]) * ease,
      camY: a[1] + (b[1] - a[1]) * ease,
      camZ: a[2] + (b[2] - a[2]) * ease,
      lookX: a[3] + (b[3] - a[3]) * ease,
      lookY: a[4] + (b[4] - a[4]) * ease,
      gridTiltX: a[5] + (b[5] - a[5]) * ease,
      colorA: a[6],
      colorB: b[6],
      ease
    };
  }

  // Interaction & Scroll State
  let mouseX = 0;
  let mouseY = 0;
  let smoothX = 0;
  let smoothY = 0;
  let scrollProgress = 0;
  let smoothScroll = 0;
  let rafId = null;
  let isPaused = false;

  const onMouseMove = (e) => {
    mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
    mouseY = -(e.clientY / window.innerHeight - 0.5) * 2;
  };

  const onScroll = () => {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
  };

  let resizeTimer = null;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      if (!motionActive) renderer.render(scene, camera);
    }, 120);
  };

  if (!window.matchMedia('(pointer: coarse)').matches) {
    window.addEventListener('mousemove', onMouseMove, { passive: true });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  onScroll();

  const clock = new THREE.Clock();

  function animate() {
    if (isPaused) return;
    rafId = requestAnimationFrame(animate);

    const delta = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    // Smooth pointer parallax & dimensional scroll interpolation
    smoothX += (mouseX - smoothX) * 0.05;
    smoothY += (mouseY - smoothY) * 0.05;
    smoothScroll += (scrollProgress - smoothScroll) * 0.08;

    const wp = sampleWaypoint(smoothScroll);
    camera.position.x = wp.camX + smoothX * 0.85;
    camera.position.y = wp.camY + smoothY * 0.55;
    camera.position.z = wp.camZ;
    camera.lookAt(wp.lookX, wp.lookY, 0);

    // Subtle upward ember drift
    const posAttr = particleGeo.attributes.position;
    for (let i = 0; i < count; i++) {
      const idx = i * 3 + 1;
      posAttr.array[idx] += speeds[i] * delta * 0.6;
      if (posAttr.array[idx] > 8) {
        posAttr.array[idx] = -8;
      }
    }
    posAttr.needsUpdate = true;
    particles.rotation.y = elapsed * 0.03 + smoothX * 0.14 + smoothScroll * 0.45;

    // Hero geometric core motion & scroll fade
    if (coreGroup) {
      coreGroup.rotation.y = elapsed * 0.32 + smoothX * 0.55;
      coreGroup.rotation.x = elapsed * 0.18 + smoothY * 0.35;
      coreGroup.position.y = 0.2 + Math.sin(elapsed * 1.2) * 0.14;
      if (ring2Mesh) ring2Mesh.rotation.z = -elapsed * 0.28;
      const heroFade = Math.max(0, 1 - smoothScroll * 3.0);
      outerWireMat.opacity = 0.52 * heroFade;
      innerWireMat.opacity = 0.55 * heroFade;
      if (ringMat) ringMat.opacity = 0.48 * heroFade;
      if (ring2Mat) ring2Mat.opacity = 0.42 * heroFade;
      coreGroup.visible = heroFade > 0.02;
    }
    if (deepRingMesh && deepRingMat) {
      deepRingMesh.rotation.z = elapsed * 0.12 + smoothScroll * 2.2;
      deepRingMesh.rotation.y = smoothX * 0.22 + smoothScroll * 0.8;
      lerpColor.setHex(wp.colorA).lerp(new THREE.Color(wp.colorB), wp.ease);
      deepRingMat.color.copy(lerpColor);
      deepRingMat.opacity = 0.14 + Math.min(0.24, smoothScroll * 0.35);
    }
    if (floorGrid) {
      floorGrid.position.z = ((elapsed * 0.9 + smoothScroll * 4) % 1) - 2;
      floorGrid.rotation.y = smoothX * 0.09 + smoothScroll * 0.18;
      floorGrid.rotation.x = wp.gridTiltX;
    }

    renderer.render(scene, camera);
  }

  // Pause rendering when tab is hidden
  const onVisibilityChange = () => {
    if (document.hidden) {
      isPaused = true;
      if (rafId) cancelAnimationFrame(rafId);
    } else if (motionActive) {
      isPaused = false;
      clock.getDelta();
      animate();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  // Listen for user "Enable 3D Motion" toggle
  const onMotionToggle = (e) => {
    motionActive = !!e.detail?.enabled;
    if (motionActive) {
      isPaused = false;
      clock.getDelta();
      if (!rafId) animate();
      console.info('[3D Stage] Continuous 3D motion ENABLED by user.');
    } else {
      isPaused = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      renderer.render(scene, camera);
      console.info('[3D Stage] Continuous 3D motion PAUSED (static 3D scene retained).');
    }
  };
  window.addEventListener('yr:motion-toggle', onMotionToggle);

  // Mark WebGL active & render initial frame immediately (visible even in static reduced-motion mode)
  document.documentElement.classList.add('webgl-active');
  renderer.render(scene, camera);
  console.info('[3D Stage] WebGL active — 3D scene rendered.');

  if (motionActive) {
    animate();
  }

  // Clean disposal on page unload
  const cleanup = () => {
    isPaused = true;
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('yr:motion-toggle', onMotionToggle);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    particleGeo.dispose();
    particleMat.dispose();
    spriteTex.dispose();
    if (outerGeo) outerGeo.dispose();
    if (innerGeo) innerGeo.dispose();
    if (ringGeo) ringGeo.dispose();
    if (ring2Geo) ring2Geo.dispose();
    if (outerWireMat) outerWireMat.dispose();
    if (innerWireMat) innerWireMat.dispose();
    if (ringMat) ringMat.dispose();
    if (ring2Mat) ring2Mat.dispose();
    if (deepRingGeo) deepRingGeo.dispose();
    if (deepRingMat) deepRingMat.dispose();
    if (floorGrid) {
      floorGrid.geometry?.dispose();
      if (Array.isArray(floorGrid.material)) {
        floorGrid.material.forEach(m => m?.dispose());
      } else {
        floorGrid.material?.dispose();
      }
    }
    renderer.dispose();
  };
  window.addEventListener('pagehide', cleanup, { once: true });
}
