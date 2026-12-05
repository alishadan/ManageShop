// Renders every diagram in diagrams.html to an SVG file in svg/.
//
// Usage:  node render.mjs
//
// It starts a tiny local HTTP server, opens diagrams.html?save=1 in headless
// Edge or Chrome, waits until the page reports that all diagrams are drawn,
// and saves the SVGs the page posts back.
//
// Run `node build.mjs` first if you changed a .mmd file, so diagrams.html is
// up to date.

import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile, writeFile, mkdir, rm, mkdtemp, readdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const root = path.dirname(fileURLToPath(import.meta.url));
const svgDir = path.join(root, 'svg');
const httpPort = 8137;
const cdpPort = 9333;

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
};

const saved = new Map();

const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${httpPort}`);

    if (req.method === 'POST' && url.pathname === '/save') {
        const name = url.searchParams.get('name') ?? '';
        if (!/^[a-z0-9-]+$/i.test(name)) {
            console.error(`  ! rejected name: ${name}`);
            res.writeHead(400);
            res.end('bad diagram name');
            return;
        }

        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const body = Buffer.concat(chunks).toString('utf8');

        if (!body.includes('<svg')) {
            console.error(`  ! ${name}: posted body is not an svg (${body.length} chars)`);
            res.writeHead(400);
            res.end('not an svg');
            return;
        }

        await mkdir(svgDir, { recursive: true });
        await writeFile(path.join(svgDir, `${name}.svg`), body, 'utf8');
        saved.set(name, body.length);
        console.log(`  + ${name} (${body.length} chars)`);

        res.writeHead(204);
        res.end();
        return;
    }

    const relative = url.pathname === '/' ? 'diagrams.html' : url.pathname.slice(1);
    const file = path.join(root, path.normalize(relative));
    if (file !== root && !file.startsWith(root + path.sep)) {
        res.writeHead(403);
        res.end('forbidden');
        return;
    }

    try {
        const data = await readFile(file);
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' });
        res.end(data);
    } catch {
        res.writeHead(404);
        res.end('not found');
    }
});

const browsers = [
    process.env.BROWSER,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    `${process.env.LOCALAPPDATA ?? ''}\\Google\\Chrome\\Application\\chrome.exe`,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

const browser = browsers.find((candidate) => existsSync(candidate));
if (!browser) {
    console.error('No Edge/Chrome found. Set BROWSER to the browser executable.');
    process.exit(1);
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForJson(pathname) {
    for (let attempt = 0; attempt < 100; attempt += 1) {
        try {
            const response = await fetch(`http://127.0.0.1:${cdpPort}${pathname}`);
            if (response.ok) return response.json();
        } catch {
            // browser is still starting
        }
        await delay(200);
    }
    throw new Error('browser did not expose the debugging port');
}

async function connect(webSocketUrl) {
    const socket = new WebSocket(webSocketUrl);
    await new Promise((resolve, reject) => {
        socket.addEventListener('open', resolve, { once: true });
        socket.addEventListener('error', () => reject(new Error('cdp connection failed')), { once: true });
    });

    let nextId = 1;
    const pending = new Map();

    socket.addEventListener('message', (event) => {
        const message = JSON.parse(event.data);
        if (!message.id || !pending.has(message.id)) return;
        const { resolve, reject } = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
    });

    const send = (method, params = {}) =>
        new Promise((resolve, reject) => {
            const id = nextId;
            nextId += 1;
            pending.set(id, { resolve, reject });
            socket.send(JSON.stringify({ id, method, params }));
        });

    return { socket, send };
}

await mkdir(svgDir, { recursive: true });
await new Promise((resolve) => server.listen(httpPort, '127.0.0.1', resolve));

const profile = await mkdtemp(path.join(tmpdir(), 'editshop-render-'));
const child = spawn(browser, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    `--user-data-dir=${profile}`,
    `--remote-debugging-port=${cdpPort}`,
    `http://127.0.0.1:${httpPort}/diagrams.html?save=1`,
], { stdio: 'ignore' });

let exitCode = 0;

try {
    await waitForJson('/json/version');
    const targets = await waitForJson('/json/list');
    const page = targets.find((target) => target.type === 'page');
    if (!page) throw new Error('no page target in the browser');

    const { socket, send } = await connect(page.webSocketDebuggerUrl);
    await send('Runtime.enable');

    const deadline = Date.now() + 120_000;
    let state = { rendered: false, saved: null };

    // The page sets __rendered after drawing and __saved after the last POST,
    // so __saved is the signal that every SVG has been handed back.
    while (Date.now() < deadline) {
        const result = await send('Runtime.evaluate', {
            expression: `JSON.stringify({
                rendered: Boolean(window.__rendered),
                saved: window.__saved ?? null,
                errors: window.__errors ?? null
            })`,
            returnByValue: true,
        });

        state = JSON.parse(result.result.value ?? '{}');
        if (state.saved !== null) break;
        await delay(300);
    }

    if (state.saved === null) throw new Error('diagrams did not finish rendering');
    console.log(`Page reported: ${state.saved}`);
    if (state.errors && state.errors.length > 0) {
        console.error('Mermaid errors:');
        for (const error of state.errors) console.error(`  - ${error}`);
        exitCode = 1;
    }

    const sources = (await readdir(root)).filter((file) => file.endsWith('.mmd'));
    const missing = sources
        .map((file) => file.replace(/\.mmd$/, ''))
        .filter((name) => !saved.has(name));

    console.log(`Rendered ${saved.size} of ${sources.length} diagrams into svg/.`);
    if (missing.length > 0) {
        console.error(`Missing: ${missing.join(', ')}`);
        exitCode = 1;
    }

    socket.close();
} catch (error) {
    console.error(error.message);
    exitCode = 1;
} finally {
    child.kill();
    await new Promise((resolve) => server.close(resolve));
    await delay(300);
    await rm(profile, { recursive: true, force: true }).catch(() => {});
}

process.exit(exitCode);
