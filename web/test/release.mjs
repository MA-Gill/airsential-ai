import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = new URL(process.argv[2] ?? 'https://example.invalid')
if (!process.argv[2] || (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname))) {
  throw new Error('Usage: node test/release.mjs https://<deployed-host>')
}
assert.equal(url.pathname + url.search + url.hash, '/', 'Provide the site origin, not a route')
assert(!url.username && !url.password, 'Use a signed-out URL')
const browser = await chromium.launch()
let failed = false

try {
  const api = await browser.newContext()
  const endpoint = new URL('/api/ask', url).href
  const unsupportedMethod = await api.request.get(endpoint)
  assert.equal(unsupportedMethod.status(), 405, 'Production function must reject GET')
  const body = await api.request.post(endpoint, { data: { text: 'Lahore archive' } })
  assert.equal(body.status(), 200, '/api/ask POST')
  assert.deepEqual(await body.json(), { intent: 'history' })
  const badBody = await api.request.post(endpoint, { data: { text: 'x'.repeat(201) } })
  assert.equal(badBody.status(), 400, 'Production function must reject oversized questions')
  console.log('PASS /api/ask: POST 200, GET 405, long question 400')
  await api.close()

  // Fresh browser contexts, no cookies or sign-in; do not stub provider responses.
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 960 } })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    const check = async (name, fn) => {
      try {
        await fn()
        console.log('PASS', width, name)
      } catch (error) {
        failed = true
        console.error('FAIL', width, name, error.message.split('\n')[0])
      }
    }
    const btn = name => page.getByRole('button', { name, exact: true })
    try {
      assert.equal((await page.goto(url.href, { waitUntil: 'domcontentloaded' })).status(), 200)
      await page.getByRole('heading', { name: 'Lahore', exact: true }).waitFor()
      await check('layout, including map', async () => {
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        await page.locator('.leaflet-container').waitFor()
      })
      await check('OpenStreetMap tiles', async () => {
        await page.locator('img.leaflet-tile-loaded').first().waitFor({ timeout: 12000 })
        assert(await page.locator('img.leaflet-tile-loaded').first().evaluate(img => img.naturalWidth > 0))
      })
      await check('Lahore weather', async () => {
        const temp = page.locator('.metric').filter({ hasText: 'Temperature' }).locator('strong')
        await temp.filter({ hasText: /\d.*°C/ }).waitFor({ timeout: 27000 })
        console.log('  weather:', await temp.innerText())
      })
      await check('Lahore air quality', async () => {
        const pm = page.locator('.metric').filter({ hasText: 'PM2.5' }).locator('strong')
        await pm.filter({ hasText: /^\d[\d,.]*$/ }).waitFor({ timeout: 27000 })
        console.log('  air:', await pm.innerText())
      })
      await check('Ravi grid discharge', async () => {
        await page.getByText('River flow', { exact: true }).click()
        await page.getByRole('heading', { name: 'Ravi · Lahore', exact: true }).waitFor()
        await page.locator('.flow strong, .flow b').filter({ hasText: /\d.*m³\/s/ }).first().waitFor({ timeout: 27000 })
      })
      await check('Hive replay, citations and follow-up', async () => {
        await btn('✦ Ask AirSential').click()
        await btn('Lahore archive').click()
        const answer = page.locator('.reply').first()
        await answer.getByText(/Hive archive total was 5.3/).waitFor({ timeout: 12000 })
        assert.match(await answer.getByRole('link', { name: /Source/ }).getAttribute('href'), /^https:\/\/archive-api\.open-meteo\.com\//)
        await page.getByRole('textbox', { name: 'Question', exact: true }).fill('Which day was wettest?')
        await btn('Send').click()
        await answer.getByText(/2024-07-03.*3.2 mm/).waitFor({ timeout: 12000 })
        await btn('Six-site archive example').click()
        await answer.getByText(/Madhopur.*2024-07-02 UTC.*105.41 m³\/s/).waitFor({ timeout: 12000 })
        assert.match(await answer.getByRole('link', { name: /Source/ }).getAttribute('href'), /^https:\/\/flood-api[.]open-meteo[.]com\//)
      })
      await check('no script errors', () => assert.deepEqual(errors, []))
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}
if (failed) process.exitCode = 1
