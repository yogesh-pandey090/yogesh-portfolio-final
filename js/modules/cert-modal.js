/**
 * Credentials & Certification Modal Module
 */

import { PORTFOLIO_DATA } from '../config.js';

export function initCertModal() {
  const modal = document.getElementById('cert-modal');
  const closeBtn = document.getElementById('modal-close-cert');
  const modalContent = document.getElementById('modal-cert-content');

  if (!modal || !modalContent) return;

  document.addEventListener('click', (e) => {
    const card = e.target.closest('.btn-open-cert-modal');
    if (!card) return;

    const certName = card.getAttribute('data-cert-name');
    const cert = PORTFOLIO_DATA.certifications.find(c => c.name === certName) || {
      name: certName,
      organization: "Parul University / Industry Program",
      skillsGained: ["Computer Science", "Engineering Practices"]
    };

    const skills = cert.skills || cert.skillsGained || ["Computer Science", "Engineering Foundations"];
    const categoryBadge = cert.category ? `<span class="badge badge-amber" style="text-transform: capitalize;">${cert.category}</span>` : `<span class="badge badge-amber">Verified Credential</span>`;

    modalContent.innerHTML = `
      <div style="padding: var(--space-8);">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--space-2);">
          ${categoryBadge}
          <span style="font-family: var(--font-mono); font-size: 11px; color: var(--text-muted);">${cert.issueDate || '2025'}</span>
        </div>
        <h2 id="modal-cert-heading" style="font-size: var(--font-size-xl); font-weight: 700; color: #ffffff; margin-bottom: var(--space-2);">${cert.title || cert.name}</h2>
        <p style="font-size: var(--font-size-sm); color: var(--accent-amber-light); margin-bottom: var(--space-4);">${cert.issuer || cert.organization}</p>
        
        ${cert.description ? `
          <p style="font-size: var(--font-size-xs); color: var(--text-secondary); line-height: 1.6; margin-bottom: var(--space-5);">
            ${cert.description}
          </p>
        ` : ''}

        <div style="background: rgba(255, 255, 255, 0.02); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: var(--space-4); margin-bottom: var(--space-6);">
          <h4 style="font-size: var(--font-size-2xs); font-family: var(--font-mono); color: var(--text-muted); text-transform: uppercase; letter-spacing: var(--letter-spacing-wider); margin-bottom: var(--space-3);">Verified Competencies</h4>
          <div class="tech-tag-list">
            ${skills.map(s => `<span class="tech-tag">${s}</span>`).join('')}
          </div>
        </div>

        <div style="display: flex; align-items: center; justify-content: space-between; padding-top: var(--space-4); border-top: 1px solid var(--border-subtle);">
          <div>
            ${cert.credentialUrl && cert.credentialUrl !== '#' ? `
              <a href="${cert.credentialUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">
                Verify Credential ↗
              </a>
            ` : ''}
          </div>
          <button class="btn btn-secondary btn-sm" id="btn-close-cert-inner">Close</button>
        </div>
      </div>
    `;

    modal.classList.add('active');
    document.body.style.overflow = 'hidden';

    document.getElementById('btn-close-cert-inner')?.addEventListener('click', closeModal);
  });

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
