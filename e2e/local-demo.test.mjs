import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  launchBrowser,
  openPage,
  signInDemo,
  detailValue,
  waitUntil,
  getFreePort,
  startNode,
  waitForHttp,
  frontendDir,
} from './helpers.mjs'

let browser
let preview
let base

before(async () => {
  const port = await getFreePort()
  base = `http://127.0.0.1:${port}/`
  preview = startNode(['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: frontendDir,
    label: 'vite-preview',
  })
  await waitForHttp(base, preview)
  browser = await launchBrowser()
})

after(async () => {
  await browser?.close()
  await preview?.stop()
})

test('local demo UI', async (t) => {
  await t.test('landing page renders in local demo mode', async () => {
    const { context, page, errors } = await openPage(browser)
    try {
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      assert.match(await page.title(), /SmartBus/)
      await page.getByRole('heading', { name: 'Track buses with clarity and consent' }).waitFor()
      await page.getByText('Local demo: simulated data', { exact: true }).waitFor()
      await page.getByRole('heading', { name: 'Sign in (demo)' }).waitFor()
    } finally {
      await context.close()
    }
    assert.deepEqual(errors, [])
  })

  await t.test('passenger search, map, route, stale warning and unavailable data', async () => {
    const { context, page, errors } = await openPage(browser)
    try {
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      await signInDemo(page, 'passenger')
      await page.getByRole('heading', { name: 'Live map' }).waitFor()
      await page.locator('.leaflet-container').waitFor()
      await waitUntil(async () => (await page.locator('.leaflet-marker-icon').count()) >= 1, { message: 'bus markers did not render' })
      assert.ok((await page.locator('table tbody tr').count()) >= 8, 'route stop list should show all 8 stops')
      assert.match(await detailValue(page, 'Last update'), /\d/)
      assert.match(await detailValue(page, 'Approx. ETA (end stop)'), /~\d+ min/)

      const search = page.getByLabel('Search bus or route', { exact: true })

      await search.fill('Central Station')
      await waitUntil(
        async () => (await page.getByRole('button', { name: /AP39 Z 1234/ }).count()) === 1 && (await page.getByRole('button', { name: /AP39 Z 5678/ }).count()) === 1,
        { message: 'route search should return both buses on R001' },
      )
      assert.equal(await page.getByRole('button', { name: /AP39 Y 2468/ }).count(), 0, 'inactive bus on R002 should not match')

      await search.fill('AP39 Z 1234')
      await waitUntil(async () => (await page.getByRole('button', { name: /AP39 Z 5678/ }).count()) === 0, {
        message: 'bus number search should hide other buses',
      })
      await page.getByRole('button', { name: /AP39 Z 1234/ }).click()
      assert.match(await detailValue(page, 'Bus number'), /AP39 Z 1234/)
      assert.match(await detailValue(page, 'Route'), /Central Station - Tech Park/)
      assert.match(await detailValue(page, 'Coordinates'), /15\.\d+, 78\.\d+/)

      await search.fill('AP39 Y 2468')
      await page.getByRole('button', { name: /AP39 Y 2468/ }).click()
      await page.getByText('Location is stale. Showing the last known position; do not treat this as live.').waitFor()
      assert.match(await detailValue(page, 'Status'), /inactive/i)
      assert.match(await detailValue(page, 'Approx. ETA (end stop)'), /Unavailable/)
      await waitUntil(async () => (await page.getByText('Stale location', { exact: true }).count()) >= 1 || (await page.getByText('Inactive', { exact: true }).count()) >= 1)

      await search.fill('NO-SUCH-BUS')
      await page.getByText('No buses match "NO-SUCH-BUS".').waitFor()
    } finally {
      await context.close()
    }
    assert.deepEqual(errors, [])
  })

  await t.test('driver can share, stop and resume with browser GPS permission', async () => {
    const { context, page, errors } = await openPage(browser, {
      geolocation: { latitude: 15.8271, longitude: 78.0399, accuracy: 10 },
      permissions: ['geolocation'],
    })
    try {
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      await signInDemo(page, 'driver', 'DRV001')
      await page.getByRole('heading', { name: 'Driver dashboard' }).waitFor()
      assert.match(await detailValue(page, 'Assigned bus'), /AP39 Z 1234 \(BUS101\)/)
      assert.match(await detailValue(page, 'Tracking state'), /Tracking active/)
      assert.equal(await page.getByRole('button', { name: 'Start tracking' }).isDisabled(), true)
      assert.equal(await page.getByRole('button', { name: 'Stop tracking' }).isEnabled(), true)

      await page.getByRole('button', { name: 'Stop tracking' }).click()
      await page.getByText('Tracking stopped. Location sharing is off.').waitFor()
      assert.match(await detailValue(page, 'Tracking state'), /Tracking off/)
      assert.equal(await page.getByRole('button', { name: 'Stop tracking' }).isDisabled(), true)

      await page.getByRole('button', { name: 'Start tracking' }).click()
      await page.getByText('Tracking active. Real GPS location sent.').waitFor({ timeout: 12000 })
      assert.match(await detailValue(page, 'GPS permission'), /Granted/)
      assert.match(await detailValue(page, 'Tracking state'), /Tracking active/)
      assert.equal(await page.getByRole('button', { name: 'Start tracking' }).isDisabled(), true)

      await waitUntil(async () => (await page.locator('pre').textContent()).includes('"latitude": 15.8271'), {
        message: 'browser GPS latitude was not stored',
      })
      await waitUntil(async () => (await page.locator('pre').textContent()).includes('"longitude": 78.0399'), {
        message: 'browser GPS longitude was not stored',
      })
      await waitUntil(async () => (await page.locator('pre').textContent()).includes('"source": "browser-geolocation"'), {
        message: 'browser GPS source was not recorded',
      })

      await page.getByRole('button', { name: 'Stop tracking' }).click()
      await page.getByText('Tracking stopped. Location sharing is off.').waitFor()
      assert.equal(await page.getByRole('button', { name: 'Stop tracking' }).isDisabled(), true)
    } finally {
      await context.close()
    }
    assert.deepEqual(errors, [])
  })

  await t.test('driver gets a clear error when GPS permission is denied', async () => {
    const { context, page, errors } = await openPage(browser)
    try {
      const cdp = await context.newCDPSession(page)
      await cdp.send('Browser.setPermission', {
        permission: { name: 'geolocation' },
        setting: 'denied',
        origin: base.replace(/\/$/, ''),
      })
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      await signInDemo(page, 'driver', 'DRV001')
      await page.getByRole('button', { name: 'Stop tracking' }).click()
      await page.getByText('Tracking stopped. Location sharing is off.').waitFor()
      await page.getByRole('button', { name: 'Start tracking' }).click()
      await page.getByText(/Location permission denied\. Real GPS will not be shared\./).waitFor({ timeout: 10000 })
      assert.match(await detailValue(page, 'GPS permission'), /Denied/)
      assert.match(await detailValue(page, 'Tracking state'), /Tracking active/)
      assert.match(await page.getByText('Tracking active. Real GPS location sent.').count().then((count) => String(count)), /^0$/)
    } finally {
      await context.close()
    }
    assert.deepEqual(errors, [])
  })

  await t.test('driver sees unsupported GPS message when geolocation is missing', async () => {
    const { context, page, errors } = await openPage(browser)
    try {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true })
      })
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      await signInDemo(page, 'driver', 'DRV001')
      await page.getByRole('button', { name: 'Stop tracking' }).click()
      await page.getByText('Tracking stopped. Location sharing is off.').waitFor()
      await page.getByRole('button', { name: 'Start tracking' }).click()
      await page.getByText('Tracking active (demo simulation mode).').waitFor()
      assert.match(await detailValue(page, 'GPS permission'), /Not supported in this browser/)
    } finally {
      await context.close()
    }
    assert.deepEqual(errors, [])
  })

  await t.test('admin can manage stops, routes, buses, drivers and assignments', async () => {
    const { context, page, errors } = await openPage(browser)
    try {
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      await signInDemo(page, 'admin')
      await page.getByRole('heading', { name: 'Bus management' }).waitFor()

      // Stop
      await page.getByLabel('Stop ID', { exact: true }).fill('STOP009')
      await page.getByLabel('Stop name', { exact: true }).fill('Test Depot')
      await page.getByLabel('Stop latitude', { exact: true }).fill('15.7123')
      await page.getByLabel('Stop longitude', { exact: true }).fill('78.1011')
      await page.getByLabel('Stop landmark', { exact: true }).fill('Test landmark')
      await page.getByRole('button', { name: 'Save stop', exact: true }).click()
      await page.getByText('Stop saved.', { exact: true }).waitFor()
      await page.getByText('Test Depot', { exact: true }).first().waitFor()

      // Invalid stop coordinates are rejected in the UI.
      await page.getByLabel('Stop ID', { exact: true }).fill('STOP010')
      await page.getByLabel('Stop name', { exact: true }).fill('Bad Stop')
      await page.getByLabel('Stop latitude', { exact: true }).fill('200')
      await page.getByLabel('Stop longitude', { exact: true }).fill('78.1')
      await page.getByRole('button', { name: 'Save stop', exact: true }).click()
      await page.getByText('Coordinates out of range.', { exact: true }).waitFor()
      assert.equal(await page.getByText('Bad Stop', { exact: true }).count(), 0)

      // Route
      await page.getByLabel('Route ID', { exact: true }).fill('R003')
      await page.getByLabel('Route name', { exact: true }).fill('Test Depot - Tech Park')
      await page.getByLabel('Route stop IDs', { exact: true }).fill('STOP009,STOP008')
      await page.getByRole('button', { name: 'Save route', exact: true }).click()
      await page.getByText('Route saved.', { exact: true }).waitFor()
      await page.getByText('R003 · 2 stops', { exact: true }).waitFor()

      // Bus
      await page.getByLabel('Bus ID', { exact: true }).fill('BUS103')
      await page.getByLabel('Bus number', { exact: true }).fill('AP39 T 1030')
      await page.getByLabel('Bus route', { exact: true }).selectOption('R003')
      await page.getByLabel('Bus capacity', { exact: true }).fill('30')
      await page.getByRole('button', { name: 'Save bus', exact: true }).click()
      await page.getByText('Bus saved.', { exact: true }).waitFor()
      const busSection = page.locator('section', { has: page.getByRole('heading', { name: 'Bus management' }) })
      const driverSection = page.locator('section', { has: page.getByRole('heading', { name: 'Driver management & assignments' }) })
      const busRow = busSection.locator('tbody tr', { hasText: 'AP39 T 1030' })
      await busRow.waitFor()

      // Duplicate bus is rejected.
      await page.getByLabel('Bus ID', { exact: true }).fill('BUS103')
      await page.getByLabel('Bus number', { exact: true }).fill('AP39 T 1030')
      await page.getByLabel('Bus route', { exact: true }).selectOption('R003')
      await page.getByRole('button', { name: 'Save bus', exact: true }).click()
      await page.getByText('Bus already exists', { exact: true }).waitFor()

      // Driver + assignment
      await page.getByLabel('Driver ID', { exact: true }).fill('DRV004')
      await page.getByLabel('Driver name', { exact: true }).fill('Test Driver')
      await page.getByLabel('Driver email', { exact: true }).fill('test.driver@example.com')
      await page.getByLabel('Assign bus to driver', { exact: true }).selectOption('BUS103')
      await page.getByRole('button', { name: 'Save driver', exact: true }).click()
      await page.getByText('Driver saved.', { exact: true }).waitFor()
      const driverRow = driverSection.locator('tbody tr', { hasText: 'test.driver@example.com' })
      await driverRow.waitFor()
      assert.equal(await driverRow.locator('select').inputValue(), 'BUS103')
      assert.equal(await page.getByLabel('Assigned bus for Test Driver', { exact: true }).inputValue(), 'BUS103')

      // Edit the bus (the Bus ID field is read-only while editing).
      await busRow.getByRole('button', { name: 'Edit', exact: true }).click()
      await page.getByText('Editing BUS103.', { exact: true }).waitFor()
      assert.equal(await page.getByLabel('Bus ID', { exact: true }).isEditable(), false)
      await page.getByLabel('Bus status', { exact: true }).selectOption('inactive')
      await page.getByLabel('Bus capacity', { exact: true }).fill('28')
      await page.getByRole('button', { name: 'Update bus', exact: true }).click()
      await page.getByText('Bus updated.', { exact: true }).waitFor()
      await busRow.getByText('Inactive', { exact: true }).waitFor()
      assert.equal(await page.getByLabel('Assigned bus for Test Driver', { exact: true }).inputValue(), 'BUS103')

      // Remove the bus and confirm the driver is unassigned.
      await busRow.getByRole('button', { name: 'Remove', exact: true }).click()
      await page.getByText('Bus removed.', { exact: true }).waitFor()
      await waitUntil(async () => (await busSection.locator('tbody tr', { hasText: 'AP39 T 1030' }).count()) === 0, {
        message: 'removed bus is still in the table',
      })
      assert.equal(await page.getByLabel('Assigned bus for Test Driver', { exact: true }).inputValue(), '')

      // Admin can also open the passenger view.
      await page.getByRole('button', { name: 'passenger', exact: true }).click()
      await page.getByRole('heading', { name: 'Live map' }).waitFor()
      assert.ok(await page.getByLabel('Search bus or route', { exact: true }).isVisible())
    } finally {
      await context.close()
    }
    assert.deepEqual(errors, [])
  })

  await t.test('local demo data persists across refresh and resets on request', async () => {
    const { context, page, errors } = await openPage(browser)
    try {
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      await signInDemo(page, 'admin')
      await page.getByRole('heading', { name: 'Bus management' }).waitFor()

      await page.getByLabel('Stop ID', { exact: true }).fill('STOP010')
      await page.getByLabel('Stop name', { exact: true }).fill('Persist Stop')
      await page.getByLabel('Stop latitude', { exact: true }).fill('15.71')
      await page.getByLabel('Stop longitude', { exact: true }).fill('78.11')
      await page.getByRole('button', { name: 'Save stop', exact: true }).click()
      await page.getByText('Stop saved.', { exact: true }).waitFor()
      await page.getByText('Persist Stop', { exact: true }).first().waitFor()

      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.getByRole('heading', { name: 'Sign in (demo)' }).waitFor()
      await signInDemo(page, 'admin')
      await page.getByRole('heading', { name: 'Bus management' }).waitFor()
      await page.getByText('Persist Stop', { exact: true }).first().waitFor()

      await page.getByRole('button', { name: 'Sign out', exact: true }).click()
      await page.getByRole('heading', { name: 'Sign in (demo)' }).waitFor()
      await Promise.all([
        page.waitForEvent('load'),
        page.getByRole('button', { name: 'Reset demo data', exact: true }).click(),
      ])
      await page.getByRole('heading', { name: 'Sign in (demo)' }).waitFor()
      await signInDemo(page, 'admin')
      await page.getByRole('heading', { name: 'Bus management' }).waitFor()
      assert.equal(await page.getByText('Persist Stop', { exact: true }).count(), 0, 'reset should remove the added stop')
    } finally {
      await context.close()
    }
    assert.deepEqual(errors, [])
  })

  await t.test('mobile viewport shows the passenger dashboard without page overflow', async () => {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 390, height: 844 } })
    try {
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      await signInDemo(page, 'passenger')
      await page.getByRole('heading', { name: 'Live map' }).waitFor()
      await page.locator('.leaflet-container').waitFor()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      assert.ok(overflow <= 1, `page overflows horizontally by ${overflow}px on a 390px viewport`)
      assert.ok(await page.getByLabel('Search bus or route', { exact: true }).isVisible())
      const mapBox = await page.locator('.leaflet-container').boundingBox()
      assert.ok(mapBox && mapBox.width <= 390, 'map should fit inside the mobile viewport')
    } finally {
      await context.close()
    }
    assert.deepEqual(errors, [])
  })
})
