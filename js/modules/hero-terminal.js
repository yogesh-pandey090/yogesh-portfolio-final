/**
 * Interactive Developer Terminal & Real Java Playground
 * CLI Emulator: yr-cli v2.6.0
 * Java Playground: Real javac/java execution via /api/java-run
 */

import { PORTFOLIO_DATA } from '../config.js';
import { TELEMETRY_STATE } from './dashboard.js';

const AVAILABLE_COMMANDS = [
  'help',
  'about',
  'whoami',
  'skills',
  'projects',
  'experience',
  'education',
  'achievements',
  'certs',
  'github',
  'leetcode',
  'stats',
  'profiles',
  'contact',
  'resume',
  'cat resume',
  'date',
  'clear',
  'java',
  'ai',
  'open about',
  'open skills',
  'open projects',
  'open coding',
  'open journey',
  'open certifications',
  'open contact',
  'sudo'
];

const JAVA_EXAMPLES = {
  hello: `public class Main {
  public static void main(String[] args) {
    System.out.println("Hello Yogesh!");

    int a = 10;
    int b = 20;
    System.out.println("Sum = " + (a + b));
  }
}`,
  variables: `public class Main {
  public static void main(String[] args) {
    String name = "Yogesh Raj";
    int gradYear = 2028;
    double cgpa = 6.62;
    boolean openToSDE = true;

    System.out.println("Engineer: " + name);
    System.out.println("Graduation: " + gradYear + " | CGPA: " + cgpa);
    System.out.println("Open for SDE Intern: " + openToSDE);
  }
}`,
  ifelse: `import java.util.Scanner;

public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int score = sc.hasNextInt() ? sc.nextInt() : 88;

    if (score >= 90) {
      System.out.println("Grade: A+ (" + score + ")");
    } else if (score >= 75) {
      System.out.println("Grade: A (" + score + ")");
    } else {
      System.out.println("Keep Practicing (" + score + ")");
    }
  }
}`,
  loops: `public class Main {
  public static void main(String[] args) {
    System.out.print("Fibonacci (first 8): ");
    int a = 0, b = 1;
    for (int i = 0; i < 8; i++) {
      System.out.print(a + (i < 7 ? ", " : ""));
      int next = a + b;
      a = b;
      b = next;
    }
    System.out.println();
  }
}`,
  methods: `public class Main {
  static long factorial(int n) {
    return (n <= 1) ? 1 : n * factorial(n - 1);
  }

  public static void main(String[] args) {
    for (int i = 1; i <= 6; i++) {
      System.out.println(i + "! = " + factorial(i));
    }
  }
}`,
  arrays: `import java.util.Arrays;

public class Main {
  public static void main(String[] args) {
    int[] nums = { 42, 17, 93, 8, 64 };
    int max = nums[0], sum = 0;
    for (int n : nums) {
      if (n > max) max = n;
      sum += n;
    }
    Arrays.sort(nums);
    System.out.println("Sorted: " + Arrays.toString(nums));
    System.out.println("Max = " + max + ", Sum = " + sum);
  }
}`,
  oop: `class Engineer {
  private final String name;
  private final String focus;

  Engineer(String name, String focus) {
    this.name = name;
    this.focus = focus;
  }

  void introduce() {
    System.out.println(name + " -> Focus: " + focus);
  }
}

public class Main {
  public static void main(String[] args) {
    Engineer yr = new Engineer("Yogesh Raj", "Java DSA & AI/ML");
    yr.introduce();
  }
}`,
  arraylist: `import java.util.ArrayList;

public class Main {
  public static void main(String[] args) {
    ArrayList<String> stack = new ArrayList<>();
    stack.add("Java");
    stack.add("Python");
    stack.add("JavaScript");
    stack.add("MySQL");

    System.out.println("Core Stack (" + stack.size() + "): " + stack);
  }
}`,
  hashmap: `import java.util.HashMap;

public class Main {
  public static void main(String[] args) {
    String word = "algorithm";
    HashMap<Character, Integer> freq = new HashMap<>();
    for (char c : word.toCharArray()) {
      freq.put(c, freq.getOrDefault(c, 0) + 1);
    }
    System.out.println("Frequency map: " + freq);
  }
}`,
  dsa: `import java.util.Arrays;
import java.util.HashMap;

public class Main {
  static int[] twoSum(int[] nums, int target) {
    HashMap<Integer, Integer> map = new HashMap<>();
    for (int i = 0; i < nums.length; i++) {
      int need = target - nums[i];
      if (map.containsKey(need)) return new int[] { map.get(need), i };
      map.put(nums[i], i);
    }
    return new int[] {};
  }

  public static void main(String[] args) {
    int[] res = twoSum(new int[] { 2, 7, 11, 15 }, 9);
    System.out.println("Two Sum indices: " + Arrays.toString(res));
  }
}`
};

export function initHeroTerminal() {
  const terminalBody = document.getElementById('terminal-body');
  const terminalInput = document.getElementById('terminal-input');
  const tabCli = document.getElementById('tab-term-cli');
  const tabCode = document.getElementById('tab-term-code');
  const viewCli = document.getElementById('terminal-cli-view') || terminalBody;
  const viewCode = document.getElementById('terminal-code-view');

  if (!terminalBody || !terminalInput) return;

  const history = [];
  let historyIdx = -1;

  function switchToCli() {
    tabCli?.classList.add('active');
    tabCode?.classList.remove('active');
    viewCli?.style.setProperty('display', 'block');
    viewCode?.classList.remove('active');
    terminalInput.focus();
  }

  function switchToJava() {
    tabCode?.classList.add('active');
    tabCli?.classList.remove('active');
    viewCli?.style.setProperty('display', 'none');
    viewCode?.classList.add('active');
    document.getElementById('java-editor')?.focus();
  }

  tabCli?.addEventListener('click', switchToCli);
  tabCode?.addEventListener('click', switchToJava);

  terminalBody.addEventListener('click', () => {
    terminalInput.focus();
  });

  terminalInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const command = terminalInput.value.trim();
      if (command) {
        history.push(command);
        historyIdx = history.length;
      }
      terminalInput.value = '';
      processCommand(command, terminalBody, switchToJava);
      terminalBody.scrollTop = terminalBody.scrollHeight;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length && historyIdx > 0) {
        historyIdx--;
        terminalInput.value = history[historyIdx];
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (history.length && historyIdx < history.length - 1) {
        historyIdx++;
        terminalInput.value = history[historyIdx];
      } else {
        historyIdx = history.length;
        terminalInput.value = '';
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const current = terminalInput.value.trim().toLowerCase();
      if (current) {
        const matches = AVAILABLE_COMMANDS.filter(c => c.startsWith(current));
        if (matches.length === 1) {
          terminalInput.value = matches[0];
        } else if (matches.length > 1) {
          const hint = document.createElement('div');
          hint.className = 'term-output';
          hint.style.color = '#94a3b8';
          hint.textContent = matches.join('  ');
          terminalBody.insertBefore(hint, terminalBody.querySelector('.term-prompt-line:last-child'));
          terminalBody.scrollTop = terminalBody.scrollHeight;
        }
      }
    }
  });

  initJavaPlayground();
}

function appendOutput(container, text, color = '') {
  const outDiv = document.createElement('div');
  outDiv.className = 'term-output';
  if (color) outDiv.style.color = color;
  outDiv.textContent = text;
  container.insertBefore(outDiv, container.querySelector('.term-prompt-line:last-child'));
  container.scrollTop = container.scrollHeight;
  return outDiv;
}

async function processCommand(cmd, container, switchToJava) {
  const cleanCmd = cmd.toLowerCase().trim();
  if (!cleanCmd) return;

  const cmdEcho = document.createElement('div');
  cmdEcho.className = 'term-prompt-line';
  const promptHtml = `<span class="term-user">yogesh@workstation</span>:<span class="term-path">~</span><span class="term-symbol">$</span> `;
  cmdEcho.innerHTML = promptHtml;
  const cmdSpan = document.createElement('span');
  cmdSpan.style.color = '#ffffff';
  cmdSpan.textContent = cmd;
  cmdEcho.appendChild(cmdSpan);
  container.insertBefore(cmdEcho, container.querySelector('.term-prompt-line:last-child'));

  const p = PORTFOLIO_DATA.personal;
  const edu = PORTFOLIO_DATA.education[0];
  const socials = PORTFOLIO_DATA.socials;

  if (cleanCmd === 'clear') {
    const allLines = container.querySelectorAll('.term-prompt-line:not(:last-child), .term-output');
    allLines.forEach(l => l.remove());
    return;
  }

  if (cleanCmd === 'java') {
    appendOutput(container, 'Switching to real Java 21 Code Playground...', '#c084fc');
    switchToJava();
    return;
  }

  if (cleanCmd.startsWith('open ')) {
    const targetId = cleanCmd.slice(5).trim();
    const targetEl = document.getElementById(targetId);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth' });
      appendOutput(container, `Navigating to #${targetId}...`, '#34d399');
    } else {
      appendOutput(container, `Section not found: '${targetId}'. Try: about, education, skills, projects, coding, journey, certifications, contact.`, '#f87171');
    }
    return;
  }

  if (cleanCmd === 'github') {
    const pending = appendOutput(container, 'Fetching live GitHub telemetry (@yogesh-pandey090)...', '#38bdf8');
    try {
      const res = await fetch('/api/github-activity?username=yogesh-pandey090', { signal: AbortSignal.timeout(5000) });
      const data = await res.json();
      if (res.ok && data.user) {
        pending.style.color = '';
        pending.textContent = `[GitHub Live Telemetry]
• Handle:       @${data.user.login}
• Public Repos: ${data.user.publicRepos}
• Recent Push Commits: ${data.summary?.recentCommitsTotal ?? 'N/A'}
• Profile URL:  ${data.user.htmlUrl}`;
      } else {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
    } catch {
      pending.style.color = '';
      pending.textContent = `GitHub (@yogesh-pandey090): ${socials.github}\n(Live API temporarily unavailable — profile link verified)`;
    }
    container.scrollTop = container.scrollHeight;
    return;
  }

  if (cleanCmd === 'leetcode' || cleanCmd === 'stats') {
    const pending = appendOutput(container, 'Fetching LeetCode & Coding telemetry (@Yogesh_090)...', '#38bdf8');
    try {
      let lc = TELEMETRY_STATE?.leetcode;
      if (!lc || lc.totalSolved == null) {
        const res = await fetch('/api/leetcode?username=Yogesh_090', { signal: AbortSignal.timeout(5000) });
        const json = await res.json();
        const ac = json?.data?.matchedUser?.submitStatsGlobal?.acSubmissionNum;
        if (Array.isArray(ac)) {
          lc = {
            totalSolved: ac.find(n => n.difficulty === 'All')?.count ?? null,
            easySolved: ac.find(n => n.difficulty === 'Easy')?.count ?? null,
            mediumSolved: ac.find(n => n.difficulty === 'Medium')?.count ?? null,
            hardSolved: ac.find(n => n.difficulty === 'Hard')?.count ?? null,
            status: 'LIVE'
          };
        }
      }
      pending.style.color = '';
      if (lc && lc.totalSolved != null) {
        pending.textContent = `[Coding Telemetry — ${lc.status || 'VERIFIED'}]
• LeetCode (@Yogesh_090): ${lc.totalSolved} Solved (Easy: ${lc.easySolved ?? '?'} | Med: ${lc.mediumSolved ?? '?'} | Hard: ${lc.hardSolved ?? '?'})
• GitHub (@yogesh-pandey090): ${socials.github}
• Codolio: ${socials.codolio}
• HackerRank: Java Language Proficiency Verified`;
      } else {
        throw new Error('Unavailable');
      }
    } catch {
      pending.style.color = '';
      pending.textContent = `[Coding Profile Links]\n• LeetCode (@Yogesh_090): ${socials.leetcode}\n• GitHub (@yogesh-pandey090): ${socials.github}\n• Codolio: ${socials.codolio}`;
    }
    container.scrollTop = container.scrollHeight;
    return;
  }

  let outputText = '';
  switch (cleanCmd) {
    case 'help':
      outputText = `Available commands:
  • about        - Profile and engineering background
  • whoami       - Session identity
  • skills       - Categorized technical skills matrix
  • projects     - List all 6 engineered software builds
  • experience   - Academic, hackathon & simulation track
  • education    - Parul University academic details
  • achievements - Verified certifications & awards
  • github       - Live GitHub repository & commit telemetry
  • leetcode     - Live LeetCode solved breakdown
  • profiles     - All 7 verified coding platform URLs
  • contact      - Direct email, phone & LinkedIn
  • resume       - Open verified resume PDF
  • java         - Switch to real Java 21 Playground
  • ai           - Launch Ask Yogi AI Assistant
  • open <sec>   - Scroll to section (projects, skills, contact...)
  • date | clear - Timestamp or clear terminal`;
      break;

    case 'about':
      outputText = `${p.name} (${p.legalName})
Role: ${p.role} — ${p.subRoles.join(' | ')}
Institution: ${edu.institution} (${edu.period}, ${edu.semester})
Status: ${p.status}
Target Roles: ${p.targetRoles.join(', ')}`;
      break;

    case 'whoami':
      outputText = `guest@yogesh-workstation [Browser Sandbox · Read-Only Portfolio Shell]`;
      break;

    case 'skills':
      outputText = Object.entries(PORTFOLIO_DATA.skills)
        .map(([cat, list]) => `• ${cat.toUpperCase()}: ${list.map(s => s.name).join(', ')}`)
        .join('\n');
      break;

    case 'projects':
      outputText = PORTFOLIO_DATA.projects.map((proj, i) =>
        `${i + 1}. ${proj.title.padEnd(28, ' ')} [${proj.techStack.slice(0, 3).join(', ')}]`
      ).join('\n') + `\n\nRun 'open projects' to inspect case studies.`;
      break;

    case 'experience':
      outputText = `Academic & Hands-On Engineering Track:
• B.Tech CSE (AI & ML), Parul University (${edu.period}, ${edu.semester})
• Vadodara Hackathon 6.0 — Team AI & Full-Stack Build (PIERC)
• Deloitte Data Analytics Job Simulation — Forage Enterprise Task
• Status: ${p.status}`;
      break;

    case 'education':
      outputText = PORTFOLIO_DATA.education.map(e =>
        `• ${e.institution} (${e.period})\n  ${e.degree} | ${e.cgpa || e.percentage || ''}`
      ).join('\n');
      break;

    case 'achievements':
    case 'certs':
    case 'certifications':
      outputText = PORTFOLIO_DATA.certifications.map(c =>
        `• ${c.title} — ${c.issuer || c.organization} (${c.issueDate || '2025'})`
      ).join('\n');
      break;

    case 'profiles':
      outputText = `Verified Developer Profiles:
• GitHub:        ${socials.github}
• LinkedIn:      ${socials.linkedin}
• LeetCode:      ${socials.leetcode}
• Codolio:       ${socials.codolio}
• Codeforces:    ${socials.codeforces}
• CodeChef:      ${socials.codechef}
• GeeksforGeeks: ${socials.gfg}
• HackerRank:    ${socials.hackerrank}`;
      break;

    case 'contact':
      outputText = `Email:    ${p.email}
Phone:    ${p.phone}
LinkedIn: ${socials.linkedin}
GitHub:   ${socials.github}`;
      break;

    case 'resume':
    case 'cat resume':
    case 'cat resume.pdf':
      window.open(p.resumePdf, '_blank', 'noopener,noreferrer');
      outputText = `Opening verified resume (${p.resumePdf})...`;
      break;

    case 'ai':
      document.getElementById('ai-chat-window')?.classList.add('active');
      outputText = `Launching Ask Yogi AI Assistant...`;
      break;

    case 'sudo':
      outputText = `Permission denied: Yogesh maintains root authorization on this workstation.`;
      break;

    case 'date':
      outputText = `Local: ${new Date().toString()}\nUTC:   ${new Date().toUTCString()}`;
      break;

    default:
      outputText = `command not found: ${cmd}. Type 'help' for available commands.`;
  }

  appendOutput(container, outputText);
}

/* ===== REAL JAVA 21 PLAYGROUND ===== */
function initJavaPlayground() {
  const selectEl = document.getElementById('java-example-select');
  const editorEl = document.getElementById('java-editor');
  const highlightEl = document.getElementById('java-highlight');
  const gutterEl = document.getElementById('java-line-numbers');
  const stdinEl = document.getElementById('java-stdin');
  const runBtn = document.getElementById('btn-java-run');
  const resetBtn = document.getElementById('btn-java-reset');
  const clearBtn = document.getElementById('btn-java-clear');
  const fullscreenBtn = document.getElementById('btn-java-fullscreen');
  const terminalCard = document.getElementById('java-terminal-card') || editorEl?.closest('.terminal-card');
  const statusEl = document.getElementById('java-status-badge');
  const outputEl = document.getElementById('java-output-body');

  if (!editorEl || !highlightEl || !gutterEl || !runBtn || !outputEl) return;

  let isFullscreen = false;
  let savedScrollY = 0;

  function updateFullscreenUi(active) {
    isFullscreen = active;
    if (terminalCard) {
      terminalCard.classList.toggle('java-workspace-fullscreen', active);
    }
    document.documentElement.classList.toggle('java-fullscreen-active', active);
    document.body.classList.toggle('java-fullscreen-active', active);
    if (fullscreenBtn) {
      fullscreenBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
      fullscreenBtn.setAttribute('aria-label', active ? 'Exit fullscreen Java workspace' : 'Enter fullscreen Java workspace');
      fullscreenBtn.title = active ? 'Exit Fullscreen (Esc)' : 'Fullscreen workspace (Esc to exit)';
      fullscreenBtn.textContent = active ? '✕ Exit Fullscreen' : '⛶ Fullscreen';
    }
    requestAnimationFrame(() => syncScroll());
  }

  async function enterFullscreen() {
    if (isFullscreen) return;
    savedScrollY = typeof window !== 'undefined' ? window.scrollY : 0;
    updateFullscreenUi(true);
    try {
      if (terminalCard && typeof terminalCard.requestFullscreen === 'function' && !document.fullscreenElement) {
        await terminalCard.requestFullscreen();
      }
    } catch {
      // Graceful fallback to CSS fixed-viewport fullscreen overlay
    }
    editorEl.focus();
  }

  async function exitFullscreen() {
    if (!isFullscreen && !document.fullscreenElement) return;
    updateFullscreenUi(false);
    try {
      if (document.fullscreenElement === terminalCard && typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if already exited
    }
    if (typeof window !== 'undefined') {
      try {
        window.scrollTo({ top: savedScrollY, behavior: 'instant' });
      } catch {
        window.scrollTo(0, savedScrollY);
      }
    }
  }

  function toggleFullscreen() {
    if (isFullscreen) exitFullscreen();
    else enterFullscreen();
  }

  fullscreenBtn?.addEventListener('click', toggleFullscreen);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isFullscreen) {
      e.preventDefault();
      exitFullscreen();
    }
  });
  document.addEventListener('fullscreenchange', () => {
    if (isFullscreen && document.fullscreenElement !== terminalCard) {
      exitFullscreen();
    }
  });
  window.addEventListener('resize', () => {
    if (isFullscreen) syncScroll();
  });
  window.addEventListener('orientationchange', () => {
    if (isFullscreen) setTimeout(syncScroll, 60);
  });

  function syncEditor() {
    const code = editorEl.value;
    highlightEl.innerHTML = highlightJavaCode(code) + (code.endsWith('\n') ? ' ' : '');
    const lineCount = Math.max(1, code.split('\n').length);
    gutterEl.textContent = Array.from({ length: lineCount }, (_, i) => i + 1).join('\n');
    syncScroll();
  }

  function syncScroll() {
    highlightEl.scrollTop = editorEl.scrollTop;
    highlightEl.scrollLeft = editorEl.scrollLeft;
    gutterEl.scrollTop = editorEl.scrollTop;
  }

  function loadExample(key) {
    editorEl.value = JAVA_EXAMPLES[key] || JAVA_EXAMPLES.hello;
    syncEditor();
  }

  function setStatus(text, tone = '') {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.className = 'java-status-badge' + (tone ? ` ${tone}` : '');
  }

  async function executeJava() {
    const code = editorEl.value;
    const stdin = stdinEl?.value || '';
    if (!code.trim()) {
      setStatus('EMPTY', 'err');
      outputEl.className = 'java-output-body err';
      outputEl.textContent = 'Please enter Java code before running.';
      return;
    }

    runBtn.disabled = true;
    runBtn.textContent = '⏳ Running...';
    setStatus('COMPILING...');
    outputEl.className = 'java-output-body';
    outputEl.textContent = 'Compiling & executing on isolated Java runtime...';

    try {
      const res = await fetch('/api/java-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, stdin }),
        signal: AbortSignal.timeout(12000)
      });
      const data = await res.json();

      if (!res.ok || data.code === 'java_runtime_unavailable') {
        setStatus(res.status === 429 ? 'RATE LIMITED' : 'UNAVAILABLE', 'err');
        outputEl.className = 'java-output-body err';
        outputEl.textContent = data.error || `Execution failed (HTTP ${res.status}).`;
        return;
      }

      if (data.ok) {
        setStatus(`SUCCESS · ${data.executionMs ?? 0}ms`, 'ok');
        outputEl.className = 'java-output-body';
        const parts = [];
        if (data.stdout) parts.push(data.stdout.trimEnd());
        if (data.stderr) parts.push(`[stderr]\n${data.stderr.trimEnd()}`);
        outputEl.textContent = parts.length ? parts.join('\n\n') : '(Program finished with 0 output)';
      } else {
        const phaseMap = {
          compile: 'COMPILE ERROR',
          compile_timeout: 'COMPILE TIMEOUT',
          timeout: 'TIMEOUT',
          runtime: `RUNTIME ERROR (exit ${data.exitCode ?? 1})`,
          security: 'SANDBOX BLOCKED'
        };
        setStatus(phaseMap[data.phase] || 'ERROR', 'err');
        outputEl.className = 'java-output-body err';
        const combined = [data.stdout?.trimEnd(), data.stderr?.trimEnd() || data.error].filter(Boolean).join('\n\n');
        outputEl.textContent = combined || 'Execution failed.';
      }
    } catch (err) {
      setStatus('NETWORK ERROR', 'err');
      outputEl.className = 'java-output-body err';
      outputEl.textContent = `Could not reach /api/java-run: ${err.message}`;
    } finally {
      runBtn.disabled = false;
      runBtn.textContent = '▶ Run';
    }
  }

  editorEl.addEventListener('input', syncEditor);
  editorEl.addEventListener('scroll', syncScroll);
  editorEl.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = editorEl.selectionStart;
      const end = editorEl.selectionEnd;
      editorEl.value = editorEl.value.slice(0, start) + '  ' + editorEl.value.slice(end);
      editorEl.selectionStart = editorEl.selectionEnd = start + 2;
      syncEditor();
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      executeJava();
    }
  });

  selectEl?.addEventListener('change', () => loadExample(selectEl.value));
  resetBtn?.addEventListener('click', () => {
    loadExample(selectEl?.value || 'hello');
    setStatus('READY');
    outputEl.className = 'java-output-body';
    outputEl.textContent = 'Reset to starter example. Press ▶ Run to execute.';
  });
  clearBtn?.addEventListener('click', () => {
    setStatus('READY');
    outputEl.className = 'java-output-body';
    outputEl.textContent = '';
  });
  runBtn.addEventListener('click', executeJava);

  loadExample('hello');
}

function highlightJavaCode(code) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const tokenRe = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:public|private|protected|class|interface|extends|implements|static|final|void|return|if|else|for|while|do|switch|case|break|continue|new|import|package|try|catch|finally|throw|throws|this|super|true|false|null)\b|\b(?:int|long|double|float|boolean|char|byte|short|String|Scanner|System|Arrays|ArrayList|HashMap|Integer|Character)\b|\b\d+(?:\.\d+)?\b)/g;

  let out = '';
  let lastIdx = 0;
  let m;
  while ((m = tokenRe.exec(code)) !== null) {
    out += esc(code.slice(lastIdx, m.index));
    const tok = m[0];
    if (tok.startsWith('//') || tok.startsWith('/*')) out += `<span class="jk-cmt">${esc(tok)}</span>`;
    else if (tok.startsWith('"') || tok.startsWith("'")) out += `<span class="jk-str">${esc(tok)}</span>`;
    else if (/^\d/.test(tok)) out += `<span class="jk-num">${esc(tok)}</span>`;
    else if (/^(int|long|double|float|boolean|char|byte|short|String|Scanner|System|Arrays|ArrayList|HashMap|Integer|Character)$/.test(tok)) {
      out += `<span class="jk-type">${esc(tok)}</span>`;
    } else {
      out += `<span class="jk-kw">${esc(tok)}</span>`;
    }
    lastIdx = tokenRe.lastIndex;
  }
  out += esc(code.slice(lastIdx));
  return out;
}
