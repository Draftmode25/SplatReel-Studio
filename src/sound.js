import { clamp, dot } from './motion'

const bank = __EFFECTS__
export const palettes = ['Glass', 'Dew', 'Timber', 'Carbon']
export const effects = {
  melody: ['Crystal bells', 'Soft harp', 'Wood mallet', 'Electric keys'],
  chords: ['Silk pad', 'Warm pad', 'Strings', 'Dark pad'],
  hum: ['Velvet', 'Mist', 'Amber', 'Graphite'],
  intro: ['Air pass', 'Soft rush', 'Broad sweep', 'Deep rush'],
  scan: ['Fine grains', 'Sparkle', 'Wood drops', 'Dry particles'],
  marks: ['Glass click', 'Droplet', 'Wood tap', 'Shutter'],
  rise: ['Air lift', 'Shimmer', 'Wide lift', 'Pressure'],
  hit: ['Pulse', 'Bloom', 'Thump', 'Deep impact'],
  place: ['City air', 'Flowing water', 'Quiet hall', 'Distant wind'],
  tail: ['Soft rush', 'Broad sweep', 'Air pass', 'Low pass'],
}
export const layers = [
  ['melody', 'Melody', 'A new instrumental phrase for each mix, tuned to the hum'],
  ['chords', 'Chords', 'Sustained harmony that opens up at the reveal'],
  ['hum', 'Hum', 'A continuous, fixed-pitch sound generated for the entire loop'],
  ['intro', 'Opening', 'First sweep and scan start'],
  ['scan', 'Scan texture', 'Particles underneath the scan and transition'],
  ['marks', 'Camera ticks', 'Short accents placed at camera changes'],
  ['rise', 'Transition', 'Air sweep into the reveal'],
  ['hit', 'Reveal hit', 'Impact as the splat comes into focus'],
  ['place', 'Ambience', 'Environmental sound behind the finished scene'],
  ['tail', 'Loop return', 'Closing sweep into the next pass'],
]
const number = (x, d, lo, hi) => (Number.isFinite(x) ? clamp(x, lo, hi) : d)
export function settings(v = {}, enabled = true) {
  const mix = {
    enabled: typeof v.enabled === 'boolean' ? v.enabled : enabled,
    palette: Math.round(number(v.palette, -1, -1, 3)),
    seed: Math.floor(number(v.seed, 1, 1, 999999)),
    level: number(v.level, 90, 0, 125),
    density: number(v.density, 100, 0, 200),
  }
  const defaults = { hum: 54, place: 60, scan: 84, marks: 82 }
  for (const [key] of layers) {
    const a = v[key]
    mix[key] = {
      sample: Math.round(number(a?.sample, -1, -1, 3)),
      gain: number(a?.gain, defaults[key] ?? 100, 0, 150),
      delay: number(a?.delay, 0, -1000, 1000),
      mute: a?.mute === true,
    }
  }
  return mix
}
export function choose(g) {
  return g.orbit ? 1 : 0
}
const sr = 48000
let library
// Calibrate dynamics once per effect. Keep the relative dynamics inside every clip intact.
function measure(buffer, texture) {
  const l = buffer.getChannelData(0),
    r = buffer.getChannelData(1)
  let peak = 0,
    block = 0,
    maxBlock = 0,
    sum = 0
  for (let i = 0; i < l.length; i++) {
    peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]))
    const energy = (l[i] * l[i] + r[i] * r[i]) / 2
    sum += energy
    block += energy
    if (i % 2400 === 2399 || i === l.length - 1) {
      maxBlock = Math.max(maxBlock, block)
      block = 0
    }
  }
  const rms = Math.sqrt(texture ? sum / l.length : maxBlock / 2400)
  return { buffer, scale: 1 / Math.max(0.00001, rms, peak / (texture ? 10 : 5)) }
}
async function load(ctx) {
  if (!library)
    library = Promise.all(
      Object.entries(bank).map(async ([layer, data]) => [
        layer,
        await Promise.all(
          data.map(async (text) => {
            const input = Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
            return measure(
              await ctx.decodeAudioData(input.buffer),
              layer === 'scan' || layer === 'place'
            )
          })
        ),
      ])
    )
      .then((items) => Object.fromEntries(items))
      .catch((e) => {
        library = null
        throw e
      })
  return library
}

function random(seed) {
  let state = Math.imul(seed, 2654435761)
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
}
// A single oscillator bank and diffuse air bed, independent of all edit points.
// Round the number of periods, so the oscillator phase is exact at the loop seam.
let lastBed
function atmosphere(ctx, seed, kit) {
  const n = ctx.length,
    key = [seed, kit, n].join('/')
  if (lastBed?.key === key) return lastBed
  const rnd = random(seed + 137 * kit)
  const hz = [59, 65, 55, 49][kit] + (rnd() - 0.5) * 5
  const cycles = Math.round((n * hz) / sr)
  const wave = ctx.createBuffer(2, n, sr),
    len = 4096
  const weights = [1, 0.34 + rnd() * 0.18, 0.125 + rnd() * 0.12, 0.05 + rnd() * 0.045, 0.035]
  const phases = weights.map(() => rnd() * 2 * Math.PI)
  const air = ctx.createBuffer(2, n, sr)
  for (let side = 0; side < 2; side++) {
    const table = new Float32Array(len + 1)
    for (let i = 0; i <= len; i++) {
      for (let k = 0; k < weights.length; k++) {
        table[i] +=
          0.099 * weights[k] * Math.sin((2 * Math.PI * i * (k + 1)) / len + phases[k] + side * k * 0.19)
      }
    }
    const y = wave.getChannelData(side),
      z = air.getChannelData(side)
    // Periodic filter history keeps the low noise floor continuous on repeat.
    const noise = random(seed + 341 + side * 4829)
    for (let i = 0; i < n; i++) z[i] = noise() - 0.5
    let low = 0,
      mid = 0,
      sub = 0,
      softened = 0,
      high = 0
    for (let i = -8192; i < n; i++) {
      const white = z[i < 0 ? n + i : i]
      sub += 0.004 * (white - sub)
      low += 0.029 * (white - low)
      mid += 0.154 * (white - mid)
      high += 0.43 * (white - high)
      softened += 0.048 * (low - softened)
      if (i < 0) continue
      const position = (i * cycles) / n
      const index = (position - Math.floor(position)) * len
      const j = index | 0
      const tone = table[j] + (index - j) * (table[j + 1] - table[j])
      y[i] = tone + 1.31 * (softened - sub) + 0.127 * (mid - low) + 0.016 * (high - mid)
      z[i] = 0.45 * (mid - low) + 0.15 * (high - mid) + 0.75 * (low - sub)
    }
  }
  lastBed = { key, wave, air, root: (cycles * sr) / n }
  return lastBed
}
// Keep composition away from the preview thread. Changes to level, offset or
// mute reuse the existing PCM, including the tails across the loop point.
let lastScore
async function createScore(ctx, params) {
  const key = JSON.stringify(params)
  if (lastScore?.key === key) return lastScore
  const url = URL.createObjectURL(new Blob([__SCORE_WORKER__], { type: 'text/javascript' }))
  let worker
  try {
    worker = new Worker(url)
    const channels = await new Promise((resolve, reject) => {
      worker.onmessage = (e) => resolve(e.data)
      worker.onerror = (e) => reject(new Error(e.message || 'Music generation failed'))
      worker.postMessage(params)
    })
    function stereo(i) {
      const buffer = ctx.createBuffer(2, channels[i].length, 24000)
      buffer.copyToChannel(channels[i], 0)
      buffer.copyToChannel(channels[i + 1], 1)
      return buffer
    }
    lastScore = { key, melody: stereo(0), chords: stereo(2) }
    return lastScore
  } finally {
    worker?.terminate()
    URL.revokeObjectURL(url)
  }
}
const fade = Float32Array.from({ length: 128 }, (_, i) => Math.sin((Math.PI * 0.5 * i) / 127))
const fall = fade.slice().reverse()
export async function arrange(s, g, auto) {
  const m = s.sound,
    d = s.duration,
    A = s.scan * d,
    B = s.reveal * d,
    C = s.back * d
  if (!(d >= 3 && d <= 120 && A > 0 && B > A && C > B && C < d))
    throw Error('Check animation timing before generating audio.')
  const ctx = new OfflineAudioContext(2, Math.round(sr * d), sr),
    clips = await load(ctx)
  const id = m.palette < 0 ? auto : m.palette
  const rnd = random(m.seed)
  const selected = (layer) => (m[layer].sample < 0 ? id : m[layer].sample)
  const effect = (layer) => clips[layer][selected(layer)]
  const landing = B - Math.min(0.19, (B - A) * 0.055)
  const { wave, air, root } = atmosphere(ctx, m.seed, selected('hum'))
  const active = (key) => !m[key].mute && m[key].gain > 0
  if (active('melody') || active('chords')) {
    const score = await createScore(ctx, {
      duration: d,
      scan: A,
      landing,
      back: C,
      seed: m.seed,
      root,
      kit: id,
      lead: selected('melody'),
      pad: selected('chords'),
    })
    for (const key of ['melody', 'chords']) {
      if (!active(key)) continue
      const src = ctx.createBufferSource(),
        gain = ctx.createGain()
      src.buffer = score[key]
      src.loop = true
      gain.gain.value = m[key].gain / 100
      src.connect(gain).connect(ctx.destination)
      src.start(0, (d - m[key].delay / 1000) % d)
    }
  }
  if (active('hum')) {
    const src = ctx.createBufferSource(),
      gain = ctx.createGain()
    src.buffer = wave
    gain.gain.value = m.hum.gain / 100
    src.connect(gain).connect(ctx.destination)
    src.start(0)
  }
  // All assets run at native speed. For a short cut trim the head or tail.
  // When a layer crosses the loop seam both its playback and its envelope wrap.
  function cue(layer, time, length, level, attack, release, from = 0, pan = 0, asset = effect(layer)) {
    const cfg = m[layer]
    if (cfg.mute || !cfg.gain) return
    const len = Math.min(length, d, asset.buffer.duration - from)
    if (len < 0.006) return
    const t = (((time + cfg.delay / 1000) % d) + d) % d
    const a = Math.min(len * 0.48, attack),
      b = Math.min(len * 0.48, release)
    const vol = (level * cfg.gain * asset.scale) / 100
    function part(start, skip, end) {
      const src = ctx.createBufferSource(),
        amp = ctx.createGain()
      src.buffer = asset.buffer
      let node = src
      if (pan) {
        const stereo = ctx.createStereoPanner()
        stereo.pan.value = pan
        node = node.connect(stereo)
      }
      node.connect(amp).connect(ctx.destination)
      const env = amp.gain
      const at = (x) => vol * Math.sin((Math.PI / 2) * clamp(Math.min(x / a, (len - x) / b)))
      env.setValueAtTime(at(skip), start)
      for (let j = 1; j <= 24; j++) {
        const x = (a * j) / 24
        if (x > skip && x < end)
          env.linearRampToValueAtTime(vol * fade[Math.round((j * 127) / 24)], start + x - skip)
      }
      if (len - b > skip && len - b < end) env.linearRampToValueAtTime(vol, start + len - b - skip)
      for (let j = 1; j < 24; j++) {
        const x = len - b + (b * j) / 24
        if (x > skip && x < end)
          env.linearRampToValueAtTime(vol * fall[Math.round((j * 127) / 24)], start + x - skip)
      }
      env.linearRampToValueAtTime(at(end), start + end - skip)
      src.start(start, from + skip)
      src.stop(start + end - skip)
    }
    part(t, 0, Math.min(len, d - t))
    if (t + len > d + 0.0001) part(0, d - t, len)
  }
  // Sustain a single texture with equal-power overlaps. A single start offset
  // is chosen per mix, never a patchwork of different sources or pitches.
  function texture(layer, start, end, level, fadeIn, fadeOut, offset) {
    const max = effect(layer).buffer.duration
    let from = offset * max * 0.37,
      t = start,
      attack = fadeIn
    while (t < end - 0.002) {
      const n = Math.min(end - t, max - from)
      const last = t + n >= end - 0.001
      const cross = last ? fadeOut : Math.min(0.78, n * 0.31)
      cue(layer, t, n, level, attack, cross, from)
      if (last) break
      t += n - cross
      attack = cross
      from = 0
    }
  }
  const overlap = Math.min(0.72, (B - A) * 0.36)
  const opening = Math.min(A * 0.77, effect('intro').buffer.duration)
  const outro = Math.min(d - C + 0.25, effect('tail').buffer.duration)
  const variation = random(m.seed + 567)
  cue(
    'intro',
    0,
    opening,
    0.104 + variation() * 0.015,
    0.035,
    0.16,
    Math.max(0, (effect('intro').buffer.duration - opening) * 0.37)
  )
  texture('scan', Math.min(0.31, A * 0.16), A + overlap, 0.016, 0.47, overlap * 1.35, variation())
  const mark = (time, pan, gain) => {
    cue(
      'marks',
      time - 0.035,
      effect('marks').buffer.duration,
      (selected('marks') === 1 ? 0.031 : 0.071) * gain,
      0.004,
      0.08,
      0,
      pan
    )
  }
  if (s.preset === 'survey') {
    // Invert the quadratic progression used for fixed camera arrivals in compose.js.
    let last = -1
    for (const shot of g.shots) {
      const q = (Math.sqrt(0.34 ** 2 + 2.64 * shot.at) - 0.34) / 1.32
      const time = d * 0.006 + q * (A - d * 0.006)
      if (m.density && time - last >= (0.21 * 100) / m.density) {
        mark(time, (rnd() - 0.5) * 0.92, 0.49)
        last = time
      }
    }
  } else {
    const first = d * (s.preset === 'split' ? 0.008 : 0.04)
    const count = Math.round(A * m.density * (s.preset === 'split' ? 0.015 : 0.0075))
    for (let i = 0; i < count; i++) {
      let at = 0,
        turn = -1
      for (let k = 0; k < 5; k++) {
        const t = (i + 0.18 + rnd() * 0.64) / count
        const q = s.preset === 'split' ? t : t * t * (3 - 2 * t)
        const strength = 1 - dot(g.cam(Math.max(0, q - 0.02)).f, g.cam(Math.min(1, q + 0.02)).f)
        if (strength > turn) {
          at = t
          turn = strength
        }
      }
      mark(first + at * (A - first), (rnd() - 0.5) * 0.85, 0.22 + 0.2 * Math.min(turn * 4, 1))
    }
  }
  // Bridge the scan boundary with a wide, unpitched wash beneath the fixed whoosh.
  // Keep the build audible even for a very long transition.
  const bridgeStart = A - Math.min(A * 0.39, 0.85)
  const bridgeEnd = Math.min(d, landing + Math.min(0.78, (C - landing) * 0.58))
  cue('rise', bridgeStart, bridgeEnd - bridgeStart, 0.245, Math.min(2.25, (B - A) * 0.65), 0.72, 0, 0, {
    buffer: air,
    scale: 1,
  })
  const swell = effect('rise').buffer.duration
  const lead = Math.min(landing - bridgeStart, swell)
  cue('rise', landing - lead, lead, 0.135 + variation() * 0.018, 0.24, 0.013, swell - lead)
  cue(
    'hit',
    landing - 0.015,
    Math.min(effect('hit').buffer.duration, C - landing + 0.18),
    0.251 + variation() * 0.024,
    0.008,
    0.33
  )
  texture(
    'place',
    Math.max(A, landing - 0.36),
    d - 0.02,
    0.031,
    0.78,
    Math.max(0.2, outro * 0.85),
    variation()
  )
  cue(
    'tail',
    d - outro,
    outro,
    0.084 + variation() * 0.012,
    0.09,
    0.095,
    Math.max(0, (effect('tail').buffer.duration - outro) * 0.38)
  )
  const buffer = await ctx.startRendering()
  // Linked stereo soft knee keeps the original dynamics and catches overlapping peaks.
  const l = buffer.getChannelData(0),
    r = buffer.getChannelData(1)
  const v = m.level * 0.01
  for (let i = 0; i < buffer.length; i++) {
    const pk = Math.max(Math.abs(l[i]), Math.abs(r[i])) * v
    const gain = pk > 0.72 ? (v * (0.72 + 0.22 * Math.tanh((pk - 0.72) / 0.22))) / pk : v
    l[i] *= gain
    r[i] *= gain
  }
  return buffer
}

export function wav(buffer) {
  const n = buffer.length,
    bytes = new ArrayBuffer(44 + 4 * n),
    v = new DataView(bytes)
  const label = (pos, s) => Array.from(s, (c, i) => v.setUint8(pos + i, c.charCodeAt(0)))
  label(0, 'RIFF')
  v.setUint32(4, 36 + n * 4, true)
  label(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 2, true)
  v.setUint32(24, sr, true)
  v.setUint32(28, sr * 4, true)
  v.setUint16(32, 4, true)
  v.setUint16(34, 16, true)
  label(36, 'data')
  v.setUint32(40, 4 * n, true)
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c)
    for (let i = 0; i < n; i++) v.setInt16(44 + 4 * i + 2 * c, Math.round(data[i] * 32767), true)
  }
  return new Blob([bytes], { type: 'audio/wav' })
}
