import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// configure-pages supplies an empty base_path for a domain root.
const path = (process.env.BASE_PATH ?? '').trim().replace(/^\/+|\/+$/g, '')
const base = path ? `/${path}/` : '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    {
      name: 'pdfjs-offline-assets',
      apply: 'build',
      generateBundle() {
        for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
          const root = resolve('node_modules/pdfjs-dist', dir)
          for (const file of readdirSync(root)) {
            this.emitFile({
              type: 'asset',
              fileName: 'pdfjs/' + dir + '/' + file,
              source: readFileSync(resolve(root, file)),
            })
          }
        }
      },
    },
    VitePWA({
      base,
      scope: base,
      registerType: 'autoUpdate',
      // The Workbox glob below already includes both local PNGs at every base path.
      includeManifestIcons: false,
      manifest: {
        name: 'Paperless Study Hub',
        short_name: 'Study Hub',
        description: '本地优先的无纸化学习空间',
        lang: 'zh-CN',
        display: 'standalone',
        background_color: '#f8f5eb',
        theme_color: '#235c4b',
        start_url: base,
        scope: base,
        icons: [192, 512].map((size) => ({
          src: `${base}icon-${size}.png`,
          sizes: `${size}x${size}`,
          type: 'image/png',
        })),
      },
      workbox: {
        cacheId: `study-hub-${path || 'root'}`,
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
        globPatterns: ['**/*.{js,mjs,css,html,png,svg,woff2,wasm,icc,pfb,ttf,bcmap}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
})
