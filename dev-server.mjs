/**
 * Zero-Dependency Local Full-Stack Development Server (dev-server.mjs)
 *
 * Serves static portfolio files (ES modules, CSS, assets) AND routes all /api/*
 * serverless functions locally without requiring Vercel CLI login.
 *
 * Usage: node dev-server.mjs
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

// Load .env and .env.local if present (without overriding existing shell env vars)
function loadEnvFiles() {
  for (const name of ['.env', '.env.local']) {
    const file = path.join(__dirname, name);
    if (!fs.existsSync(file)) continue;
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  }
}
loadEnvFiles();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(self), geolocation=()'
};

function wrapResponse(nodeRes) {
  let statusCode = 200;
  const extraHeaders = { ...SECURITY_HEADERS };
  let headersSent = false;

  const ensureHeaders = (defaultContentType) => {
    if (headersSent || nodeRes.headersSent) return;
    headersSent = true;
    const finalHeaders = { ...extraHeaders };
    if (defaultContentType && !Object.keys(finalHeaders).some(k => k.toLowerCase() === 'content-type')) {
      finalHeaders['Content-Type'] = defaultContentType;
    }
    nodeRes.writeHead(statusCode, finalHeaders);
  };

  return {
    status(code) {
      statusCode = code;
      return this;
    },
    setHeader(name, value) {
      extraHeaders[name] = value;
      return this;
    },
    flushHeaders() {
      ensureHeaders(null);
    },
    write(chunk) {
      ensureHeaders('text/event-stream; charset=utf-8');
      return nodeRes.write(chunk);
    },
    on(eventName, listener) {
      nodeRes.on(eventName, listener);
      return this;
    },
    off(eventName, listener) {
      nodeRes.off(eventName, listener);
      return this;
    },
    get writableEnded() {
      return nodeRes.writableEnded;
    },
    end(chunk) {
      ensureHeaders(null);
      nodeRes.end(chunk);
      return this;
    },
    json(payload) {
      extraHeaders['Content-Type'] = 'application/json; charset=utf-8';
      ensureHeaders(null);
      nodeRes.end(JSON.stringify(payload));
    },
    send(text) {
      extraHeaders['Content-Type'] = 'text/plain; charset=utf-8';
      ensureHeaders(null);
      nodeRes.end(String(text));
    }
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const pathname = url.pathname;

  // 1. Route /api/* to serverless handlers in ./api/
  if (pathname.startsWith('/api/')) {
    const endpoint = pathname.slice(5).replace(/[^a-zA-Z0-9_-]/g, '');
    const handlerPath = path.join(__dirname, 'api', `${endpoint}.js`);
    if (!fs.existsSync(handlerPath)) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: `API route /api/${endpoint} not found` }));
      return;
    }

    const MAX_BODY_BYTES = 1024 * 1024; // 1MB local dev body limit
    let rawBody = '';
    let bodyTooLarge = false;
    req.on('data', chunk => {
      if (bodyTooLarge) return;
      rawBody += chunk;
      if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
        bodyTooLarge = true;
      }
    });
    await new Promise(resolve => req.on('end', resolve));

    if (bodyTooLarge) {
      res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS });
      res.end(JSON.stringify({ error: 'Request body exceeds 1MB limit.' }));
      return;
    }

    let body = {};
    if (rawBody) {
      try { body = JSON.parse(rawBody); } catch { body = {}; }
    }

    const reqAdapter = {
      method: req.method,
      headers: req.headers,
      query: Object.fromEntries(url.searchParams.entries()),
      body
    };

    try {
      const mod = await import(`file:///${handlerPath.replace(/\\/g, '/')}?t=${Date.now()}`);
      await mod.default(reqAdapter, wrapResponse(res));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message || 'Serverless handler error' }));
    }
    return;
  }

  // 2. Serve static files from project root
  const safePath = path.normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(__dirname, safePath);

  if (!filePath.startsWith(__dirname) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    ...SECURITY_HEADERS
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`\n⚡ Yogesh Raj Portfolio Local Full-Stack Server running at:`);
  console.log(`   http://127.0.0.1:${PORT}`);
  console.log(`   - Static frontend + ES modules: ENABLED`);
  console.log(`   - /api/chat, /api/devlog, /api/codolio, /api/github-activity, /api/leetcode: ENABLED\n`);
});
