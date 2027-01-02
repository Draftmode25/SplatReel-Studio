const run = require('./browser.cjs'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  { pathToFileURL } = require('node:url')
const path = 'artifacts/score/'
fs.mkdirSync(path, { recursive: true })
run(
  async (p, req) => {
    const btn = async (id) => p.click('#' + id, { timeout: 6000 })
    const grab = async (id, file) => {
      const dl = p.waitForEvent('download', { timeout: 150000 })
      await btn(id)
      const item = await dl
      await item.saveAs(path + file)
      return fs.readFileSync(path + file)
    }
    const ready = async () =>
      p.waitForFunction(
        () => document.getElementById('soundStatus')?.innerText.includes('Stereo'),
        null,
        { timeout: 12000 }
      )
    await btn('example')
    await p.waitForSelector('#welcome', { state: 'hidden', timeout: 45000 })
    await btn('soundTab')
    await ready()
    console.log('Opened', await p.innerText('#soundStatus'))
    await p.screenshot({ path: path + 'panel.jpg', quality: 93 })
    const original = await grab('getWave', 'mix.wav')
    assert.equal(original.length, 25 * 48000 * 4 + 44)
    await btn('first')
    await btn('play')
    await p.waitForTimeout(450)
    await btn('newMix')
    await ready()
    await p.selectOption('#rate', '1.5')
    await p.waitForTimeout(550)
    await p.selectOption('#rate', '1')
    await btn('play')
    const variant = await grab('getWave', 'variation.wav')
    assert(!original.equals(variant))
    await btn('offsets')
    const input = async (id, x) => {
      await p.fill('#' + id, String(x))
      await p.press('#' + id, 'Enter')
    }
    await input('num-hit', 9999)
    assert.equal(await p.inputValue('#mix-hit'), '1000')
    await input('num-hit', -250)
    await p.click('[data-layer=tail]')
    await btn('sources')
    await p.selectOption('#mix-place', '1')
    await p.selectOption('#mix-melody', '2')
    await p.screenshot({ path: path + 'sources.jpg', quality: 93 })
    await btn('levels')
    await input('num-scan', 68)
    await p.selectOption('#soundStyle', '3')
    await p.click('[data-id=survey]')
    await p.getByRole('button', { name: 'Timing', exact: true }).click()
    await input('duration', 6)
    await btn('soundTab')
    await ready()
    const now = await grab('getWave', 'short.wav')
    assert.equal(now.length, 6 * 48000 * 4 + 44)
    const saved = await grab('save', 'test.splatreel.json')
    assert.equal(JSON.parse(saved).state.sound.place.sample, 1)
    assert.equal(JSON.parse(saved).state.sound.melody.sample, 2)
    assert.equal(JSON.parse(saved).state.sound.hit.delay, -250)
    await btn('soundReset')
    await p
      .locator('#projectFile')
      .setInputFiles({ name: 'test.splatreel.json', mimeType: 'application/json', buffer: saved })
    await p.waitForFunction(() => document.getElementById('soundStyle')?.value === '3')
    await ready()
    const restored = await grab('getWave', 'loaded.wav')
    // Audio graph summing order can differ in the last quantization bit.
    assert.equal(now.length, restored.length)
    let delta = 0
    for (let k = 44; k < now.length; k += 2)
      delta = Math.max(delta, Math.abs(now.readInt16LE(k) - restored.readInt16LE(k)))
    assert(delta <= 1, 'project audio changed by ' + delta)
    await btn('export')
    await p.selectOption('#resolution', '360')
    await p.selectOption('#fps', '24')
    await p.selectOption('#motionBlur', '1')
    await grab('render', 'test.mp4')
    await p.waitForSelector('#modal', { state: 'hidden' })
    await btn('soundOn')
    await btn('export')
    assert.match(await p.innerText('#modalContent'), /Silent/)
    await btn('close')
    await p.locator('#audioFile').setInputFiles(path + 'mix.wav')
    await btn('export')
    assert.match(await p.innerText('#modalContent'), /Stereo soundtrack/)
    await btn('close')
    await btn('soundOn')
    await ready()
    assert.equal(await p.locator('#audioFile').evaluate((e) => e.files.length), 0)

    await p.getByRole('button', { name: 'Timing', exact: true }).click()
    await input('duration', 25)
    await btn('soundTab')
    await btn('soundReset')
    await p.click('[data-id=split]')
    assert.doesNotMatch(await p.innerText('#soundPanel'), /Fountain|Burgstrasse|Kapellbr|Spreuerbr/)
    for (let k = 0; k < 4; k++) {
      await p.selectOption('#soundStyle', String(k))
      await ready()
      const bytes = await grab('getWave', 'kit' + k + '.wav')
      for (let i = 0; i < 250; i++) {
        let energy = 0
        for (let j = 0; j < 4800; j++) {
          const v = bytes.readInt16LE(44 + (i * 4800 + j) * 4) / 32768
          energy += v * v
        }
        assert(Math.sqrt(energy / 4800) > 0.033, 'Unexpected dip in kit ' + k + ' at ' + i / 10)
      }
    }
    for (const layer of ['melody', 'chords', 'intro', 'scan', 'marks', 'rise', 'hit', 'place', 'tail'])
      await p.click('[data-layer=' + layer + ']')
    await ready()
    const bed = await grab('getWave', 'bed.wav')
    // Both music controls are independent of the hum. Timing shifts the whole loop.
    await p.click('[data-layer=hum]')
    await p.click('[data-layer=melody]')
    await ready()
    const music = await grab('getWave', 'solo.wav')
    assert(music.subarray(44).some((v) => v !== 0))
    await btn('offsets')
    await input('num-melody', 250)
    const shifted = await grab('getWave', 'delayed.wav')
    for (let j = 0; j < 25 * 48000; j += 1337) {
      const before = music.readInt16LE(44 + j * 4)
      const after = shifted.readInt16LE(44 + ((j + 12000) % (25 * 48000)) * 4)
      assert(Math.abs(before - after) < 4, 'Melody offset changed playback')
    }
    await input('num-melody', 0)
    await btn('levels')
    await p.click('[data-layer=melody]')
    await p.click('[data-layer=chords]')
    const pads = await grab('getWave', 'pads.wav')
    assert(!pads.equals(music) && pads.subarray(44).some((v) => v !== 0))
    await p.click('[data-layer=chords]')
    await p.click('[data-layer=hum]')
    await btn('newMix')
    await ready()
    const other = await grab('getWave', 'other.wav')
    assert(!bed.equals(other))
    await p.click('[data-id=survey]')
    await btn('soundTab')
    await ready()
    const retimed = await grab('getWave', 'retimed.wav')
    assert(other.equals(retimed), 'Changing scan timing restarted the hum')
    await btn('soundReset')
    await p.click('[data-id=split]')
    for (const seconds of [3, 120]) {
      await p.getByRole('button', { name: 'Timing', exact: true }).click()
      await input('duration', seconds)
      await btn('soundTab')
      await ready()
      const pcm = await grab('getWave', 'split-' + seconds + '.wav')
      assert.equal(pcm.length, seconds * 48000 * 4 + 44)
      assert(pcm.subarray(44).some((v) => v !== 0))
    }
    assert.equal(req.length, 0)
    console.log('Offline mix, variant, sliders, save, restore, video, silent and import passed')
  },
  { offline: true, url: pathToFileURL(process.env.SOUND_HTML || 'release/SplatReel Studio.html').href }
).catch((e) => {
  console.error(e)
  process.exitCode = 1
})
