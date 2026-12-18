// Spike runner: serves the spike page with Vite, runs it in Chromium, writes out/results.json + warped PNGs.
// Usage (after fetch-refs.mjs): node spikes/image-match/run.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const here = import.meta.dirname
const root = path.resolve(here, '../..')
const refDir =
  process.env.IMG && process.env.IMG !== 'normal' ? `cache-${process.env.IMG}` : 'cache'
const out = path.join(here, refDir === 'cache' ? 'out' : `out-${process.env.IMG}`)
mkdirSync(out, { recursive: true })

const index = JSON.parse(readFileSync(path.join(here, 'cache/refs.json'), 'utf8'))
const photo = (file) => `/e2e/assets/${file}`
const cases = [
  {
    card: 'Dwynen, Gilt-Leaf Daen',
    photo: photo('dwynen-fdn-217-photo.jpg'),
    expected: [{ set: 'fdn', number: '217' }],
  },
  {
    card: 'Dwynen, Gilt-Leaf Daen',
    photo: photo('dwynen-fdn-217-nosleeve.jpg'),
    expected: [{ set: 'fdn', number: '217' }],
  },
  {
    card: 'Lathril, Blade of the Elves',
    photo: photo('lathril-fdn-242-sun.jpg'),
    expected: [{ set: 'fdn', number: '242' }],
  },
  {
    card: 'Lathril, Blade of the Elves',
    photo: photo('lathril-fdn-242-glare.jpg'),
    expected: [{ set: 'fdn', number: '242' }],
  },
]
// synthetic: one print per distinct illustration of the cards with many arts
for (const card of ['Lightning Bolt', 'Counterspell', 'Llanowar Elves']) {
  const seen = new Set()
  for (const r of index[card]) {
    if (seen.has(r.illustration)) continue
    seen.add(r.illustration)
    cases.push({ card, synthetic: r.file, expected: [{ set: r.set, number: r.number }] })
  }
}

const server = await createServer({
  configFile: false,
  root,
  logLevel: 'error',
  server: { port: 5199, strictPort: true },
})
await server.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error('page error:', e))
  await page.goto(`http://localhost:5199/spikes/image-match/index.html?refs=${refDir}`)
  await page.waitForFunction(() => window.spikeReady, null, { timeout: 120_000 })
  const t = Date.now()
  const res = await page.evaluate((c) => window.runSpike(c), cases)
  res.totalSeconds = Math.round((Date.now() - t) / 1000)
  for (const r of res.results) {
    if (!r.warp) continue
    const name = `${path.basename(r.source, '.jpg')}${r.degraded ? '-degraded' : ''}.png`
    writeFileSync(path.join(out, name), Buffer.from(r.warp.split(',')[1], 'base64'))
    r.warp = `out/${name}`
  }
  writeFileSync(path.join(out, 'results.json'), JSON.stringify(res, null, 1))
  console.log(
    `${res.results.length} runs, ${res.refs} refs, ${res.sigMsPerImage} ms/signature, ${res.totalSeconds}s`,
  )
} finally {
  await browser.close()
  await server.close()
}
