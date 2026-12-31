const assert = require('node:assert/strict')
const fs = require('node:fs')
const { chromium, devices } = require('playwright-core')
const run = require('./browser.cjs')
async function test() {
  fs.mkdirSync('artifacts', { recursive: true })
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  })
  try {
    for (const [model, phone] of [
      ['iPhone 13', true],
      ['Pixel 7', true],
      ['iPad Mini', false],
      ['Desktop Chrome', false],
    ]) {
      const options = { ...devices[model], deviceScaleFactor: 1, serviceWorkers: 'block' }
      if (!phone && model === 'Desktop Chrome') options.viewport = { width: 1300, height: 760 }
      const p = await browser.newPage(options)
      p.setDefaultTimeout(6500)
      const third = [],
        errors = []
      p.on('pageerror', (e) => errors.push(e.message))
      await p.route('**/*', (req) => {
        const url = new URL(req.request().url())
        if (url.hostname === 'splatreel.com') {
          const path = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
          return req.fulfill({ path: 'dist/' + path })
        }
        third.push(url.toString())
        return req.fulfill({
          contentType: 'application/javascript',
          body: 'document.cookie="_ga=mock;path=/;secure"',
        })
      })
      await p.goto('https://splatreel.com/?private=hidden')
      await p.waitForSelector(phone ? '#phoneTitle' : '#example')
      assert.equal(await p.isVisible('#phoneInfo'), phone)
      await p.screenshot({ path: 'artifacts/' + model + '.png' })
      await p.click('.privacy [data-notice=noticeLegal]')
      assert.match(await p.innerText('#noticeLegal'), /Staldenweg 3/)
      await p.click('#siteDialog [data-notice=noticePrivacy]')
      assert.match(await p.innerText('#noticePrivacy'), /Google Analytics/)
      await p.click('#noticeClose')
      assert.equal(third.length, 0)
      if (!phone) {
        await p.click('#analyticsInvite [data-consent=no]')
        await p.reload()
        assert.equal(await p.isVisible('#analyticsInvite'), false)
        assert.equal(third.length, 0)
        await p.click('.privacy [data-notice=noticeChoice]')
        await p.click('#noticeChoice [data-consent=yes]')
        await p.waitForFunction(() => document.cookie.includes('_ga=mock'))
        assert.equal(third.length, 1)
        assert.match(third[0], /gtag\/js\?id=G-/)
        await p.click('.privacy [data-notice=noticeChoice]')
        await p.click('#noticeChoice [data-consent=no]')
        assert.equal(await p.locator('#statisticsFrame').count(), 0)
        assert.equal(await p.evaluate(() => document.cookie.includes('_ga=')), false)
        await p.reload()
        assert.equal(third.length, 1)
      }
      assert.deepEqual(errors, [])
      console.log(model, 'passed')
      await p.close()
    }
  } finally {
    await browser.close()
  }
  await run(
    async (p) => {
      await p.evaluate(async () => {
        await navigator.serviceWorker.ready
      })
      await p.waitForFunction(() => !!navigator.serviceWorker.controller)
      const cdp = await p.context().newCDPSession(p)
      const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
      console.log('installability', installabilityErrors)
      assert.deepEqual(installabilityErrors, [])
      await p.context().setOffline(true)
      await p.reload()
      await p.waitForSelector('#example')
      assert.equal(await p.title(), 'SplatReel Studio')
      console.log('offline app shell passed')
    },
    { persistent: true, url: process.env.SITE_URL }
  )
}
test().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
