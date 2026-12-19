/**
 * Isolated Java Compilation & Execution Endpoint (/api/java-run)
 *
 * Security & Isolation:
 * - Supports local JDK (`javac` + `java`) in an isolated temp directory per run
 * - Supports optional external container runner via `JAVA_RUNNER_URL` (+ `JAVA_RUNNER_TOKEN`)
 * - Blocks dangerous filesystem, network, process-spawn, and reflection escape APIs
 * - Enforces source/stdin size caps, per-IP rate limiting, JVM heap cap (-Xmx64m), and 4.5s timeout
 * - Never fabricates output when a Java runtime is unavailable (returns honest 503)
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const MAX_CODE_CHARS = 16000;
const MAX_STDIN_CHARS = 4000;
const COMPILE_TIMEOUT_MS = 6000;
const RUN_TIMEOUT_MS = 4500;
const MAX_OUTPUT_BYTES = 64 * 1024;

const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_RUNS = 15;
const rateBuckets = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  if (rateBuckets.size > 1000) {
    for (const [k, list] of rateBuckets.entries()) {
      const active = list.filter(ts => now - ts < RATE_WINDOW_MS);
      if (active.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, active);
    }
  }
  const history = (rateBuckets.get(ip) || []).filter(ts => now - ts < RATE_WINDOW_MS);
  if (history.length >= RATE_MAX_RUNS) {
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - history[0])) / 1000));
    return { allowed: false, retryAfterSec };
  }
  history.push(now);
  rateBuckets.set(ip, history);
  return { allowed: true, retryAfterSec: 0 };
}

const RESTRICTED_PATTERNS = [
  { re: /\bRuntime\s*\.\s*getRuntime\b/, label: 'Runtime.getRuntime()' },
  { re: /\bProcessBuilder\b/, label: 'ProcessBuilder' },
  { re: /\bjava\s*\.\s*nio\s*\.\s*file\b|\bFiles\s*\./, label: 'java.nio.file / Files' },
  { re: /\b(File|FileWriter|FileReader|FileInputStream|FileOutputStream|RandomAccessFile|PrintWriter)\b/, label: 'Filesystem I/O' },
  { re: /\b(java\s*\.\s*net|Socket|ServerSocket|DatagramSocket|HttpClient|HttpURLConnection|URL)\b/, label: 'Networking APIs' },
  { re: /\bSystem\s*\.\s*(getenv|load|loadLibrary)\b/, label: 'System environment / native loading' },
  { re: /\b(ClassLoader|URLClassLoader|sun\.misc\.Unsafe)\b/, label: 'ClassLoader / Unsafe' }
];

function validateJavaSource(code) {
  for (const rule of RESTRICTED_PATTERNS) {
    if (rule.re.test(code)) {
      return `Security sandbox blocked restricted API: ${rule.label}.`;
    }
  }
  return null;
}

function detectMainClassName(code) {
  const pubMatch = code.match(/\bpublic\s+class\s+([A-Za-z_][A-Za-z0-9_]*)\b/);
  if (pubMatch) return pubMatch[1];
  const anyMatch = code.match(/\bclass\s+([A-Za-z_][A-Za-z0-9_]*)\b/);
  if (anyMatch) return anyMatch[1];
  return 'Main';
}

function sanitizePaths(text, tmpDir) {
  if (!text) return '';
  const escaped = tmpDir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text
    .replace(new RegExp(escaped + '[\\\\/]?', 'g'), '')
    .replace(/([A-Za-z]:)?[\\/][^\s:]+[\\/]([A-Za-z_][A-Za-z0-9_]*\.java)/g, '$2');
}

function runProcess(cmd, args, { cwd, stdin = '', timeoutMs }) {
  return new Promise((resolve) => {
    const start = Date.now();
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    let child;
    try {
      child = spawn(cmd, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    } catch (err) {
      return resolve({ code: -1, stdout: '', stderr: err.message, timedOut: false, elapsedMs: 0, spawnError: err });
    }

    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill('SIGKILL'); } catch {
        try { child.kill(); } catch {}
      }
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      if (stdout.length < MAX_OUTPUT_BYTES) {
        stdout += chunk.toString('utf8');
      }
    });

    child.stderr.on('data', (chunk) => {
      if (stderr.length < MAX_OUTPUT_BYTES) {
        stderr += chunk.toString('utf8');
      }
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: err.message, timedOut: false, elapsedMs: Date.now() - start, spawnError: err });
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        code: typeof code === 'number' ? code : -1,
        stdout: stdout.slice(0, MAX_OUTPUT_BYTES),
        stderr: stderr.slice(0, MAX_OUTPUT_BYTES),
        timedOut,
        elapsedMs: Date.now() - start
      });
    });

    if (stdin) {
      try { child.stdin.write(stdin); } catch {}
    }
    try { child.stdin.end(); } catch {}
  });
}

function isVercelProduction() {
  return process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
}

export default async function handler(req, res) {
  if ((req.method || 'GET').toUpperCase() !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const clientIp = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim();
  const rate = checkRateLimit(clientIp);
  if (!rate.allowed) {
    return res.status(429).json({
      ok: false,
      code: 'rate_limited',
      error: `Rate limit exceeded. Try again in ${rate.retryAfterSec}s.`
    });
  }

  const { code, stdin = '' } = req.body || {};
  if (typeof code !== 'string' || !code.trim()) {
    return res.status(400).json({ ok: false, error: 'Java source code is required.' });
  }
  if (code.length > MAX_CODE_CHARS) {
    return res.status(400).json({ ok: false, error: `Source code exceeds ${MAX_CODE_CHARS} character limit.` });
  }
  if (typeof stdin !== 'string' || stdin.length > MAX_STDIN_CHARS) {
    return res.status(400).json({ ok: false, error: `STDIN exceeds ${MAX_STDIN_CHARS} character limit.` });
  }

  const securityViolation = validateJavaSource(code);
  if (securityViolation) {
    return res.status(400).json({ ok: false, phase: 'security', error: securityViolation });
  }

  // Option 1: External isolated Java runner service (recommended for Vercel production)
  const runnerUrl = process.env.JAVA_RUNNER_URL || '';
  if (runnerUrl) {
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (process.env.JAVA_RUNNER_TOKEN) {
        headers.Authorization = `Bearer ${process.env.JAVA_RUNNER_TOKEN}`;
      }
      const upstream = await fetch(runnerUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ code, stdin, timeoutMs: RUN_TIMEOUT_MS }),
        signal: AbortSignal.timeout(9000)
      });
      const payload = await upstream.json();
      return res.status(upstream.status).json(payload);
    } catch (err) {
      return res.status(502).json({
        ok: false,
        phase: 'runner_error',
        error: `Remote Java runner failed: ${err.message}`
      });
    }
  }

  // Option 2: Serverless environment without JAVA_RUNNER_URL cannot run local JDK
  if (isVercelProduction()) {
    return res.status(503).json({
      ok: false,
      code: 'java_runtime_unavailable',
      error: 'Isolated Java runner service is not configured for serverless production. Set JAVA_RUNNER_URL or run locally with JDK.'
    });
  }

  // Option 3: Local isolated JDK execution (javac + java)
  const className = detectMainClassName(code);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yr-java-'));

  try {
    const javaFile = path.join(tmpDir, `${className}.java`);
    fs.writeFileSync(javaFile, code, 'utf8');

    const compile = await runProcess('javac', ['-encoding', 'UTF-8', '-Xlint:none', `${className}.java`], {
      cwd: tmpDir,
      timeoutMs: COMPILE_TIMEOUT_MS
    });

    if (compile.spawnError) {
      return res.status(503).json({
        ok: false,
        code: 'java_runtime_unavailable',
        error: 'Local JDK (javac) is not installed or unavailable on PATH.'
      });
    }

    if (compile.timedOut) {
      return res.status(200).json({
        ok: false,
        phase: 'compile_timeout',
        exitCode: -1,
        stdout: '',
        stderr: `Compilation timed out after ${COMPILE_TIMEOUT_MS}ms.`,
        executionMs: compile.elapsedMs,
        runtime: 'local-jdk'
      });
    }

    if (compile.code !== 0) {
      return res.status(200).json({
        ok: false,
        phase: 'compile',
        exitCode: compile.code,
        stdout: sanitizePaths(compile.stdout, tmpDir),
        stderr: sanitizePaths(compile.stderr, tmpDir) || 'Compilation failed.',
        executionMs: compile.elapsedMs,
        runtime: 'local-jdk'
      });
    }

    const exec = await runProcess('java', [
      '-Xmx64m',
      '-Xms16m',
      '-XX:ActiveProcessorCount=1',
      '-Djava.awt.headless=true',
      '-cp', tmpDir,
      className
    ], {
      cwd: tmpDir,
      stdin,
      timeoutMs: RUN_TIMEOUT_MS
    });

    if (exec.timedOut) {
      return res.status(200).json({
        ok: false,
        phase: 'timeout',
        exitCode: -1,
        stdout: sanitizePaths(exec.stdout, tmpDir),
        stderr: `Execution timed out after ${RUN_TIMEOUT_MS}ms (possible infinite loop).`,
        executionMs: exec.elapsedMs,
        runtime: 'local-jdk'
      });
    }

    return res.status(200).json({
      ok: exec.code === 0,
      phase: exec.code === 0 ? 'success' : 'runtime',
      exitCode: exec.code,
      stdout: sanitizePaths(exec.stdout, tmpDir),
      stderr: sanitizePaths(exec.stderr, tmpDir),
      executionMs: exec.elapsedMs,
      runtime: 'local-jdk'
    });
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}
