// Build tampilan + core untuk versi Tauri (src/tauri → out-tauri).
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: resolve('src/tauri'),
  base: './',
  resolve: { alias: { '@shared': resolve('src/shared') } },
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  build: {
    outDir: resolve('out-tauri'),
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: {
        index: resolve('src/tauri/index.html'),
        core: resolve('src/tauri/core.html')
      }
    }
  }
})
