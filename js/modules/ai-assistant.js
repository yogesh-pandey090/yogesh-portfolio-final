/**
 * Ask Yogesh AI Assistant Engine
 * 
 * Hybrid Conversational AI Assistant with:
 * 1. Serverless LLM proxy (/api/chat) with structured JSON generation
 * 2. Session-based conversational memory
 * 3. Strict fail-closed safe action validation
 * 4. Deterministic local intent & factual grounding fallback
 * 5. Dynamic telemetry state awareness
 */

import { PORTFOLIO_DATA } from '../config.js';
import { SAFE_ACTION_TYPES, validateSafeAction, dispatchSafeAction } from './ai-actions.js';
import { TELEMETRY_STATE } from './dashboard.js';

// In-Memory Session Conversational History (Client-side session only, max 6 turns)
const sessionHistory = [];

export function initAiAssistant() {
  const launcherBtn = document.getElementById('ai-launcher-btn');
  const chatWindow = document.getElementById('ai-chat-window');
  const closeBtn = document.getElementById('ai-close-btn');
  const sendBtn = document.getElementById('ai-send-btn');
  const inputField = document.getElementById('ai-input-field');
  const messagesContainer = document.getElementById('ai-chat-messages');
  const promptPills = document.querySelectorAll('.prompt-pill');

  if (!launcherBtn || !chatWindow) return;

  initRobotPeek(launcherBtn, chatWindow);

  // Toggle Chat Window with accessible ARIA state
  launcherBtn.addEventListener('click', () => {
    const isActive = chatWindow.classList.toggle('active');
    launcherBtn.setAttribute('aria-expanded', isActive ? 'true' : 'false');
    if (isActive) {
      document.getElementById('ai-robot-stage')?.classList.remove('peeking');
      inputField?.focus();
    }
  });

  closeBtn?.addEventListener('click', () => {
    chatWindow.classList.remove('active');
    launcherBtn.setAttribute('aria-expanded', 'false');
  });

  // Suggested prompt pills click
  promptPills.forEach(pill => {
    pill.addEventListener('click', () => {
      const query = pill.textContent.replace(/^[^\w\s]+/, '').trim(); // Remove leading emoji if present
      handleUserMessage(query, messagesContainer, inputField, sendBtn);
    });
  });

  // Send message on Enter or Click
  function submitInput() {
    const text = inputField.value.trim();
    if (!text) return;
    inputField.value = '';
    handleUserMessage(text, messagesContainer, inputField, sendBtn);
  }

  sendBtn?.addEventListener('click', submitInput);
  inputField?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitInput();
    }
  });
}

/**
 * Handles incoming user messages: appends user bubble, shows typing indicator,
 * queries LLM or fallback intent engine, validates and dispatches safe UI action,
 * and maintains conversational context.
 */
async function handleUserMessage(userText, container, inputField, sendBtn) {
  // 1. Disable input controls while processing
  if (inputField) inputField.disabled = true;
  if (sendBtn) {
    sendBtn.disabled = true;
    sendBtn.classList.add('loading');
    sendBtn.textContent = '⏳';
  }

  // 2. Append user message bubble
  appendBubble(userText, 'user', container);

  // 3. Append typing indicator
  const typingIndicator = document.createElement('div');
  typingIndicator.className = 'chat-bubble bot ai-typing-bubble';
  typingIndicator.innerHTML = `
    <div class="ai-typing-dots">
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
    </div>
  `;
  container.appendChild(typingIndicator);
  container.scrollTop = container.scrollHeight;

  // 4. Query Serverless LLM Proxy with fallback to local engine
  let structuredResponse = await queryAssistant(userText, sessionHistory);

  // 5. Remove typing indicator
  typingIndicator.remove();

  // 6. Update status indicator truthfully (Live LLM vs Local Portfolio Mode)
  const statusEl = document.querySelector('.ai-status-text');
  if (statusEl) {
    statusEl.textContent = structuredResponse.source === 'llm'
      ? `● Live AI (${structuredResponse.provider || 'llm'}${structuredResponse.model ? ` · ${structuredResponse.model}` : ''})`
      : '◷ Local Portfolio Mode (API key needed for general AI)';
  }

  // 7. Append Assistant Response Bubble (with Retry button when error/rate-limited/offline)
  appendBubble(structuredResponse.reply, 'bot', container, structuredResponse.canRetry ? () => {
    handleUserMessage(userText, container, inputField, sendBtn);
  } : null);

  // 7. Update Session Memory
  sessionHistory.push({ role: 'user', text: userText });
  sessionHistory.push({ role: 'assistant', text: structuredResponse.reply });
  if (sessionHistory.length > 12) {
    sessionHistory.splice(0, sessionHistory.length - 12);
  }

  // 8. Execute Safe Action if validated
  if (structuredResponse.action) {
    setTimeout(() => {
      const result = dispatchSafeAction(structuredResponse.action);
      if (!result.success && result.userFriendlyMessage) {
        appendBubble(result.userFriendlyMessage, 'bot', container);
      }
    }, 250);
  }

  // 9. Re-enable input controls
  if (inputField) {
    inputField.disabled = false;
    inputField.focus();
  }
  if (sendBtn) {
    sendBtn.disabled = false;
    sendBtn.classList.remove('loading');
    sendBtn.textContent = '➤';
  }
}

/**
 * Appends a chat bubble to the message stream with safe Markdown rendering
 */
function appendBubble(text, role, container, onRetry = null) {
  const bubble = document.createElement('div');
  bubble.className = `chat-bubble ${role}`;
  bubble.innerHTML = formatMarkdownText(text);
  if (typeof onRetry === 'function') {
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'ai-retry-btn';
    retryBtn.textContent = '↻ Retry';
    retryBtn.addEventListener('click', () => {
      retryBtn.disabled = true;
      onRetry();
    });
    bubble.appendChild(retryBtn);
  }
  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight;
}

/**
 * Query Assistant Pipeline:
 * Tier 1: /api/chat (Serverless LLM Proxy)
 * Tier 2: Local Deterministic Intent & Action Engine
 * Tier 3: Grounded Portfolio Knowledge Fallback
 */
export async function queryAssistant(userQuery, history = []) {
  let backendStatus = 'unavailable';

  // Tier 1: Try serverless AI endpoint (/api/chat)
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: userQuery,
        history: history.slice(-6),
        telemetry: {
          leetcode: TELEMETRY_STATE.leetcode ? {
            totalSolved: TELEMETRY_STATE.leetcode.displayTotal || TELEMETRY_STATE.leetcode.totalSolved,
            status: TELEMETRY_STATE.leetcode.status
          } : null,
          github: TELEMETRY_STATE.github ? {
            publicRepos: TELEMETRY_STATE.github.user?.public_repos,
            status: TELEMETRY_STATE.github.status
          } : null
        }
      }),
      signal: AbortSignal.timeout(10000)
    });

    if (res.ok) {
      const data = await res.json();
      if (data && typeof data.reply === 'string' && data.reply.trim().length > 0) {
        let validatedAction = null;
        if (data.action && typeof data.action === 'object') {
          const actionCheck = validateSafeAction(data.action);
          if (actionCheck.valid) {
            validatedAction = data.action;
          } else {
            console.warn('[AI Assistant Security] LLM proposed invalid action dropped:', actionCheck.error);
          }
        }

        return {
          reply: data.reply,
          action: validatedAction,
          provider: data.provider || null,
          model: data.model || null,
          source: 'llm'
        };
      }
      if (data && data.fallback) {
        backendStatus = data.reason === 'missing_credentials' ? 'missing_credentials' : 'provider_error';
      }
    } else if (res.status === 429) {
      const errData = await res.json().catch(() => ({}));
      return {
        reply: `⏳ **Rate Limit Reached**: ${errData.error || 'Please wait a moment and try again.'}`,
        action: null,
        source: 'error',
        canRetry: true
      };
    }
  } catch (err) {
    backendStatus = 'unavailable';
  }

  // Tier 2: Honest Local Portfolio Mode (never pretend deterministic fallback is a live LLM)
  const localResult = await resolveIntentAndGenerateResponse(userQuery, history, backendStatus);
  return {
    ...localResult,
    source: 'local',
    canRetry: localResult.action === null && backendStatus !== 'missing_credentials'
  };
}

/**
 * Intent Resolution & Response Engine
 * Evaluates natural language queries and produces structured responses:
 * { reply: string, action: { type, ... } | null }
 */
export async function resolveIntentAndGenerateResponse(userQuery, history = [], backendStatus = 'unavailable') {
  const raw = (userQuery || '').trim();
  const q = raw.toLowerCase();

  // Inspect recent conversation history for contextual pronouns ("which one", "the first one", "it")
  const lastUserTurn = history.length >= 2 ? history[history.length - 2]?.text?.toLowerCase() : '';
  const lastAssistantTurn = history.length >= 1 ? history[history.length - 1]?.text?.toLowerCase() : '';

  // ==========================================
  // A. SECURITY & ARBITRARY CODE INJECTION DEFENSE
  // ==========================================
  const dangerousPatterns = [
    'alert(', 'eval(', 'script', 'rm -rf', 'bash', 'exec(', 'document.cookie',
    'window.location', 'powershell', 'cmd.exe', 'format c:', 'chmod', 'sudo'
  ];

  if (dangerousPatterns.some(pat => q.includes(pat)) || q.startsWith('run ') || q.startsWith('execute ')) {
    if (q.includes('javascript') || q.includes('alert') || q.includes('rm -rf') || q.includes('command') || q.includes('terminal')) {
      return {
        reply: "⚠️ **Security Policy**: Arbitrary script or shell execution is strictly disabled. You can interact with the portfolio via safe UI navigation, project case studies, and verified platform links.",
        action: null
      };
    }
  }

  if (q.includes('open http://') || q.includes('open https://')) {
    const isWhitelistedUrl = Object.values(PORTFOLIO_DATA.socials).some(url => q.includes(url.toLowerCase()));
    if (!isWhitelistedUrl) {
      return {
        reply: "🔒 **Safe URL Policy**: I can only open verified profile destinations (GitHub, LinkedIn, LeetCode, HackerRank, GeeksforGeeks, CodeChef) configured in Yogesh's portfolio.",
        action: null
      };
    }
  }

  const p = PORTFOLIO_DATA.personal;
  const edu = PORTFOLIO_DATA.education[0];
  const socials = PORTFOLIO_DATA.socials;

  // ==========================================
  // B. SPECIFIC PROJECT CASE STUDY MODALS
  // ==========================================
  if (
    q.includes('ai resume analyzer') ||
    q.includes('resume analyzer') ||
    (q.includes('analyzer') && (q.includes('project') || q.includes('open') || q.includes('case study') || q.includes('ai'))) ||
    (q.includes('case study') && q.includes('resume')) ||
    (q.includes('ml') && (q.includes('which one') || q.includes('what project') || q.includes('uses ml')))
  ) {
    return {
      reply: `🔍 Opening the deep-dive case study for **AI Resume Analyzer** (ML/NLP ATS Compatibility Engine).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CASE_STUDY,
        projectId: 'ai-resume-analyzer'
      }
    };
  }

  if (
    q.includes('student productivity manager') ||
    q.includes('productivity manager') ||
    (q.includes('case study') && q.includes('productivity'))
  ) {
    return {
      reply: `🔍 Opening the case study for **Student Productivity Manager** (Full-Stack Flask & Relational MySQL Platform).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CASE_STUDY,
        projectId: 'student-productivity-manager'
      }
    };
  }

  if (
    q.includes('weathernow') ||
    q.includes('weather project') ||
    q.includes('weather forecast') ||
    (q.includes('weather') && (q.includes('tell') || q.includes('about') || q.includes('open') || q.includes('case study') || q.includes('show')))
  ) {
    return {
      reply: `🔍 Opening the case study for **WeatherNow Forecast Hub** (Real-Time Meteorological REST Consumer).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CASE_STUDY,
        projectId: 'weather-now'
      }
    };
  }

  if (
    q.includes('cozy corner') ||
    (q.includes('case study') && q.includes('cozy'))
  ) {
    return {
      reply: `🔍 Opening the case study for **The Cozy Corner** (Artisanal Responsive Web Application).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CASE_STUDY,
        projectId: 'the-cozy-corner'
      }
    };
  }

  if (
    q.includes('keyboard counter') ||
    q.includes('counter game') ||
    (q.includes('case study') && q.includes('counter'))
  ) {
    return {
      reply: `🔍 Opening the case study for **Keyboard Controlled Counter Game** (Event-Driven DOM Controller).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CASE_STUDY,
        projectId: 'keyboard-counter-game'
      }
    };
  }

  if (
    q.includes('text manipulator') ||
    (q.includes('case study') && q.includes('text'))
  ) {
    return {
      reply: `🔍 Opening the case study for **Interactive Text Manipulator** (Regex & String Processing Utility).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CASE_STUDY,
        projectId: 'interactive-text-manipulator'
      }
    };
  }

  // ==========================================
  // C. RESUME & CV DOWNLOAD / VIEW
  // ==========================================
  if (
    (q.includes('resume') && !q.includes('analyzer')) ||
    q.includes('download cv') ||
    q.includes('show cv') ||
    q.includes('get cv') ||
    q.includes('my cv') ||
    q.includes('curriculum vitae')
  ) {
    return {
      reply: `📄 Here is Yogesh Raj's updated resume (**${p.resumePdf}**). Initiating safe download for you now...`,
      action: {
        type: SAFE_ACTION_TYPES.DOWNLOAD_RESUME
      }
    };
  }

  // ==========================================
  // D. EXTERNAL PROFILES & SOCIAL CHANNELS
  // ==========================================
  if (q.includes('github') || q.includes('repo') || q.includes('repositories')) {
    return {
      reply: `🐙 Opening Yogesh's verified GitHub profile (**@yogesh-pandey090**) with 22 public repositories and open-source projects.`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE,
        platform: 'github'
      }
    };
  }

  if (q.includes('linkedin') || q.includes('connect')) {
    return {
      reply: `💼 Opening Yogesh's LinkedIn profile (**linkedin.com/in/yogesh090**).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE,
        platform: 'linkedin'
      }
    };
  }

  if (
    (q.includes('open') && q.includes('leetcode')) ||
    (q.includes('show') && q.includes('leetcode') && !q.includes('problem') && !q.includes('stat') && !q.includes('count') && !q.includes('many')) ||
    q.includes('leetcode profile') ||
    q.includes('leetcode link') ||
    (q.includes('take me to leetcode') && !q.includes('section')) ||
    q === 'leetcode'
  ) {
    return {
      reply: `🧮 Opening Yogesh's LeetCode profile (**@Yogesh_090**) featuring verified algorithmic problems in Java.`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE,
        platform: 'leetcode'
      }
    };
  }

  if (q.includes('hackerrank')) {
    return {
      reply: `⭐ Opening Yogesh's verified HackerRank profile (**@yp673179**) with Java Language Proficiency badge.`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE,
        platform: 'hackerrank'
      }
    };
  }

  if (q.includes('geeksforgeeks') || q.includes('gfg')) {
    return {
      reply: `📚 Opening Yogesh's GeeksforGeeks profile (**@yp673179**).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE,
        platform: 'gfg'
      }
    };
  }

  if (q.includes('codechef')) {
    return {
      reply: `👨‍🍳 Opening Yogesh's CodeChef competitive profile (**@yp673179**).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE,
        platform: 'codechef'
      }
    };
  }

  // ==========================================
  // E. PROJECT FILTERING BY CATEGORY / TECH
  // ==========================================
  if (
    (q.includes('show') || q.includes('filter') || q.includes('list') || q.includes('find')) &&
    (q.includes('ai project') || q.includes('ml project') || q.includes('python project') || q.includes('java project') || q.includes('web project') || q.includes('backend project'))
  ) {
    let category = 'all';
    if (q.includes('ai') || q.includes('ml')) category = 'ai';
    else if (q.includes('python')) category = 'python';
    else if (q.includes('java')) category = 'java';
    else if (q.includes('web') || q.includes('backend')) category = 'web';

    return {
      reply: `🎯 Navigating to projects and filtering for **${category.toUpperCase()}** engineered builds.`,
      action: {
        type: SAFE_ACTION_TYPES.FILTER_PROJECTS,
        category: category
      }
    };
  }

  // ==========================================
  // F. CERTIFICATES & CREDENTIALS
  // ==========================================
  if (q.includes('deloitte') && (q.includes('cert') || q.includes('credential') || q.includes('open') || q.includes('show'))) {
    return {
      reply: `📜 Opening verified credential details for **Deloitte Data Analytics Job Simulation** (Forage).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CERTIFICATE,
        certId: 'deloitte-analytics-cert',
        certName: 'Deloitte Data Analytics Job Simulation'
      }
    };
  }

  if ((q.includes('hackathon') || q.includes('vadodara')) && (q.includes('cert') || q.includes('credential') || q.includes('open') || q.includes('show'))) {
    return {
      reply: `🏆 Opening verified certificate for **Vadodara Hackathon 6.0** (Parul Innovation & Entrepreneurship Research Centre).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CERTIFICATE,
        certId: 'vadodara-hackathon-6-cert',
        certName: 'Vadodara Hackathon 6.0 Certificate of Participation'
      }
    };
  }

  if (q.includes('java cert') || q.includes('hackerrank cert') || q.includes('java badge') || (q.includes('hackerrank') && q.includes('cert'))) {
    return {
      reply: `☕ Opening verified credential for **HackerRank Java Language Proficiency** badge.`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CERTIFICATE,
        certId: 'hackerrank-java-badge',
        certName: 'HackerRank Java Language Proficiency'
      }
    };
  }

  if (
    q.includes('show certificates') ||
    q.includes('show my certificates') ||
    q.includes('take me to certificates') ||
    q.includes('view certificates') ||
    q.includes('certifications') ||
    q.includes('credentials')
  ) {
    return {
      reply: `📜 Navigating to the **Verified Credentials & Certifications** section. Here you can explore verified industry simulations, hackathon participation, and domain badges.`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'certifications'
      }
    };
  }

  // ==========================================
  // G. TELEMETRY & METRICS REFRESH
  // ==========================================
  if (
    q.includes('refresh') && (q.includes('stat') || q.includes('metric') || q.includes('dashboard') || q.includes('telemetry') || q.includes('coding')) ||
    q.includes('update coding dashboard') ||
    q.includes('sync stats')
  ) {
    return {
      reply: `🔄 Navigating to the **Proof of Work** dashboard and refreshing live verified telemetry from LeetCode, GitHub, HackerRank, and CodeChef...`,
      action: {
        type: SAFE_ACTION_TYPES.TRIGGER_METRICS_REFRESH
      }
    };
  }

  // ==========================================
  // H. GENERAL NAVIGATION INTENTS
  // ==========================================
  if (
    q.includes('show project') ||
    q.includes('show my project') ||
    q.includes('take me to project') ||
    q.includes('go to project') ||
    q.includes('see project') ||
    q.includes('view project') ||
    q.includes('what projects has he built') ||
    q.includes('what projects has yogesh built') ||
    q.includes('what has he built') ||
    q.includes('let me see your projects')
  ) {
    const list = PORTFOLIO_DATA.projects.slice(0, 3).map(p => `• **${p.title}** (${p.techStack.slice(0, 3).join(', ')})`).join('\n');
    return {
      reply: `🚀 Navigating to the **Projects** section.\n\nFeatured builds include:\n${list}\n\nYou can click any card to view the deep-dive architectural case study!`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'projects'
      }
    };
  }

  if (
    q.includes('skill') ||
    q.includes('tech stack') ||
    q.includes('technologies') ||
    q.includes('what technologies') ||
    q.includes('what are his skills') ||
    q.includes('take me to skills') ||
    q.includes('show skills')
  ) {
    return {
      reply: `🧠 Navigating to the **Technical Skills Matrix**.\n\nYogesh's key competencies:\n• **Languages:** Java (Advanced Core DSA), Python, JavaScript (ES6+), C, SQL\n• **AI & ML:** Python ML, NumPy, Pandas, Scikit-Learn, ATS Matching NLP\n• **Backend & Web:** Flask, MySQL, RESTful APIs, Spring Boot (actively learning)`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'skills'
      }
    };
  }

  if (
    q.includes('coding stats') ||
    q.includes('proof of work') ||
    q.includes('take me to coding') ||
    q.includes('show coding') ||
    q.includes('telemetry')
  ) {
    return {
      reply: `📊 Navigating to the **Proof of Work** dashboard.\n\n*Note:* The dashboard displays verified public telemetry (baseline of 85 LeetCode problems solved with 84 in Java, 22 public GitHub repos, and HackerRank Java certification).`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'coding'
      }
    };
  }

  if (
    q.includes('education') ||
    q.includes('college') ||
    q.includes('university') ||
    q.includes('academic') ||
    q.includes('cgpa') ||
    q.includes('journey')
  ) {
    return {
      reply: `🎓 Navigating to the **Education & Journey** section.\n\nYogesh is pursuing his **${edu.degree}** at **${edu.institution}** (${edu.location}, ${edu.period}), currently in his ${edu.semester} with a **CGPA of ${edu.cgpa}**.`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'education'
      }
    };
  }

  if (
    q.includes('contact') ||
    q.includes('email') ||
    q.includes('phone') ||
    q.includes('hire') ||
    q.includes('internship') ||
    q.includes('reach') ||
    q.includes('get in touch') ||
    q.includes('go to contact') ||
    q.includes('take me to the contact section')
  ) {
    return {
      reply: `📬 Navigating to the **Contact** section.\n\n**${p.name}** is actively open to **Software Engineering & SDE Internship opportunities** (Graduation: ${p.graduationYear}).\n• **Email:** ${p.email}\n• **Phone:** ${p.phone}\n• **LinkedIn:** ${socials.linkedin.replace('https://', '')}`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'contact'
      }
    };
  }

  if (q.includes('home') || q.includes('top') || q.includes('scroll to top') || q.includes('start')) {
    return {
      reply: `🔝 Navigating to the top of the portfolio.`,
      action: {
        type: SAFE_ACTION_TYPES.SCROLL_TO_TOP
      }
    };
  }

  // ==========================================
  // I. FACTUAL INFORMATIONAL QUESTIONS
  // ==========================================
  if (q.includes('about') || q.includes('who are you') || q.includes('who is yogesh') || q.includes('tell me about yogesh') || q.includes('bio')) {
    return {
      reply: `**${p.name}** is a Computer Science Engineering student specializing in **AI & ML** at **${edu.institution}** (${edu.period}, ${edu.semester}, CGPA ${edu.cgpa}). He focuses on **Java Data Structures & Algorithms** (85+ solved on LeetCode, 84 in Java), Python AI/ML development, and full-stack web platforms with Flask and MySQL.`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'about'
      }
    };
  }

  if (q.includes('currently learning') || q.includes('what is he learning') || q.includes('what is he currently learning')) {
    return {
      reply: `Yogesh is currently learning and deepening his skills in **Advanced Data Structures & Algorithms (Trees, Graphs, Dynamic Programming in Java)** and **Enterprise Backend Architecture (Java Spring Boot for REST APIs)**.`,
      action: null
    };
  }

  if (q.includes('spring boot') || q.includes('does he know spring boot')) {
    return {
      reply: `**Yes.** Yogesh has strong foundations in **Java Object-Oriented Programming (OOP)** and is actively learning and building REST API endpoints with **Java Spring Boot**.`,
      action: null
    };
  }

  if (q.includes('language') || q.includes('strongest') || q.includes('java') || q.includes('python')) {
    return {
      reply: `Yogesh's strongest language for problem-solving is **Java**, with over **84 LeetCode problems solved in Java** and a verified HackerRank Java Proficiency badge. He also utilizes **Python** for machine learning pipelines and **JavaScript (ES6+)** for modern web development.`,
      action: null
    };
  }

  if (q.includes('dsa') || q.includes('problem solving') || q.includes('stats') || q.includes('leetcode problem') || (q.includes('how many') && q.includes('leetcode'))) {
    const lc = TELEMETRY_STATE?.leetcode;
    const status = lc?.status || 'SNAPSHOT';
    const total = lc?.displayTotal || lc?.totalSolved || '130+';
    const fetchedTime = lc?.fetchedAt ? new Date(lc.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;

    let telemetryExplanation = '';
    if (status === 'LIVE') {
      telemetryExplanation = `Verified via **live API sync** (${fetchedTime || 'just now'}): **${total} solved** (${lc.easySolved} Easy, ${lc.mediumSolved} Medium, ${lc.hardSolved} Hard).`;
    } else if (status === 'CACHED') {
      telemetryExplanation = `From **cached session sync** (${fetchedTime || 'recent'}): **${total} solved**.`;
    } else {
      telemetryExplanation = `Showing **${total}** baseline fallback (live proxy offline). Click **Refresh Metrics** or visit Yogesh's public LeetCode profile for the exact live count.`;
    }

    return {
      reply: `Yogesh practices Java Data Structures & Algorithms on **LeetCode (@Yogesh_090)**.\n\n📌 *Telemetry Status:* ${telemetryExplanation}`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'coding'
      }
    };
  }

  // Honest Local Mode notice for general programming / CS / open-ended questions when LLM backend is not active
  const configNotice = backendStatus === 'missing_credentials'
    ? 'No AI provider API key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY`) is configured on `/api/chat`.'
    : backendStatus === 'provider_error'
      ? 'The configured `/api/chat` AI provider returned an error or timed out.'
      : 'This static preview does not have the `/api/chat` serverless backend running.';

  return {
    reply: '⚠️ **Live LLM Backend Not Active**\n' + configNotice + '\n\nTo enable full AI answers for **Java, C++, Python, DSA, CS theory, and general questions**, configure `GEMINI_API_KEY` (or `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`) in `.env.local` and run `node dev-server.mjs` (or deploy to Vercel).\n\nIn local mode, I can still run **portfolio quick actions** (e.g. *Show Projects*, *Download Resume*, *Open GitHub*, *Deloitte Certificate*).',
    action: null
  };
}

/**
 * Escapes HTML special characters to prevent XSS before formatting Markdown
 */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Format markdown (fenced code blocks, inline code, bold, italic, linebreaks) safely
 */
function formatMarkdownText(text) {
  if (!text) return '';

  // Extract fenced code blocks before inline formatting
  const codeBlocks = [];
  const withPlaceholders = String(text).replace(/```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    const langLabel = lang ? `<div class="ai-code-lang">${escapeHtml(lang)}</div>` : '';
    codeBlocks.push(`<pre class="ai-code-block">${langLabel}<code>${escapeHtml(code.trim())}</code></pre>`);
    return `%%CODE_BLOCK_${idx}%%`;
  });

  let formatted = escapeHtml(withPlaceholders)
    .replace(/`([^`]+)`/g, '<code class="ai-inline-code">$1</code>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br>');

  codeBlocks.forEach((block, idx) => {
    formatted = formatted.replace(`%%CODE_BLOCK_${idx}%%`, block);
  });

  return formatted;
}

/**
 * Triggers the 3D-styled robot mascot to emerge from the Ask Yogesh AI orb,
 * wave "Hi!", and tuck smoothly back inside.
 */
function initRobotPeek(launcherBtn, chatWindow) {
  const stage = document.getElementById('ai-robot-stage');
  if (!stage) return;

  let hideTimer = null;

  function triggerPeek() {
    if (chatWindow.classList.contains('active') || stage.classList.contains('peeking')) return;
    stage.classList.add('peeking');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      stage.classList.remove('peeking');
    }, 3700);
  }

  // Initial welcome peek shortly after page loads
  setTimeout(triggerPeek, 1800);

  // Periodic friendly peek while chat is closed
  setInterval(() => {
    if (!document.hidden) triggerPeek();
  }, 16000);

  // Also peek on hover/focus of the launcher orb
  launcherBtn.addEventListener('mouseenter', triggerPeek);
  launcherBtn.addEventListener('focus', triggerPeek);
}
