/**
 * Projects & Case Study Modal Module
 * Handles dynamic project rendering, editorial cards, and deep-dive case study modal
 */

import { PORTFOLIO_DATA } from '../config.js';

export function initProjects() {
  renderProjects();
  initCaseStudyModal();
}

function renderProjects() {
  const editorialContainer = document.getElementById('featured-projects-container');
  const secondaryContainer = document.getElementById('secondary-projects-container');

  if (!editorialContainer || !secondaryContainer) return;

  const featured = PORTFOLIO_DATA.projects.filter(p => p.featured);
  const secondary = PORTFOLIO_DATA.projects.filter(p => !p.featured);

  // Render Editorial Featured Projects
  editorialContainer.innerHTML = featured.map((p, index) => {
    const isReverse = index % 2 === 1 ? 'reverse' : '';
    return `
      <article class="project-editorial-card ${isReverse} reveal-init">
        <div class="project-banner-col">
          <div class="project-visual-mock">
            <span class="hud-corner tl" aria-hidden="true"></span>
            <span class="hud-corner tr" aria-hidden="true"></span>
            <span class="hud-corner bl" aria-hidden="true"></span>
            <span class="hud-corner br" aria-hidden="true"></span>
            <div class="mock-window-bar">
              <span class="badge badge-amber">${p.category}</span>
              <span style="font-family: var(--font-mono); font-size: 11px; color: var(--text-muted);">${p.id}.py</span>
            </div>
            <div class="mock-code-body">
              <span style="color: var(--accent-amber);"># Architecture Blueprint</span><br>
              class <span style="color: #60a5fa;">${p.title.replace(/\s+/g, '')}</span> {<br>
              &nbsp;&nbsp;private final String stack = "${p.techStack.slice(0, 3).join(', ')}";<br>
              &nbsp;&nbsp;public void execute() {<br>
              &nbsp;&nbsp;&nbsp;&nbsp;solveProblem("${escapeAttr(p.problem.substring(0, 60))}...");<br>
              &nbsp;&nbsp;}<br>
              }
            </div>
          </div>
        </div>
        <div class="project-info-col">
          <span class="project-meta-pill">Featured Project // 0${index + 1}</span>
          <h3 class="project-title">${p.title}</h3>
          <p class="project-summary">${p.summary}</p>
          <div class="tech-tag-list" style="margin-bottom: var(--space-4);">
            ${p.techStack.map(t => `<span class="tech-tag">${t}</span>`).join('')}
          </div>
          <div class="project-actions">
            <button class="btn btn-primary btn-sm btn-open-case-study" data-project-id="${p.id}">
              <span class="btn-icon">🔍</span> Deep Dive Case Study
            </button>
            <a href="${p.github}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">
              <span class="btn-icon"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg></span>
              GitHub
            </a>
          </div>
        </div>
      </article>
    `;
  }).join('');

  // Render Secondary Projects
  secondaryContainer.innerHTML = secondary.map((p, index) => {
    return `
      <article class="project-compact-card reveal-init">
        <div>
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--space-3);">
            <span class="badge badge-muted">${p.category}</span>
            <a href="${p.github}" target="_blank" rel="noopener noreferrer" class="btn-ghost" aria-label="GitHub Repository">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>
            </a>
          </div>
          <h4 style="font-size: var(--font-size-md); font-weight: 700; color: var(--text-primary); margin-bottom: var(--space-2);">${p.title}</h4>
          <p style="font-size: var(--font-size-xs); color: var(--text-secondary); line-height: 1.5; margin-bottom: var(--space-4);">${p.summary}</p>
        </div>
        <div>
          <div class="tech-tag-list" style="margin-bottom: var(--space-3);">
            ${p.techStack.map(t => `<span class="tech-tag">${t}</span>`).join('')}
          </div>
          <a href="${p.github}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm" style="width: 100%;">
            View Source Code →
          </a>
        </div>
      </article>
    `;
  }).join('');
}

function initCaseStudyModal() {
  const modal = document.getElementById('case-study-modal');
  const closeBtn = document.getElementById('modal-close-case-study');
  const modalContent = document.getElementById('modal-case-study-content');

  if (!modal || !modalContent) return;

  // Open modal handler
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-open-case-study');
    if (!btn) return;

    const projId = btn.getAttribute('data-project-id');
    const project = PORTFOLIO_DATA.projects.find(p => p.id === projId);
    if (!project) return;

    modalContent.innerHTML = `
      <div style="padding: var(--space-8);">
        <div style="display: flex; align-items: center; gap: var(--space-2); margin-bottom: var(--space-2);">
          <span class="badge badge-amber">${project.category}</span>
          <span style="font-family: var(--font-mono); font-size: 11px; color: var(--text-muted);">${project.id}</span>
        </div>
        <h2 id="modal-case-study-heading" style="font-size: var(--font-size-2xl); font-weight: 800; color: #ffffff; margin-bottom: var(--space-3);">${project.title}</h2>
        <p style="font-size: var(--font-size-sm); color: var(--text-secondary); line-height: 1.6; margin-bottom: var(--space-6);">${project.summary}</p>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-4); margin-bottom: var(--space-6);">
          <div style="background: rgba(255, 255, 255, 0.02); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: var(--space-4);">
            <h4 style="font-size: var(--font-size-xs); font-family: var(--font-mono); text-transform: uppercase; color: var(--accent-amber); margin-bottom: var(--space-2);">Problem Statement</h4>
            <p style="font-size: var(--font-size-xs); color: var(--text-secondary); line-height: 1.5;">${project.problem || "Bridging the gap in automated processing and telemetry."}</p>
          </div>
          <div style="background: rgba(255, 255, 255, 0.02); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: var(--space-4);">
            <h4 style="font-size: var(--font-size-xs); font-family: var(--font-mono); text-transform: uppercase; color: var(--accent-emerald); margin-bottom: var(--space-2);">Engineered Solution</h4>
            <p style="font-size: var(--font-size-xs); color: var(--text-secondary); line-height: 1.5;">${project.solution || "Modular full-stack implementation with clean API separation."}</p>
          </div>
        </div>

        ${project.architecture ? `
          <div style="background: rgba(255, 255, 255, 0.02); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: var(--space-4); margin-bottom: var(--space-6);">
            <h4 style="font-size: var(--font-size-2xs); font-family: var(--font-mono); text-transform: uppercase; color: var(--accent-cyan); margin-bottom: var(--space-2);">Architecture Blueprint</h4>
            <p style="font-size: var(--font-size-xs); color: var(--text-secondary); line-height: 1.6;">${project.architecture}</p>
          </div>
        ` : ''}

        <h4 style="font-size: var(--font-size-sm); font-weight: 700; color: var(--text-primary); margin-bottom: var(--space-3);">Key Capabilities & Features</h4>
        <ul style="display: flex; flex-direction: column; gap: var(--space-2); margin-bottom: var(--space-6);">
          ${(project.features || []).map(f => `
            <li style="font-size: var(--font-size-xs); color: var(--text-secondary); display: flex; align-items: flex-start; gap: var(--space-2);">
              <span style="color: var(--accent-amber);">▹</span> <span>${f}</span>
            </li>
          `).join('')}
        </ul>

        <div style="margin-bottom: var(--space-6);">
          <h4 style="font-size: var(--font-size-sm); font-weight: 700; color: var(--text-primary); margin-bottom: var(--space-2);">Engineering Challenges & Key Learnings</h4>
          <p style="font-size: var(--font-size-xs); color: var(--text-secondary); line-height: 1.6; margin-bottom: var(--space-2);"><strong style="color: var(--accent-amber);">Challenge:</strong> ${project.challenges || "Managing state and API latency."}</p>
          <p style="font-size: var(--font-size-xs); color: var(--text-secondary); line-height: 1.6;"><strong style="color: var(--accent-emerald);">Key Learning:</strong> ${project.learnings || "System modularity and data normalization."}</p>
        </div>

        <div style="display: flex; align-items: center; justify-content: space-between; padding-top: var(--space-4); border-top: 1px solid var(--border-subtle); flex-wrap: wrap; gap: var(--space-3);">
          <div class="tech-tag-list">
            ${project.techStack.map(t => `<span class="tech-tag">${t}</span>`).join('')}
          </div>
          <div style="display: flex; gap: var(--space-2);">
            ${project.demo && project.demo !== project.github ? `
              <a href="${project.demo}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Live Demo ↗</a>
            ` : ''}
            <a href="${project.github}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">View GitHub Repo ↗</a>
          </div>
        </div>
      </div>
    `;

    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  });

  // Close handlers
  function closeModal() {
    modal.classList.remove('active');
    document.body.style.overflow = '';
  }

  closeBtn?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('active')) closeModal();
  });
}

function escapeAttr(str) {
  return str.replace(/"/g, '&quot;');
}
