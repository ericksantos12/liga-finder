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

// Chromium's fake camera plays e2e/assets/card.y4m; launch flags force their own worker.
test.skip(({ browserName }) => browserName !== 'chromium', 'fake video capture is Chromium-only')
test.use({
  permissions: ['camera'],
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-video-capture=${path.join(assets, 'card.y4m')}`,
    ],
  },
})

test('captures the frame, checks the corners and shows the cropped card and regions', async ({
  page,
}) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Escanear carta' }).click()
  const shutter = page.getByRole('button', { name: 'Capturar' })
  await expect(shutter).toBeVisible()
  await expect
    .poll(() => page.locator('video').evaluate((v: HTMLVideoElement) => v.videoWidth))
    .toBeGreaterThan(0)

  await shutter.click()
  // the whole frame goes to the corner check (card found automatically, corners movable)
  await expect(page.getByText(/Confira se os cantos/)).toBeVisible({
    timeout: 60_000,
  })
  await page.getByRole('button', { name: 'Ler carta' }).click()

  await expect(page.getByRole('heading', { name: 'Carta capturada' })).toBeVisible()
  await expectImagesLoaded(page)
  // The card drawn in card.y4m is red (#b03a2e): found and flattened, the crop's centre is red.
  const [r, g, b] = await page
    .getByRole('img', { name: 'Carta capturada' })
    .evaluate((img: HTMLImageElement) => {
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      const ctx = c.getContext('2d')!
      ctx.drawImage(img, 0, 0)
      return [...ctx.getImageData(c.width >> 1, c.height >> 1, 1, 1).data]
    })
  expect(r).toBeGreaterThan(140)
  expect(g).toBeLessThan(100)
  expect(b).toBeLessThan(100)
})
