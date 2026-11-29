import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import tailwindcss from '@tailwindcss/vite';
import { loadEnv } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const env = loadEnv(process.env.NODE_ENV === 'production' ? 'production' : 'development', root, '');
const contactServiceProxy = {
  target: env.BACKEND_URL ?? 'http://localhost:8787',
  changeOrigin: true
};

export default defineConfig({
  site: 'https://blog.app.nagutabby.uk',
  output: 'static',
  publicDir: './static',
  outDir: './dist',
  trailingSlash: 'never',
  build: {
    format: 'file'
  },
  integrations: [svelte()],
  vite: {
    plugins: [tailwindcss()],
    // 開発サーバーで、ページを開いてから依存関係が見つかって再最適化されると、古いキャッシュの 504
    // (Outdated Optimize Dep)でshikiやタイムラインが読み込めなくなる。起動時にまとめて最適化しておく。
    optimizeDeps: {
      include: ['shiki', '@idotj/mastodon-embed-timeline']
    },
    resolve: {
      alias: {
        '$lib': path.resolve(root, 'src/lib')
      }
    },
    server: {
      proxy: {
        '/rpc': contactServiceProxy
      }
    },
    preview: {
      proxy: {
        '/rpc': contactServiceProxy
      }
    }
  }
});
