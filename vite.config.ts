import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const envSheets =
    env.VITE_GOOGLE_SHEETS_URLS ||
    env.GOOGLE_SHEETS_URLS ||
    env.SHEETS_URLS ||
    env.VITE_SHEETS_URLS ||
    env.VITE_SHEET_URLS ||
    ''

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['Satish_Badge.svg', 'favicon.svg'],
        manifest: {
          name: 'Satish Servicenow Support',
          short_name: 'Satish Support',
          description: 'ServiceNow Support Time & Billing Management Portal',
          theme_color: '#0f6b61',
          background_color: '#f4f7f5',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/Satish_Badge.svg',
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'any maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        },
      }),
    ],
    define: {
      'process.env.GOOGLE_SHEETS_URLS': JSON.stringify(envSheets),
    },
  }
})

