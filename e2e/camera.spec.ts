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
