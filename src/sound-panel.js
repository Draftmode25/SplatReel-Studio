import { settings, arrange, choose, effects, layers, palettes, wav } from './sound'
import { clamp } from './motion'
const $ = (id) => document.getElementById(id)
export function createSound({ scene, seek, position, removeFile, save, error, icons }) {
  let ctx,
    voice,
    cache,
    requested,
    rendering = false,
    timer,
    mode = 'levels',
    custom = false
  const enabled = () => !!scene().s.sound?.enabled
  function stop() {
    if (!voice) return
    if (voice.player) {
      voice.player.pause()
      URL.revokeObjectURL(voice.player.src)
      voice = null
      return
    }
    const { gain, source } = voice
    const now = ctx.currentTime
    gain.gain.cancelAndHoldAtTime(now)
    gain.gain.linearRampToValueAtTime(0, now + 0.018)
    source.stop(now + 0.02)
    voice = null
  }
  function start() {
    if (!enabled() || !position().playing) return
    ctx ??= new AudioContext({ sampleRate: 48000 })
    ctx.resume().catch(error)
    if (!cache || cache.key !== requested?.key) {
      sync()
      return
    }
    const { time, rate, loop } = position()
    stop()
    // Browser media playback can time-stretch the mix for slow/fast preview.
    // The 1x preview uses the original PCM directly for fast seeking and looping.
    if (rate !== 1) {
      const player = new Audio(URL.createObjectURL(wav(cache.buffer)))
      player.preservesPitch = true
      player.playbackRate = rate
      player.loop = loop
      player.currentTime = time % cache.buffer.duration
      voice = { player }
      player.play().catch((e) => {
        if (voice?.player === player) error(e)
      })
      return
    }
    const source = ctx.createBufferSource(),
      gain = ctx.createGain()
    source.buffer = cache.buffer
    source.loop = loop
    gain.gain.value = 0
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.017)
    source.connect(gain).connect(ctx.destination)
    source.start(0, time % source.buffer.duration)
    voice = { source, gain }
  }
  function draw() {
    const canvas = $('mixWave')
    if (!canvas) return
    const c = canvas.getContext('2d'),
      w = canvas.width,
      h = canvas.height
    c.clearRect(0, 0, w, h)
    if (!cache || !enabled()) return
    const l = cache.buffer.getChannelData(0),
      r = cache.buffer.getChannelData(1)
    const { s } = scene()
    for (let i = 0; i < w; i += 5) {
      const t = i / w
      let energy = 0,
        count = 0
      for (let j = Math.floor(t * l.length); j < Math.min(l.length, ((i + 5) * l.length) / w); j += 5) {
        energy += l[j] * l[j] + r[j] * r[j]
        count += 2
      }
      const a = Math.max(1, Math.min(0.96, Math.sqrt(energy / count) * 4.2) * h * 0.5)
      c.fillStyle = t < s.scan ? '#efaa77' : t < s.reveal ? '#c7afe6' : t < s.back ? '#83d3d8' : '#ccc'
      c.fillRect(i, h / 2 - a, 3, 2 * a)
    }
  }
  function status(msg) {
    if ($('soundStatus')) $('soundStatus').textContent = msg
  }
  async function render() {
    if (rendering) return
    rendering = true
    try {
      while (requested && cache?.key !== requested.key) {
        const job = requested
        let buffer
        try {
          buffer = await arrange(job.s, job.g, job.auto)
        } catch (e) {
          if (requested !== job) continue
          throw e
        }
        if (requested !== job) continue
        cache = { key: job.key, buffer }
        draw()
        status(describe())
        if (ctx && position().playing) start()
      }
    } catch (e) {
      requested = null
      stop()
      status('Sound unavailable. Select New mix to retry.')
      error(e)
    } finally {
      rendering = false
    }
  }
  function describe() {
    if (!enabled()) return custom ? 'Using imported audio' : 'Sound off'
    const { s } = scene()
    return 'Mix ' + s.sound.seed + '  ·  ' + s.duration + ' s  ·  Stereo'
  }
  function sync() {
    if (!enabled()) {
      stop()
      requested = null
      cache = null
      draw()
      status(describe())
      return
    }
    const { s, g } = scene(),
      auto = choose(g)
    const key = JSON.stringify([
      s.duration,
      s.scan,
      s.reveal,
      s.back,
      s.preset,
      s.track,
      s.start,
      s.end,
      s.reverse,
      s.mode,
      s.smoothing,
      s.coverage,
      auto,
      s.sound,
    ])
    if (requested?.key === key) return
    requested = { key, g, auto, s: { ...s, sound: settings(s.sound) } }
    clearTimeout(timer)
    if (cache?.key === key) {
      status(describe())
      draw()
      if (position().playing) start()
      return
    }
    status('Mixing…')
    timer = setTimeout(render, 85)
  }
  async function buffer() {
    sync()
    if (!requested) throw Error('Enable the automatic soundtrack first.')
    const job = requested
    clearTimeout(timer)
    await render()
    while (rendering && job === requested && cache?.key !== job.key)
      await new Promise((r) => setTimeout(r, 20))
    if (cache?.key !== job.key) throw Error('The mix changed. Please try again.')
    return cache.buffer
  }
  function clock(t) {
    if ($('mixCursor')) $('mixCursor').style.left = t * 100 + '%'
  }
  function init(saved, legacy) {
    stop()
    requested = null
    cache = null
    custom = false
    scene().s.sound = settings(saved || { seed: 1 + Math.floor(Math.random() * 999999) }, !legacy)
    $('soundTab').hidden = false
    mode = 'levels'
  }
  function file(isFile) {
    custom = isFile
    if (isFile) scene().s.sound.enabled = false
    panel()
    sync()
  }
  function panel() {
    const { s, g } = scene(),
      m = s.sound
    const selected = choose(g)
    if (!custom) {
      $('audioBtn').querySelector('span').textContent = m.enabled ? 'Sound designer' : 'Add soundtrack'
      $('audioBtn').dataset.tip = 'Open the sound mixer or import an audio file'
      $('removeAudio').hidden = !m.enabled
    }
    const slider = (key, label, description, layer = false) => {
      const shift = layer && mode === 'offsets'
      const value = layer ? m[key][shift ? 'delay' : 'gain'] : m[key]
      const min = shift ? -1000 : 0,
        max = shift ? 1000 : layer ? 150 : key === 'density' ? 200 : 125
      const name = label + (shift ? ' offset in milliseconds' : ' percent')
      return `<div class="mixLine ${layer ? 'stem' : ''}" data-muted="${layer && m[key].mute}">
       ${layer ? '<button class="stemMute" data-layer="' + key + '" aria-label="Mute ' + label + '" aria-pressed="' + m[key].mute + '" title="' + (m[key].mute ? 'Unmute ' : 'Mute ') + label + '"><i data-lucide="' + (m[key].mute ? 'volume-x' : 'volume-2') + '"></i></button>' : ''}
       <label for="mix-${key}" data-tip="${description}">${label}</label>
       ${
         key === 'hum' && mode === 'offsets'
           ? '<span class="humTiming">Full duration</span>'
           : layer && mode === 'sources'
             ? `<select id="mix-${key}" data-sample="${key}" aria-label="${label} source">${['Kit · ' + effects[key][m.palette < 0 ? selected : m.palette], ...effects[key]].map((v, i) => '<option value="' + (i - 1) + '" ' + (m[key].sample === i - 1 ? 'selected' : '') + '>' + v + '</option>').join('')}</select>`
             : `<input type="range" id="mix-${key}" data-param="${key}" aria-label="${name}" min="${min}" max="${max}" value="${value}" step="1">
       <label class="val exact"><input type="number" class="exactValue" aria-label="${name} value" id="num-${key}" min="${min}" max="${max}" value="${value}">${shift ? 'ms' : '%'}</label>`
       }
     </div>`
    }
    $('soundPanel').innerHTML = `
    <div class="section soundHead">
     <label class="switch">Auto soundtrack<input type="checkbox" id="soundOn" ${m.enabled ? 'checked' : ''}></label>
     <div class="note" id="soundStatus" role="status"></div>
     <div id="mixEditor" ${m.enabled ? '' : 'hidden'}>
       <div class="soundPick"><select aria-label="Sound palette" id="soundStyle">${['Auto · ' + palettes[selected], ...palettes].map((v, i) => '<option value="' + (i - 1) + '" ' + (i - 1 === m.palette ? 'selected' : '') + '>' + v + '</option>').join('')}</select>
       <button id="newMix" data-tip="Compose a new melody and vary the hum and accents. Keep your kit and edits."><i data-lucide="shuffle"></i>New mix</button></div>
       <div id="waveBox" data-tip="Click to seek. Use Space to play the video with this mix."><canvas aria-label="Soundtrack waveform" id="mixWave" width="650" height="126"></canvas><i id="mixCursor"></i></div>
       ${slider('level', 'Master', 'Level of the complete mix')}
       ${slider('density', 'Tick rate', 'Frequency of camera accents')}
     </div>
    </div>
    ${
      m.enabled
        ? `<div class="section mixBody">
       <div class="mixModes">${['Levels', 'Offsets', 'Sources'].map((label) => `<button id="${label.toLowerCase()}" aria-pressed="${mode === label.toLowerCase()}">${label}</button>`).join('')}</div>
       ${layers.map((args) => slider(...args, true)).join('')}
       <div class="note">${mode === 'sources' ? 'Pick instruments and effects, or follow the kit.' : mode === 'offsets' ? 'Shift each layer earlier (−) or later (+) by up to one second.' : 'Each layer follows your timeline. Click a speaker to mute it.'}</div>
       <div class="soundActions"><button id="soundReset" class="plain">Reset mix</button><button id="getWave"><i data-lucide="download"></i>Save WAV</button></div>
    </div>`
        : ''
    }
    <div class="section soundFoot"><button class="wide" id="importSound"><i data-lucide="folder-open"></i>Import audio file</button>
    <div class="note">New mix writes music for your timeline. Mute Melody and Chords for effects only.</div></div>`
    $('soundOn').onchange = () => {
      const on = $('soundOn').checked
      if (on && custom) removeFile()
      m.enabled = on
      panel()
      sync()
      if (on && position().playing) start()
    }
    $('importSound').onclick = () => $('audioFile').click()
    $('soundStyle').onchange = (e) => {
      m.palette = +e.target.value
      panel()
      sync()
    }
    $('newMix').onclick = () => {
      m.seed = (m.seed % 999999) + 1
      sync()
    }
    const jump = (e) => {
      const box = $('waveBox').getBoundingClientRect()
      seek(clamp((e.clientX - box.left) / box.width))
    }
    $('waveBox').onpointerdown = (e) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      jump(e)
    }
    $('waveBox').onpointermove = (e) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) jump(e)
    }
    if (m.enabled) {
      for (const choice of ['levels', 'offsets', 'sources'])
        $(choice).onclick = () => {
          mode = choice
          panel()
        }
      for (const field of $('soundPanel').querySelectorAll('[data-sample]'))
        field.onchange = () => {
          m[field.dataset.sample].sample = +field.value
          sync()
        }
      $('soundReset').onclick = () => {
        s.sound = settings({ seed: m.seed })
        mode = 'levels'
        panel()
        sync()
      }
      $('getWave').onclick = async () => {
        try {
          save(wav(await buffer()))
        } catch (e) {
          error(e)
        }
      }
      for (const button of $('soundPanel').querySelectorAll('[data-layer]')) {
        button.onclick = () => {
          const stem = m[button.dataset.layer]
          stem.mute = !stem.mute
          panel()
          sync()
        }
      }
      for (const el of $('soundPanel').querySelectorAll('[data-param]')) {
        const key = el.dataset.param,
          field = $('num-' + key)
        const paint = () => {
          field.value = el.value
          el.style.setProperty('--pos', (100 * (el.value - el.min)) / (el.max - el.min) + '%')
        }
        paint()
        el.oninput = () => {
          if (typeof m[key] === 'number') m[key] = +el.value
          else m[key][mode === 'offsets' ? 'delay' : 'gain'] = +el.value
          paint()
          sync()
        }
        field.onfocus = () => field.select()
        field.onchange = () => {
          if (field.value === '') paint()
          else {
            el.value = field.value
            el.oninput()
          }
        }
        field.onkeydown = (e) => {
          if (e.key === 'Escape') paint()
          if (e.key === 'Escape' || e.key === 'Enter') field.blur()
        }
      }
    }
    icons()
    draw()
    clock(position().time / s.duration)
    status(enabled() && requested?.key !== cache?.key ? 'Mixing…' : describe())
  }
  return { init, file, sync, panel, start, stop, enabled, buffer, clock }
}
