import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { fakeFdnCards } from './fake-scryfall.ts'

const assets = path.join(process.cwd(), 'e2e/assets')

async function expectImagesLoaded(page: Page) {
  for (const name of ['Carta capturada', 'Recorte do nome', 'Recorte do rodapé']) {
    const img = page.getByRole('img', { name })
    await expect
      .poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth))
      .toBeGreaterThan(0)
  }
}

test('permission denied offers a photo, and the photo goes through', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) },
    })
  })
  // nothing found: the capture stays on screen
  await fakeFdnCards(page, [])
  await page.goto('./')
  await page.getByRole('button', { name: 'Escanear carta' }).click()

  await expect(page.getByText(/sem acesso à câmera/i)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Usar foto' })).toBeVisible()
  await page
    .getByLabel('Foto da carta')
    .setInputFiles(path.join(assets, 'dwynen-fdn-217-photo.jpg'))
  await readAdjustedPhoto(page)

  await expect(page.getByRole('heading', { name: 'Carta capturada' })).toBeVisible()
  await expectImagesLoaded(page)
  await page.getByRole('button', { name: 'Buscar pelo nome' }).click()
  await expect(page.getByLabel('Nome da carta')).toBeFocused()
})

// A chosen photo goes through the corner check (OpenCV finds the card) before it is read.
async function readAdjustedPhoto(page: Page) {
  await expect(page.getByText(/Confira se os cantos|Não achei a carta/)).toBeVisible({
    timeout: 60_000,
  })
  await page.getByRole('button', { name: 'Ler carta' }).click()
}

// Real phone photos of FDN cards: Dwynen 0217 in an orange sleeve on a playmat and without a
// sleeve on a dark cloth; Lathril 0242 in a sleeve with a light glare on the art, and in sunlight.
// The card is found and flattened, so tilt and position do not matter; PaddleOCR reads the name
// and the footer exactly.
for (const [file, read] of [
  ['dwynen-fdn-217-photo.jpg', /^Lido: Dwynen, Gilt-Leaf Daen, FDN 217 · EN$/],
  ['dwynen-fdn-217-nosleeve.jpg', /^Lido: Dwynen, Gilt-Leaf Daen, FDN 217 · EN$/],
  // a bad photo on purpose (a light glare over the card): only the name must come through, and
  // the app must not hang; the footer is not pinned
  ['lathril-fdn-242-glare.jpg', /^Lido: Lathril, Blade of the Elves\b/],
  ['lathril-fdn-242-sun.jpg', /^Lido: Lathril, Blade of the Elves, FDN 242 · EN$/],
] as const) {
  test(`reads the name and the collector line of ${file}`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined })
    })
    // no card on Scryfall: what was read stays on screen
    await fakeFdnCards(page, [])
    const requested: string[] = []
    // the whole context, so the OCR worker's own requests are seen too
    page.context().on('request', (r) => requested.push(r.url()))
    await page.goto('./')
    await page.getByRole('button', { name: 'Escanear carta' }).click()
    await page.getByLabel('Foto da carta').setInputFiles(path.join(assets, file))
    await readAdjustedPhoto(page)

    await expect(page.getByRole('status')).toHaveText(read, { timeout: 60_000 })
    // OCR models, runtime and worker come from our origin, never a CDN; only the card lookup leaves.
    const ours = [new URL(page.url()).origin, 'https://api.scryfall.com']
    expect(
      requested.filter((u) => /^https?:/.test(u) && !ours.includes(new URL(u).origin)),
    ).toEqual([])
  })
}

test('photo → recognized edition → LigaMagic link for that printing', async ({ page }) => {
  test.setTimeout(90_000)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined })
  })
  await fakeFdnCards(page)
  await page.goto('./')
  await page.getByRole('button', { name: 'Escanear carta' }).click()
  await page
    .getByLabel('Foto da carta')
    .setInputFiles(path.join(assets, 'dwynen-fdn-217-photo.jpg'))
  await readAdjustedPhoto(page)

  await expect(page.getByRole('heading', { name: 'Dwynen, Gilt-Leaf Daen' })).toBeFocused({
    timeout: 60_000,
  })
  await expect(page.getByText(/Foundations · FDN nº 217/)).toBeVisible()
  await expect(page.getByRole('link', { name: /ver no ligamagic/i })).toHaveAttribute(
    'href',
    'https://www.ligamagic.com.br/?view=cards/card&card=Dwynen%2C%20Gilt-Leaf%20Daen&ed=480601&num=217',
  )
})
