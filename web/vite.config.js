import { defineConfig } from 'vite'
import process from 'node:process'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  // '/' on Firebase Hosting; GitHub Pages serves the site under /<repo>/ (see .github/workflows/pages.yml).
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react()],
  server: {
    fs: { allow: ['..'] },
  },
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/hls.js')) return 'hls'
          if (id.includes('node_modules/@firebase') || id.includes('node_modules/firebase')) return 'firebase'
          return undefined
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
  },
})
