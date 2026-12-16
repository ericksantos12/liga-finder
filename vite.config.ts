import { cpSync, mkdirSync, realpathSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * Copies the OCR models (versioned in models/ocr/: PaddleOCR publishes them outside npm) and the
 * ONNX Runtime WebAssembly build into public/ocr/ (git-ignored), so the app loads them from our own
 * origin instead of a CDN (spec F5).
 */
function ocrAssets(): Plugin {
  // ONNX Runtime as the PaddleOCR SDK resolves it (its own dependency, not one of ours)
  const sdkDir = realpathSync('node_modules/@paddleocr/paddleocr-js')
  const ortDist = path.dirname(
    createRequire(path.join(sdkDir, 'package.json')).resolve('onnxruntime-web'),
  )
  const out = path.resolve('public/ocr')
  const copy = () => {
    rmSync(out, { recursive: true, force: true }) // no stale files from an older version
    cpSync(path.resolve('models/ocr'), path.join(out, 'models'), { recursive: true })
    mkdirSync(path.join(out, 'ort'), { recursive: true })
    // the build the SDK's ONNX Runtime loads in every browser we test (WebGPU-capable "jsep")
    for (const f of ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'])
      cpSync(path.join(ortDist, f), path.join(out, 'ort', f))
  }
  // In `config`, before Vite reads public/ (dev serves only files it saw at start); not for Vitest.
  return {
    name: 'ocr-assets',
    config: () => {
      if (!process.env.VITEST) copy()
    },
  }
}

/**
 * Drops two files the OCR packages make Vite emit but nothing loads: the PaddleOCR SDK's own
 * prebuilt worker (we run ours, src/features/ocr/ocr.worker.ts) and a second copy of the ONNX
 * Runtime wasm (it is loaded from ocr/ort/, set by wasmPaths). 11 + 28 MB of dead deploy.
 */
function dropUnusedOcrFiles(): Plugin {
  return {
    name: 'drop-unused-ocr-files',
    generateBundle(_, bundle) {
      for (const file of Object.keys(bundle))
        if (/(^|\/)worker-entry-[\w-]+\.js$|ort-wasm-simd-threaded\.jsep-[\w-]+\.wasm$/.test(file))
          delete bundle[file]
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves the app under /liga-finder/; deploy.yml sets BASE_PATH.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), ocrAssets(), dropUnusedOcrFiles()],
  worker: { format: 'es', plugins: () => [dropUnusedOcrFiles()] },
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
