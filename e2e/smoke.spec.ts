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
})
