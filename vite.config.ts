/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
// 診断情報に載せるビルド識別子（Vercel ではコミット SHA を使う）
const BUILD_ID = `${new Date().toISOString().slice(0, 16)}Z ${
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local'
}`

export default defineConfig({
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  plugins: [
    react(),
    VitePWA({
      // 既存の public/manifest.webmanifest を尊重して plugin 側の自動生成をスキップ
      manifest: false,
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: [
        'favicon.svg',
        'icons.svg',
        'icon-ios.png',
        'icon192.png',
        'icon512.png',
        'manifest.webmanifest',
      ],
      workbox: {
        // SPAなのでナビゲーション要求はすべて index.html にフォールバック
        navigateFallback: '/index.html',
        // /api・/auth は外部処理、/lp・/legal は独立した静的ページ（SWのSPAフォールバックで横取りさせない）
        navigateFallbackDenylist: [/^\/api\//, /^\/auth\//, /^\/lp/, /^\/legal\//],
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // 使う人が限られる重いライブラリ（HEIC 変換・PDF 生成）と、アプリ本体では
        // 使わない LP・OGP 画像は、初回訪問時のプリキャッシュから外す。
        // 必要になった時点で取得し、下の runtimeCaching でキャッシュする。
        globIgnores: [
          '**/heic2any-*.js',
          '**/jspdf*.js',
          '**/html2canvas*.js',
          '**/purify*.js',
          '**/index.es-*.js',
          'lp/**',
          'og-image.png',
        ],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // 遅延ロードされる JS チャンク（ファイル名にハッシュが入るので CacheFirst で安全）
            urlPattern: /\/assets\/.*\.js$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'lazy-chunks',
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
          {
            // Supabase REST/Auth は常にネットワーク優先（オフライン時のみフォールバック）
            urlPattern: /^https:\/\/.*\.supabase\.co\/.*/,
            handler: 'NetworkOnly',
          },
          {
            // 画像はキャッシュ
            urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'images',
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
        ],
      },
      devOptions: {
        // dev サーバーでは Service Worker を無効化（HMR と干渉しない）
        enabled: false,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'api/**/*.test.ts'],
  },
})
