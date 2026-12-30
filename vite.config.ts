import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
const base = '/handball-athletik-app/'
export default defineConfig(({ command }) => ({
  base, define: { __VERSION__: JSON.stringify('1.1.1') },
  plugins: [react(), command === 'serve' && { name: 'dev-csp', transformIndexHtml: (h: string) => h.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '') }, VitePWA({
    registerType: 'prompt', injectRegister: false, includeAssets: ['icon.svg', 'apple-touch-icon.png'],
    manifest: {
      id: base, name: 'Handball-Athletik', short_name: 'Athletik', description: 'Trainingsplaner für Handball-Athletik. Alle Daten bleiben auf deinem Gerät.', lang: 'de', start_url: base, scope: base, display: 'standalone', orientation: 'portrait',
      background_color: '#0E1618', theme_color: '#0E1618', categories: ['sports', 'health'],
      icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
    },
    workbox: { globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'], navigateFallback: base + 'index.html', cleanupOutdatedCaches: true },
  })],
  build: { target: 'safari17', sourcemap: false },
}))
