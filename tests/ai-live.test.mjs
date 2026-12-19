import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import chatHandler from '../api/chat.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_LOCAL_PATH = path.join(ROOT_DIR, '.env.local');

function parseEnvFile(raw) {
    const out = {};
    for (const line of String(raw || '').split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eq = trimmed.indexOf('=');
        if (eq === -1) continue;
        const key = trimmed.slice(0, eq).trim();
        let val = trimmed.slice(eq + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
        }
        out[key] = val;
    }
    return out;
}

const isLiveEnabled = process.env.LIVE_AI_TEST === '1' || process.env.LIVE_AI_TEST === 'true';

test('Live Gemini smoke test (opt-in via LIVE_AI_TEST=1)', { skip: !isLiveEnabled }, async () => {
    try {
        const raw = await fs.readFile(ENV_LOCAL_PATH, 'utf8');
        const parsed = parseEnvFile(raw);
        for (const [k, v] of Object.entries(parsed)) {
            if (!process.env[k]) process.env[k] = v;
        }
    } catch {
        // Rely on existing process.env
    }

    assert.ok(process.env.GEMINI_API_KEY, 'GEMINI_API_KEY must be configured in .env.local or env');

    let statusCode = 200;
    let body = null;
    const req = {
        method: 'POST',
        headers: { 'x-forwarded-for': '127.0.0.1' },
        body: {
            message: 'What is Java? Answer in one short sentence.',
            history: []
        }
    };
    const res = {
        setHeader() {},
        status(code) {
            statusCode = code;
            return this;
        },
        json(payload) {
            body = payload;
            return this;
        },
        end() {
            return this;
        }
    };

    await chatHandler(req, res);

    assert.equal(statusCode, 200, `Expected 200 from live Gemini /api/chat, got ${statusCode}: ${JSON.stringify(body)}`);
    assert.ok(body && typeof body.reply === 'string' && body.reply.trim().length > 10, 'Expected non-empty LLM reply');
    assert.equal(body.provider, 'gemini');
    assert.ok(body.model, 'Expected model name in response');
    assert.ok(!body.reply.includes(process.env.GEMINI_API_KEY), 'API key must never appear in reply');
});
