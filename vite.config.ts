import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * Copies the OCR worker, LSTM cores and language data into public/ocr/ (git-ignored),
 * so tesseract.js loads them from our own origin instead of a CDN (spec F5).
 */
function ocrAssets(): Plugin {
  const require = createRequire(import.meta.url)
  const tesseractDir = path.dirname(require.resolve('tesseract.js/package.json'))
  const coreDir = path.dirname(
    createRequire(path.join(tesseractDir, 'package.json')).resolve(
      'tesseract.js-core/package.json',
    ),
  )
  const lang = (code: string) =>
    path.join(
      path.dirname(require.resolve(`@tesseract.js-data/${code}/package.json`)),
      '4.0.0_best_int',
      `${code}.traineddata.gz`,
    )
  const out = path.resolve('public/ocr')
  const copy = () => {
    rmSync(out, { recursive: true, force: true }) // no stale files from an older version
    mkdirSync(path.join(out, 'core'), { recursive: true })
    mkdirSync(path.join(out, 'lang'), { recursive: true })
    cpSync(path.join(tesseractDir, 'dist/worker.min.js'), path.join(out, 'worker.min.js'))
    // LSTM-only cores (OEM.LSTM_ONLY); tesseract.js picks the SIMD variant the device supports.
    for (const f of [
      'tesseract-core-lstm.wasm.js',
      'tesseract-core-simd-lstm.wasm.js',
      'tesseract-core-relaxedsimd-lstm.wasm.js',
    ])
      cpSync(path.join(coreDir, f), path.join(out, 'core', f))
    for (const code of ['eng', 'por'])
      cpSync(lang(code), path.join(out, 'lang', `${code}.traineddata.gz`))
  }
  // In `config`, before Vite reads public/ (dev serves only files it saw at start); not for Vitest.
  return {
    name: 'ocr-assets',
    config: () => {
      if (!process.env.VITEST) copy()
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves the app under /liga-finder/; deploy.yml sets BASE_PATH.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), ocrAssets()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx', 'src/vite-env.d.ts'],
      thresholds: {
        lines: 80,
        'src/lib/**': { lines: 95, functions: 95, branches: 90, statements: 95 },
      },
    },
  },
})
