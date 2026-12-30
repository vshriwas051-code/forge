import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) },
  base: './', // works from a domain root, a GitHub Pages sub-path and inside the phone app
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icon.svg', 'icon-192.png'],
      manifest: {
        name: 'Forge', short_name: 'Forge', description: 'Track your lifting and watch your 3D figure grow with it.',
        display: 'standalone', orientation: 'portrait', background_color: '#1b1c1f', theme_color: '#1b1c1f', categories: ['fitness', 'health'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,webp,json,bin,woff2}'], maximumFileSizeToCacheInBytes: 8_000_000 },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
})
