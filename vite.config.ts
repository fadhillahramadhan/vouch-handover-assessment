import { defineConfig } from 'vite'

export default defineConfig({
  build: { outDir: 'dist/web' },
  server: { proxy: { '/handover': 'http://127.0.0.1:3000', '/demo-input': 'http://127.0.0.1:3000', '/manager': 'http://127.0.0.1:3000' } },
})
