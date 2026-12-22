import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

const CSP = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: mirage:",
  'media-src mirage: blob:',
  "connect-src 'self' mirage:",
  "object-src 'none'",
  "base-uri 'none'"
].join('; ')

/** Locks the built pages down. Left out while developing, where hot reload needs inline scripts. */
const contentPolicy: Plugin = {
  name: 'content-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
      injectTo: 'head-prepend'
    }
  ]
}

const alias = { '@shared': resolve('src/shared') }

export default defineConfig({
  main: { resolve: { alias } },
  preload: {
    resolve: { alias },
    // Sandboxed preload scripts have to be a single CommonJS file.
    build: { rollupOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } } }
  },
  renderer: {
    resolve: { alias },
    plugins: [react(), contentPolicy],
    build: {
      rollupOptions: {
        input: {
          player: resolve('src/renderer/player.html'),
          songs: resolve('src/renderer/songs.html'),
          horizon: resolve('src/renderer/horizon.html')
        }
      }
    }
  }
})
