// File decoding and per-view depth ordering run off the UI thread.
let xyz, count, keys, hist, source, size, tracks
const dec = new TextDecoder(),
  sat = (x) => Math.min(255, Math.max(0, Math.round(x))),
  tick = (what, f) => postMessage({ what, f })
function group(rows) {
  let gs = {}
  for (let p of rows) (gs[p.id] ??= []).push(p)
  return Object.entries(gs)
    .map(([id, a]) => ({
      id,
      points: a.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })).map((q) => q.pos),
      names: a.map((q) => q.name),
      frames: a.map((q) => q.frame),
    }))
    .filter((a) => a.points.length > 1)
}
function pose(id, name, w, x, y, z, a, b, c) {
  // COLMAP stores world-to-camera rows in the order right, down, forward.
  const frame = {
    r: [1 - 2 * y * y - 2 * z * z, 2 * (x * y - w * z), 2 * (x * z + w * y)],
    u: [-2 * (x * y + w * z), -1 + 2 * x * x + 2 * z * z, -2 * (y * z - w * x)],
    f: [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * x * x - 2 * y * y],
  }
  return {
    id,
    name,
    frame,
    pos: [
      -(1 - 2 * y * y - 2 * z * z) * a - 2 * (x * y + w * z) * b - 2 * (x * z - w * y) * c,
      -2 * (x * y - w * z) * a - (1 - 2 * x * x - 2 * z * z) * b - 2 * (y * z + w * x) * c,
      -2 * (x * z + w * y) * a - 2 * (y * z - w * x) * b - (1 - 2 * x * x - 2 * y * y) * c,
    ],
  }
}
async function frusta(file) {
  const sizes = { wide: [] }
  if (!file) return sizes
  // Pinhole / perspective COLMAP models. Fisheyes use a virtual pinhole crop.
  function set(id, type, w, h, fx, fy) {
    if ([5, 8, 9, 10, 11].includes(type)) sizes.wide.push(String(id))
    if ([0, 1, 2, 3, 4, 6].includes(type) && fx > 0 && fy > 0)
      sizes[id] = [Math.min(2, w / (2 * fx)), Math.min(2, h / (2 * fy))]
  }
  try {
    if (file.name.endsWith('.txt')) {
      for (const row of (await file.text()).split(/\r?\n/)) {
        const [id, m, w, h, fx, fy] = row.trim().split(/\s+/)
        const type = [
          'SIMPLE_PINHOLE',
          'PINHOLE',
          'SIMPLE_RADIAL',
          'RADIAL',
          'OPENCV',
          'OPENCV_FISHEYE',
          'FULL_OPENCV',
        ].indexOf(m)
        set(id, type, +w, +h, +fx, [0, 2, 3].includes(type) ? +fx : +fy)
      }
    } else {
      const b = new DataView(await file.arrayBuffer()),
        n = Number(b.getBigUint64(0, true))
      let p = 8
      for (let i = 0; i < n; i++) {
        const id = b.getInt32(p, true),
          m = b.getInt32(p + 4, true),
          num = [3, 4, 4, 5, 8, 8, 12, 5, 4, 5, 12, 16][m]
        if (!num) break
        const fx = b.getFloat64(p + 24, true)
        set(
          id,
          m,
          Number(b.getBigUint64(p + 8, true)),
          Number(b.getBigUint64(p + 16, true)),
          fx,
          [0, 2, 3].includes(m) ? fx : b.getFloat64(p + 32, true)
        )
        p += 24 + 8 * num
      }
    }
  } catch {}
  return sizes
}
async function cameras(file) {
  if (!file) return []
  const rows = []
  if (file.name.endsWith('.txt')) {
    let lines = (await file.text()).split(/\r?\n/).filter((l) => !l.trim().startsWith('#'))
    for (let i = 0; i < lines.length; i += 2) {
      let l = lines[i].trim().split(/\s+/)
      if (l.length >= 10) rows.push(pose(l[8], l.slice(9).join(' '), ...l.slice(1, 8).map(Number)))
    }
  } else {
    let pos = 8,
      n = Number(new DataView(await file.slice(0, 8).arrayBuffer()).getBigUint64(0, true))
    if (n > 2000000) throw Error('Invalid COLMAP camera count')
    let buf,
      offset = -1
    for (let j = 0; j < n; j++) {
      if (!buf || pos + 4096 > offset + buf.byteLength) {
        offset = pos
        buf = new DataView(await file.slice(pos, pos + 8388608).arrayBuffer())
      }
      let i = pos - offset,
        name = i + 64,
        e = name
      while (buf.getUint8(e)) e++
      const vals = Array.from({ length: 7 }, (_, k) => buf.getFloat64(i + 4 + k * 8, true))
      rows.push(
        pose(
          buf.getUint32(i + 60, true),
          dec.decode(new Uint8Array(buf.buffer, name, e - name)),
          ...vals
        )
      )
      pos = offset + e + 9 + 24 * Number(buf.getBigUint64(e + 1, true))
    }
  }
  return group(rows)
}
// Chrome and Edge support native half conversion. Keep a fallback for older engines.
const tmp = new Float32Array(1),
  bits = new Uint32Array(tmp.buffer)
function half(v) {
  tmp[0] = v
  const n = bits[0],
    sign = (n >>> 16) & 32768,
    e = ((n >>> 23) & 255) - 127
  if (e > 15) return sign | 31743
  if (e < -14) return sign | Math.round(Math.abs(v) * 16777216)
  return sign | (((e + 15) << 10) + (((n & 8388607) + 4096) >>> 13))
}
const native = typeof Float16Array !== 'undefined'
const storage = (v) => (native ? new Float16Array(v.buffer) : new Uint16Array(v.buffer))
async function load({ ply, poses, limit, axis, hq, compressed, intrinsics }) {
  if (compressed)
    ply = await new Response(ply.stream().pipeThrough(new DecompressionStream('gzip'))).blob()
  tick('Reading camera tracks', 0)
  tracks = await cameras(poses)
  const shapes = await frusta(intrinsics)
  for (const track of tracks) {
    track.shape = shapes[track.id]
    track.wide =
      shapes.wide.includes(String(track.id)) ||
      (!track.shape &&
        tracks.some(
          (other) =>
            other !== track &&
            other.frames.length === track.frames.length &&
            other.frames[0].f.reduce((v, x, i) => v + x * track.frames[0].f[i], 0) < -0.9
        ))
  }
  let header = dec
    .decode(new Uint8Array(await ply.slice(0, 65536).arrayBuffer()))
    .split(/end_header\r?\n/)[0]
  if (!header.includes('binary_little_endian'))
    throw Error('Choose a binary little-endian Gaussian PLY.')
  let match = header.match(/element vertex (\d+)/),
    types = { float: 4, float32: 4, double: 8, uchar: 1, uint8: 1, uint: 4, int: 4, short: 2, ushort: 2 }
  if (!match) throw Error('No vertices in PLY')
  source = +match[1]
  const props = {},
    offsets = {}
  let stride = 0
  for (let l of header.slice(match.index).split(/\r?\n/).slice(1)) {
    if (l.startsWith('element')) break
    if (!l.startsWith('property')) continue
    let [, type, name] = l.trim().split(/\s+/)
    if (!types[type]) throw Error('Unsupported PLY property ' + type)
    offsets[name] = stride
    props[name] = type
    stride += types[type]
  }
  let h = new TextEncoder().encode(header + 'end_header').length
  if (new Uint8Array(await ply.slice(h, h + 1).arrayBuffer())[0] === 13) h++
  h++
  if (!source || source * stride + h > ply.size || !props.z) throw Error('Incomplete PLY data.')
  let splat = props.scale_0 && props.rot_0 && props.opacity
  if (!splat)
    throw Error('This is a point cloud. Select a Gaussian PLY with scale, rotation and opacity.')
  let flip =
    axis === 'y' || (axis === 'auto' && (/SplatRenderMode/i.test(header) || offsets.rot_0 === 12))
  let N = Math.min(source, limit),
    cap = Math.ceil(N / 4096) * 4096
  xyz = new Float32Array(cap * 4)
  let attrib = new Uint32Array(cap * 4)
  let names = [
    'x',
    'y',
    'z',
    'f_dc_0',
    'f_dc_1',
    'f_dc_2',
    'opacity',
    'scale_0',
    'scale_1',
    'scale_2',
    'rot_0',
    'rot_1',
    'rot_2',
    'rot_3',
  ]
  if (names.some((n) => !['float', 'float32'].includes(props[n])))
    throw Error('Expected standard 3DGS float properties including f_dc_0 and rot_0.')
  const [X, Y, Z, R, G, B, A, L, M, O, W, I, J, K] = names.map((n) => offsets[n])
  const perChannel = Object.keys(props).filter((k) => /^f_rest_\d+$/.test(k)).length / 3
  const degree = [0, 3, 8, 15].indexOf(perChannel)
  const rest = Array.from({ length: perChannel * 3 }, (_, j) => offsets['f_rest_' + j])
  if (
    hq &&
    (degree < 0 ||
      rest.some((v, j) => v === undefined || !['float', 'float32'].includes(props['f_rest_' + j])))
  )
    throw Error(
      'Full rendering expects standard degree 0 to 3 float SH coefficients. Choose Working set to use base colors.'
    )
  // Store 16 coefficients in two adjacent integer texels per channel, including DC.
  const lighting = hq && degree > 0 ? Array.from({ length: 3 }, () => new Uint32Array(cap * 8)) : []
  const values = lighting.map(storage),
    dc = [R, G, B]
  const geometry = hq ? new Uint16Array(cap * 4) : null,
    precise = hq ? storage(geometry) : null
  const chunk = Math.max(1, Math.floor(25165824 / stride)),
    step = source / N
  count = 0
  for (let base = 0, j = 0; base < source; base += chunk) {
    let end = Math.min(source, base + chunk),
      buf = new DataView(await ply.slice(h + base * stride, h + end * stride).arrayBuffer())
    for (; j < N && Math.floor(j * step) < end; j++) {
      let o = (Math.floor(j * step) - base) * stride
      const x = buf.getFloat32(o + X, true),
        y = buf.getFloat32(o + Y, true),
        z = buf.getFloat32(o + Z, true)
      if (!isFinite(x + y + z)) continue
      let i = 4 * count++,
        w = buf.getFloat32(o + W, true),
        a = buf.getFloat32(o + I, true),
        b = buf.getFloat32(o + J, true),
        c = buf.getFloat32(o + K, true)
      const f = 127 / Math.sqrt(w * w + a * a + b * b + c * c + 1e-18)
      xyz[i] = x
      xyz[i + 1] = flip ? z : y
      xyz[i + 2] = flip ? -y : z
      xyz[i + 3] = 1 / (1 + Math.exp(-buf.getFloat32(o + A, true)))
      attrib[i] =
        sat(127.5 + 71.935 * buf.getFloat32(o + R, true)) |
        (sat(127.5 + 71.935 * buf.getFloat32(o + G, true)) << 8) |
        (sat(127.5 + 71.935 * buf.getFloat32(o + B, true)) << 16) |
        (sat(255 / (1 + Math.exp(-buf.getFloat32(o + A, true)))) << 24)
      if (hq) {
        for (let channel = 0; channel < values.length; channel++) {
          const dst = values[channel],
            start = i * 4,
            from = channel * perChannel
          let v = buf.getFloat32(o + dc[channel], true)
          dst[start] = native ? v : half(v)
          for (let j = 0; j < perChannel; j++) {
            v = buf.getFloat32(o + rest[from + j], true)
            dst[start + 1 + j] = native ? v : half(v)
          }
        }
        let sx = buf.getFloat32(o + L, true),
          sy = buf.getFloat32(o + M, true),
          sz = buf.getFloat32(o + O, true),
          op = 1 / (1 + Math.exp(-buf.getFloat32(o + A, true)))
        precise[i] = native ? sx : half(sx)
        precise[i + 1] = native ? sy : half(sy)
        precise[i + 2] = native ? sz : half(sz)
        precise[i + 3] = native ? op : half(op)
        const norm = f * (32767 / 127)
        attrib[i + 1] = (Math.round(w * norm) & 65535) | (Math.round(a * norm) << 16)
        attrib[i + 2] = (Math.round(b * norm) & 65535) | (Math.round(c * norm) << 16)
        continue
      }
      attrib[i + 1] =
        sat((buf.getFloat32(o + L, true) + 16) * 12) |
        (sat((buf.getFloat32(o + M, true) + 16) * 12) << 8) |
        (sat((buf.getFloat32(o + O, true) + 16) * 12) << 16)
      attrib[i + 2] =
        sat(128 + w * f) | (sat(128 + a * f) << 8) | (sat(128 + b * f) << 16) | (sat(128 + c * f) << 24)
    }
    tick('Preparing animation', end / source)
  }
  if (!count) throw Error('Empty scene')
  let vals = [[], [], []]
  for (let i = 0; i < count; i += Math.max(1, Math.floor(count / 25000)))
    for (let k = 0; k < 3; k++) vals[k].push(xyz[i * 4 + k])
  let bounds = vals.map((v) => {
    v.sort((a, b) => a - b)
    return [0.015, 0.5, 0.985].map((p) => v[Math.floor(v.length * p)])
  })
  size = Math.max(0.01, ...bounds.map((v) => v[2] - v[0]))
  keys = new Int32Array(count)
  hist = new Uint32Array(65536)
  const envelope = vals.map((v) => [v[Math.floor(v.length * 0.001)], v[Math.floor(v.length * 0.999)]])
  let sample = [],
    surveySample = []
  for (let i = 0; i < count; i += Math.max(1, Math.floor(count / 1800))) {
    if (envelope.every(([lo, hi], j) => xyz[4 * i + j] >= lo && xyz[4 * i + j] <= hi))
      surveySample.push([xyz[4 * i], xyz[4 * i + 1], xyz[4 * i + 2]])
    if (
      bounds.every(
        ([lo, , hi], j) => xyz[4 * i + j] >= lo - size * 0.022 && xyz[4 * i + j] <= hi + size * 0.022
      )
    )
      sample.push([xyz[4 * i], xyz[4 * i + 1], xyz[4 * i + 2]])
  }
  let coords = xyz.slice()
  return [
    {
      count,
      source,
      flip,
      bounds,
      sample,
      surveySample,
      coords,
      attrib,
      tracks,
      degree,
      geometry,
      lighting,
      hq,
    },
    [
      coords.buffer,
      attrib.buffer,
      ...lighting.map((x) => x.buffer),
      ...(geometry ? [geometry.buffer] : []),
    ],
  ]
}
// Use a depth image per shot to reject points behind the nearest visible surface.
// Only the particle pass uses a stride. The reveal retains every loaded splat.
function intervalTimes(shots, out, stride, span) {
  const W = 240,
    H = 160,
    depth = new Float32Array(W * H),
    n = Math.ceil(count / stride)
  const pixels = new Int32Array(n),
    dist = new Float32Array(n)
  out.fill(2)
  for (let j = 0; j < shots.length; j++) {
    const { c, r, u, f, sx, sy, at } = shots[j],
      rx = (0.5 * W) / sx,
      ry = (0.5 * H) / sy
    depth.fill(Infinity)
    for (let i = 0, l = 0; i < count; i += stride, l++) {
      const o = 4 * i
      pixels[l] = -1
      if (out[i] < 1 || xyz[o + 3] < 0.064) continue
      const x = xyz[o] - c[0],
        y = xyz[o + 1] - c[1],
        z = xyz[o + 2] - c[2]
      const d = x * f[0] + y * f[1] + z * f[2]
      if (d < 0.01) continue
      let a = W * 0.5 + (rx * (x * r[0] + y * r[1] + z * r[2])) / d
      if (a < 0 || a >= W) continue
      let b = H * 0.5 + (ry * (x * u[0] + y * u[1] + z * u[2])) / d
      if (b < 0 || b >= H) continue
      const px = (a | 0) + W * (b | 0)
      dist[l] = d
      pixels[l] = px
      if (d < depth[px] && xyz[o + 3] > 0.19) depth[px] = d
    }
    for (let l = 0; l < n; l++) {
      const px = pixels[l]
      if (px < 0 || dist[l] > depth[px] * 1.045 + span * 0.0015) continue
      const i = l * stride
      // Hold some overlapping samples for subsequent views. Keep this shot
      // as a fallback if another camera never sees the point.
      const jitter = (Math.imul(i + 13, 1597334677) >>> 0) / 4294967296
      const onset = at + (jitter * 0.42) / shots.length
      const reserve = shots.length > 50 ? at < 1.36 * (jitter - 0.32) : out[i] === 2 && jitter > 0.67
      out[i] = reserve && j < shots.length - 1 ? 1 + onset : onset
    }
  }
  for (let i = 0; i < count; i += stride) if (out[i] >= 1 && out[i] < 2) out[i] -= 1
  return [{ out }, [out.buffer]]
}
// Nearest section of the path at each cell. Interpolate the time radially from the section.
// Choose a camera that can actually project each target. Sample several times
// along the approach, so a complete facade does not advance as a single slice.
function launchTime(x, y, z, near, off, orbit, span, path, axes, seed) {
  const end = path.length - 1
  const reach = Math.min(1, 0.22 + off * 3.4)
  const low = orbit ? 0 : Math.max(0, near - reach)
  const high = orbit ? 1 : Math.min(1, Math.max(0.06, near + 0.006))
  let best = Infinity,
    chosen = low
  for (let m = 0; m < 10; m++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const t = low + (high - low) * (m + seed / 4294967296) * 0.1
    const j = Math.min(end, Math.round(t * end)),
      c = path[j],
      a = axes[j]
    const dx = x - c[0],
      dy = y - c[1],
      dz = z - c[2]
    const d = dx * a[0] + dy * a[1] + dz * a[2]
    const rx = Math.abs(dx * a[3] + dy * a[4])
    const ry = Math.abs(dx * a[5] + dy * a[6] + dz * a[7])
    const outside = Math.max(0, rx / 0.67 - d, ry / 0.38 - d)
    const miss = outside / (Math.abs(d) + span * 0.015)
    const distance = (dx * dx + dy * dy + dz * dz) / (span * span)
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const score =
      miss * 2.8 +
      (d <= 0 ? 4 : 0) +
      distance * (orbit ? 0.3 : 8) +
      Math.max(0, 0.05 - d / span) * 9 +
      (seed / 4294967296) * 0.54
    if (score < best) {
      chosen = t
      best = score
    }
  }
  return chosen
}
function arrival({ path, center, span, kind, orbit, preset, shots, sphere, directions }) {
  const axes = directions?.map(([x, y, z]) => {
    const h = Math.hypot(x, y) || 1
    return [x, y, z, y / h, -x / h, (-x * z) / h, (-y * z) / h, h]
  })
  let n = 256,
    width = span * 1.35,
    step = width / n,
    x0 = center[0] - width / 2,
    y0 = center[1] - width / 2
  let grid = new Uint16Array(n * n),
    out = new Float32Array(xyz.length / 4)
  const stride = Math.ceil(count / 4000000)
  if (preset === 'survey' && shots?.length) return intervalTimes(shots, out, stride, span)
  for (let i = 0; i < grid.length; i++) {
    let x = x0 + ((i % n) + 0.5) * step,
      y = y0 + (((i / n) | 0) + 0.5) * step,
      best = Infinity
    for (let j = 0; j < path.length; j++) {
      let dx = path[j][0] - x,
        dy = path[j][1] - y
      let d = dx * dx + dy * dy
      if (d < best) {
        best = d
        grid[i] = j
      }
    }
  }
  const start = path[0],
    end = path.at(-1),
    d = end.map((v, k) => v - start[k]),
    mag = Math.hypot(...d) || 1
  for (let i = 0; i < count; i += stride) {
    const x = xyz[i * 4],
      y = xyz[i * 4 + 1],
      z = xyz[i * 4 + 2]
    let j =
      grid[
        Math.max(0, Math.min(n - 1, Math.floor((x - x0) / step))) +
          n * Math.max(0, Math.min(n - 1, Math.floor((y - y0) / step)))
      ]
    let p = path[j],
      tm = j / (path.length - 1),
      off = Math.hypot(x - p[0], y - p[1], (z - p[2]) * 0.65) / span
    if (preset === 'split') {
      let seed = Math.imul(i + 1, 0x7feb352d) >>> 0
      seed = Math.imul(seed ^ (seed >>> 16), 0x846ca68b) >>> 0
      if (sphere) {
        // The sphere sees ahead, behind and to either side at each pose.
        const radius = orbit ? 0.45 : Math.min(0.17, 0.043 + off * 0.84)
        const t0 = orbit ? tm - radius : Math.max(0, tm - radius)
        const t1 = orbit ? tm + radius : Math.min(1, tm + radius)
        out[i] = (1 + t0 + ((t1 - t0) * seed) / 4294967296) % 1
      } else out[i] = launchTime(x, y, z, tm, off, orbit, span, path, axes, seed)
      continue
    }
    let rad = Math.hypot(x - center[0], y - center[1], 0.72 * (z - center[2])) / span
    let t = tm * 0.86 + Math.min(0.23, off * 0.52) - 0.04
    if (kind === 'path' && orbit) {
      let height = (z - center[2]) / span,
        radius = Math.hypot(x - center[0], y - center[1]) / span
      t = radius < 0.18 ? height * 0.84 + 0.16 + radius * 0.19 : tm * 0.62 + radius * 0.54 - 0.22
    }
    if (kind === 'bloom') t = rad * 1.64 - 0.13
    if (kind === 'rise') t = (z - center[2]) / span + 0.25 + rad * 0.82 - 0.17
    if (kind === 'sweep')
      t = ((x - center[0]) * d[0] + (y - center[1]) * d[1] + (z - center[2]) * d[2]) / mag / span + 0.44
    out[i] = Math.min(0.974, t)
  }
  return [{ out }, [out.buffer]]
}
function sort({ c, r, u, f, w, h, lens, pano, budget, margin = 0.57 }) {
  hist.fill(0)
  let step = Math.max(1, count / budget),
    len = Math.floor(count / step),
    scale = 32766 / (size * 1.6),
    cx = c[0],
    cy = c[1],
    cz = c[2],
    kx = (margin * w) / lens,
    ky = (margin * h) / lens,
    num = 0
  for (let i = 0; i < len; i++) {
    let o = 4 * Math.floor(i * step),
      x = xyz[o] - cx,
      y = xyz[o + 1] - cy,
      z = xyz[o + 2] - cz
    let depth
    if (pano) depth = Math.sqrt(x * x + y * y + z * z)
    else {
      depth = x * f[0] + y * f[1] + z * f[2]
      if (
        depth < 0.01 ||
        Math.abs(x * r[0] + y * r[1] + z * r[2]) > kx * depth + 0.23 ||
        Math.abs(x * u[0] + y * u[1] + z * u[2]) > ky * depth + 0.23
      ) {
        keys[i] = -1
        continue
      }
    }
    let k = 65535 - Math.min(65535, Math.max(0, Math.floor(depth * scale)))
    hist[k]++
    keys[i] = k
    num++
  }
  let off = 0
  for (let i = 0; i < hist.length; i++) {
    let k = hist[i]
    hist[i] = off
    off += k
  }
  let order = new Uint32Array(num)
  for (let i = 0; i < len; i++) if (keys[i] >= 0) order[hist[keys[i]]++] = Math.floor(i * step)
  return [{ order }, [order.buffer]]
}
onmessage = async ({ data }) => {
  try {
    let [body, transfer] = await { load, sort, arrival }[data.type](data)
    postMessage({ ...body, id: data.id }, transfer)
  } catch (e) {
    postMessage({ id: data.id, error: e.message })
  }
}
