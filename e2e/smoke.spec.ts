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

  test('serves the OCR worker and language data under the base path', async ({ request }) => {
    for (const file of [
      'ocr/worker.min.js',
      'ocr/lang/eng.traineddata.gz',
      'ocr/lang/por.traineddata.gz',
    ]) {
      const res = await request.head(file)
      expect(res.status(), file).toBe(200)
      expect(res.headers()['content-type'] ?? '', file).not.toContain('text/html')
    }
  })
})
