import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages 프로젝트 사이트는 /저장소명/ 아래에서 서빙되므로 base 가
// 저장소명과 일치해야 한다. Cloudflare Pages·Netlify·Vercel 처럼 도메인
// 루트에서 서빙하는 곳에 올릴 땐 BASE_PATH=/ 를 주면 된다.
const base = process.env.BASE_PATH || '/hanjan-gak/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: '한잔각',
        short_name: '한잔각',
        description: '인원수만 입력하면 바로 시작하는 술자리 랜덤 벌칙 미니게임 모음',
        lang: 'ko',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0B1020',
        theme_color: '#0B1020',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // 화면(HTML)은 저장본보다 서버의 것을 먼저 쓴다. 저장본을 먼저 주면 업데이트한 뒤
        // 첫 방문마다 예전 화면이 뜬다. 연결이 없거나 3초 안에 답이 없으면 저장본을 쓴다.
        directoryIndex: null,
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ request, sameOrigin }) => sameOrigin && request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'page',
              networkTimeoutSeconds: 3,
              plugins: [
                {
                  // GitHub Pages는 HTML도 10분 동안 브라우저에 남긴다. 바뀌었는지 늘 물어본다.
                  requestWillFetch: async ({ request }) => new Request(request, { cache: 'no-cache' }),
                  // 따로 저장하지 않는다. 코드와 짝이 맞는 것은 함께 받아 둔 index.html뿐이다.
                  cacheWillUpdate: async () => null,
                  cachedResponseWillBeUsed: async () =>
                    caches.match(new URL('index.html', location.href).href, { ignoreSearch: true }),
                },
              ],
            },
          },
        ],
      },
    }),
  ],
  test: {
    globals: true,
    environment: 'node',
  },
});
