import { readFileSync } from 'node:fs'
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
  await fakeFdnCards(page, []) // the red card is no real card: the capture stays on screen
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

test('live camera on a known card → recognized edition → LigaMagic link', async ({ page }) => {
  test.setTimeout(120_000)
  const photo = readFileSync(path.join(assets, 'dwynen-fdn-217-photo.jpg')).toString('base64')
  // the camera shows a real photo of the card (a y4m of it would weigh megabytes)
  await page.addInitScript((jpeg) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const img = new Image()
      img.src = `data:image/jpeg;base64,${jpeg}`
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const draw = () => canvas.getContext('2d')!.drawImage(img, 0, 0)
      draw()
      setInterval(draw, 100)
      return canvas.captureStream(10)
    }
  }, photo)
  await fakeFdnCards(page)
  await page.goto('./')

  const scan = async () => {
    await page.getByRole('button', { name: 'Escanear carta' }).click()
    await expect
      .poll(() => page.locator('video').evaluate((v: HTMLVideoElement) => v.videoWidth))
      .toBeGreaterThan(0)
    await page.getByRole('button', { name: 'Capturar' }).click()
    await expect(page.getByText(/Confira se os cantos/)).toBeVisible({ timeout: 60_000 })
    const start = Date.now()
    await page.getByRole('button', { name: 'Ler carta' }).click()
    await expect(page.getByText(/Foundations · FDN nº 217/)).toBeVisible({ timeout: 60_000 })
    return Date.now() - start
  }

  const first = await scan() // also loads the OCR models
  await expect(page.getByRole('link', { name: /ver no ligamagic/i })).toHaveAttribute(
    'href',
    'https://www.ligamagic.com.br/?view=cards/card&card=Dwynen%2C%20Gilt-Leaf%20Daen&ed=480601&num=217',
  )
  const second = await scan()
  // Reported, not failed: a shared CI machine says little about a phone (F6 goal: 5 s).
  const description = `first ${first} ms, second ${second} ms`
  test.info().annotations.push({ type: 'read → result', description })
  console.log(description)
})
