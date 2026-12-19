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

            if (body.message === 'ACTION_CONFIRM_TEST') {
                res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' });
                res.write('event: meta\ndata: {"provider":"gemini","model":"gemini-3.5-flash-lite"}\n\n');
                res.write('event: delta\ndata: {"text":"Ready to open GitHub."}\n\n');
                res.write(`event: done\ndata: ${JSON.stringify({
                    provider: 'gemini',
                    model: 'gemini-3.5-flash-lite',
                    reply: 'Ready to open GitHub.',
                    action: { type: 'OPEN_EXTERNAL_PROFILE', platform: 'github' }
                })}\n\n`);
                res.end();
                return;
            }

            if (body.message === 'STREAM_TEST') {
                res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' });
                res.write('event: meta\ndata: {"provider":"gemini","model":"gemini-3.5-flash-lite"}\n\n');
                const md = '### Summary\n| Skill | Level |\n| --- | --- |\n| Java | Core |\n\n```java\nSystem.out.println("Hi");\n```\n<script>window.__xss=1</script>';
                res.write(`event: delta\ndata: ${JSON.stringify({ text: md })}\n\n`);
                res.write(`event: done\ndata: ${JSON.stringify({ provider: 'gemini', model: 'gemini-3.5-flash-lite', reply: md, action: null })}\n\n`);
                res.end();
                return;
            }

            if (body.message === 'STREAM_SLOW') {
                res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' });
                res.write('event: meta\ndata: {"provider":"gemini","model":"gemini-3.5-flash-lite"}\n\n');
                res.write('event: delta\ndata: {"text":"Partial answer..."}\n\n');
                const t = setTimeout(() => {
                    try {
                        res.write('event: done\ndata: {"provider":"gemini","model":"gemini-3.5-flash-lite","reply":"Partial answer... done"}\n\n');
                        res.end();
                    } catch { }
                }, 4000);
                res.on('close', () => clearTimeout(t));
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
            try { ws.close(); } catch { }
            try { proc.kill(); } catch { }
            await new Promise((r) => setTimeout(r, 300));
            await fs.rm(userDataDir, { recursive: true, force: true }).catch(() => { });
        }
    };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('Browser E2E: Frontend, Responsive, Three.js, Modals, Contact & Ask Yogi AI', async (t) => {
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

    await t.test('Responsive Audit (320px to 1600px+): zero horizontal overflow & mobile chat fit', async () => {
        for (const vp of [
            { width: 320, height: 640, mobile: true },
            { width: 375, height: 812, mobile: true },
            { width: 390, height: 844, mobile: true },
            { width: 430, height: 932, mobile: true },
            { width: 480, height: 854, mobile: true },
            { width: 600, height: 900, mobile: true },
            { width: 768, height: 1024, mobile: true },
            { width: 1024, height: 768, mobile: false },
            { width: 1280, height: 800, mobile: false },
            { width: 1600, height: 900, mobile: false }
        ]) {
            await cdp.send('Emulation.setDeviceMetricsOverride', {
                width: vp.width,
                height: vp.height,
                deviceScaleFactor: 1,
                mobile: vp.mobile
            });
            await sleep(160);
            const overflow = await cdp.evaluate('document.documentElement.scrollWidth - window.innerWidth');
            assert.ok(overflow <= 2, `Expected no horizontal overflow at ${vp.width}x${vp.height}, got ${overflow}px`);
        }
        // Verify AI chat bottom-sheet & input bar fit cleanly on 320x640 small mobile
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: true });
        await sleep(150);
        const mobileChatOverflow = await cdp.evaluate(`(() => {
            const win = document.getElementById('ai-chat-window');
            win?.classList.add('active');
            const bar = document.querySelector('.ai-chat-input-bar');
            const rect = bar ? bar.getBoundingClientRect() : null;
            win?.classList.remove('active');
            return {
                docOverflow: document.documentElement.scrollWidth - window.innerWidth,
                barRight: rect ? Math.round(rect.right) : 0,
                innerWidth: window.innerWidth
            };
        })()`);
        assert.ok(mobileChatOverflow.docOverflow <= 2);
        assert.ok(mobileChatOverflow.barRight <= mobileChatOverflow.innerWidth + 2);
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
        await sleep(200);
    });

    await t.test('Java Code Workspace: Fullscreen enter/exit, Escape key, scroll lock & resize', async () => {
        const enterState = await cdp.evaluate(`(() => {
            window.scrollTo(0, 120);
            document.getElementById('tab-term-code')?.click();
            const editor = document.getElementById('java-editor');
            if (editor) editor.value = 'public class Main { public static void main(String[] a) { System.out.println("FS"); } }';
            editor?.dispatchEvent(new Event('input'));
            const btn = document.getElementById('btn-java-fullscreen');
            btn?.click();
            const card = document.getElementById('java-terminal-card');
            const rect = card?.getBoundingClientRect();
            return {
                hasBtn: Boolean(btn),
                pressed: btn?.getAttribute('aria-pressed'),
                hasClass: card?.classList.contains('java-workspace-fullscreen'),
                bodyLocked: getComputedStyle(document.body).overflow === 'hidden',
                width: rect ? Math.round(rect.width) : 0,
                height: rect ? Math.round(rect.height) : 0,
                codePreserved: editor?.value.includes('"FS"')
            };
        })()`);
        assert.equal(enterState.hasBtn, true);
        assert.equal(enterState.pressed, 'true');
        assert.equal(enterState.hasClass, true);
        assert.equal(enterState.bodyLocked, true);
        assert.ok(enterState.width >= 1300 && enterState.height >= 700, `Expected expanded fullscreen size, got ${enterState.width}x${enterState.height}`);
        assert.equal(enterState.codePreserved, true);

        // Resize to mobile while in fullscreen and verify responsive fit
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 700, deviceScaleFactor: 1, mobile: true });
        await sleep(150);
        const mobileFs = await cdp.evaluate(`(() => {
            const card = document.getElementById('java-terminal-card');
            const rect = card?.getBoundingClientRect();
            return {
                width: rect ? Math.round(rect.width) : 0,
                height: rect ? Math.round(rect.height) : 0,
                overflow: document.documentElement.scrollWidth - window.innerWidth
            };
        })()`);
        assert.ok(mobileFs.width <= 375 && mobileFs.height >= 650);
        assert.ok(mobileFs.overflow <= 2);

        // Exit via Escape key and verify scroll restoration + code preservation
        const exitState = await cdp.evaluate(`(() => {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            const btn = document.getElementById('btn-java-fullscreen');
            const card = document.getElementById('java-terminal-card');
            const editor = document.getElementById('java-editor');
            return {
                pressed: btn?.getAttribute('aria-pressed'),
                hasClass: card?.classList.contains('java-workspace-fullscreen'),
                bodyLocked: document.body.classList.contains('java-fullscreen-active'),
                codePreserved: editor?.value.includes('"FS"')
            };
        })()`);
        assert.equal(exitState.pressed, 'false');
        assert.equal(exitState.hasClass, false);
        assert.equal(exitState.bodyLocked, false);
        assert.equal(exitState.codePreserved, true);

        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
        await cdp.evaluate(`(() => { document.getElementById('tab-term-cli')?.click(); window.scrollTo(0, 0); })()`);
        await sleep(150);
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

    await t.test('Ask Yogi AI: open, send, multi-turn history, 429 retry, no key leak, close', async () => {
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

    await t.test('Chat UI 2.0: SSE stream, Markdown XSS safety, Copy, Stop, Regenerate, Sidebar & Robot states', async () => {
        await cdp.evaluate("document.getElementById('ai-launcher-btn').click()");
        await sleep(150);

        // 1. SSE Streaming + Rich Markdown (table + code block + escaped XSS)
        await cdp.evaluate(`(() => {
            const input = document.getElementById('ai-input-field');
            input.value = 'STREAM_TEST';
            document.getElementById('ai-send-btn').click();
        })()`);
        await sleep(450);

        const streamCheck = await cdp.evaluate(`(() => {
            const msgs = document.getElementById('ai-chat-messages');
            return {
                hasTable: Boolean(msgs.querySelector('.ai-md-table')),
                hasCode: Boolean(msgs.querySelector('.ai-code-block')),
                hasCopyCode: Boolean(msgs.querySelector('.ai-copy-code-btn')),
                hasCopyMsg: Boolean(msgs.querySelector('.ai-copy-msg-btn')),
                hasRegen: Boolean(msgs.querySelector('.ai-regen-btn')),
                xssExecuted: Boolean(window.__xss),
                scriptTagsInChat: msgs.querySelectorAll('script').length,
                robotState: document.getElementById('ai-robot-stage')?.getAttribute('data-robot-state')
            };
        })()`);
        assert.equal(streamCheck.hasTable, true);
        assert.equal(streamCheck.hasCode, true);
        assert.equal(streamCheck.hasCopyCode, true);
        assert.equal(streamCheck.hasCopyMsg, true);
        assert.equal(streamCheck.hasRegen, true);
        assert.equal(streamCheck.xssExecuted, false);
        assert.equal(streamCheck.scriptTagsInChat, 0);
        assert.equal(streamCheck.robotState, 'idle');

        // 2. Regenerate Response
        const reqsBeforeRegen = mock.chatRequests.length;
        await cdp.evaluate("document.querySelector('.ai-regen-btn').click()");
        await sleep(350);
        assert.ok(mock.chatRequests.length > reqsBeforeRegen, 'Regenerate must re-submit last user message');

        // 3. Stop Generation on slow SSE stream
        await cdp.evaluate(`(() => {
            const input = document.getElementById('ai-input-field');
            input.value = 'STREAM_SLOW';
            document.getElementById('ai-send-btn').click();
        })()`);
        await sleep(150);
        const stopWorked = await cdp.evaluate(`(() => {
            const stopBtn = document.getElementById('ai-stop-btn');
            if (!stopBtn || stopBtn.hidden) return false;
            stopBtn.click();
            return true;
        })()`);
        assert.equal(stopWorked, true, 'Stop button must be visible during streaming and clickable');
        await sleep(200);

        // 4. Phase 4 Attachment Preview, Removal & Upload Send
        const attachUi = await cdp.evaluate(`(async () => {
            const input = document.getElementById('ai-file-input');
            const dt = new DataTransfer();
            dt.items.add(new File(['hello world'], 'notes.txt', { type: 'text/plain' }));
            input.files = dt.files;
            input.dispatchEvent(new Event('change', { bubbles: true }));
            await new Promise(r => setTimeout(r, 80));
            const previewVisibleAfterAdd = !document.getElementById('ai-attachment-preview').hidden;
            const chipName = document.querySelector('.ai-attach-name')?.textContent || '';
            document.querySelector('.ai-attach-remove')?.click();
            const previewHiddenAfterRemove = document.getElementById('ai-attachment-preview').hidden;

            // Re-attach and send
            const dt2 = new DataTransfer();
            dt2.items.add(new File(['sample doc'], 'report.txt', { type: 'text/plain' }));
            input.files = dt2.files;
            input.dispatchEvent(new Event('change', { bubbles: true }));
            await new Promise(r => setTimeout(r, 80));
            document.getElementById('ai-input-field').value = 'STREAM_TEST';
            document.getElementById('ai-send-btn').click();
            return { previewVisibleAfterAdd, chipName, previewHiddenAfterRemove };
        })()`);
        assert.equal(attachUi.previewVisibleAfterAdd, true);
        assert.equal(attachUi.chipName, 'notes.txt');
        assert.equal(attachUi.previewHiddenAfterRemove, true);
        await sleep(400);
        const lastReqWithAttach = mock.chatRequests[mock.chatRequests.length - 1];
        assert.equal(Array.isArray(lastReqWithAttach.attachments), true);
        assert.equal(lastReqWithAttach.attachments[0].name, 'report.txt');

        // 5. Phase 5 Safe Action Card, Confirmation & Cancellation + Module Validation
        await cdp.evaluate(`(() => {
            const input = document.getElementById('ai-input-field');
            input.value = 'ACTION_CONFIRM_TEST';
            document.getElementById('ai-send-btn').click();
        })()`);
        await sleep(400);
        const actionCheck = await cdp.evaluate(`(async () => {
            const mod = await import('/js/modules/ai-actions.js');
            const invalidTool = mod.validateSafeAction({ type: 'EXEC_SHELL', cmd: 'whoami' });
            const invalidUrl = mod.validateSafeAction({ type: 'OPEN_EXTERNAL_PROFILE', platform: 'https://evil.com' });
            const needsConfirm = mod.requiresActionConfirmation({ type: 'OPEN_EXTERNAL_PROFILE', platform: 'github' });
            const noConfirm = mod.requiresActionConfirmation({ type: 'NAVIGATE_SECTION', target: 'projects' });
            const card = document.querySelector('.ai-action-card.pending_confirm');
            const hasConfirmBtn = Boolean(card?.querySelector('.ai-action-confirm-btn'));
            const cancelBtn = card?.querySelector('.ai-action-cancel-btn');
            if (cancelBtn) cancelBtn.click();
            const isCancelled = document.querySelector('.ai-action-card.cancelled') !== null;
            return {
                invalidToolValid: invalidTool.valid,
                invalidUrlValid: invalidUrl.valid,
                needsConfirm,
                noConfirm,
                hasConfirmBtn,
                isCancelled
            };
        })()`);
        assert.equal(actionCheck.invalidToolValid, false);
        assert.equal(actionCheck.invalidUrlValid, false);
        assert.equal(actionCheck.needsConfirm, true);
        assert.equal(actionCheck.noConfirm, false);
        assert.equal(actionCheck.hasConfirmBtn, true);
        assert.equal(actionCheck.isCancelled, true);

        // 6. Sidebar, New Chat, Expand & Switch
        const uiState = await cdp.evaluate(`(() => {
            document.getElementById('ai-sidebar-toggle').click();
            document.getElementById('ai-expand-btn').click();
            const beforeCount = document.querySelectorAll('#ai-conv-list .ai-conv-item').length;
            document.getElementById('ai-new-chat-btn').click();
            const afterCount = document.querySelectorAll('#ai-conv-list .ai-conv-item').length;
            return {
                sidebarOpen: document.getElementById('ai-chat-window').classList.contains('sidebar-open'),
                expanded: document.getElementById('ai-chat-window').classList.contains('expanded'),
                beforeCount,
                afterCount
            };
        })()`);
        assert.equal(uiState.sidebarOpen, true);
        assert.equal(uiState.expanded, true);
        assert.equal(uiState.afterCount, uiState.beforeCount + 1);

        // 7. Phase 6: localStorage Persistence, Reload Restore, Isolation, Security, Corrupted JSON, Quota, Clear All
        const storageCheck = await cdp.evaluate(`(async () => {
            const mod = await import('/js/modules/ai-assistant.js');
            const memText = document.getElementById('ai-memory-indicator')?.textContent || '';
            const rawSaved = localStorage.getItem('yogesh_ai_conversations_v1') || '';

            // Corrupted JSON recovery
            const badStorage = { getItem: () => '{corrupt-json', setItem: () => {}, removeItem: () => {} };
            const corruptRes = mod.loadConversationsFromStorage(badStorage);

            // QuotaExceededError fallback (keeps most recent 3)
            let quotaAttempts = 0;
            let savedQuotaLen = 0;
            const quotaStorage = {
                setItem(k, v) {
                    quotaAttempts++;
                    if (quotaAttempts === 1 && k === 'yogesh_ai_conversations_v1') throw new Error('QuotaExceededError');
                    if (k === 'yogesh_ai_conversations_v1') savedQuotaLen = JSON.parse(v).length;
                }
            };
            const manyConvs = Array.from({ length: 6 }, (_, i) => ({
                id: 'c' + i,
                title: 'Chat ' + i,
                messages: [
                    { role: 'user', text: 'Dup msg', attachments: [{ name: 'a.txt', mimeType: 'text/plain', size: 10, data: 'SECRET_B64', previewUrl: 'data:text/plain;base64,SECRET_B64' }] },
                    { role: 'user', text: 'Dup msg' },
                    { role: 'assistant', text: 'Reply', actionState: { action: { type: 'SCROLL_TO_TOP' } } }
                ]
            }));
            const quotaOk = mod.saveConversationsToStorage(manyConvs, 'c0', quotaStorage);

            return {
                memText,
                hasSaved: rawSaved.length > 10,
                noBase64Saved: !rawSaved.includes('base64,') && !rawSaved.includes('actionState'),
                corruptOk: corruptRes.ok === false && corruptRes.conversations.length === 0,
                quotaOk,
                savedQuotaLen
            };
        })()`);
        assert.match(storageCheck.memText, /Local Memory: Active/);
        assert.equal(storageCheck.hasSaved, true);
        assert.equal(storageCheck.noBase64Saved, true);
        assert.equal(storageCheck.corruptOk, true);
        assert.equal(storageCheck.quotaOk, true);
        assert.equal(storageCheck.savedQuotaLen, 3);

        // Reload page and confirm conversations are restored from localStorage
        await cdp.send('Page.reload', { ignoreCache: true });
        await sleep(1400);
        const restored = await cdp.evaluate(`(() => {
            document.getElementById('ai-launcher-btn').click();
            document.getElementById('ai-sidebar-toggle').click();
            const convCount = document.querySelectorAll('#ai-conv-list .ai-conv-item').length;
            // Clear All with confirmation
            document.getElementById('ai-clear-all-btn').click();
            const confirmVisible = !document.getElementById('ai-clear-confirm-bar').hidden;
            document.getElementById('ai-clear-yes-btn').click();
            const afterClearCount = document.querySelectorAll('#ai-conv-list .ai-conv-item').length;
            return { convCount, confirmVisible, afterClearCount };
        })()`);
        assert.ok(restored.convCount >= 2, 'Restored conversations must survive page reload');
        assert.equal(restored.confirmVisible, true);
        assert.equal(restored.afterClearCount, 1);

        // 8. Phase 7: Voice Input & Output (stripMarkdownForSpeech, Mic states, TTS Speak/Stop & overlap prevention)
        const reqCountBeforeVoice = mock.chatRequests.length;
        const voiceCheck = await cdp.evaluate(`(async () => {
            const mod = await import('/js/modules/ai-assistant.js');
            const cleanedSpeech = mod.stripMarkdownForSpeech('### Hello **Yogesh**! See [Docs](https://ai.google.dev) [1]\\n\`\`\`js\\nconsole.log(1);\\n\`\`\`');

            // Test unsupported SpeechRecognition graceful message
            const micBtn = document.getElementById('ai-mic-btn');
            const hadNative = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
            let unsupportedStatus = '';
            if (!hadNative) {
                micBtn.click();
                unsupportedStatus = document.querySelector('.ai-status-text')?.textContent || '';
            }

            // Mock SpeechRecognition & speechSynthesis to test full flow deterministically
            let lastRec = null;
            window.SpeechRecognition = class MockRecognition {
                constructor() { lastRec = this; }
                start() {}
                stop() { if (this.onend) this.onend(); }
            };
            // Re-init would bind new ctor; instead test stripMarkdownForSpeech + speechSynthesis Speak/Stop on a bot message
            let cancelCalls = 0;
            let spokenText = '';
            const origSynth = window.speechSynthesis;
            Object.defineProperty(window, 'speechSynthesis', {
                configurable: true,
                value: {
                    cancel() { cancelCalls++; },
                    speak(u) { spokenText = u.text; if (u.onend) setTimeout(() => u.onend(), 60); }
                }
            });

            // Send a message to get a bot bubble with .ai-speak-btn
            document.getElementById('ai-input-field').value = 'STREAM_TEST';
            document.getElementById('ai-send-btn').click();
            await new Promise(r => setTimeout(r, 350));

            const speakBtn = document.querySelector('.ai-speak-btn');
            speakBtn?.click();
            const robotSpeaking = document.getElementById('ai-robot-stage')?.getAttribute('data-robot-state');
            speakBtn?.click(); // Stop speaking
            const robotIdleAfterStop = document.getElementById('ai-robot-stage')?.getAttribute('data-robot-state');
            // Rapid Speak -> Stop -> Speak safety check
            speakBtn?.click();
            speakBtn?.click();
            const robotIdleAfterRapid = document.getElementById('ai-robot-stage')?.getAttribute('data-robot-state');

            Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: origSynth });
            delete window.SpeechRecognition;

            return {
                cleanedSpeech,
                unsupportedOk: hadNative || unsupportedStatus.includes('not supported'),
                hasSpeakBtn: Boolean(speakBtn),
                cancelCalls,
                spokenHasNoCode: spokenText.includes('code snippet omitted') && !spokenText.includes('console.log'),
                robotSpeaking,
                robotIdleAfterStop,
                robotIdleAfterRapid
            };
        })()`);
        assert.equal(voiceCheck.cleanedSpeech.includes('Hello Yogesh!'), true);
        assert.equal(voiceCheck.cleanedSpeech.includes('https://'), false);
        assert.equal(voiceCheck.cleanedSpeech.includes('code snippet omitted'), true);
        assert.equal(voiceCheck.unsupportedOk, true);
        assert.equal(voiceCheck.hasSpeakBtn, true);
        assert.ok(voiceCheck.cancelCalls >= 2, 'Speech synthesis must cancel overlapping/stopped sessions');
        assert.equal(voiceCheck.robotSpeaking, 'speaking');
        assert.equal(voiceCheck.robotIdleAfterStop, 'idle');
        assert.equal(voiceCheck.robotIdleAfterRapid, 'idle');
        assert.equal(mock.chatRequests.length, reqCountBeforeVoice + 1, 'Only explicit STREAM_TEST send should hit /api/chat');

        // Clean up UI state
        await cdp.evaluate(`(() => {
            document.getElementById('ai-expand-btn').click();
            document.getElementById('ai-sidebar-toggle').click();
            document.getElementById('ai-close-btn').click();
        })()`);
        await sleep(150);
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
