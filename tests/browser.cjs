const { chromium } = require('playwright-core')
const { once } = require('node:events')
const { pathToFileURL } = require('node:url')
const serve = require('../scripts/serve.cjs')
module.exports = async function run(test, { offline = false, scale = 1, persistent = false, url } = {}) {
  const server = serve(0)
  await once(server, 'listening')
  let browser
  try {
    const errors = []
    const options = {
      channel: process.env.BROWSER_CHANNEL || 'chrome',
      args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    }
    browser = persistent
      ? await chromium.launchPersistentContext('', options)
      : await chromium.launch(options)
    const page = persistent
      ? await browser.newPage()
      : await browser.newPage({
          viewport: { width: 1600, height: 1000 },
          deviceScaleFactor: scale,
        })
    page.setDefaultTimeout(45000)
    page.on('pageerror', (e) => {
      console.error(e)
      errors.push(e.message)
    })
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        console.error(msg.text().slice(0, 300))
        errors.push(msg.text().slice(0, 180))
      }
    })
    if (offline) await page.context().setOffline(true)
    const requests = []
    page.on('request', (req) => {
      if (/^https?:/.test(req.url())) requests.push(req.url())
    })
    await page.goto(
      url ||
        (offline
          ? pathToFileURL('release/SplatReel Studio.html').href
          : 'http://127.0.0.1:' + server.address().port + '/')
    )
    await page.waitForSelector('#example')
    await page.evaluate(() => document.fonts.ready)
    await test(page, requests)
    if (errors.length) throw Error(errors.join('\n'))
  } finally {
    await browser?.close()
    server.close()
  }
}
