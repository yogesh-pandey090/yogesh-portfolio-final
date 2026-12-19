/**
 * Complete Daily Development Tracker, GitHub Activity & Codolio Integration UI
 * (js/modules/dev-tracker.js)
 *
 * - Strictly separates real GitHub data (GITHUB LIVE) from manual work logs (MANUAL LOG)
 * - Never calculates coding hours from commit counts
 * - Admin CRUD (/api/devlog) protected by Bearer token stored only in sessionStorage
 * - Codolio public integration with honest unavailable states
 */

import { fetchCodolioData } from '../api/codolio.js';
import { PORTFOLIO_DATA } from '../config.js';

const ADMIN_SESSION_KEY = 'yr_devlog_admin_token';

const TRACKER_STATE = {
  activeTab: 'logs', // 'logs' | 'github' | 'analytics' | 'history'
  logs: [],
  analytics: null,
  storage: 'unknown',
  devlogApiAvailable: false,
  githubActivity: null,
  codeforces: null,
  snapshots: null,
  codolio: null,
  codolioLoading: false,
  syncingAll: false,
  adminUnlocked: false,
  editingId: null
};

export async function initDevTracker() {
  const root = document.getElementById('dev-tracker-root');
  const codolioRoot = document.getElementById('codolio-panel');
  if (!root && !codolioRoot) return;

  if (sessionStorage.getItem(ADMIN_SESSION_KEY)) {
    TRACKER_STATE.adminUnlocked = true;
  }

  await Promise.allSettled([
    loadDevLogs(),
    loadGitHubActivity(),
    loadCodeforces(),
    loadSnapshots(),
    loadCodolio(false)
  ]);

  renderDevTracker();
  renderCodolioPanel();
}

async function loadCodeforces() {
  try {
    const res = await fetch('/api/codeforces?handle=Yogesh_Pandey', { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      TRACKER_STATE.codeforces = await res.json();
      return;
    }
  } catch {}
  TRACKER_STATE.codeforces = { status: 'UNAVAILABLE', handle: 'Yogesh_Pandey' };
}

async function loadSnapshots() {
  try {
    const res = await fetch('/api/snapshots', { signal: AbortSignal.timeout(4500) });
    if (res.ok) {
      TRACKER_STATE.snapshots = await res.json();
      return;
    }
  } catch {}
  TRACKER_STATE.snapshots = null;
}

async function loadDevLogs() {
  const token = sessionStorage.getItem(ADMIN_SESSION_KEY);
  const url = TRACKER_STATE.adminUnlocked && token ? '/api/devlog?all=1' : '/api/devlog';
  try {
    const res = await fetch(url, {
      headers: token && TRACKER_STATE.adminUnlocked ? { Authorization: `Bearer ${token}` } : {},
      signal: AbortSignal.timeout(4500)
    });
    if (res.ok) {
      const data = await res.json();
      TRACKER_STATE.logs = Array.isArray(data.entries) ? data.entries : [];
      TRACKER_STATE.analytics = data.analytics || null;
      TRACKER_STATE.storage = data.storage || 'file';
      TRACKER_STATE.devlogApiAvailable = true;
      return;
    }
    if (res.status === 401) {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
      TRACKER_STATE.adminUnlocked = false;
    }
  } catch {}
  TRACKER_STATE.devlogApiAvailable = false;
}

async function loadGitHubActivity() {
  try {
    const res = await fetch('/api/github-activity?username=yogesh-pandey090', {
      signal: AbortSignal.timeout(5000)
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.source === 'github-live') {
        TRACKER_STATE.githubActivity = data;
        updateLiveHeatmap(data.dailyCommits || {});
        return;
      }
    }
  } catch {}

  // Direct public GitHub REST fallback if /api/github-activity is not running (static preview)
  try {
    const [eventsRes, reposRes] = await Promise.all([
      fetch('https://api.github.com/users/yogesh-pandey090/events/public?per_page=50', { signal: AbortSignal.timeout(4500) }),
      fetch('https://api.github.com/users/yogesh-pandey090/repos?sort=updated&per_page=8', { signal: AbortSignal.timeout(4500) })
    ]);
    if (eventsRes.ok) {
      const events = await eventsRes.json();
      const repos = reposRes.ok ? await reposRes.json() : [];
      const dailyCommits = {};
      const repoBreakdown = {};
      const timeline = [];
      let recentCommitsTotal = 0;

      for (const ev of (Array.isArray(events) ? events : [])) {
        const date = (ev.created_at || '').slice(0, 10);
        const repoName = ev.repo?.name?.replace('yogesh-pandey090/', '') || 'repo';
        if (ev.type === 'PushEvent') {
          const c = ev.payload?.size ?? ev.payload?.commits?.length ?? 1;
          recentCommitsTotal += c;
          if (date) dailyCommits[date] = (dailyCommits[date] || 0) + c;
          repoBreakdown[repoName] = (repoBreakdown[repoName] || 0) + c;
          timeline.push({ type: 'push', repo: repoName, date: ev.created_at, summary: `Pushed ${c} commit(s) to ${repoName}` });
        }
      }

      TRACKER_STATE.githubActivity = {
        source: 'github-live',
        fetchedAt: new Date().toISOString(),
        summary: {
          recentCommitsTotal,
          pullRequestsTotal: null,
          issuesTotal: null,
          issuesOpen: null,
          issuesClosed: null,
          activeDaysInWindow: Object.keys(dailyCommits).length
        },
        dailyCommits,
        repoBreakdown: Object.entries(repoBreakdown).map(([repo, commits]) => ({ repo, commits })),
        timeline: timeline.slice(0, 10),
        repos: (Array.isArray(repos) ? repos : []).map(r => ({
          name: r.name,
          language: r.language,
          stars: r.stargazers_count,
          url: r.html_url
        }))
      };
      updateLiveHeatmap(dailyCommits);
      return;
    }
  } catch {}

  TRACKER_STATE.githubActivity = null;
}

function updateLiveHeatmap(dailyCommits) {
  const grid = document.getElementById('github-heatmap-grid');
  if (!grid || !dailyCommits || typeof dailyCommits !== 'object') return;

  const cells = [];
  const today = new Date();
  const totalDays = 26 * 7;

  for (let i = totalDays - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    const count = dailyCommits[key] || 0;
    const lvl = count === 0 ? '' : count === 1 ? 'lvl-1' : count <= 3 ? 'lvl-2' : count <= 6 ? 'lvl-3' : 'lvl-4';
    cells.push(`<div class="heatmap-cell ${lvl}" title="${key}: ${count} public commit(s)"></div>`);
  }
  grid.innerHTML = cells.join('');
}

async function loadCodolio(forceRefresh = false) {
  TRACKER_STATE.codolio = await fetchCodolioData(forceRefresh);
}

function renderDevTracker() {
  const root = document.getElementById('dev-tracker-root');
  if (!root) return;

  const latestDate = TRACKER_STATE.analytics?.latestUpdatedAt
    ? new Date(TRACKER_STATE.analytics.latestUpdatedAt).toLocaleDateString()
    : 'No entries yet';

  root.innerHTML = `
    <div class="dev-tracker-header">
      <div class="dev-tracker-title-group">
        <span class="badge badge-violet">DEVELOPER ACTIVITY HUB</span>
        <span class="dev-latest-label">Latest Work Log: <strong>${escapeHtml(latestDate)}</strong></span>
      </div>
      <div class="dev-tracker-tabs" role="tablist" aria-label="Developer Tracker Views">
        <button class="term-tab-btn ${TRACKER_STATE.activeTab === 'logs' ? 'active' : ''}" data-tracker-tab="logs" role="tab">Daily Work Log</button>
        <button class="term-tab-btn ${TRACKER_STATE.activeTab === 'github' ? 'active' : ''}" data-tracker-tab="github" role="tab">GitHub Activity</button>
        <button class="term-tab-btn ${TRACKER_STATE.activeTab === 'analytics' ? 'active' : ''}" data-tracker-tab="analytics" role="tab">Progress Analytics</button>
        <button class="term-tab-btn ${TRACKER_STATE.activeTab === 'history' ? 'active' : ''}" data-tracker-tab="history" role="tab">Historical Growth</button>
      </div>
    </div>
    <div class="dev-tracker-body">
      ${TRACKER_STATE.activeTab === 'logs' ? renderLogsTab() : ''}
      ${TRACKER_STATE.activeTab === 'github' ? renderGitHubTab() : ''}
      ${TRACKER_STATE.activeTab === 'analytics' ? renderAnalyticsTab() : ''}
      ${TRACKER_STATE.activeTab === 'history' ? renderHistoryTab() : ''}
    </div>
  `;

  bindDevTrackerEvents(root);
}

function renderLogsTab() {
  const entriesHtml = TRACKER_STATE.logs.length > 0
    ? TRACKER_STATE.logs.map(entry => `
      <article class="devlog-entry-card">
        <div class="devlog-entry-top">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="badge badge-amber">${escapeHtml(entry.date)}</span>
            <span class="badge badge-violet">MANUAL LOG</span>
            ${entry.published === false ? '<span class="badge badge-crimson">DRAFT</span>' : ''}
          </div>
          ${TRACKER_STATE.adminUnlocked ? `
            <div style="display:flex;gap:6px;">
              <button class="btn btn-secondary btn-sm" data-edit-log="${escapeHtml(entry.id)}">Edit</button>
              <button class="btn btn-outline btn-sm" data-delete-log="${escapeHtml(entry.id)}">Delete</button>
            </div>
          ` : ''}
        </div>
        ${entry.summary ? `<p class="devlog-summary">${escapeHtml(entry.summary)}</p>` : ''}
        <div class="devlog-meta-grid">
          ${renderListGroup('Projects Worked On', entry.projectsWorkedOn)}
          ${renderListGroup('Completed Tasks', entry.completedTasks)}
          ${renderListGroup('Features Implemented', entry.featuresImplemented)}
          ${renderListGroup('Bugs Fixed', entry.bugsFixed)}
          ${renderListGroup('Next-Day Goals', entry.nextDayGoals)}
        </div>
      </article>
    `).join('')
    : `
      <div class="devlog-empty">
        <p>${TRACKER_STATE.devlogApiAvailable
          ? 'No published daily work logs yet. Unlock Admin Mode to add today\'s development log.'
          : 'Daily Work Log persistence requires the /api/devlog serverless backend (run via <code>vercel dev</code> or deployed Vercel).'}</p>
      </div>
    `;

  return `
    <div class="devlog-toolbar">
      <span class="badge badge-muted">Source: /api/devlog (${escapeHtml(TRACKER_STATE.storage)})</span>
      <button class="btn btn-secondary btn-sm" id="btn-toggle-admin">
        ${TRACKER_STATE.adminUnlocked ? '🔓 Admin Unlocked (Lock)' : '🔒 Admin Login'}
      </button>
    </div>
    ${TRACKER_STATE.adminUnlocked ? renderAdminForm() : renderAdminUnlockBox()}
    <div class="devlog-timeline-list">${entriesHtml}</div>
  `;
}

function renderListGroup(label, items) {
  if (!Array.isArray(items) || items.length === 0) return '';
  return `
    <div class="devlog-list-group">
      <div class="devlog-list-label">${escapeHtml(label)}</div>
      <ul>${items.map(i => `<li>• ${escapeHtml(i)}</li>`).join('')}</ul>
    </div>
  `;
}

function renderAdminUnlockBox() {
  return `
    <div class="devlog-admin-box" id="devlog-admin-login" style="display:none;">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <input type="password" id="devlog-admin-secret" class="form-input" style="max-width:280px;" placeholder="Enter ADMIN_SECRET token">
        <button class="btn btn-primary btn-sm" id="btn-unlock-admin">Unlock Admin</button>
      </div>
      <div id="devlog-admin-msg" class="devlog-msg"></div>
    </div>
  `;
}

function renderAdminForm() {
  const editing = TRACKER_STATE.editingId
    ? TRACKER_STATE.logs.find(l => l.id === TRACKER_STATE.editingId)
    : null;

  return `
    <form class="devlog-admin-form" id="devlog-admin-form">
      <div class="devlog-form-grid">
        <input type="date" id="dl-date" class="form-input" value="${escapeHtml(editing?.date || new Date().toISOString().slice(0, 10))}" required>
        <input type="text" id="dl-projects" class="form-input" placeholder="Projects (comma-separated)" value="${escapeHtml((editing?.projectsWorkedOn || []).join(', '))}">
      </div>
      <textarea id="dl-summary" class="form-textarea" style="min-height:70px;" placeholder="Today's development summary...">${escapeHtml(editing?.summary || '')}</textarea>
      <div class="devlog-form-grid">
        <input type="text" id="dl-completed" class="form-input" placeholder="Completed tasks (comma-separated)" value="${escapeHtml((editing?.completedTasks || []).join(', '))}">
        <input type="text" id="dl-pending" class="form-input" placeholder="Pending tasks (comma-separated)" value="${escapeHtml((editing?.pendingTasks || []).join(', '))}">
        <input type="text" id="dl-features" class="form-input" placeholder="Features implemented (comma-separated)" value="${escapeHtml((editing?.featuresImplemented || []).join(', '))}">
        <input type="text" id="dl-bugs" class="form-input" placeholder="Bugs fixed (comma-separated)" value="${escapeHtml((editing?.bugsFixed || []).join(', '))}">
        <input type="text" id="dl-goals" class="form-input" placeholder="Next-day goals (comma-separated)" value="${escapeHtml((editing?.nextDayGoals || []).join(', '))}">
        <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-secondary);">
          <input type="checkbox" id="dl-published" ${editing?.published === false ? '' : 'checked'}> Publish publicly
        </label>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <button type="submit" class="btn btn-primary btn-sm">${editing ? 'Update Log' : 'Save Daily Log'}</button>
        ${editing ? '<button type="button" class="btn btn-outline btn-sm" id="btn-cancel-edit">Cancel Edit</button>' : ''}
        <span id="devlog-admin-msg" class="devlog-msg"></span>
      </div>
    </form>
  `;
}

function renderGitHubTab() {
  const gh = TRACKER_STATE.githubActivity;
  if (!gh) {
    return `
      <div class="devlog-empty">
        <p>Live GitHub activity is currently unavailable (offline or rate-limited). Visit <a href="${PORTFOLIO_DATA.socials.github}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-violet-bright);">GitHub @yogesh-pandey090 ↗</a>.</p>
      </div>
    `;
  }

  const s = gh.summary || {};
  return `
    <div class="devlog-toolbar">
      <span class="badge badge-emerald">● GITHUB LIVE</span>
      <span class="dev-latest-label">Synced: ${new Date(gh.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
    </div>
    <div class="gh-summary-strip">
      <div class="gh-stat-box"><span>${s.recentCommitsTotal ?? '—'}</span><small>Recent Commits</small></div>
      <div class="gh-stat-box"><span>${s.activeDaysInWindow ?? '—'}</span><small>Active Days (Window)</small></div>
      <div class="gh-stat-box"><span>${s.pullRequestsTotal ?? '—'}</span><small>Pull Requests</small></div>
      <div class="gh-stat-box"><span>${s.issuesOpen ?? '—'} / ${s.issuesClosed ?? '—'}</span><small>Issues Open / Closed</small></div>
    </div>
    <div class="gh-split-grid">
      <div>
        <div class="devlog-list-label" style="margin-bottom:8px;">Repository-Wise Commits (Recent Events)</div>
        ${(gh.repoBreakdown || []).map(r => `
          <div class="solved-item-row" style="margin-bottom:6px;">
            <span class="solved-item-title">${escapeHtml(r.repo)}</span>
            <span class="badge badge-violet">${r.commits} commits</span>
          </div>
        `).join('') || '<p style="font-size:12px;color:var(--text-muted);">No recent PushEvents in public window.</p>'}
      </div>
      <div>
        <div class="devlog-list-label" style="margin-bottom:8px;">Repository Activity Timeline</div>
        ${(gh.timeline || []).slice(0, 6).map(ev => `
          <div class="solved-item-row" style="margin-bottom:6px;">
            <span class="solved-item-title">${escapeHtml(ev.summary)}</span>
            <span class="solved-item-time">${escapeHtml((ev.date || '').slice(0, 10))}</span>
          </div>
        `).join('') || '<p style="font-size:12px;color:var(--text-muted);">No recent public events.</p>'}
      </div>
    </div>
  `;
}

function renderAnalyticsTab() {
  const a = TRACKER_STATE.analytics;
  if (!a) {
    return `<div class="devlog-empty"><p>Analytics are computed from persisted Daily Work Logs via <code>/api/devlog</code>.</p></div>`;
  }

  return `
    <div class="gh-summary-strip">
      <div class="gh-stat-box"><span>${a.todayLogsCount}</span><small>Today Logs</small></div>
      <div class="gh-stat-box"><span>${a.weeklyLogsCount}</span><small>Weekly Logs</small></div>
      <div class="gh-stat-box"><span>${a.monthlyLogsCount}</span><small>Monthly Logs</small></div>
      <div class="gh-stat-box"><span>${a.activeDaysCount}</span><small>Active Dev Days</small></div>
    </div>
    <div class="gh-split-grid">
      <div>
        <div class="devlog-list-label" style="margin-bottom:8px;">Tasks Completed vs Pending</div>
        <div class="solved-item-row"><span>Completed Tasks</span><span class="badge badge-emerald">${a.completedTasksCount}</span></div>
        <div class="solved-item-row" style="margin-top:6px;"><span>Pending Tasks</span><span class="badge badge-amber">${a.pendingTasksCount}</span></div>
      </div>
      <div>
        <div class="devlog-list-label" style="margin-bottom:8px;">Project Breakdown</div>
        ${(a.projectBreakdown || []).map(p => `
          <div class="solved-item-row" style="margin-bottom:6px;">
            <span>${escapeHtml(p.name)}</span>
            <span class="badge badge-violet">${p.count} logs</span>
          </div>
        `).join('') || '<p style="font-size:12px;color:var(--text-muted);">No project tags logged yet.</p>'}
      </div>
    </div>
  `;
}

function renderHistoryTab() {
  const sn = TRACKER_STATE.snapshots;
  const cf = TRACKER_STATE.codeforces;
  const fmtDelta = (v) => v === null || v === undefined ? '—' : v >= 0 ? `+${v}` : String(v);

  return `
    <div class="devlog-toolbar">
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <span class="badge badge-violet">SNAPSHOTS: ${sn?.totalSnapshots ?? 0}</span>
        <span class="dev-latest-label">Tracking Started: <strong>${escapeHtml(sn?.trackingStartedAt || 'Not synced yet')}</strong></span>
      </div>
      <button class="btn btn-primary btn-sm" id="btn-sync-all-platforms" ${TRACKER_STATE.syncingAll ? 'disabled' : ''}>
        ${TRACKER_STATE.syncingAll ? '⏳ Syncing...' : '↻ Sync All Platforms'}
      </button>
    </div>

    <div class="gh-summary-strip">
      <div class="gh-stat-box"><span>${cf?.status === 'LIVE' ? (cf.rating ?? 'Unrated') : 'Unavailable'}</span><small>Codeforces (@Yogesh_Pandey)</small></div>
      <div class="gh-stat-box"><span>${cf?.status === 'LIVE' ? (cf.contestsCount ?? 0) : '—'}</span><small>CF Contests</small></div>
      <div class="gh-stat-box"><span>${fmtDelta(sn?.comparisons?.weekly?.leetcodeSolvedDelta)}</span><small>7-Day LeetCode Delta</small></div>
      <div class="gh-stat-box"><span>${fmtDelta(sn?.comparisons?.monthly?.leetcodeSolvedDelta)}</span><small>30-Day LeetCode Delta</small></div>
    </div>

    <div class="devlog-empty">
      ${sn && sn.totalSnapshots > 0
        ? `<p>Latest server snapshot: <strong>${escapeHtml(sn.latest?.date || '')}</strong> (Storage: <code>${escapeHtml(sn.storage)}</code>). Historical deltas are computed strictly from stored daily snapshots—never fabricated.</p>`
        : `<p>No server snapshots recorded yet. Click <strong>Sync All Platforms</strong> or configure daily Vercel Cron (<code>/api/sync</code>) to start recording historical progress.</p>`}
    </div>
  `;
}

function renderCodolioPanel() {
  const root = document.getElementById('codolio-panel');
  if (!root) return;

  const c = TRACKER_STATE.codolio || {
    status: 'AWAITING_PROFILE',
    profileUrl: PORTFOLIO_DATA.socials?.codolio || 'https://codolio.com/profile/Yogeshhh',
    metrics: {}
  };
  const m = c.metrics || {};
  const profileUrl = c.profileUrl || PORTFOLIO_DATA.socials?.codolio || 'https://codolio.com/profile/Yogeshhh';

  const badgeMap = {
    LOADING: '<span class="badge badge-violet">⏳ SYNCING...</span>',
    LIVE: '<span class="badge badge-emerald">● LIVE</span>',
    CACHED: '<span class="badge badge-amber">◷ CACHED</span>',
    PROFILE_ONLY: '<span class="badge badge-violet">↗ PUBLIC PROFILE</span>',
    AWAITING_PROFILE: '<span class="badge badge-amber">⏳ AWAITING URL</span>',
    UNAVAILABLE: '<span class="badge badge-muted">◇ UNAVAILABLE</span>'
  };

  const activeStatus = TRACKER_STATE.codolioLoading ? 'LOADING' : c.status;

  root.innerHTML = `
    <div class="codolio-header">
      <div class="dash-platform-brand" style="flex-wrap:wrap;">
        <span>🧩</span> Codolio Profile Analytics
        ${badgeMap[activeStatus] || badgeMap.UNAVAILABLE}
      </div>
      <div class="codolio-actions">
        <button class="btn btn-secondary btn-sm" id="btn-refresh-codolio" ${TRACKER_STATE.codolioLoading ? 'disabled' : ''}>
          ${TRACKER_STATE.codolioLoading ? '⏳ Checking...' : '↻ Refresh'}
        </button>
        <a href="${escapeHtml(profileUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">
          View Full Codolio Profile ↗
        </a>
      </div>
    </div>

    <p class="codolio-note">
      ${escapeHtml(c.message || 'Official public Codolio profile linked. Codolio does not provide an official public REST API; unavailable metrics are shown honestly rather than fabricated.')}
    </p>

    <div class="codolio-platforms-strip">
      <a href="${PORTFOLIO_DATA.socials.leetcode}" target="_blank" rel="noopener noreferrer" class="tech-tag">LeetCode (@Yogesh_090) ↗</a>
      <a href="${PORTFOLIO_DATA.socials.gfg}" target="_blank" rel="noopener noreferrer" class="tech-tag">GeeksforGeeks (@yogesh090) ↗</a>
      <a href="${PORTFOLIO_DATA.socials.codechef}" target="_blank" rel="noopener noreferrer" class="tech-tag">CodeChef (@yuvii_debugs09) ↗</a>
      <a href="${PORTFOLIO_DATA.socials.hackerrank}" target="_blank" rel="noopener noreferrer" class="tech-tag">HackerRank (@yogeshx) ↗</a>
      <a href="${PORTFOLIO_DATA.socials.codeforces}" target="_blank" rel="noopener noreferrer" class="tech-tag">Codeforces (@Yogesh_Pandey) ↗</a>
    </div>

    <div class="codolio-metrics-grid">
      <div class="codolio-metric"><span>@Yogeshhh</span><small>Verified Codolio Handle</small></div>
      <div class="codolio-metric"><span>5 Platforms</span><small>LC · GFG · CC · HR · CF</small></div>
      <div class="codolio-metric"><span>131 (LC)</span><small>Verified DSA Track (Java)</small></div>
      <div class="codolio-metric"><span>${m.cScore ?? 'On Profile ↗'}</span><small>C-Score (No Public API)</small></div>
      <div class="codolio-metric"><span>${c.lastSyncedAt ? new Date(c.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Offline / Cached'}</span><small>Last Synced</small></div>
    </div>
  `;

  document.getElementById('btn-refresh-codolio')?.addEventListener('click', async () => {
    TRACKER_STATE.codolioLoading = true;
    renderCodolioPanel();
    await loadCodolio(true);
    TRACKER_STATE.codolioLoading = false;
    renderCodolioPanel();
  });
}

function bindDevTrackerEvents(root) {
  root.querySelectorAll('[data-tracker-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      TRACKER_STATE.activeTab = btn.getAttribute('data-tracker-tab');
      renderDevTracker();
    });
  });

  document.getElementById('btn-sync-all-platforms')?.addEventListener('click', async () => {
    TRACKER_STATE.syncingAll = true;
    renderDevTracker();
    try {
      const token = sessionStorage.getItem(ADMIN_SESSION_KEY) || '';
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      await fetch('/api/sync', { method: 'POST', headers, signal: AbortSignal.timeout(7000) });
      await loadSnapshots();
    } catch {}
    TRACKER_STATE.syncingAll = false;
    renderDevTracker();
  });

  root.getElementById?.('btn-toggle-admin');
  document.getElementById('btn-toggle-admin')?.addEventListener('click', async () => {
    if (TRACKER_STATE.adminUnlocked) {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
      TRACKER_STATE.adminUnlocked = false;
      TRACKER_STATE.editingId = null;
      await loadDevLogs();
      renderDevTracker();
    } else {
      const box = document.getElementById('devlog-admin-login');
      if (box) box.style.display = box.style.display === 'none' ? 'block' : 'none';
    }
  });

  document.getElementById('btn-unlock-admin')?.addEventListener('click', async () => {
    const token = document.getElementById('devlog-admin-secret')?.value.trim();
    const msg = document.getElementById('devlog-admin-msg');
    if (!token) return;
    try {
      const res = await fetch('/api/devlog?all=1', { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        sessionStorage.setItem(ADMIN_SESSION_KEY, token);
        TRACKER_STATE.adminUnlocked = true;
        await loadDevLogs();
        renderDevTracker();
      } else {
        const err = await res.json().catch(() => ({}));
        if (msg) msg.textContent = err.error || 'Invalid admin token.';
      }
    } catch {
      if (msg) msg.textContent = 'Admin auth requires /api/devlog serverless backend.';
    }
  });

  document.getElementById('devlog-admin-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = sessionStorage.getItem(ADMIN_SESSION_KEY);
    if (!token) return;
    const splitCsv = (id) => (document.getElementById(id)?.value || '').split(',').map(s => s.trim()).filter(Boolean);
    const payload = {
      id: TRACKER_STATE.editingId || undefined,
      date: document.getElementById('dl-date')?.value,
      summary: document.getElementById('dl-summary')?.value.trim(),
      projectsWorkedOn: splitCsv('dl-projects'),
      completedTasks: splitCsv('dl-completed'),
      pendingTasks: splitCsv('dl-pending'),
      featuresImplemented: splitCsv('dl-features'),
      bugsFixed: splitCsv('dl-bugs'),
      nextDayGoals: splitCsv('dl-goals'),
      published: !!document.getElementById('dl-published')?.checked
    };

    const res = await fetch('/api/devlog', {
      method: TRACKER_STATE.editingId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      TRACKER_STATE.editingId = null;
      await loadDevLogs();
      renderDevTracker();
    } else {
      const err = await res.json().catch(() => ({}));
      const msg = document.getElementById('devlog-admin-msg');
      if (msg) msg.textContent = err.error || 'Failed to save entry.';
    }
  });

  document.getElementById('btn-cancel-edit')?.addEventListener('click', () => {
    TRACKER_STATE.editingId = null;
    renderDevTracker();
  });

  root.querySelectorAll('[data-edit-log]').forEach(btn => {
    btn.addEventListener('click', () => {
      TRACKER_STATE.editingId = btn.getAttribute('data-edit-log');
      renderDevTracker();
    });
  });

  root.querySelectorAll('[data-delete-log]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-delete-log');
      const token = sessionStorage.getItem(ADMIN_SESSION_KEY);
      if (!token || !id) return;
      const res = await fetch(`/api/devlog?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        await loadDevLogs();
        renderDevTracker();
      }
    });
  });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
