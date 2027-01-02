const run = require('./browser.cjs')
const assert = require('node:assert/strict')
const fs = require('node:fs')
async function smoke(offline, url) {
  await run(
    async (p, requests) => {
      assert.equal(await p.title(), 'SplatReel Studio')
      assert(!requests.some((r) => r.includes('/sample/')))
      if (await p.isVisible('#analyticsInvite')) await p.click('#analyticsInvite [data-consent=no]')
      await p.click('#example')
      await p.waitForSelector('#welcome', { state: 'hidden', timeout: 120000 })
      assert.match(await p.innerText('#stats'), /380,000 splats/)
      if (offline) assert.equal(requests.length, 0)
      else assert.equal(requests.filter((r) => r.includes('/sample/')).length, 3)
      const tab = (name) => p.getByRole('button', { name, exact: true }).click()
      await tab('Sound')
      await p.waitForFunction(() =>
        document.querySelector('#soundStatus')?.textContent.includes('Stereo')
      )
      assert.equal(await p.isChecked('#soundOn'), true)
      await p.click('[data-id=survey]')
      await tab('Camera')
      await p.selectOption('#mode', 'orbit')
      await p.selectOption('#orbitTarget', 'capture')
      const radius = p.locator('#v_distance')
      for (const [input, value] of [
        ['999', 4],
        ['-1', 0.05],
        ['0.4', 0.4],
      ]) {
        await radius.fill(input)
        await radius.press('Enter')
        assert.equal(+(await p.inputValue('#distance')), value)
      }
      await p.click('#previewOrbit')
      await p.waitForFunction(() =>
        document.getElementById('status').textContent.includes('Splat reveal')
      )
      const save = p.waitForEvent('download')
      await p.click('#save')
      const project = await save
      assert.match(project.suggestedFilename(), /\.splatreel\.json$/)
      const bytes = fs.readFileSync(await project.path())
      assert.equal(JSON.parse(bytes).state.distance, 0.4)
      await p.click('#reset')
      await p
        .locator('#projectFile')
        .setInputFiles({ name: 'legacy.splatcut.json', mimeType: 'application/json', buffer: bytes })
      await p.waitForFunction(() => document.querySelector('#v_distance')?.value === '0.4', null, {
        timeout: 120000,
      })
      await p.click('[data-id=split]')
      await tab('Look')
      await p.fill('#splitTitle', 'Fountain')
      assert.equal(await p.inputValue('#splitTitle'), 'Fountain')
      if (!offline && !url) {
        await tab('Timing')
        await p.fill('#duration', '3')
        await p.press('#duration', 'Tab')
        await p.click('#export')
        await p.selectOption('#resolution', '360')
        await p.selectOption('#fps', '24')
        await p.selectOption('#motionBlur', '1')
        const download = p.waitForEvent('download', { timeout: 180000 })
        await p.click('#render')
        const file = await download
        const data = fs.readFileSync(await file.path())
        assert.equal(data.toString('ascii', 4, 8), 'ftyp')
        assert(data.length > 10000)
        console.log('Exported MP4', data.length, 'bytes')
      }
      console.log('Passed', url || (offline ? 'standalone' : 'hosted'))
    },
    { offline, url }
  )
}
async function main() {
  if (process.env.SITE_URL) return smoke(false, process.env.SITE_URL)
  await smoke(false)
  await smoke(true)
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
