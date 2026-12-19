/**
 * Master Application Bootstrapper & Lifecycle Orchestrator
 * Yogesh Raj Portfolio — 2026 Production Build
 */

import { initIntroAndGrid } from './modules/grid-stage.js';
import { initMotionSystem } from './modules/motion.js';
import { initHeroTerminal } from './modules/hero-terminal.js';
import { initProjects } from './modules/projects.js';
import { initDashboard } from './modules/dashboard.js';
import { initAiAssistant } from './modules/ai-assistant.js';
import { initContact } from './modules/contact.js';
import { initCertModal } from './modules/cert-modal.js';
import { initDevTracker } from './modules/dev-tracker.js';
import { schedule3DScene } from './modules/scene-3d.js';

document.addEventListener('DOMContentLoaded', () => {
  // 1. Start cinematic grid intro & persistent square-grid light-trail stage
  initIntroAndGrid();

  // 2. Render dynamic content before observing scroll reveals
  initHeroTerminal();
  initProjects();
  initAiAssistant();
  initContact();
  initCertModal();

  // 3. Lazy-load below-the-fold coding platform APIs when #coding approaches viewport
  let telemetryBooted = false;
  const bootCodingTelemetry = () => {
    if (telemetryBooted) return;
    telemetryBooted = true;
    initDashboard();
    initDevTracker();
  };

  const codingSec = document.getElementById('coding');
  if (codingSec && 'IntersectionObserver' in window) {
    const obs = new IntersectionObserver((entries) => {
      if (entries.some(e => e.isIntersecting)) {
        obs.disconnect();
        bootCodingTelemetry();
      }
    }, { rootMargin: '450px 0px' });
    obs.observe(codingSec);
    document.querySelectorAll('a[href="#coding"], #btn-refresh-dashboard').forEach(el => {
      el.addEventListener('click', bootCodingTelemetry, { once: true });
    });
  } else {
    bootCodingTelemetry();
  }

  // 4. Initialize motion system after dynamic cards exist in DOM
  initMotionSystem();

  // 3. Lazy-load optional 3D WebGL stage after first paint
  schedule3DScene();

  console.log(
    '%c⚡ Yogesh Raj — Software Engineer & AI/ML Portfolio 2026 initialized successfully.',
    'color: #f59e0b; font-family: monospace; font-size: 13px; font-weight: bold;'
  );
});
