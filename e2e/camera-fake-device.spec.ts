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

test('captures a frame and shows the cropped card and regions', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Escanear carta' }).click()
  const shutter = page.getByRole('button', { name: 'Capturar' })
  await expect(shutter).toBeVisible()
  await expect
    .poll(() => page.locator('video').evaluate((v: HTMLVideoElement) => v.videoWidth))
    .toBeGreaterThan(0)

  await shutter.click()

  await expect(page.getByRole('heading', { name: 'Carta capturada' })).toBeVisible()
  await expectImagesLoaded(page)
})
