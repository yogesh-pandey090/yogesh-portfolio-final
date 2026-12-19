/**
 * Safe Whitelist Action Dispatcher Module
 * 
 * Provides an immutable action registry, strict payload validation, and secure DOM execution.
 * Fails closed against unauthorized action types, arbitrary JavaScript, unrecognized IDs,
 * and external URLs not in PORTFOLIO_DATA.
 */

import { PORTFOLIO_DATA } from '../config.js';

// ==========================================
// 1. IMMUTABLE SAFE ACTION REGISTRY
// ==========================================
export const SAFE_ACTION_TYPES = Object.freeze({
  NAVIGATE_SECTION: 'NAVIGATE_SECTION',
  FILTER_PROJECTS: 'FILTER_PROJECTS',
  OPEN_CASE_STUDY: 'OPEN_CASE_STUDY',
  OPEN_CERTIFICATE: 'OPEN_CERTIFICATE',
  DOWNLOAD_RESUME: 'DOWNLOAD_RESUME',
  OPEN_EXTERNAL_PROFILE: 'OPEN_EXTERNAL_PROFILE',
  TRIGGER_METRICS_REFRESH: 'TRIGGER_METRICS_REFRESH',
  SCROLL_TO_TOP: 'SCROLL_TO_TOP'
});

// Section Targets Whitelist & Alias Mapping
const SECTION_WHITELIST_MAP = Object.freeze({
  'home': 'home',
  'hero': 'home',
  'about': 'about',
  'bio': 'about',
  'background': 'about',
  'education': 'education',
  'journey': 'journey',
  'academics': 'education',
  'college': 'education',
  'skills': 'skills',
  'tech': 'skills',
  'technologies': 'skills',
  'projects': 'projects',
  'work': 'projects',
  'builds': 'projects',
  'coding': 'coding',
  'proof': 'coding',
  'stats': 'coding',
  'dashboard': 'coding',
  'telemetry': 'coding',
  'certifications': 'certifications',
  'certificates': 'certifications',
  'certs': 'certifications',
  'credentials': 'certifications',
  'achievements': 'certifications',
  'contact': 'contact',
  'reach': 'contact',
  'hire': 'contact'
});

// Whitelisted External Social/Platform Profiles
const VALID_PROFILES = Object.freeze(['github', 'linkedin', 'leetcode', 'hackerrank', 'gfg', 'codechef', 'codeforces', 'codolio']);

// Known Project IDs Set
const VALID_PROJECT_IDS = new Set(PORTFOLIO_DATA.projects.map(p => p.id));

// ==========================================
// 2. STRICT ACTION VALIDATOR (FAIL CLOSED)
// ==========================================
export function validateSafeAction(action) {
  if (!action || typeof action !== 'object') {
    return { valid: false, error: 'Action payload must be an object' };
  }

  const { type } = action;

  // Reject unknown action types immediately
  if (!Object.values(SAFE_ACTION_TYPES).includes(type)) {
    return { valid: false, error: `Unauthorized action type: "${type}"` };
  }

  switch (type) {
    case SAFE_ACTION_TYPES.NAVIGATE_SECTION: {
      const target = (action.target || action.sectionId || '').toLowerCase().trim();
      const resolvedSection = SECTION_WHITELIST_MAP[target];
      if (!resolvedSection) {
        return { valid: false, error: `Invalid navigation target: "${target}". Whitelisted targets only.` };
      }
      return { valid: true, sanitized: { type, target: resolvedSection } };
    }

    case SAFE_ACTION_TYPES.FILTER_PROJECTS: {
      const category = (action.category || '').toLowerCase().trim();
      const allowedCategories = ['all', 'ai', 'python', 'java', 'web', 'full stack', 'frontend', 'utility', 'ml'];
      if (!category || !allowedCategories.some(cat => category.includes(cat))) {
        return { valid: false, error: `Invalid project category filter: "${category}"` };
      }
      return { valid: true, sanitized: { type, category } };
    }

    case SAFE_ACTION_TYPES.OPEN_CASE_STUDY: {
      const projectId = (action.projectId || '').toLowerCase().trim();
      if (!VALID_PROJECT_IDS.has(projectId)) {
        return { valid: false, error: `Project ID "${projectId}" not found in verified portfolio projects.` };
      }
      return { valid: true, sanitized: { type, projectId } };
    }

    case SAFE_ACTION_TYPES.OPEN_CERTIFICATE: {
      const certId = (action.certId || '').toLowerCase().trim();
      const certName = (action.certName || '').toLowerCase().trim();
      
      const matchedCert = PORTFOLIO_DATA.certifications.find(c => 
        (c.id && c.id.toLowerCase() === certId) || 
        (c.name && c.name.toLowerCase() === certName) ||
        (c.title && c.title.toLowerCase() === certName) ||
        (certName && c.title.toLowerCase().includes(certName)) ||
        (certId && c.id.toLowerCase().includes(certId))
      );

      if (!matchedCert) {
        return { valid: false, error: `Certificate not found in verified credentials.` };
      }
      return { valid: true, sanitized: { type, certId: matchedCert.id, certName: matchedCert.name || matchedCert.title } };
    }

    case SAFE_ACTION_TYPES.DOWNLOAD_RESUME: {
      const resumePdf = PORTFOLIO_DATA.personal.resumePdf;
      if (!resumePdf || typeof resumePdf !== 'string') {
        return { valid: false, error: 'Resume configuration missing or invalid.' };
      }
      return { valid: true, sanitized: { type, resumePdf } };
    }

    case SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE: {
      const platform = (action.platform || '').toLowerCase().trim();
      if (!VALID_PROFILES.includes(platform)) {
        return { valid: false, error: `Unauthorized external profile: "${platform}". Whitelisted platforms only.` };
      }
      const verifiedUrl = PORTFOLIO_DATA.socials[platform];
      if (!verifiedUrl || typeof verifiedUrl !== 'string' || !verifiedUrl.startsWith('https://')) {
        return { valid: false, error: `Verified URL for platform "${platform}" is missing or invalid.` };
      }
      return { valid: true, sanitized: { type, platform, url: verifiedUrl } };
    }

    case SAFE_ACTION_TYPES.TRIGGER_METRICS_REFRESH:
    case SAFE_ACTION_TYPES.SCROLL_TO_TOP: {
      return { valid: true, sanitized: { type } };
    }

    default:
      return { valid: false, error: 'Unknown action type execution blocked.' };
  }
}

// ==========================================
// 3. SAFE ACTION DISPATCHER (UI EXECUTION)
// ==========================================
export const MAX_TOOL_CALLS_PER_RESPONSE = 1;

export const CONFIRMATION_REQUIRED_ACTIONS = Object.freeze(new Set([
  SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE,
  SAFE_ACTION_TYPES.DOWNLOAD_RESUME,
  SAFE_ACTION_TYPES.TRIGGER_METRICS_REFRESH
]));

export function requiresActionConfirmation(action) {
  return Boolean(action && CONFIRMATION_REQUIRED_ACTIONS.has(action.type));
}

export function describeSafeAction(action) {
  const v = validateSafeAction(action);
  if (!v.valid) return 'Unsupported action';
  const s = v.sanitized;
  switch (s.type) {
    case SAFE_ACTION_TYPES.NAVIGATE_SECTION:
      return `Navigate to #${s.target} section`;
    case SAFE_ACTION_TYPES.FILTER_PROJECTS:
      return `Filter projects by "${s.category}"`;
    case SAFE_ACTION_TYPES.OPEN_CASE_STUDY:
      return `Open case study "${s.projectId}"`;
    case SAFE_ACTION_TYPES.OPEN_CERTIFICATE:
      return `Open certificate "${s.certName}"`;
    case SAFE_ACTION_TYPES.DOWNLOAD_RESUME:
      return 'Open / download resume PDF';
    case SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE:
      return `Open external ${s.platform} profile (${s.url})`;
    case SAFE_ACTION_TYPES.TRIGGER_METRICS_REFRESH:
      return 'Refresh live coding metrics';
    case SAFE_ACTION_TYPES.SCROLL_TO_TOP:
      return 'Scroll to top of page';
    default:
      return 'Safe portfolio action';
  }
}

export function executeActionWithTimeout(action, timeoutMs = 3000) {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({
        success: false,
        error: 'Action execution timed out',
        userFriendlyMessage: 'Action timed out before completing.'
      });
    }, timeoutMs);

    try {
      const result = dispatchSafeAction(action);
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(result);
      }
    } catch (err) {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ success: false, error: err?.message || 'Action execution error' });
      }
    }
  });
}

export function dispatchSafeAction(action) {
  const validation = validateSafeAction(action);

  if (!validation.valid) {
    console.warn('[AI Action Dispatcher Security] Action rejected:', validation.error);
    return {
      success: false,
      error: validation.error,
      userFriendlyMessage: "I can only execute safe portfolio navigation, project case studies, certificate modals, and verified profiles."
    };
  }

  const { sanitized } = validation;

  try {
    switch (sanitized.type) {
      case SAFE_ACTION_TYPES.NAVIGATE_SECTION: {
        const targetElement = document.getElementById(sanitized.target);
        if (targetElement) {
          targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
          highlightElement(targetElement);
          return { success: true, message: `Navigated to #${sanitized.target}` };
        }
        return { success: false, error: `DOM element for #${sanitized.target} not found.` };
      }

      case SAFE_ACTION_TYPES.FILTER_PROJECTS: {
        const projectsSec = document.getElementById('projects');
        if (projectsSec) {
          projectsSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
          highlightElement(projectsSec);
        }
        // Highlight matching project cards visually
        highlightMatchingProjects(sanitized.category);
        return { success: true, message: `Filtered projects matching: ${sanitized.category}` };
      }

      case SAFE_ACTION_TYPES.OPEN_CASE_STUDY: {
        const modalBtn = document.querySelector(`.btn-open-case-study[data-project-id="${sanitized.projectId}"]`);
        if (modalBtn) {
          modalBtn.click();
        }
        return openCaseStudyDirectly(sanitized.projectId);
      }

      case SAFE_ACTION_TYPES.OPEN_CERTIFICATE: {
        const certBtn = document.querySelector(`.btn-open-cert-modal[data-cert-name="${sanitized.certName}"]`);
        if (certBtn) {
          certBtn.click();
        }
        return openCertModalDirectly(sanitized.certName);
      }

      case SAFE_ACTION_TYPES.DOWNLOAD_RESUME: {
        const link = document.createElement('a');
        link.href = sanitized.resumePdf;
        link.download = 'Yogesh_Raj_Resume.pdf';
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return { success: true, message: `Initiated resume download: ${sanitized.resumePdf}` };
      }

      case SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE: {
        window.open(sanitized.url, '_blank', 'noopener,noreferrer');
        return { success: true, message: `Opened external profile: ${sanitized.platform}` };
      }

      case SAFE_ACTION_TYPES.TRIGGER_METRICS_REFRESH: {
        const codingSec = document.getElementById('coding');
        if (codingSec) {
          codingSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        const refreshBtn = document.getElementById('btn-refresh-dashboard');
        if (refreshBtn) {
          refreshBtn.click();
          return { success: true, message: 'Triggered telemetry refresh' };
        }
        return { success: false, error: 'Refresh button not found.' };
      }

      case SAFE_ACTION_TYPES.SCROLL_TO_TOP: {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return { success: true, message: 'Scrolled to top of portfolio' };
      }

      default:
        return { success: false, error: 'Unrecognized action' };
    }
  } catch (err) {
    console.error('[AI Action Dispatcher Error]:', err);
    return { success: false, error: 'Failed executing UI action.' };
  }
}

// ==========================================
// 4. UI ASSISTANT HELPERS
// ==========================================
function highlightElement(el) {
  if (!el) return;
  el.classList.add('ai-action-highlight');
  setTimeout(() => {
    el.classList.remove('ai-action-highlight');
  }, 2200);
}

function highlightMatchingProjects(categoryQuery) {
  const q = categoryQuery.toLowerCase();
  const allCards = document.querySelectorAll('.project-editorial-card, .project-compact-card');
  
  allCards.forEach(card => {
    const cardText = card.textContent.toLowerCase();
    if (cardText.includes(q) || q === 'all') {
      card.style.transition = 'transform 0.3s ease, box-shadow 0.3s ease';
      card.style.transform = 'scale(1.02)';
      card.style.boxShadow = '0 0 25px rgba(245, 158, 11, 0.4)';
      setTimeout(() => {
        card.style.transform = '';
        card.style.boxShadow = '';
      }, 3000);
    }
  });
}

function openCaseStudyDirectly(projectId) {
  const project = PORTFOLIO_DATA.projects.find(p => p.id === projectId);
  const modal = document.getElementById('case-study-modal');
  const modalContent = document.getElementById('modal-case-study-content');

  if (!project || !modal || !modalContent) {
    return { success: false, error: 'Case study modal elements not found' };
  }

  modalContent.innerHTML = `
    <div style="padding: var(--space-8);">
      <div style="display: flex; align-items: center; gap: var(--space-2); margin-bottom: var(--space-2);">
        <span class="badge badge-amber">${project.category}</span>
        <span style="font-family: var(--font-mono); font-size: 11px; color: var(--text-muted);">${project.id}</span>
      </div>
      <h2 style="font-size: var(--font-size-2xl); font-weight: 800; color: #ffffff; margin-bottom: var(--space-3);">${project.title}</h2>
      <p style="font-size: var(--font-size-sm); color: var(--text-secondary); line-height: 1.6; margin-bottom: var(--space-6);">${project.summary}</p>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-4); margin-bottom: var(--space-6);">
        <div style="background: rgba(255, 255, 255, 0.02); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: var(--space-4);">
          <h4 style="font-size: var(--font-size-xs); font-family: var(--font-mono); text-transform: uppercase; color: var(--accent-amber); margin-bottom: var(--space-2);">Problem Statement</h4>
          <p style="font-size: var(--font-size-xs); color: var(--text-secondary); line-height: 1.5;">${project.problem || "Bridging the gap in automated processing."}</p>
        </div>
        <div style="background: rgba(255, 255, 255, 0.02); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: var(--space-4);">
          <h4 style="font-size: var(--font-size-xs); font-family: var(--font-mono); text-transform: uppercase; color: var(--accent-emerald); margin-bottom: var(--space-2);">Engineered Solution</h4>
          <p style="font-size: var(--font-size-xs); color: var(--text-secondary); line-height: 1.5;">${project.solution || "Modular full-stack architecture."}</p>
        </div>
      </div>

      ${project.architecture ? `
        <div style="background: rgba(255, 255, 255, 0.02); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: var(--space-4); margin-bottom: var(--space-6);">
          <h4 style="font-size: var(--font-size-2xs); font-family: var(--font-mono); text-transform: uppercase; color: var(--accent-cyan); margin-bottom: var(--space-2);">Architecture Blueprint</h4>
          <p style="font-size: var(--font-size-xs); color: var(--text-secondary); line-height: 1.6;">${project.architecture}</p>
        </div>
      ` : ''}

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
  return { success: true, message: `Directly opened case study: ${projectId}` };
}

function openCertModalDirectly(certName) {
  const modal = document.getElementById('cert-modal');
  const modalContent = document.getElementById('modal-cert-content');
  const cert = PORTFOLIO_DATA.certifications.find(c => c.name === certName || c.title === certName) || PORTFOLIO_DATA.certifications[0];

  if (!modal || !modalContent || !cert) {
    return { success: false, error: 'Certificate modal elements not found' };
  }

  const skills = cert.skills || cert.skillsGained || ["Computer Science", "Engineering Foundations"];

  modalContent.innerHTML = `
    <div style="padding: var(--space-8);">
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--space-2);">
        <span class="badge badge-amber" style="text-transform: capitalize;">${cert.category || 'Verified Credential'}</span>
        <span style="font-family: var(--font-mono); font-size: 11px; color: var(--text-muted);">${cert.issueDate || '2025'}</span>
      </div>
      <h2 style="font-size: var(--font-size-xl); font-weight: 700; color: #ffffff; margin-bottom: var(--space-2);">${cert.title || cert.name}</h2>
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
        <button class="btn btn-secondary btn-sm" id="btn-close-cert-direct">Close</button>
      </div>
    </div>
  `;

  modal.classList.add('active');
  document.body.style.overflow = 'hidden';
  document.getElementById('btn-close-cert-direct')?.addEventListener('click', () => {
    modal.classList.remove('active');
    document.body.style.overflow = '';
  });

  return { success: true, message: `Directly opened certificate modal: ${cert.title}` };
}
