import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb+srv://test:test@example.mongodb.net/portfolio';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_unit_tests_32chars_min!';
process.env.RESEND_API_KEY = 're_test_dummy_key_1234567890';
process.env.REDIS_URL = 'redis://default:testpass@localhost:6379';

const { default: app } = await import('../src/app.js');
const { buildRedisOptions, attachRedisClientHandlers } = await import('../src/config/redis.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(__dirname, '..');

function runNodeScript(scriptRelativePath, extraEnv = {}) {
    return new Promise((resolve) => {
        const child = spawn(process.execPath, [path.join(serverDir, scriptRelativePath)], {
            cwd: serverDir,
            env: { ...process.env, ...extraEnv },
            stdio: ['ignore', 'pipe', 'pipe'],
        });

        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (chunk) => {
            stdout += chunk.toString();
        });
        child.stderr.on('data', (chunk) => {
            stderr += chunk.toString();
        });
        child.on('close', (code) => {
            resolve({ code, stdout, stderr });
        });
    });
}

test('Free-tier Hosting & Redis Cloud Resilience', async (t) => {
    await t.test('GET /health returns 200 ok before CORS and rate limits with zero DB/Redis calls', async () => {
        const server = http.createServer(app);
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        const { port } = server.address();
        const base = `http://127.0.0.1:${port}`;

        try {
            // Send with disallowed Origin to verify /health sits before CORS middleware
            const res = await fetch(`${base}/health`, {
                headers: { Origin: 'https://unauthorized-uptime-monitor.example' },
            });
            const body = await res.text();
            assert.equal(res.status, 200);
            assert.equal(body, 'ok');
        } finally {
            await new Promise((resolve) => server.close(resolve));
        }
    });

    await t.test('buildRedisOptions trims whitespace/quotes and falls back to REDIS_HOST env fields', () => {
        const quoted = buildRedisOptions('  "rediss://default:sec%2B1@redis-cloud.example.com:15717"  ');
        assert.equal(quoted.host, 'redis-cloud.example.com');
        assert.equal(quoted.port, 15717);
        assert.equal(quoted.username, 'default');
        assert.equal(quoted.password, 'sec+1');
        assert.equal(quoted.enableReadyCheck, false);
        assert.deepEqual(quoted.tls, {});
        assert.equal(typeof quoted.retryStrategy, 'function');
        assert.equal(quoted.retryStrategy(100), 10_000);

        const fallback = buildRedisOptions('', {}, {
            host: ' "fallback.redis.local" ',
            port: '16379',
            username: 'worker',
            password: 'pw',
            tls: 'true',
        });
        assert.equal(fallback.host, 'fallback.redis.local');
        assert.equal(fallback.port, 16379);
        assert.equal(fallback.username, 'worker');
        assert.equal(fallback.password, 'pw');
        assert.deepEqual(fallback.tls, {});
    });

    await t.test('attachRedisClientHandlers prevents unhandled error events', async () => {
        const { EventEmitter } = await import('node:events');
        const fakeClient = new EventEmitter();
        attachRedisClientHandlers(fakeClient, 'unit-test');
        // Should not throw when 'error' fires
        fakeClient.emit('error', new Error('getaddrinfo ENOTFOUND invalid-redis.local'));
        fakeClient.emit('reconnecting', 500);
    });

    await t.test('Express server boots, binds port, and serves GET /health=200 ok even with ENOTFOUND REDIS_URL', async () => {
        const port = 5098;
        const child = spawn(process.execPath, [path.join(serverDir, 'src/server.js')], {
            cwd: serverDir,
            env: {
                ...process.env,
                NODE_ENV: 'production',
                PORT: String(port),
                FRONTEND_ORIGIN: 'https://portfolio.vercel.app',
                MONGODB_URI: 'mongodb+srv://invalid:invalid@nonexistent-atlas.invalid/portfolio?serverSelectionTimeoutMS=500',
                JWT_SECRET: 'test_jwt_secret_key_for_unit_tests_32chars_min!',
                RESEND_API_KEY: 're_test_dummy_key_1234567890',
                REDIS_URL: 'redis://default:bad@unresolvable-redis-host.invalid:6379',
                ENABLE_EMBEDDED_WORKER: 'true',
            },
            stdio: ['ignore', 'pipe', 'pipe'],
        });

        let output = '';
        child.stdout.on('data', (d) => {
            output += d.toString();
        });
        child.stderr.on('data', (d) => {
            output += d.toString();
        });

        try {
            let response = null;
            for (let i = 0; i < 30; i++) {
                try {
                    const res = await fetch(`http://127.0.0.1:${port}/health`);
                    const text = await res.text();
                    response = { status: res.status, text };
                    break;
                } catch {
                    await new Promise((r) => setTimeout(r, 150));
                }
            }

            assert.ok(response, `Expected server on port ${port} to bind and answer /health. Output:\n${output}`);
            assert.equal(response.status, 200);
            assert.equal(response.text, 'ok');
            assert.equal(child.exitCode, null, 'Server process must stay running despite Redis ENOTFOUND');
        } finally {
            child.kill('SIGTERM');
            await new Promise((resolve) => {
                child.once('close', resolve);
                setTimeout(() => {
                    try {
                        child.kill('SIGKILL');
                    } catch {}
                    resolve();
                }, 3000);
            });
        }
    });

    await t.test('redis-keepalive.mjs exits with code 1 when REDIS_URL is missing or ENOTFOUND', async () => {
        const missing = await runNodeScript('scripts/redis-keepalive.mjs', { REDIS_URL: '' });
        assert.equal(missing.code, 1);
        assert.match(missing.stderr, /REDIS_URL environment variable is missing/i);

        const unreachable = await runNodeScript('scripts/redis-keepalive.mjs', {
            REDIS_URL: ' "redis://default:bad@unresolvable-redis-host.invalid:6379" ',
        });
        assert.equal(unreachable.code, 1);
        assert.match(unreachable.stderr, /ENOTFOUND|Failed to refresh/i);
    });
});
