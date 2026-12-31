import { view, add, sub, mul, dot, mag, smooth, clamp, mix } from './motion'
function shape(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}
const rgb = (hex) => hex.match(/[\da-f]{2}/gi).map((x) => parseInt(x, 16) / 255)
export function displayTitle(s) {
  if (s.splitTitle != null) return s.splitTitle
  const id =
    s.name.match(/^CAM[ _-]+\d{12,16}[ _-]+(\d{3,6})\b/i) ||
    s.name.match(/^CAM[ _-]+\d{12,16}[ _-]+(\d{3,6})_/i)
  return id ? 'Capture ' + id[1] : s.name
}
function fitTitle(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text
  const letters = Array.from(text)
  let a = 0,
    b = letters.length
  while (a + 1 < b) {
    const mid = (a + b) >> 1
    if (ctx.measureText(letters.slice(0, mid).join('') + '…').width <= maxWidth) a = mid
    else b = mid
  }
  return letters.slice(0, a).join('') + '…'
}
function rigs(ctx, s, g, v, k, w, h, zoom, anchor) {
  const ref = (h * 9) / 16
  ctx.save()
  ctx.translate(w * 0.5, h * anchor)
  ctx.scale(zoom, zoom)
  ctx.translate(-w * 0.5, -h * anchor)
  const point = (p) => {
    const d = sub(p, v.c),
      z = dot(d, v.f)
    return z < 0.012
      ? null
      : [w / 2 + (w * v.lens * dot(d, v.r)) / z, h / 2 - (w * v.lens * dot(d, v.u)) / z]
  }
  const stroke = (p, alpha = 1, close = false, fill = false) => {
    if (p.some((x) => !x) || !p.length) return
    ctx.beginPath()
    p.forEach((a, i) => ctx[i ? 'lineTo' : 'moveTo'](...a))
    if (close) ctx.closePath()
    if (fill) {
      ctx.globalAlpha = 0.21 * alpha
      ctx.fill()
    }
    ctx.save()
    ctx.globalAlpha = Math.min(1, alpha * (s.preset === 'survey' ? 1.16 : 0.75))
    ctx.shadowBlur = 0
    ctx.strokeStyle = '#090909'
    ctx.lineWidth *= s.preset === 'survey' ? 2.65 : 2.12
    ctx.stroke()
    ctx.restore()
    ctx.globalAlpha = alpha
    ctx.stroke()
  }
  ctx.save()
  ctx.strokeStyle = ctx.fillStyle = s.color
  ctx.lineWidth = Math.max(1, ref * 0.0038)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.shadowColor = s.color + '99'
  ctx.shadowBlur = ref * 0.005
  const n = Math.ceil(k * 240)
  if (s.trail) stroke([...g.path.slice(0, n).map(point), point(g.at(k))], 0.76)
  function marker(t, alpha, small, m = g.cam(t), pop = 1) {
    const p = m.c,
      a = point(p)
    if (!a || s.marker === 'none') return
    const depth = dot(sub(p, v.c), v.f)
    let max = g.markerDepth
    let d =
      Math.min(
        max,
        ((depth * ref) / (w * v.lens)) *
          (small ? (s.preset === 'survey' ? (g.shots.length > 50 ? 0.016 : 0.035) : 0.043) : 0.154)
      ) *
      s.markerSize *
      pop
    const pt = (x, y, z) => point(add(p, mul(add(add(mul(m.r, x), mul(m.u, y)), mul(m.f, z)), d)))
    ctx.lineWidth = Math.max(
      0.8,
      Math.min(ref * (small ? 0.0023 : 0.0046), ((d * w * v.lens) / depth) * 0.065)
    )
    if (s.marker === 'sphere') {
      for (let l = 0; l < 3; l++)
        stroke(
          Array.from({ length: 40 }, (_, i) => {
            const x = 0.64 * Math.cos((i * Math.PI) / 20),
              y = 0.64 * Math.sin((i * Math.PI) / 20)
            return l === 0 ? pt(x, y, 0) : l === 1 ? pt(x, 0, y) : pt(0, x, y)
          }),
          alpha,
          true
        )
      ctx.beginPath()
      ctx.arc(...a, (0.64 * d * w * v.lens) / depth, 0, 2 * Math.PI)
      ctx.globalAlpha = alpha
      ctx.stroke()
    } else {
      const sx = Math.min(1, m.sx || 0.67),
        sy = Math.min(0.82, m.sy || 0.38)
      let corners = [pt(-sx, -sy, 1), pt(sx, -sy, 1), pt(sx, sy, 1), pt(-sx, sy, 1)]
      stroke(corners, alpha, true, true)
      for (let b of corners) stroke([a, b], alpha)
      stroke([pt(-0.19, sy, 1), pt(0, sy + 0.22, 1), pt(0.19, sy, 1)], alpha)
    }
  }
  if (s.preset === 'survey') {
    for (const shot of g.shots) {
      const age = (k - shot.at) * g.shots.length
      if (age < 0) break
      const flash = 1 - smooth(age, 0.42, 1.95)
      marker(0, (0.52 + 0.48 * flash) * smooth(age, 0, 0.09), true, shot, 1 + 0.47 * flash)
    }
  } else if (s.marker === 'array') {
    for (let i = 0; i <= 30 * k; i++)
      marker(i / 30, mix(0.42, 1, clamp(1 - Math.abs(k - i / 30) * 7)), true)
    if (s.preset === 'split') marker(k, 1, false)
  } else marker(k, 1, false)
  ctx.restore()
  ctx.restore()
}
export async function compose(ctx, gpu, plan, s, t, quality) {
  const w = ctx.canvas.width,
    h = ctx.canvas.height,
    v = plan.observer(t),
    full = quality === 'full',
    exp = !!quality
  // Preserve the portrait camera gate while widening the sides for other ratios.
  const ref = (h * 9) / 16
  v.lens *= ref / w
  const blend = smooth(t, s.reveal - 0.039, s.reveal + 0.016) * smooth(t, 1, s.back)
  const survey = s.preset === 'survey',
    emit = s.preset === 'split',
    start = survey ? 0.006 : emit ? 0.008 : 0.026,
    progress = clamp((t - start) / (s.scan - start))
  const k = survey ? progress * (0.34 + 0.66 * progress) : emit ? progress : smooth(t, 0.04, s.scan),
    appear =
      smooth(t, start, survey ? 0.019 : emit ? 0.041 : 0.082) *
      smooth(t, Math.min(s.reveal - (emit ? 0.039 : 0.015), s.scan + 0.092), s.scan)
  // Keep the map centered in its portion of the frame. Apply exactly the
  // same transform to the point projection, route and wireframe markers.
  const zoom = Math.pow(s.cloudZoom ?? 1, 1 - smooth(t, s.scan, s.reveal - 0.039))
  const anchor = s.feed === 'none' ? 0.5 : emit ? 0.745 : 0.655
  const trail = s.preset === 'trail'
  const seam = Math.min(t, 1 - t) * s.duration
  const exposure = trail ? smooth(seam, 0.055, Math.min(0.46, s.duration * 0.077)) : 1
  if (exposure === 0) {
    ctx.fillStyle = 'black'
    ctx.fillRect(0, 0, w, h)
    return
  }
  const opt = {
    zoom,
    anchor,
    brightness: s.brightness ?? 1,
    sphere: s.marker === 'sphere',
    markerSize: s.markerSize,
    accent: rgb(s.color),
    mode: survey ? 1 : emit ? 2 : 0,
    time: survey
      ? t < start
        ? -0.1
        : k
      : emit
        ? progress + 0.12 * smooth(t, s.scan, s.scan + Math.min(0.052, s.reveal - s.scan - 0.04))
        : mix(-0.005, 1.09, k),
    spread: s.spread,
    density:
      s.density * Math.min(1, (1800000 / Math.ceil(gpu.count / Math.ceil(gpu.count / 4000000))) ** 0.72),
    budget: Infinity,
  }
  const region = [0, 0, w, h]
  ctx.save()
  ctx.fillStyle = '#06070a'
  ctx.fillRect(...region)
  if (blend < 1) {
    if (emit || survey) ctx.globalAlpha = 1 - smooth(t, Math.max(s.back, 0.976), 1)
    await gpu.render(ctx, region, v, { ...opt, blend: 0 })
    ctx.globalAlpha = 1
  }
  if (blend > 0) {
    ctx.globalAlpha = blend
    await gpu.render(ctx, region, v, {
      ...opt,
      live: !quality && s.live,
      growth: s.resolve === 'grow' ? 0.15 + 0.85 * blend : 1,
      blend: 1,
    })
    ctx.globalAlpha = 1
  }
  if (appear > 0) {
    // Keep overlays on their own compositing surface for consistent fade out.
    const layer = (rigs.layer ??= document.createElement('canvas'))
    if (layer.width !== w || layer.height !== h) {
      layer.width = w
      layer.height = h
    }
    const c = layer.getContext('2d')
    c.clearRect(...region)
    rigs(c, s, plan, v, k, w, h, zoom, anchor)
    ctx.globalAlpha = appear
    ctx.drawImage(layer, 0, 0)
    ctx.globalAlpha = 1
  }
  let split = s.preset === 'split'
  // Retire the inset in under a third of a second, before the map reframes.
  const fade = Math.min(0.017, 0.3 / s.duration, (s.reveal - s.scan) * 0.22)
  const op = split ? smooth(t, start, 0.041) * smooth(t, s.scan + fade, s.scan) : appear
  const matte = split ? smooth(t, s.scan + 1.65 * fade, s.scan + fade) : 0
  if (split && s.feed !== 'none' && t > s.scan && matte > 0) {
    const panelH = s.feed === 'pano' ? Math.min(w, h * 0.86) * 0.5 : h * 0.43
    ctx.save()
    ctx.globalAlpha = matte
    ctx.fillStyle = '#06070a'
    ctx.fillRect(0, 0, w, Math.ceil(h * 0.06 + panelH) + 1)
    ctx.restore()
  }
  if (op > 0.001 && s.feed !== 'none') {
    let cam = survey
        ? plan.shots[Math.min(plan.shots.length - 1, Math.floor(k * plan.shots.length))]
        : plan.cam(k),
      pano = s.feed === 'pano'
    if (split && !pano) cam = { ...cam, lens: (cam.lens * ref) / w }
    if (pano) cam = view(cam.c, [cam.f[0], cam.f[1], 0])
    const ww = Math.round(split && pano ? Math.min(w, h * 0.86) : split ? w : ref * s.inset),
      hh = Math.round(split && !pano ? h * 0.43 : ww / (pano ? 2 : 1.7778)),
      x = Math.round((w - ww) / 2),
      y = Math.round(split ? h * 0.06 : h * 0.125)
    ctx.save()
    ctx.globalAlpha = op
    if (split) {
      ctx.fillStyle = '#101315'
      ctx.fillRect(0, 0, w, y + hh + 1)
      ctx.fillStyle = 'white'
      ctx.font = '600 ' + Math.round(h * 0.017) + 'px Inter'
      ctx.fillText(fitTitle(ctx, displayTitle(s), w * 0.67), w * 0.04, y * 0.68)
      ctx.textAlign = 'right'
      ctx.font = Math.round(h * 0.012) + 'px Inter'
      ctx.fillText('SCAN ' + String(Math.round(k * 100)).padStart(2, '0') + '%', w * 0.96, y * 0.68)
    }
    shape(ctx, x, y, ww, hh, split ? 0 : ref * 0.016)
    ctx.clip()
    await gpu.render(ctx, [x, y, ww, hh], cam, {
      ...opt,
      pano,
      budget: exp ? 2400000 : 800000,
      blend: 1,
    })
    ctx.restore()
    ctx.save()
    ctx.globalAlpha = op
    ctx.strokeStyle = s.color
    ctx.lineWidth = Math.max(1, ref * 0.0028)
    if (split) {
      ctx.beginPath()
      ctx.moveTo(0, y + hh)
      ctx.lineTo(w, y + hh)
      ctx.stroke()
    } else {
      shape(ctx, x, y, ww, hh, ref * 0.016)
      ctx.stroke()
    }
    ctx.restore()
  }
  if (exposure < 1) {
    ctx.globalAlpha = 1 - exposure
    ctx.fillStyle = 'black'
    ctx.fillRect(...region)
  }
  ctx.restore()
}
