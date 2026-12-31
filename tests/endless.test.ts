import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { chromium, type Browser } from 'playwright-core'

const script = readFileSync(join(import.meta.dirname, '../src/endless.js'), 'utf8')
const article = (n: number) => `<article><h1>${n}</h1><section id="same" style="height:4000px"></section></article>`
const home = `<!doctype html><main>${article(4)}<section class="earlier"><h2>Earlier updates</h2><ul>${[3, 2, 1]
  .map((n) => `<li><a href="/updates/${n}/">${n}</a></li>`)
  .join('')}</ul></section></main><script type="module">${script}</script>`

let browser: Browser
before(async () => {
  browser = await chromium.launch({ channel: 'chrome' })
})
after(() => browser.close())

async function open(missing?: number) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } })
  const requested: number[] = []
  await page.route('**/*', (route) => {
    const n = Number(/\/updates\/(\d+)\/$/.exec(route.request().url())?.[1])
    if (n) requested.push(n)
    if (n === missing) return route.fulfill({ status: 404, body: '' })
    return route.fulfill({ contentType: 'text/html', body: n ? `<main>${article(n)}</main>` : home })
  })
  await page.goto('http://blog.invalid/')
  const titles = () => page.locator('h1').allTextContents()
  const scroll = () => page.evaluate('scrollTo(0, document.body.scrollHeight)')
  return { page, requested, titles, scroll }
}

test('loads one older update each time the reader nears the end', async () => {
  const { page, requested, titles, scroll } = await open()
  await page.waitForTimeout(200)
  assert.deepEqual(requested, [], 'nothing loads before scrolling')
  for (const expected of [
    ['4', '3'],
    ['4', '3', '2'],
    ['4', '3', '2', '1'],
  ]) {
    await scroll()
    await page
      .locator('h1')
      .nth(expected.length - 1)
      .waitFor()
    await page.waitForTimeout(200)
    assert.deepEqual(await titles(), expected)
  }
  assert.deepEqual(requested, [3, 2, 1])
  assert.equal(await page.locator('.earlier').count(), 0)
  assert.equal(await page.locator('#same').count(), 1)
})

test('leaves links to the remaining updates when one fails to load', async () => {
  const { page, titles, scroll } = await open(2)
  await scroll()
  await page.locator('h1').nth(1).waitFor()
  await scroll()
  await page.locator('.earlier:not(.loading)').waitFor()
  assert.deepEqual(await titles(), ['4', '3'])
  assert.deepEqual(await page.locator('.earlier a').allTextContents(), ['2', '1'])
})
