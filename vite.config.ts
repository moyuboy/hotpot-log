import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { handleQwenProxy } from './scripts/qwen-proxy.mjs';

function qwenProxyPlugin(): Plugin {
  const attach = (server: { middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void } }) => {
    server.middlewares.use((req, res, next) => {
      handleQwenProxy(req, res).then((handled) => {
        if (!handled) next();
      }).catch(next);
    });
  };
  return {
    name: 'hotpot-qwen-proxy',
    configureServer: attach,
    configurePreviewServer: attach,
  };
}

export default defineConfig(({ mode }) => {
  const isPages = mode === 'github-pages';
  const base = (process.env.VITE_BASE_PATH || (isPages ? '/hotpot-log/' : '/')).replace(/\/?$/, '/');
  return {
    base,
    server: { host: '0.0.0.0', port: 5173 },
    preview: { host: '0.0.0.0', port: 4173 },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) return 'vendor-react';
            if (id.includes('node_modules/lucide-react')) return 'vendor-icons';
            if (id.includes('node_modules/idb') || id.includes('node_modules/zustand')) return 'vendor-data';
            return undefined;
          },
        },
      },
    },
    plugins: [
      react(),
      qwenProxyPlugin(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png'],
        manifest: {
          name: '锅记 · 年度火锅手账',
          short_name: '锅记',
          description: '记录每一顿热气腾腾的快乐：年度火锅统计、涮菜图鉴与 AI 识图记账',
          lang: 'zh-CN',
          theme_color: '#FAF6F0',
          background_color: '#FAF6F0',
          display: 'standalone',
          orientation: 'portrait',
          start_url: base,
          scope: base,
          icons: [
            { src: `${base}icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
            { src: `${base}icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
            { src: `${base}icons/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          navigateFallback: `${base}index.html`,
          navigateFallbackDenylist: [/\/api\//],
          globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        },
        devOptions: { enabled: false },
      }),
    ],
  };
});
