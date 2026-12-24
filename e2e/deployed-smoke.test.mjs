import test from 'node:test'
import assert from 'node:assert/strict'
import { launchBrowser, openPage, signInDemo, detailValue, waitUntil, delay } from './helpers.mjs'

const deployedUrl = process.env.SMARTBUS_URL || 'https://shivareddy40473-cmyk.github.io/smartbus/'

test('deployed SmartBus demo smoke test', async () => {
  const browser = await launchBrowser()
  const { context, page, errors } = await openPage(browser)
  try {
    // GitHub Pages can need a short time to publish the first build.
    let ready = false
    let lastError = null
    for (let attempt = 0; attempt < 8 && !ready; attempt += 1) {
      try {
        await page.goto(deployedUrl, { waitUntil: 'domcontentloaded', timeout: 30000 })
        await page.getByRole('heading', { name: 'Track buses with clarity and consent' }).waitFor({ timeout: 8000 })
        ready = true
      } catch (error) {
        lastError = error
        await delay(4000)
      }
    }
    assert.ok(ready, `deployed site did not become ready: ${lastError?.message || 'unknown error'}`)

    assert.match(await page.title(), /SmartBus/)
    await page.getByText('Local demo: simulated data', { exact: true }).waitFor()
    await page.getByRole('heading', { name: 'Sign in (demo)' }).waitFor()

    // Passenger flow on the public URL.
    await signInDemo(page, 'passenger')
    await page.getByRole('heading', { name: 'Live map' }).waitFor()
    await page.locator('.leaflet-container').waitFor()
    await waitUntil(async () => (await page.locator('.leaflet-marker-icon').count()) >= 1, { message: 'deployed map has no bus markers' })

    const search = page.getByLabel('Search bus or route', { exact: true })
    await search.fill('AP39 Z 1234')
    await page.getByRole('button', { name: /AP39 Z 1234/ }).click()
    assert.match(await detailValue(page, 'Bus number'), /AP39 Z 1234/)
    assert.match(await detailValue(page, 'Route'), /Central Station - Tech Park/)
    await page.locator('table tbody tr').first().waitFor()
    assert.ok((await page.locator('table tbody tr').count()) >= 8, 'deployed route stop list is incomplete')

    await search.fill('AP39 Y 2468')
    await page.getByRole('button', { name: /AP39 Y 2468/ }).click()
    await page.getByText('Location is stale. Showing the last known position; do not treat this as live.').waitFor()

    // Driver flow on the public URL.
    await page.getByRole('button', { name: 'Sign out', exact: true }).click()
    await page.getByRole('heading', { name: 'Sign in (demo)' }).waitFor()
    await signInDemo(page, 'driver', 'DRV001')
    await page.getByRole('heading', { name: 'Driver dashboard' }).waitFor()
    assert.match(await detailValue(page, 'Assigned bus'), /AP39 Z 1234 \(BUS101\)/)
    assert.equal(await page.getByRole('button', { name: 'Stop tracking' }).isEnabled(), true)

    // Admin flow on the public URL.
    await page.getByRole('button', { name: 'Sign out', exact: true }).click()
    await page.getByRole('heading', { name: 'Sign in (demo)' }).waitFor()
    await signInDemo(page, 'admin')
    await page.getByRole('heading', { name: 'Bus management' }).waitFor()
    await page.getByText('AP39 Z 1234', { exact: true }).first().waitFor()
    assert.ok(await page.getByRole('button', { name: 'Save bus', exact: true }).isVisible())

    // The deployed bundle must not include private backend secrets.
    const html = await page.content()
    assert.ok(!/FIREBASE_SERVICE_ACCOUNT|service_account|private_key/i.test(html), 'deployed page leaked service-account content')
  } finally {
    await context.close()
    await browser.close()
  }
  assert.deepEqual(errors, [])
})
