import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const script = path.resolve('scripts/generate-service-worker.mjs');
const origin = 'https://example.com';
let directory = '';
let source = '';

beforeAll(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'service-worker-'));
  const files = {
    'index.html': '<script src="/_astro/entry.a1.js"></script><link href="/_astro/site.b2.css">',
    'articles/post.html': '<script src="/_astro/article.c3.js"></script>',
    '_astro/entry.a1.js': 'import"./chunk.d4.js";',
    '_astro/chunk.d4.js': '',
    '_astro/site.b2.css': '',
    '_astro/article.c3.js': '',
    'favicon.ico': '',
    'healthz': ''
  };
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(directory, 'dist', name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, content);
  }
  execFileSync(process.execPath, [script], { cwd: directory, stdio: 'ignore' });
  source = await fs.readFile(path.join(directory, 'dist/service-worker.js'), 'utf8');
});

afterAll(() => fs.rm(directory, { recursive: true, force: true }));

/** Service Workerを偽のキャッシュとネットワークで動かす */
function load() {
  /** @type {Map<string, Map<string, Response>>} */
  const stores = new Map();
  /** @type {Record<string, (event: any) => void>} */
  const listeners = {};
  /** @param {string | { url: string }} request */
  const key = (request) => new URL(typeof request === 'string' ? request : request.url, origin).href;
  /** @param {string} name */
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const entries = /** @type {Map<string, Response>} */ (stores.get(name));
    return {
      match: async (/** @type {{ url: string }} */ request) => entries.get(key(request))?.clone(),
      put: async (/** @type {{ url: string }} */ request, /** @type {Response} */ response) => void entries.set(key(request), response)
    };
  };
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (/** @type {string} */ name) => stores.delete(name),
    match: async (/** @type {{ url: string }} */ request) => [...stores.values()].map((entries) => entries.get(key(request))).find(Boolean)?.clone()
  };
  const fetch = vi.fn();
  const self = {
    location: { origin },
    clients: { claim: async () => {} },
    addEventListener: (/** @type {string} */ type, /** @type {(event: any) => void} */ listener) => { listeners[type] = listener; }
  };
  vm.runInNewContext(source, { self, caches, fetch, URL });

  /** @param {string} pathname */
  const request = (pathname) => ({ url: origin + pathname, method: 'GET', mode: 'same-origin', cache: 'default', headers: new Headers() });
  /** @param {string} pathname */
  const respond = (pathname) => {
    /** @type {Promise<Response> | undefined} */
    let response;
    listeners.fetch?.({ request: request(pathname), respondWith: (/** @type {Promise<Response>} */ value) => { response = value; } });
    return /** @type {Promise<Response>} */ (response);
  };
  return { stores, listeners, fetch, respond, open };
}

describe('generate-service-worker', () => {
  it('トップページの表示に必要なファイルだけを事前キャッシュする', () => {
    const precache = JSON.parse(String(source.match(/const PRECACHE = (.*);/)?.[1]));
    expect(precache).toEqual(['/', '/favicon.ico', '/_astro/chunk.d4.js', '/_astro/entry.a1.js', '/_astro/site.b2.css']);
  });

  it('生成スクリプトが変わると、配信ファイルが同じでも版が変わる', async () => {
    const modified = path.join(directory, 'modified.mjs');
    await fs.writeFile(modified, `${await fs.readFile(script, 'utf8')}\n// changed\n`);
    const version = () => fs.readFile(path.join(directory, 'dist/service-worker.js'), 'utf8')
      .then((text) => text.match(/const CACHE = '(.*)';/)?.[1]);
    const before = await version();
    execFileSync(process.execPath, [modified], { cwd: directory, stdio: 'ignore' });
    expect(await version()).not.toBe(before);
  });

  it('ページはネットワークを優先し、オフラインのときだけキャッシュを返す', async () => {
    const worker = load();
    worker.fetch.mockImplementation(async () => new Response('old'));
    await (await worker.respond('/articles/post')).text();
    worker.fetch.mockImplementation(async () => new Response('new'));
    expect(await (await worker.respond('/articles/post')).text()).toBe('new');
    expect(worker.fetch).toHaveBeenLastCalledWith(expect.anything(), { cache: 'no-cache' });
    worker.fetch.mockRejectedValue(new TypeError('offline'));
    expect(await (await worker.respond('/articles/post')).text()).toBe('new');
  });

  it('ハッシュ付きのファイルはキャッシュを優先する', async () => {
    const worker = load();
    worker.fetch.mockImplementation(async () => new Response('asset'));
    await worker.respond('/_astro/article.c3.js');
    await worker.respond('/_astro/article.c3.js');
    expect(worker.fetch).toHaveBeenCalledTimes(1);
  });

  it('/healthzには関与しない', () => {
    expect(load().respond('/healthz')).toBeUndefined();
  });

  it('有効化するときに以前の版のキャッシュを削除する', async () => {
    const worker = load();
    const current = String(source.match(/const CACHE = '(.*)';/)?.[1]);
    for (const name of ['cache-old', 'offline-old', current]) await worker.open(name);
    let done;
    worker.listeners.activate?.({ waitUntil: (/** @type {Promise<void>} */ promise) => { done = promise; } });
    await done;
    expect([...worker.stores.keys()]).toEqual([current]);
  });
});
