import { expect, test } from '@playwright/test'

test.describe('smoke', () => {
  test('home loads and shows the Liga-finder title', async ({ page }) => {
    await page.goto('./')

    await expect(page).toHaveTitle(/Liga-finder/)
    await expect(page.getByRole('heading', { level: 1, name: 'Liga-finder' })).toBeVisible()
  })

  test('page is in Portuguese and fits a mobile viewport', async ({ page }) => {
    await page.goto('./')

    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('serves the OCR models and runtime under the base path', async ({ request }) => {
    for (const file of [
      'ocr/models/PP-OCRv5_mobile_det.tar',
      'ocr/models/latin_PP-OCRv5_mobile_rec.tar',
      'ocr/ort/ort-wasm-simd-threaded.jsep.mjs',
      'ocr/ort/ort-wasm-simd-threaded.jsep.wasm',
    ]) {
      const res = await request.head(file)
      expect(res.status(), file).toBe(200)
      expect(res.headers()['content-type'] ?? '', file).not.toContain('text/html')
    }
  })
})
