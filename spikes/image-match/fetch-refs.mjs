// Spike: downloads the Scryfall image of every paper print of each card into cache/ (once).
// Usage: node spikes/image-match/fetch-refs.mjs
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const CARDS = [
  'Dwynen, Gilt-Leaf Daen',
  'Lathril, Blade of the Elves',
  'Lightning Bolt',
  'Counterspell',
  'Llanowar Elves',
]
const size = process.env.IMG ?? 'normal' // Scryfall image size: normal (488 px) or small (146 px)
const dir = path.join(import.meta.dirname, size === 'normal' ? 'cache' : `cache-${size}`)
const headers = { 'User-Agent': 'liga-finder-spike/0.1', Accept: 'application/json' }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
// Scryfall asks for 50–100 ms between requests
const get = async (url) => {
  await sleep(120)
  const res = await fetch(url, { headers })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')
const index = {}
let downloads = 0
let downloadMs = 0
for (const name of CARDS) {
  const card = await (
    await get(`https://api.scryfall.com/cards/named?fuzzy=${encodeURIComponent(name)}`)
  ).json()
  const prints = []
  for (let url = card.prints_search_uri; url;) {
    const page = await (await get(url)).json()
    prints.push(...page.data)
    url = page.has_more ? page.next_page : null
  }
  const folder = path.join(dir, slug(card.name))
  mkdirSync(folder, { recursive: true })
  index[card.name] = []
  for (const p of prints) {
    if (p.digital || !p.image_uris) continue // MTGO/Arena-only prints and double-faced cards: out of scope
    const file = `${p.set}-${p.collector_number.replace(/[^\w]/g, '_')}.jpg`
    const dest = path.join(folder, file)
    if (!existsSync(dest)) {
      const t = performance.now()
      writeFileSync(dest, Buffer.from(await (await get(p.image_uris[size])).arrayBuffer()))
      downloadMs += performance.now() - t
      downloads++
    }
    index[card.name].push({
      set: p.set,
      number: p.collector_number,
      file: `${slug(card.name)}/${file}`,
      illustration: p.illustration_id,
      frame: p.frame,
      border: p.border_color,
      fullArt: p.full_art,
      effects: p.frame_effects ?? [],
    })
  }
  console.log(`${card.name}: ${index[card.name].length} paper prints`)
}
writeFileSync(path.join(dir, 'refs.json'), JSON.stringify(index, null, 1))
if (downloads)
  console.log(
    `downloaded ${downloads} images, ${(downloadMs / downloads).toFixed(0)} ms each (incl. 120 ms pause)`,
  )
