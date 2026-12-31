export const add = (a, b) => a.map((n, i) => n + b[i]),
  sub = (a, b) => a.map((n, i) => n - b[i]),
  mul = (a, v) => a.map((n) => n * v),
  dot = (a, b) => a.reduce((v, n, i) => v + n * b[i], 0),
  mag = (a) => Math.hypot(...a),
  unit = (a) => mul(a, 1 / (mag(a) || 1)),
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(x, b)),
  mix = (a, b, t) => a + (b - a) * t,
  lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t)),
  pi = Math.PI,
  rad = pi / 180
export function smooth(t, a = 0, b = 1) {
  let x = clamp((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}
const up = [0, 0, 1]
export function view(c, f, lens = 0.81) {
  f = unit(f)
  if (Math.abs(f[2]) > 0.99998) f = unit([0.005, 0.006, f[2]])
  let r = unit(cross([0, 0, -1], f))
  return { c, r, u: cross(r, f), f, lens }
}
const dir = (a, b) => [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)]
const angles = (f) => [Math.atan2(f[1], f[0]), Math.asin(clamp(f[2], -1, 1))]
function wrap(a) {
  return Math.atan2(Math.sin(a), Math.cos(a))
}
function line(points, t) {
  let p = clamp(t) * (points.length - 1),
    i = p | 0
  return lerp(points[i], points[Math.min(i + 1, points.length - 1)], p - i)
}
function smoothPath(points, n) {
  return points.map((p, i) => {
    let sum = [0, 0, 0],
      w = 0
    for (let j = -n; j <= n; j++) {
      let k = Math.exp((-4 * j * j) / n / n)
      sum = add(sum, mul(points[clamp(i + j, 0, points.length - 1)], k))
      w += k
    }
    return mul(sum, 1 / w)
  })
}
function resample(points, n) {
  let dist = [0]
  for (let i = 1; i < points.length; i++) dist.push(dist[i - 1] + mag(sub(points[i], points[i - 1])))
  let k = 1
  return Array.from({ length: n }, (_, i) => {
    let a = (i / (n - 1)) * dist.at(-1)
    while (k < dist.length - 1 && dist[k] < a) k++
    return lerp(points[k - 1], points[k], clamp((a - dist[k - 1]) / (dist[k] - dist[k - 1] || 1)))
  })
}
function bounds(p) {
  let axes = [0, 1, 2].map((i) => p.map((v) => v[i]))
  let ranges = axes.map((a) => [Math.min(...a), Math.max(...a)])
  return {
    center: ranges.map((v) => (v[0] + v[1]) / 2),
    span: Math.max(...ranges.map((v) => v[1] - v[0])),
  }
}
export function detect(meta, track) {
  let p = meta.tracks[track]?.points
  if (!p) return { start: 0, end: 100, auto: 'orbit' }
  let { center, span } = bounds(p),
    cur = 0,
    turn = 0,
    prev
  const ang = p.map((v) => Math.atan2(v[1] - center[1], v[0] - center[0]))
  let orbitEnd
  for (let i = 1; i < p.length; i++) {
    cur += wrap(ang[i] - ang[i - 1])
    turn = Math.max(turn, Math.abs(cur))
    if (!orbitEnd && turn > 6.16) orbitEnd = i
  }
  let near = p.filter((v) => mag(sub(v, center)) < span * 0.19).length / p.length
  if (turn > 5.3 && near < 0.19 && span < Math.max(25, (meta.bounds[2][2] - meta.bounds[2][0]) * 5))
    return { start: 0, end: orbitEnd ?? p.length - 1, auto: 'orbit' }
  // Pick a coherent traversal of a walk, ignoring repeated returns.
  function far(i) {
    let max = -1,
      j = 0
    p.forEach((v, k) => {
      let d = mag(sub(v, p[i]))
      if (d > max) {
        max = d
        j = k
      }
    })
    return j
  }
  let a = far(0),
    b = far(a),
    d = unit(sub(p[b], p[a])),
    size = mag(sub(p[b], p[a]))
  if (size < 0.01) return { start: 0, end: p.length - 1, auto: 'orbit' }
  let best = null,
    side = -1
  p.forEach((v, i) => {
    let k = dot(sub(v, p[a]), d) / size,
      edge = k < 0.055 ? 0 : k > 0.945 ? 1 : -1
    if (edge < 0) return
    if (side !== -1 && side !== edge && i > prev + 2) {
      let score = (i - prev) * 1.0
      if (!best || score < best.score) best = { start: prev, end: i, score }
    }
    side = edge
    prev = i
  })
  let start = best?.start ?? Math.min(a, b),
    end = best?.end ?? Math.max(a, b)
  const inside = (pt) => meta.bounds.slice(0, 2).every(([lo, mid, hi], i) => pt[i] > lo && pt[i] < hi)
  let i = start,
    j = end
  while (i < j && !inside(p[i])) i++
  while (j > i && !inside(p[j])) j--
  if (j - i > Math.max(5, (end - start) * 0.28)) {
    start = i
    end = j
  }
  let margin = clamp(size * 0.092, 0.15, 11)
  const i0 = start,
    j0 = end
  while (start < end - 5 && mag(sub(p[start], p[i0])) < margin) start++
  while (end > start + 5 && mag(sub(p[end], p[j0])) < margin * 0.23) end--
  if (end - start <= 4) {
    start = i0
    end = j0
  }
  return { start, end, auto: 'fly' }
}
// Sample distance along the actual centers. Recorded mode passes through every
// selected camera, even on long captures and irrespective of playback speed.
function flightPath(part, s) {
  const points = s.reverse ? part.slice().reverse() : part
  const dist = [0]
  for (let i = 1; i < points.length; i++) dist.push(dist.at(-1) + mag(sub(points[i], points[i - 1])))
  const length = dist.at(-1) || 1
  const recorded = (t) => {
    const at = clamp(t) * length
    let lo = 0,
      hi = points.length - 1
    while (hi > lo + 1) {
      let mid = (lo + hi) >> 1
      if (dist[mid] < at) lo = mid
      else hi = mid
    }
    return lerp(points[lo], points[hi], (at - dist[lo]) / (dist[hi] - dist[lo] || 1))
  }
  if (s.flight === 'recorded')
    return (t) => ({ c: recorded(t), dir: sub(recorded(t + 0.006), recorded(t - 0.006)) })
  const intervals = clamp(points.length * 3, 360, 1440)
  const raw = Array.from({ length: intervals + 1 }, (_, i) => recorded(i / intervals))
  const steps = dist
    .slice(1)
    .map((x, i) => x - dist[i])
    .filter((x) => x > 0)
    .sort((a, b) => a - b)
  const spacing = steps[steps.length >> 1] || length / 100
  // Bound sideways movement locally so sharp corners stay close to the walk.
  const limit = Math.min(length * 0.005, spacing * 0.48)
  const radius = clamp(Math.round((intervals * s.smoothing) / 210), 3, 100)
  const filter = (path, n) => {
    const weights = Array.from({ length: n + 1 }, (_, i) => Math.exp((-3 * i * i) / n / n))
    const norm = 2 * weights.reduce((a, b) => a + b, 0) - 1
    return path.map((p, i) => {
      const sum = [0, 0, 0]
      for (let j = -n; j <= n; j++) {
        const k = i + j,
          w = weights[Math.abs(j)]
        const pt = path[k < 0 ? -k : k > intervals ? 2 * intervals - k : k]
        const edge = k < 0 ? path[0] : k > intervals ? path[intervals] : null
        for (let d = 0; d < 3; d++) sum[d] += w * (edge ? 2 * edge[d] - pt[d] : pt[d])
      }
      return mul(sum, 1 / norm)
    })
  }
  const averaged = filter(raw, radius)
  const safe = averaged.map((q, i) => {
    const offset = sub(q, raw[i])
    return add(raw[i], mul(offset, limit / Math.sqrt(limit * limit + dot(offset, offset))))
  })
  // Filter aim independently, so a footstep cannot whip the horizon around.
  const aim = filter(averaged, radius)
  const path = resample(safe, intervals + 1)
  const step = clamp((radius / intervals) * 0.48, 0.012, 0.05)
  return (t) => ({ c: line(path, t), dir: sub(line(aim, t + step), line(aim, t - step)) })
}

// Select views by coverage in space and direction, instead of taking every
// nth timestamp from one walk. A paired 360 rig contributes both lenses.
function surveyShots(meta, s, cam, extent, hasPath) {
  if (!hasPath)
    return Array.from({ length: 32 }, (_, i) => ({
      ...cam((i * 0.61803398875) % 1),
      sx: 0.9,
      sy: 0.64,
      at: i / 32,
    }))
  const all = s.coverage !== 'range'
  const selected = meta.tracks[s.track],
    tracks = all ? [selected, ...meta.tracks.filter((t) => t !== selected)] : [selected]
  const candidates = []
  for (const track of tracks) {
    const lo = all ? 0 : s.start,
      hi = all ? track.points.length - 1 : s.end
    const step = Math.max(1, Math.ceil(((hi - lo + 1) * tracks.length) / 5000))
    for (let i = lo; i <= hi; i += step) {
      const j = s.reverse ? lo + hi - i : i
      const v = track.frames?.[j] || cam((i - lo) / Math.max(1, hi - lo))
      const [sx, sy] = track.shape || (track.wide ? [1.8, 1.8] : [0.9, 0.64])
      candidates.push({ ...v, c: track.points[j], lens: s.focal, sx, sy })
    }
  }
  const long = s.auto === 'fly'
  const n = Math.min(candidates.length, long ? 88 : 36),
    shots = []
  const score = new Float64Array(candidates.length).fill(Infinity)
  const weight = (extent * (long ? 0.083 : 0.14)) ** 2
  let index = 0
  for (let k = 0; k < n; k++) {
    const pick = candidates[index]
    shots.push({ ...pick, at: k / n })
    score[index] = -1
    let best = -1
    for (let i = 0; i < candidates.length; i++) {
      if (score[i] < 0) continue
      const a = candidates[i],
        p = a.c,
        q = pick.c
      const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2
      const angle = 1 - clamp(a.f[0] * pick.f[0] + a.f[1] * pick.f[1] + a.f[2] * pick.f[2], -1, 1)
      score[i] = Math.min(score[i], d + angle * weight)
      if (score[i] > best) {
        best = score[i]
        index = i
      }
    }
  }
  return shots
}
export function plan(meta, s) {
  let p = meta.tracks[s.track]?.points,
    orbit = s.mode === 'orbit' || (s.mode === 'auto' && s.auto === 'orbit') || !p
  const center = meta.bounds.map((v) => v[1]),
    extent = Math.max(...meta.bounds.map((v) => v[2] - v[0]))
  let path, span, flight
  if (p) {
    const part = p.slice(s.start, s.end + 1)
    let box = bounds(part)
    span = Math.max(0.01, box.span)
    if (span < 0.001 * extent) {
      p = null
      orbit = true
    } else {
      if (orbit) {
        const inside = bounds(part.slice(Math.floor(part.length * 0.09), Math.ceil(part.length * 0.91)))
        center[0] = inside.center[0]
        center[1] = inside.center[1]
        center[2] = box.center[2] + 0.07 * box.span
      } else center.splice(0, 3, ...box.center)
      if (!orbit) flight = flightPath(part, s)
      path = smoothPath(resample(part, 241), s.smoothing)
    }
  }
  if (!p) {
    span = extent
    path = Array.from({ length: 241 }, (_, i) =>
      add(center, mul(dir((i / 240) * -2 * pi, 0.21), span * 0.77))
    )
  }
  if (s.reverse) path.reverse()
  if (orbit && p) span *= 1.53
  // The build needs the full scan bounds even when the final orbit follows the capture.
  const captureTarget =
    orbit && p && s.preset === 'survey' && s.orbitTarget === 'capture' ? center.slice() : null
  const captureSpan = span
  if (s.preset === 'survey' && (orbit || s.coverage !== 'range')) {
    const box = meta.bounds
    center.splice(0, 3, ...box.map(([a, b, c]) => (a + c) * 0.5))
    span = Math.max(0.01, extent)
  }
  let scale = Math.max(0.01, span),
    az = angles(sub(path.at(-1), path[0]))[0]
  if (orbit) az = angles(sub(center, path[0]))[0]
  const at = (t) => line(path, t)
  const cam = (t) => {
    const c = at(t)
    let f = orbit ? unit(sub(center, c)) : unit(sub(at(t + 0.027), at(t - 0.027)))
    let a = angles(f)
    return view(c, dir(a[0], clamp(a[1] * 0.5 + 0.06, -0.6, 0.6)), s.focal)
  }
  const shots = s.preset === 'survey' ? surveyShots(meta, s, cam, extent, !!p) : []
  const footprint =
    s.preset === 'survey' && s.auto === 'fly'
      ? [...(meta.surveySample || meta.sample || []), ...shots.map((v) => v.c)]
      : meta.sample
  const markerDepth = scale * (orbit ? 0.105 : 0.036)
  const finish = (t) => {
    let v = cam(1 - t),
      k = angles(mul(v.f, -1)),
      lens = s.focal
    if (orbit) {
      const target = captureTarget || center,
        size = captureTarget ? captureSpan : scale
      const wide = s.preset === 'survey' && !captureTarget
      const radius =
        size *
        (wide ? 1.05 : p ? 0.61 : 0.92) *
        clamp(s.distance, 0.05, 4) *
        (1 + 0.11 * Math.cos(t * pi * 2))
      const a =
        (captureTarget ? angles(sub(target, path[0]))[0] : az) +
        s.look * rad +
        t * 1.42 * pi * (s.reverse ? -1 : 1)
      const elevation = wide ? -0.65 + 0.29 * Math.sin(t * pi * 2) : -0.22 + 0.22 * Math.sin(t * pi * 2)
      let f = dir(a, elevation)
      return view(sub(add(target, mul(up, size * s.height)), mul(f, radius)), f, lens)
    }
    if (flight) {
      const pose = flight(1 - t)
      v = { c: pose.c }
      k = angles(mul(unit(pose.dir), -1))
      k[1] = clamp(k[1] * 0.5 - 0.06, -0.6, 0.6)
    }
    return view(
      add(v.c, mul(up, scale * s.height)),
      dir(k[0] + s.look * rad, 0.105 + clamp(k[1] * 0.4, -0.065, 0.055)),
      lens
    )
  }
  function observer(t) {
    const q = s.reveal,
      phase = clamp(t / q),
      prog = s.preset === 'split' ? clamp((t - 0.008) / (s.scan - 0.008)) : smooth(t, 0.04, s.scan),
      zoomOut =
        s.preset === 'survey'
          ? smooth(t, 0, 0.014)
          : s.preset === 'split'
            ? smooth(t, 0, 0.043)
            : smooth(phase, 0, 0.205),
      zoomIn = smooth(phase, 0.82, 1)
    let entry = finish(1),
      exit = finish(0)
    let spanZoom = smooth(phase, 0.34, 0.73),
      follow = at(prog)
    let target = lerp(follow, center, orbit ? 1 : spanZoom)
    let dist =
      scale * (orbit ? 1.65 : mix(0.35, 1.46, spanZoom)) * s.zoom * (s.preset === 'split' ? 1.35 : 1)
    let tilt = (-36 - 23 * smooth(phase, 0.13, 0.7) + 6 * Math.sin(phase * pi * 2)) * rad
    let a =
      az +
      rad *
        (s.angle +
          (orbit ? 125 : 86) * (1 - smooth(phase, 0.08, 0.79)) -
          24 * Math.sin(phase * pi) +
          15 * smooth(phase, 0.72, 0.86))
    let f = dir(a, tilt),
      lens = 1.23
    if (s.preset === 'survey') {
      dist = scale * (p && s.auto === 'fly' ? 1.95 : 1.48) * s.zoom
      a = az + rad * (s.angle + 166 * phase)
      tilt = -0.69
      f = dir(a, tilt)
      target = center
    }
    const bias =
      (s.feed !== 'none' && s.preset !== 'split'
        ? orbit
          ? 0.202
          : 0.155
        : s.preset === 'split'
          ? 0.354
          : 0) *
      smooth(t, 0.008, s.preset === 'split' ? 0.054 : 0.11) *
      smooth(t, s.scan + 0.075, s.scan)
    let c = add(sub(target, mul(f, dist)), mul(view(target, f).u, bias * dist))
    // Fit the actual reconstructed footprint into the space below the inset.
    const streetBuild = s.preset === 'survey' && s.auto === 'fly'
    const pull = streetBuild
      ? smooth(phase, 0.3, 0.58)
      : smooth(phase, 0.48, 0.666) * smooth(phase, 0.909, 0.819)
    if (phase < 1 && pull > 0 && (!orbit || streetBuild) && footprint?.length) {
      const aspect = 16 / 9
      const inset =
        s.feed === 'none'
          ? 0
          : s.preset === 'split'
            ? 0.49 * aspect
            : 0.125 * aspect + Math.min(s.inset, 0.76 * aspect) / (s.feed === 'pano' ? 2 : 1.778)
      const head = inset * smooth(t, s.scan + 0.085, s.scan)
      let rr = view(center, f),
        dx = 0,
        dy = 0,
        depth = scale * 1.55
      for (let iter = 0; iter < 4; iter++) {
        let lowX = 1e4,
          lowY = 1e4,
          highX = -1e4,
          highY = -1e4
        for (let pt of footprint) {
          const d = sub(pt, center),
            k = lens / Math.max(0.05 * scale, depth + dot(d, f))
          const x = (dot(d, rr.r) - dx) * k,
            y = (dot(d, rr.u) - dy) * k
          lowX = Math.min(lowX, x)
          lowY = Math.min(lowY, y)
          highX = Math.max(highX, x)
          highY = Math.max(highY, y)
        }
        dx += (depth / lens) * (highX + lowX) * 0.5
        dy += (depth / lens) * (highY + lowY + head) * 0.5
        depth *= clamp(
          Math.max((highX - lowX) / 0.824, (highY - lowY) / ((aspect - head) * 0.734)),
          0.72,
          1.8
        )
      }
      if (streetBuild) {
        depth *= 1.12
        dist = mix(dist, depth * s.zoom, pull)
      }
      let fitted = add(sub(center, mul(f, depth * s.zoom)), add(mul(rr.r, dx), mul(rr.u, dy)))
      c = lerp(c, fitted, pull)
    }
    let v = view(c, f, lens)
    if (phase < 1 && ((phase < 0.21 && zoomOut < 1) || phase > 0.819)) {
      let from = phase < 0.21 ? entry : exit,
        w = phase < 0.21 ? zoomOut : 1 - zoomIn
      // Orbit around one shared focus as the camera rises or dives.
      let [ya, el] = angles(from.f),
        ref =
          az +
          rad *
            (s.angle +
              (s.preset === 'survey'
                ? phase < 0.21
                  ? 0
                  : 166
                : phase < 0.21
                  ? orbit
                    ? 121
                    : 78
                  : 7)),
        ff = dir(ya + (wrap(ref - ya) + a - ref) * w, mix(el, tilt, w))
      let dest = lerp(from.c, add(c, mul(f, dist)), w)
      v = view(sub(dest, mul(ff, dist * w * w)), ff, mix(from.lens, lens, w))
    }
    if (t >= q) v = finish(smooth(t, q, 1))
    return withKeys(v, t, scale, s)
  }
  return { path, center, span: scale, orbit, cam, at, observer, shots, markerDepth }
}
export function offsets(t, keys) {
  let a = { t: 0, v: [0, 0, 0, 0, 0] },
    b = { t: 1, v: [0, 0, 0, 0, 0] }
  let seam = keys.find((k) => k.t < 0.0001 || k.t > 0.9999)
  if (seam) a.v = b.v = seam.v
  for (let k of keys) {
    if (k.t <= t && k.t >= a.t) a = k
    if (k.t >= t && k.t <= b.t) b = k
  }
  return a.t === b.t ? a.v : lerp(a.v, b.v, smooth(t, a.t, b.t))
}
function withKeys(v, t, scale, s) {
  let [yaw, tilt, zoom, panX, panY] = offsets(t, s.keys)
  let [a, b] = angles(v.f)
  let f = dir(a + yaw * rad, clamp(b + tilt * rad, -1.54, 1.54))
  let arm = scale * (t < s.reveal ? 0.34 : 0.026)
  let c = add(v.c, mul(sub(v.f, f), arm))
  c = add(c, mul(add(mul(v.r, panX), mul(v.u, panY)), scale))
  return view(c, f, v.lens * Math.pow(2, zoom))
}
