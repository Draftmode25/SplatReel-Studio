const run = require('./browser.cjs')
const fs = require('node:fs')
fs.mkdirSync('docs/images', { recursive: true })
run(
  async (p) => {
    const shot = async (name) => {
      await p.mouse.move(10, 15)
      await p.waitForTimeout(900)
      await p.screenshot({ path: 'docs/images/' + name + '.png' })
      console.log('Saved ' + name)
    }
    const at = async (t) => {
      const r = await p.locator('#timeline').boundingBox()
      await p.mouse.click(r.x + r.width * t, r.y + 10)
    }
    const tab = (name) => p.getByRole('button', { name, exact: true }).click()
    await shot('welcome')
    await p.click('#example')
    await p.waitForSelector('#welcome', { state: 'hidden' })
    await at(0.24)
    await shot('studio')
    await tab('Sound')
    await p.waitForFunction(() => document.querySelector('#soundStatus')?.textContent.includes('Stereo'))
    await shot('sound')
    await tab('Look')
    await p.click('#config')
    await shot('import')
    await p.keyboard.press('Escape')
    await p.click('[data-id=survey]')
    await tab('Camera')
    await p.selectOption('#mode', 'orbit')
    await p.selectOption('#orbitTarget', 'capture')
    await at(0.235)
    await shot('orbit')
    await tab('Look')
    await p.click('[data-id=split]')
    await p.click('[aria-label="Mint"]')
    await p.selectOption('#feed', 'pano')
    await at(0.24)
    await shot('split')
    await p.click('[data-id=trail]')
    await p.selectOption('#ratio', '4:5')
    await tab('Timing')
    await at(0.753)
    await shot('reveal')
    await p.click('#export')
    await shot('export')
  },
  { scale: 2 }
).catch((e) => {
  console.error(e)
  process.exitCode = 1
})
