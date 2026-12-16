import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'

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
  await page.goto('./')
  await page.getByRole('button', { name: 'Escanear carta' }).click()

  await expect(page.getByText(/sem acesso à câmera/i)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Usar foto' })).toBeVisible()
  await page
    .getByLabel('Foto da carta')
    .setInputFiles(path.join(assets, 'counterspell-dsc-114.jpg'))

  await expect(page.getByRole('heading', { name: 'Carta capturada' })).toBeVisible()
  await expectImagesLoaded(page)
  await page.getByRole('button', { name: 'Buscar pelo nome' }).click()
  await expect(page.getByLabel('Nome da carta')).toBeFocused()
})

// Counterspell DSC 114 (English): straight, tilted 6° and shifted ~4% off the guide (F5 option 1).
// At 6° WebKit may drop the last letter ("Counterspel"); F6's fuzzy search absorbs that.
for (const [file, read] of [
  ['counterspell-dsc-114.jpg', /^Lido: Counterspell, DSC 114 · EN$/],
  ['counterspell-dsc-114-rot6.jpg', /^Lido: Counterspell?, DSC 114 · EN$/],
  ['counterspell-dsc-114-shift.jpg', /^Lido: Counterspell, DSC 114 · EN$/],
] as const) {
  test(`reads the name and the collector line of ${file}`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined })
    })
    const requested: string[] = []
    page.on('request', (r) => requested.push(r.url()))
    await page.goto('./')
    await page.getByRole('button', { name: 'Escanear carta' }).click()
    await page.getByLabel('Foto da carta').setInputFiles(path.join(assets, file))

    await expect(page.getByRole('status')).toHaveText(read, { timeout: 60_000 })
    // Worker, core and language data come from our origin, never a CDN.
    const origin = new URL(page.url()).origin
    expect(requested.filter((u) => /^https?:/.test(u) && new URL(u).origin !== origin)).toEqual([])
  })
}
