import { expect, test } from '@playwright/test'

test('loads the manager sign-in route directly', async ({ page }) => {
  const reply = await page.goto('/login')
  expect(reply?.status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'Manager sign in' })).toBeVisible()
  await expect(page.getByLabel('User ID or email')).toBeVisible()
  await page.getByRole('button', { name: 'View demo handover' }).click()
  await expect(page.getByRole('heading', { name: 'Morning handover' })).toBeVisible()
})

test('changes the selected morning and inspects its original sources', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Morning handover' })).toBeVisible()
  await page.getByRole('button', { name: /Verify the disputed no-show charge/ }).click()
  await expect(page.getByRole('complementary', { name: 'Source history' })).toContainText('我已经按 booking terms')
  await page.getByLabel('Handover morning').fill('2026-05-29')
  await expect(page.getByRole('button', { name: /Corridor leak resolved/ })).toContainText('Newly resolved')
  await expect(page.getByRole('button', { name: /Check the scheduled aircon repair/ })).toHaveCount(0)
})

test('renders source HTML as text and retries a failed request on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 850 })
  let calls = 0
  await page.route('**/handover', route => {
    if (++calls === 1) return route.fulfill({ status: 500, json: { error: 'Could not generate the handover. Try again.' } })
    return route.fulfill({ json: {
      morningDate: '2026-05-30', warnings: [], items: [{ text: 'Review the note', priority: 'act', state: 'new_tonight', refs: ['test'] }],
      sources: { test: { text: '<img src=x onerror="window.compromised=true">', kind: 'structured', shiftMorning: '2026-05-30' } },
    } })
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByRole('button', { name: 'Retry' }).click()
  await page.getByRole('button', { name: /Review the note/ }).click()
  const source = page.getByRole('complementary', { name: 'Source history' })
  await expect(source).toContainText('<img src=x onerror="window.compromised=true">')
  await expect(source.locator('img')).toHaveCount(0)
  await page.getByRole('button', { name: 'Back to report' }).click()
  await expect(source).toBeHidden()
})
