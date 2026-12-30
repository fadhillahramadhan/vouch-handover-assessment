import { expect, test } from '@playwright/test'
import type { Action, ActionInput, FollowUp } from '../../shared/actions.js'

test('prefills reviewer sign-in locally and offers manual sign-in without sharing a password', async ({ page }) => {
  await page.route('**/manager/session', route => route.fulfill({ json: { reviewerEmail: 'reviewer@vouch.test' } }))
  await page.route('**/manager/login', route => {
    expect(route.request().postDataJSON()).toEqual({ reviewer: true })
    return route.fulfill({ json: { manager: { name: 'Vouch Reviewer' } } })
  })
  await page.goto('/login')
  await expect(page.getByLabel('Email')).toHaveValue('reviewer@vouch.test')
  await expect(page.getByLabel('Password')).toHaveValue('')
  await page.getByRole('button', { name: 'Use another account' }).click()
  await expect(page.getByLabel('Email')).toBeEditable()
  await expect(page.getByLabel('Email')).toHaveValue('')
  await page.getByRole('button', { name: 'Use reviewer account' }).click()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('banner')).toContainText('Vouch Reviewer')
})

test('keeps resolved cases out of the next morning and reopens them through history on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const history: Action[] = []
  const mornings = ['2026-05-28', '2026-05-29']
  await page.route('**/demo-input', async route => {
    const response = await route.fetch()
    await route.fulfill({ json: { ...await response.json(), mornings } })
  })
  function entry(): FollowUp {
    return { status: history[0]?.status ?? 'open', history }
  }
  await page.route('**/manager/session', route => route.fulfill({ json: { manager: { name: 'Manager' } } }))
  await page.route('**/manager/reports', route => route.fulfill({ json: [] }))
  await page.route('**/handover', route => route.fulfill({ json: {
    morningDate: route.request().postDataJSON().morningDate, warnings: [],
    items: [{ refs: ['ref'], text: 'Repair AC', priority: 'act', state: 'still_open', room: '112' }],
    sources: { ref: { text: 'AC needs work', shiftMorning: '2026-05-29', kind: 'prose' } },
  } }))
  await page.route('**/manager/actions**', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { ref: entry() } })
    const input: ActionInput = route.request().postDataJSON()
    expect(input.previousId).toBe(history[0]?.id ?? null)
    history.unshift({ ...input, author: 'Manager', id: String(history.length + 1), createdAt: input.morningDate + 'T01:00:00Z' })
    return route.fulfill({ status: 201, json: entry() })
  })
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
  await page.goto('/')
  await button(/Repair AC/).waitFor()
  await expect(page.getByLabel('Handover morning')).toHaveValue('2026-05-29')
  await expect(button('Next morning')).toBeDisabled()
  await expect(button(/Repair AC/)).toContainText('Carried over')
  await expect(button('Open 1')).toBeVisible()
  const search = page.getByRole('searchbox')
  await search.fill('room 112 needs')
  await expect(button('All 1')).toBeVisible()
  await search.fill('no result')
  await expect(button('All 0')).toBeVisible()
  await expect(button(/Repair AC/)).toHaveCount(0)
  await button('Clear filters').click()
  await button(/Repair AC/).click()
  await button('Acknowledge').click()
  await expect(button('Acknowledged 1')).toHaveAttribute('aria-pressed', 'true')
  await expect(button('Open 0')).toBeVisible()
  await button('Start work').click()
  await expect(button('In progress 1')).toHaveAttribute('aria-pressed', 'true')
  await expect(button('Acknowledged 0')).toBeVisible()
  await expect(button(/Repair AC/)).toContainText('In progress')
  await expect(button(/Repair AC/)).toContainText('Manager')
  await button('Mark as resolved').click()
  await expect(button('Confirm resolution')).toBeDisabled()
  await page.getByLabel('Resolution note').fill('Tested <img src=x> with engineering')
  await button('Confirm resolution').click()
  await expect(button(/^Open 0/)).toBeVisible()
  await expect(button('In progress 0')).toBeVisible()
  await expect(button('Resolved 1')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(/Repair AC/)).toContainText('Resolved')
  await expect(button(/Repair AC/)).toBeVisible()
  mornings.push('2026-05-30')
  await page.reload()
  await expect(page.getByLabel('Handover morning')).toHaveValue('2026-05-30')
  await expect(button(/^Resolved 0/)).toBeVisible()
  await expect(button(/Repair AC/)).toHaveCount(0)
  await button('Resolved history').click()
  await search.fill('engineering')
  await button(/Repair AC/).click()
  const panel = page.getByRole('complementary')
  await expect(panel).toContainText('Tested <img src=x> with engineering')
  await expect(panel.locator('img')).toHaveCount(0)
  await button('Reopen').click()
  await page.getByLabel('Reason for reopening').fill('Stopped cooling')
  await button('Confirm reopen').click()
  await expect(button('Open 0')).toBeVisible()
  await expect(button('Reopened 1')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(/Repair AC/)).toContainText('Reopened')
  await button(/Repair AC/).click()
  await expect(panel).toContainText('Stopped cooling')
  await expect(panel).toContainText('Tested <img src=x> with engineering')
  await expect(panel).toContainText('AC needs work')
  expect(history.map(a => a.status)).toEqual(['reopened', 'resolved', 'in_progress', 'acknowledged'])
})

test('keeps 29 May read-only and carries unfinished work to the active 30 May handover', async ({ page }) => {
  await page.route('**/manager/session', route => route.fulfill({ json: { manager: { name: 'Manager' } } }))
  await page.route('**/manager/reports', route => route.fulfill({ json: [] }))
  await page.route('**/handover', route => route.fulfill({ json: {
    morningDate: route.request().postDataJSON().morningDate, warnings: [],
    items: [
      { refs: ['a'], text: 'Check passport submissions', priority: 'act', state: 'still_open' },
      { refs: ['b'], text: 'Corridor leak resolved', priority: 'fyi', state: 'newly_resolved' },
    ],
    sources: { a: { text: 'Scanner offline', shiftMorning: '2026-05-27' }, b: { text: 'Leak stopped', shiftMorning: '2026-05-29' } },
  } }))
  await page.route('**/manager/actions**', route => route.fulfill({ json: {
    a: { status: 'in_progress', history: [] }, b: { status: 'resolved', sourceResolvedOn: '2026-05-29', history: [] },
  } }))
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
  await page.goto('/')
  await button('Previous morning').click()
  await expect(page.getByText('Past handover · Read-only')).toBeVisible()
  await expect(button(/Check passport/)).toContainText('In progress')
  await expect(page.getByRole('complementary')).toContainText('Scanner offline')
  await expect(button('Mark as resolved')).toHaveCount(0)
  await expect(button('Save original report')).toHaveCount(0)
  await button('Resolved history').click()
  await expect(page.getByRole('complementary')).toContainText('Leak stopped')
  await expect(button('Reopen')).toHaveCount(0)
  await expect(button('Open 30 May handover')).toHaveCount(0)
  await button('Next morning').click()
  await expect(button('Mark as resolved')).toBeVisible()
  await expect(button(/Check passport/)).toContainText('Carried over')
  await expect(button(/Corridor leak/)).toHaveCount(0)
  await page.getByLabel('Filter by priority').selectOption('pending')
  await expect(button('All 0')).toBeVisible()
  await page.getByLabel('Filter by priority').selectOption('act')
  await expect(button('In progress 1')).toBeVisible()
  await expect(button('Open 0')).toBeVisible()
})
