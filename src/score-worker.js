// The score is composed locally at half the output rate. Each stereo stem is a
// circular buffer, including all note releases, reflections and delay returns.
const rate = 24000
const tau = 2 * Math.PI
const samples = 4096
const sine = Float32Array.from({ length: samples + 1 }, (_, i) => Math.sin((tau * i) / samples))
function read(table, p) {
  const x = (p - Math.floor(p)) * samples,
    j = x | 0
  return table[j] + (x - j) * (table[j + 1] - table[j])
}
function sequence(seed) {
  let x = Math.imul(seed, 2246822519) >>> 0
  return () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296
}
function stereo(n) {
  return [new Float32Array(n), new Float32Array(n)]
}
function start(t, n) {
  return ((Math.round(t * rate) % n) + n) % n
}

// Fixed-frequency oscillator pairs give the sustained chords stereo width.
// Different harmonic rolloffs distinguish the four pad instruments.
function padWave(kit) {
  const spectrum = [
    [1, 0.31, 0.18, 0.045, 0.06, 0.025, 0.015],
    [1, 0.23, 0.09, 0.056, 0.026, 0.011],
    [1, 0.38, 0.24, 0.12, 0.076, 0.045, 0.036, 0.024],
    [1, 0.16, 0.34, 0.07, 0.12, 0.035, 0.06, 0.024, 0.017],
  ][kit]
  return Float32Array.from({ length: samples + 1 }, (_, i) =>
    spectrum.reduce((v, a, j) => v + a * Math.sin((tau * (j + 1) * i) / samples + j * 1.39), 0)
  )
}
function sustain(bus, table, freq, t, duration, level, pan, phase, bloom) {
  const n = bus[0].length
  const attack = Math.min(bloom ? 0.26 : 1.15, duration * 0.33)
  const tail = Math.min(1.32, duration * 0.42)
  const length = Math.round((duration + tail) * rate)
  const a = freq / rate,
    b = a * 1.0021,
    c = a * 0.9974
  let k = start(t - attack * 0.48, n)
  for (let j = 0; j < length; j++) {
    const sec = j / rate
    const envelope = Math.min(1, sec / attack, (length - 1 - j) / (rate * (tail * 1.46)))
    const gain = level * read(sine, envelope * 0.25)
    const center = read(table, j * a + phase) * 0.53
    bus[0][k] += gain * (center + read(table, j * b + phase + 0.19) * 0.6) * (1 - pan)
    bus[1][k] += gain * (center + read(table, j * c + phase - 0.19) * 0.6) * (1 + pan)
    if (++k === n) k = 0
  }
}

// Additive mallet, harp and key sounds. Only amplitudes decay. The pitch
// and the instrument stay fixed through the entire scan and reveal.
function strike(kit, hz) {
  const [attack, life, partials] = [
    [
      0.004,
      0.85,
      [
        [1, 1],
        [2, 0.32],
        [3.005, 0.15],
        [4.012, 0.074],
        [6.865, 0.18],
        [9.12, 0.035],
      ],
    ],
    [
      0.005,
      0.7,
      [
        [1, 1],
        [2, 0.35],
        [3, 0.205],
        [4, 0.17],
        [5.01, 0.056],
        [7, 0.074],
      ],
    ],
    [
      0.003,
      0.47,
      [
        [1, 1],
        [2, 0.36],
        [3.97, 0.43],
        [5.98, 0.108],
        [8.31, 0.055],
      ],
    ],
    [
      0.018,
      1.05,
      [
        [1, 1],
        [2, 0.21],
        [3, 0.39],
        [4.014, 0.118],
        [5, 0.115],
        [6.01, 0.085],
      ],
    ],
  ][kit]
  const sustain = life * Math.pow(400 / hz, 0.34)
  const voice = new Float32Array(Math.round(Math.min(4.8, 5.8 * sustain) * rate))
  for (const [ratio, volume] of partials) {
    if (ratio * hz > 10100) continue
    const decay = Math.exp(-Math.pow(ratio, 0.87) / (sustain * rate))
    const step = (ratio * hz) / rate
    let level = volume
    for (let j = 0; j < voice.length && level > 0.00008; j++) {
      voice[j] += level * read(sine, j * step)
      level *= decay
    }
  }
  for (let i = 0; i < voice.length; i++) {
    voice[i] *= Math.min(1, i / (rate * attack), (voice.length - 1 - i) / 240)
  }
  return voice
}
function note(bus, sound, t, gain, pan, echo) {
  const n = bus[0].length
  for (let k = 0; k < 3; k++) {
    let pos = start(t + k * echo, n)
    const left = gain * (1 - pan),
      right = gain * (1 + pan)
    for (let i = 0; i < sound.length; i++) {
      bus[0][pos] += left * sound[i]
      bus[1][pos] += right * sound[i]
      if (++pos === n) pos = 0
    }
    gain *= 0.285
    pan = pan > 0 ? -0.49 : 0.49
  }
}

// Diffuse the early reflections independently in the two channels. Pre-roll
// with the end of the loop so there is no cold start at frame zero.
function hall(bus, amount) {
  const first = bus[0].slice()
  for (let ch = 0; ch < 2; ch++) {
    const dry = bus[ch],
      other = ch === 0 ? bus[1] : first,
      n = dry.length
    const delays = ch ? [1399, 1867, 2333, 2711] : [1483, 1777, 2251, 2647]
    const wet = new Float32Array(n)
    for (const lag of delays) {
      const line = new Float32Array(lag)
      let index = 0,
        filtered = 0
      for (let i = -rate * 2; i < n; i++) {
        const k = i < 0 ? i + n : i
        const out = line[index]
        filtered += 0.52 * (out - filtered)
        line[index] = dry[k] + 0.23 * other[k] + 0.745 * filtered
        if (i >= 0) wet[i] += out
        if (++index === lag) index = 0
      }
    }
    for (const lag of [307, 107, 43]) {
      const line = new Float32Array(lag)
      let index = 0
      for (let i = -lag * 18; i < n; i++) {
        const x = wet[i < 0 ? i + n : i],
          y = line[index] - 0.61 * x
        line[index] = x + 0.61 * y
        if (i >= 0) wet[i] = y
        if (++index === lag) index = 0
      }
    }
    for (let i = 0; i < n; i++) dry[i] += amount * wet[i]
  }
}

// Chords share common tones above a continuous pedal. Each edit gets a
// recurring motif, a response and a more spacious statement at the reveal.
function compose({ duration, scan, landing, back, seed, root, kit, lead, pad }) {
  const n = Math.round(duration * rate)
  const chords = stereo(n),
    melody = stereo(n)
  const rnd = sequence(seed + 8191 * kit)
  const third = [3, 4, 4, 3][kit],
    sixth = third + 5
  const voicings = [
    [12, 19, 24, 24 + third, 38],
    [12, 17, 24, 24 + sixth, 36],
    [12 + third, 19, 26, 31, 36],
    [12, 19, 24 + third, 31, 38, 43],
    [12, 17, 26, 31, 36],
  ]
  const chordTable = padWave(pad)
  const hz = (p) => root * 2 ** (p / 12)
  const voice = new Map()
  const pitch = [24, 26, 24 + third, 31, 36, 38, 36 + third, 43, 48]
  function play(t, degree, level, pan, beat) {
    const f = hz(pitch[degree])
    if (!voice.has(f)) voice.set(f, strike(lead, f))
    note(melody, voice.get(f), t, level * Math.pow(470 / f, 0.3), pan, beat * 0.75)
  }
  const shape = [
    [3, 5, 4, 2, 1, 3],
    [4, 3, 1, 2, 0, 3],
    [2, 3, 5, 4, 3, 1],
    [1, 3, 2, 0, 4, 3],
  ][kit].slice()
  if (rnd() < 0.5) [shape[1], shape[2]] = [shape[2], shape[1]]
  if (rnd() < 0.5) shape[4] = 2
  if (rnd() < 0.48) shape[0] = [5, 2, 4, 3][kit]
  if (rnd() < 0.46) shape[3] = [1, 4, 2, 1][kit]
  const pickup = rnd() < 0.5
  const order = rnd() < 0.5 ? [0, 1, 0, 2] : [0, 2, 1, 0]
  const length = [3.45, 3.86, 3.22, 4.3][kit]
  function harmony(t, span, index, bloom) {
    const voicing = voicings[index]
    voicing.forEach((p, i) => {
      const gain = [0.054, 0.047, 0.036, 0.034, 0.021, 0.014][i] * (bloom ? 1.21 : 1)
      sustain(
        chords,
        chordTable,
        hz(p),
        t + i * 0.018,
        span,
        gain,
        [0, -0.17, 0.22, -0.26, 0.14, 0.23][i],
        rnd(),
        bloom
      )
    })
  }
  const sections = Math.max(1, Math.round(scan / length))
  const step = scan / sections
  for (let bar = 0; bar < sections; bar++) {
    const time = bar * step,
      beat = step / 4
    harmony(time, step, order[bar % 4], false)
    const figure = bar % 2 === 0 ? shape : [shape[3], shape[2], shape[0], shape[4], shape[5], 0]
    const rhythm =
      bar % 2 === 0
        ? pickup
          ? [0.375, 0.5, 0.75]
          : [0.5, 0.6875, 0.875]
        : pickup
          ? [0.125, 0.375, 0.625]
          : [0.125, 0.31, 0.75]
    for (let i = 0; i < rhythm.length; i++) {
      if ((i > 0 && step < 1.7) || (i === 1 && bar % 3 === 2)) continue
      const t = time + rhythm[i] * step
      const degree = figure[(i + 2 * Math.floor(bar / 2)) % 6]
      play(t, degree, [0.108, 0.059, 0.078][i] * (0.9 + 0.17 * rnd()), (rnd() - 0.5) * 0.57, beat)
      if (i === 0 && step > 2.45) play(t + beat * 0.25, Math.min(8, degree + 3), 0.037, 0.37, beat)
    }
  }
  const bridge = landing - scan
  harmony(scan, bridge, 4, false)
  if (bridge > 1.3) play(scan + 0.12, 3, 0.083, -0.16, 0.78)
  for (let i = 1; i < bridge / 3 - 1; i++) play(scan + i * 3, shape[i % 6], 0.056, 0.17, 0.8)
  // A brighter sustained chord and ringing upper partials mark the impact.
  const reveal = duration - landing
  const count = Math.max(1, Math.round(reveal / (length * 1.17)))
  for (let i = 0; i < count; i++) {
    const span = reveal / count,
      time = landing + span * i
    harmony(time, span, i === 0 ? 3 : [0, 2, 0, 1][i % 4], i === 0)
    if (i === 0) {
      // An upper octave rolls in over the last part of the transition.
      // Keep the partials at fixed frequencies as the chord grows brighter.
      for (const [j, p] of [36, 43, 48].entries()) {
        const ring = Math.min(3.4, span * 0.79)
        const entry = time - Math.min(0.22, bridge * 0.3) + 0.078 * j
        sustain(chords, sine, hz(p), entry, ring, 0.031 - j * 0.006, (j - 1) * 0.32, rnd(), false)
      }
      play(time, 4, 0.125, -0.16, 0.92)
      play(time + 0.045, 7, 0.091, 0.21, 0.92)
      if (span > 1.7) play(time + 0.17, 6, 0.061, -0.29, 0.92)
    }
    if (span > 2 && time + span * 0.52 < back) {
      play(time + span * 0.52, i % 2 ? shape[2] : shape[1], 0.073, 0.17, 0.9)
      if (time + 0.76 * span < back) play(time + 0.76 * span, i % 2 ? 0 : 3, 0.052, -0.23, 0.9)
    }
  }
  hall(melody, 0.213)
  hall(chords, 0.119)
  // Constant gain per stem, no pumping or gain jumps at edit points.
  for (const [bus, desired] of [
    [melody, 0.039],
    [chords, 0.065],
  ]) {
    let power = 0
    for (const channel of bus) for (let i = 0; i < n; i++) power += channel[i] * channel[i]
    const gain = Math.min(2.1, desired / Math.sqrt(power / (2 * n)))
    for (const channel of bus) for (let i = 0; i < n; i++) channel[i] *= gain
  }
  return [...melody, ...chords]
}
self.onmessage = ({ data }) => {
  const channels = compose(data)
  self.postMessage(
    channels,
    channels.map((c) => c.buffer)
  )
}
