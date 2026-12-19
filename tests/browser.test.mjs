import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CHROME_PATH = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.pdf': 'application/pdf',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2'
};

function startMockServer() {
    const chatRequests = [];
    let chatForce429Once = false;

    const server = http.createServer(async (req, res) => {
        const urlObj = new URL(req.url, 'http://127.0.0.1');
        const pathname = urlObj.pathname;

        res.setHeader('Cache-Control', 'no-store');

        if (pathname === '/api/chat' && req.method === 'POST') {
            let raw = '';
            for await (const chunk of req) raw += chunk;
            const body = raw ? JSON.parse(raw) : {};
            chatRequests.push(body);

            if (body.message === 'TRIGGER_429' || chatForce429Once) {
                chatForce429Once = false;
                res.writeHead(429, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    error: 'Rate limit exceeded in test.',
                    code: 'rate_limited',
                    retryAfterSeconds: 1
                }));
                return;
            }

            const hasHistory = Array.isArray(body.history) && body.history.length > 0;
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                reply: hasHistory
                    ? `Follow-up context received (${body.history.length} prior turns). SentinelAI is a dual-model security system.`
                    : 'Yogesh built **SentinelAI** and **Portfolio Command Center** using Java, Python, and JavaScript.',
                provider: 'gemini',
                model: 'gemini-3.5-flash-lite',
                action: null
            }));
            return;
        }

        if (pathname === '/api/leetcode') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                status: 'LIVE',
                username: 'Yogesh_090',
                totalSolved: 131,
                easySolved: 70,
                mediumSolved: 50,
                hardSolved: 11,
                lastSynced: new Date().toISOString()
            }));
            return;
        }

        if (pathname === '/api/github-activity') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 'LIVE', commits: [], totalPublicRepos: 12 }));
            return;
        }

        if (pathname === '/api/codolio' || pathname === '/api/codeforces' || pathname === '/api/snapshots' || pathname === '/api/devlog') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 'OK', items: [], logs: [], snapshots: [] }));
            return;
        }

        let filePath = path.join(ROOT_DIR, pathname === '/' ? 'index.html' : decodeURIComponent(pathname));
        if (!filePath.startsWith(ROOT_DIR)) {
            res.writeHead(403);
            res.end('Forbidden');
            return;
        }
        try {
            const data = await fs.readFile(filePath);
            const ext = path.extname(filePath).toLowerCase();
            res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
            res.end(data);
        } catch {
            res.writeHead(404);
            res.end('Not Found');
        }
    });

    return new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            const addr = server.address();
            resolve({
                server,
                baseUrl: `http://127.0.0.1:${addr.port}`,
                chatRequests,
                setForce429Once(val) {
                    chatForce429Once = val;
                }
            });
        });
    });
}

async function launchChrome() {
    const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'yr-cdp-'));
    const proc = spawn(CHROME_PATH, [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu-sandbox',
        '--remote-debugging-port=0',
        `--user-data-dir=${userDataDir}`,
        '--window-size=1440,900',
        'about:blank'
    ], { stdio: ['ignore', 'pipe', 'pipe'] });

    const wsBaseUrl = await new Promise((resolve, reject) => {
        let stderr = '';
        const timer = setTimeout(() => reject(new Error(`Timed out launching Chrome. stderr: ${stderr}`)), 15000);
        proc.stderr.on('data', (chunk) => {
            stderr += chunk.toString();
            const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
            if (match) {
                clearTimeout(timer);
                resolve(match[1]);
            }
        });
        proc.on('exit', (code) => {
            clearTimeout(timer);
            reject(new Error(`Chrome exited early (${code}). stderr: ${stderr}`));
        });
    });

    const parsed = new URL(wsBaseUrl);
    const httpBase = `http://127.0.0.1:${parsed.port}`;
    const targetsRes = await fetch(`${httpBase}/json/list`);
    const targets = await targetsRes.json();
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];

    const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
        ws.addEventListener('open', resolve, { once: true });
        ws.addEventListener('error', reject, { once: true });
    });

    let nextId = 1;
    const pending = new Map();
    const eventListeners = new Map();

    ws.addEventListener('message', (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && pending.has(msg.id)) {
            const { resolve, reject } = pending.get(msg.id);
            pending.delete(msg.id);
            if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
            else resolve(msg.result);
        } else if (msg.method && eventListeners.has(msg.method)) {
            for (const fn of eventListeners.get(msg.method)) fn(msg.params);
        }
    });

    function send(method, params = {}) {
        const id = nextId++;
        return new Promise((resolve, reject) => {
            pending.set(id, { resolve, reject });
            ws.send(JSON.stringify({ id, method, params }));
        });
    }

    function on(method, fn) {
        if (!eventListeners.has(method)) eventListeners.set(method, []);
        eventListeners.get(method).push(fn);
    }

    async function evaluate(expression) {
        const res = await send('Runtime.evaluate', {
            expression,
            returnByValue: true,
            awaitPromise: true
        });
        if (res.exceptionDetails) {
            throw new Error(`Page eval error: ${JSON.stringify(res.exceptionDetails)}`);
        }
        return res.result ? res.result.value : undefined;
    }

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    return {
        send,
        on,
        evaluate,
        async close() {
            try { ws.close(); } catch {}
            try { proc.kill(); } catch {}
            await new Promise((r) => setTimeout(r, 300));
            await fs.rm(userDataDir, { recursive: true, force: true }).catch(() => {});
        }
    };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('Browser E2E: Frontend, Responsive, Three.js, Modals, Contact & Ask Yogesh AI', async (t) => {
    const mock = await startMockServer();
    const cdp = await launchChrome();

    const pageErrors = [];
    const consoleErrors = [];
    let expectWebGLError = false;
    cdp.on('Runtime.exceptionThrown', (params) => {
        pageErrors.push(params.exceptionDetails?.text || 'Uncaught exception');
    });
    cdp.on('Runtime.consoleAPICalled', (params) => {
        if (params.type === 'error') {
            const text = (params.args || []).map((a) => a.value || a.description || '').join(' ');
            if (text.includes('429')) return;
            if (expectWebGLError && text.includes('WebGL')) return;
            consoleErrors.push(text);
        }
    });

    t.after(async () => {
        await cdp.close();
        await new Promise((r) => mock.server.close(r));
    });

    await cdp.send('Page.navigate', { url: mock.baseUrl });
    await sleep(1800);

    await t.test('Desktop (1440x900): sections, nav links, images, and zero overflow', async () => {
        const report = await cdp.evaluate(`(() => {
            const sectionIds = ['home', 'about', 'education', 'skills', 'projects', 'coding', 'journey', 'certifications', 'contact'];
            const missingSections = sectionIds.filter(id => !document.getElementById(id));
            const navTargets = Array.from(document.querySelectorAll('header nav a[href^="#"]'))
                .map(a => a.getAttribute('href').slice(1))
                .filter(Boolean);
            const brokenNav = navTargets.filter(id => !document.getElementById(id));
            const imgs = Array.from(document.querySelectorAll('img')).filter(img => img.getAttribute('src'));
            const brokenImgs = imgs.filter(img => img.complete && img.naturalWidth === 0).map(img => img.getAttribute('src'));
            const overflow = document.documentElement.scrollWidth - window.innerWidth;
            return { missingSections, brokenNav, brokenImgs, overflow, imgCount: imgs.length };
        })()`);

        assert.deepEqual(report.missingSections, [], 'All 9 major sections must exist');
        assert.deepEqual(report.brokenNav, [], 'All header nav links must point to existing sections');
        assert.deepEqual(report.brokenImgs, [], 'All loaded images must have naturalWidth > 0');
        assert.ok(report.imgCount >= 2, 'Portfolio images must be present');
        assert.ok(report.overflow <= 2, `Expected no horizontal overflow on desktop, got ${report.overflow}px`);
    });

    await t.test('Tablet (768x1024) & Mobile (390x844): zero horizontal overflow', async () => {
        for (const vp of [
            { width: 768, height: 1024, mobile: true },
            { width: 390, height: 844, mobile: true }
        ]) {
            await cdp.send('Emulation.setDeviceMetricsOverride', {
                width: vp.width,
                height: vp.height,
                deviceScaleFactor: 1,
                mobile: vp.mobile
            });
            await sleep(250);
            const overflow = await cdp.evaluate('document.documentElement.scrollWidth - window.innerWidth');
            assert.ok(overflow <= 2, `Expected no horizontal overflow at ${vp.width}x${vp.height}, got ${overflow}px`);
        }
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
        await sleep(200);
    });

    await t.test('Three.js WebGL scene initializes and renders visibly', async () => {
        let webglState = null;
        for (let i = 0; i < 30; i++) {
            webglState = await cdp.evaluate(`(() => {
                const canvas = document.getElementById('webgl-stage');
                const style = canvas ? getComputedStyle(canvas) : null;
                return {
                    hasStage: Boolean(canvas),
                    hasCanvas: Boolean(canvas && canvas.tagName === 'CANVAS'),
                    width: canvas ? canvas.width : 0,
                    height: canvas ? canvas.height : 0,
                    opacity: style ? style.opacity : null,
                    fallbackClass: document.documentElement.classList.contains('webgl-fallback')
                };
            })()`);
            if (webglState.hasCanvas && webglState.opacity === '1') break;
            await sleep(250);
        }
        assert.equal(webglState.hasStage, true);
        assert.equal(webglState.hasCanvas, true);
        assert.ok(webglState.width > 0 && webglState.height > 0);
        assert.equal(webglState.opacity, '1');
        assert.equal(webglState.fallbackClass, false);
    });

    await t.test('Modals (#case-study-modal and #cert-modal) open and close', async () => {
        const caseModal = await cdp.evaluate(`(() => {
            const btn = document.querySelector('.btn-open-case-study');
            if (!btn) return { found: false };
            btn.click();
            const modal = document.getElementById('case-study-modal');
            const opened = modal.classList.contains('active');
            document.getElementById('modal-close-case-study').click();
            const closed = !modal.classList.contains('active');
            return { found: true, opened, closed };
        })()`);
        assert.deepEqual(caseModal, { found: true, opened: true, closed: true });

        const certModal = await cdp.evaluate(`(() => {
            const btn = document.querySelector('.btn-open-cert-modal');
            if (!btn) return { found: false };
            btn.click();
            const modal = document.getElementById('cert-modal');
            const opened = modal.classList.contains('active');
            document.getElementById('modal-close-cert').click();
            const closed = !modal.classList.contains('active');
            return { found: true, opened, closed };
        })()`);
        assert.deepEqual(certModal, { found: true, opened: true, closed: true });
    });

    await t.test('Contact form rejects invalid email', async () => {
        const contactRes = await cdp.evaluate(`(() => {
            const form = document.getElementById('portfolio-contact-form');
            if (!form) return { found: false };
            document.getElementById('contact-name').value = 'Tester';
            document.getElementById('contact-email').value = 'invalid-email';
            const subj = document.getElementById('contact-subject');
            if (subj) subj.value = 'QA Inquiry';
            document.getElementById('contact-message').value = 'Hello';
            form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
            const status = document.getElementById('form-status-msg');
            return {
                found: true,
                text: status ? status.textContent : '',
                isError: status ? status.classList.contains('error') : false
            };
        })()`);
        assert.equal(contactRes.found, true);
        assert.equal(contactRes.isError, true);
        assert.match(contactRes.text, /valid email/i);
    });

    await t.test('Ask Yogesh AI: open, send, multi-turn history, 429 retry, no key leak, close', async () => {
        await cdp.evaluate(`(() => {
            document.getElementById('ai-launcher-btn').click();
        })()`);
        await sleep(150);

        const isOpen = await cdp.evaluate("document.getElementById('ai-chat-window').classList.contains('active')");
        assert.equal(isOpen, true);

        // Turn 1
        await cdp.evaluate(`(() => {
            const input = document.getElementById('ai-input-field');
            input.value = 'What projects has Yogesh built?';
            document.getElementById('ai-send-btn').click();
        })()`);
        await sleep(350);

        // Turn 2 (follow-up)
        await cdp.evaluate(`(() => {
            const input = document.getElementById('ai-input-field');
            input.value = 'Tell me more about SentinelAI.';
            document.getElementById('ai-send-btn').click();
        })()`);
        await sleep(350);

        assert.equal(mock.chatRequests.length, 2);
        assert.ok(Array.isArray(mock.chatRequests[1].history) && mock.chatRequests[1].history.length >= 2, 'Follow-up must send prior conversation history');

        // Turn 3 (429 + retry)
        await cdp.evaluate(`(() => {
            const input = document.getElementById('ai-input-field');
            input.value = 'TRIGGER_429';
            document.getElementById('ai-send-btn').click();
        })()`);
        await sleep(350);

        const retryFound = await cdp.evaluate(`(() => {
            const retryBtn = document.querySelector('.ai-retry-btn');
            if (!retryBtn) return false;
            retryBtn.click();
            return true;
        })()`);
        assert.equal(retryFound, true, '429 response must render a clickable .ai-retry-btn');
        await sleep(200);

        const leakCheck = await cdp.evaluate(`(() => {
            const allText = document.body.innerText + JSON.stringify(localStorage) + JSON.stringify(sessionStorage);
            return /AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z]{20,}/.test(allText);
        })()`);
        assert.equal(leakCheck, false, 'No API key pattern may appear in DOM or Web Storage');

        await cdp.evaluate("document.getElementById('ai-close-btn').click()");
        await sleep(150);
        const isClosed = await cdp.evaluate("!document.getElementById('ai-chat-window').classList.contains('active')");
        assert.equal(isClosed, true);
    });

    await t.test('Reduced-motion mode + Enable 3D Motion toggle', async () => {
        await cdp.send('Emulation.setEmulatedMedia', {
            features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
        });
        await cdp.send('Page.reload', { ignoreCache: true });
        await sleep(1500);

        const reducedState = await cdp.evaluate(`(() => {
            const btn = document.getElementById('btn-toggle-3d-motion');
            const stage = document.getElementById('webgl-stage');
            const beforePressed = btn ? btn.getAttribute('aria-pressed') : null;
            if (btn) btn.click();
            const afterPressed = btn ? btn.getAttribute('aria-pressed') : null;
            return {
                hasBtn: Boolean(btn),
                beforePressed,
                afterPressed,
                stageOpacity: stage ? getComputedStyle(stage).opacity : null
            };
        })()`);
        assert.equal(reducedState.hasBtn, true);
        assert.equal(reducedState.beforePressed, 'false');
        assert.equal(reducedState.afterPressed, 'true');
        assert.equal(reducedState.stageOpacity, '1');

        await cdp.send('Emulation.setEmulatedMedia', { features: [] });
    });

    await t.test('WebGL-unavailable fallback activates html.webgl-fallback cleanly', async () => {
        expectWebGLError = true;
        const scriptRes = await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
            source: `
                const origGetContext = HTMLCanvasElement.prototype.getContext;
                HTMLCanvasElement.prototype.getContext = function(type, ...args) {
                    if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
                        return null;
                    }
                    return origGetContext.call(this, type, ...args);
                };
            `
        });
        await cdp.send('Page.reload', { ignoreCache: true });
        await sleep(1500);

        const fallbackActive = await cdp.evaluate("document.documentElement.classList.contains('webgl-fallback')");
        assert.equal(fallbackActive, true, 'html.webgl-fallback must be applied when WebGL is unavailable');

        await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptRes.identifier });
        expectWebGLError = false;
    });

    assert.deepEqual(pageErrors, [], `Expected zero uncaught page errors, got: ${JSON.stringify(pageErrors)}`);
    assert.deepEqual(consoleErrors, [], `Expected zero console errors, got: ${JSON.stringify(consoleErrors)}`);
});
