import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const outputDir = path.resolve('dist');
const workerPath = path.join(outputDir, 'service-worker.js');

/** @param {string} directory @param {string} [relative] @returns {Promise<string[]>} */
async function listFiles(directory, relative = '') {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const childRelative = path.posix.join(relative, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listFiles(path.join(directory, entry.name), childRelative));
    } else if (childRelative !== 'service-worker.js') {
      files.push(`/${childRelative}`);
    }
  }
  return files;
}

const outputFiles = await listFiles(outputDir);
const available = new Set(outputFiles);

// 事前に保存するのはトップページの表示に必要なファイルだけ。全ページを対象にすると、デプロイのたびに全件を取り直すことになる
const assets = new Set();
const queue = ['/index.html'];
for (let file = queue.pop(); file; file = queue.pop()) {
  const text = await fs.readFile(path.join(outputDir, file), 'utf8');
  const references = [...text.matchAll(/\/_astro\/[^"'`()\s?#]+\.(?:js|css)/g)].map(([url]) => url);
  // JSのチャンク同士は相対パスで読み込む
  if (file.endsWith('.js')) {
    for (const match of text.matchAll(/["'`](\.\.?\/[^"'`\s]+\.(?:js|css))["'`]/g)) {
      references.push(path.posix.join(path.posix.dirname(file), String(match[1])));
    }
  }
  for (const url of references) {
    if (!available.has(url) || assets.has(url)) continue;
    assets.add(url);
    if (url.endsWith('.js')) queue.push(url);
  }
}
const precacheFiles = [
  '/',
  ...['/favicon.ico', '/manifest.json'].filter((file) => available.has(file)),
  ...[...assets].sort()
];
// パスだけでは本文の更新を検出できず、Service Worker が更新されず古いキャッシュが残る
const hash = createHash('sha256');
// 配信ファイルが同じでもService Workerの処理が変われば版を変える。同じ版のままだと以前のキャッシュが削除されない
hash.update(await fs.readFile(fileURLToPath(import.meta.url)));
for (const file of [...outputFiles].sort()) {
  hash.update(file).update('\0').update(await fs.readFile(path.join(outputDir, file)));
}
const version = hash.digest('hex').slice(0, 12);
const precache = JSON.stringify(precacheFiles);
const source = `
const CACHE = 'cache-${version}';
const RUNTIME = 'offline-${version}';
const PRECACHE = ${precache};
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.all(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' }))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then(async (keys) => {
    for (const key of keys) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  }));
});
async function store(request, response) {
  if (response.ok || response.type === 'opaque') {
    // 保存に失敗しても、取得できた応答は返す
    try {
      const cache = await caches.open(RUNTIME);
      await cache.put(request, response.clone());
    } catch {}
  }
  return response;
}
async function findCached(request) {
  const runtime = await caches.open(RUNTIME);
  return (await runtime.match(request)) || caches.match(request);
}
// ファイル名にハッシュが付くので、同じURLの内容は変わらない
async function cacheFirst(request) {
  return (await findCached(request)) || store(request, await fetch(request));
}
// ページなどはデプロイで内容が変わるので、キャッシュはオフラインのときだけ使う
async function networkFirst(request, options) {
  try {
    return await store(request, await fetch(request, options));
  } catch (error) {
    const response = await findCached(request);
    if (response) return response;
    throw error;
  }
}
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (!url.protocol.startsWith('http')) return;
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;
  const sameOrigin = url.origin === self.location.origin;
  if (sameOrigin && url.pathname === '/healthz') return;
  if (sameOrigin && url.pathname.startsWith('/_astro/')) {
    event.respondWith(cacheFirst(request));
  } else {
    // S3の応答にはCache-Controlがないので、HTTPキャッシュも毎回サーバーに確認させる
    event.respondWith(networkFirst(request, sameOrigin ? { cache: 'no-cache' } : undefined));
  }
});
`;

await fs.writeFile(workerPath, source);
console.log(`Generated service worker with ${precacheFiles.length} precached URLs`);
