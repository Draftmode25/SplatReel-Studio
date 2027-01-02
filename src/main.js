import { createSound } from './sound-panel'
import { setupSite } from './site'
import { renderer } from './gpu'
import { plan, detect, clamp, offsets } from './motion'
import { compose, displayTitle } from './compose'
import { Muxer, ArrayBufferTarget } from 'mp4-muxer'
import {
  createIcons,
  Settings2,
  ChevronRight,
  FolderOpen,
  Save,
  ArrowUpRight,
  Layers3,
  FolderPlus,
  LayoutTemplate,
  Volume2,
  VolumeX,
  Shuffle,
  Download,
  Music2,
  X,
  ShieldCheck,
  Maximize2,
  MousePointer2,
  SlidersHorizontal,
  RotateCcw,
  SkipBack,
  SkipForward,
  DiamondPlus,
  Trash2,
  Repeat2,
  Play,
  Pause,
  Pipette,
  Folder,
  Check,
} from 'lucide'
const $ = (id) => document.getElementById(id),
  all = (q) => Array.from(document.querySelectorAll(q))
const icons = () =>
  createIcons({
    icons: {
      Settings2,
      ChevronRight,
      FolderOpen,
      Save,
      ArrowUpRight,
      Layers3,
      FolderPlus,
      LayoutTemplate,
      Volume2,
      VolumeX,
      Shuffle,
      Download,
      Music2,
      X,
      ShieldCheck,
      Maximize2,
      MousePointer2,
      SlidersHorizontal,
      RotateCcw,
      SkipBack,
      SkipForward,
      DiamondPlus,
      Trash2,
      Repeat2,
      Play,
      Pause,
      Pipette,
      Folder,
      Check,
    },
  })
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const opt = (k, v, k0) =>
  '<option value="' +
  esc(k) +
  '" ' +
  (String(k) === String(k0) ? 'selected' : '') +
  '>' +
  esc(v) +
  '</option>'
const options = (a, k) =>
  Object.entries(a)
    .map(([v, l]) => opt(v, l, k))
    .join('')
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let toastTimer, hover
function toast(msg, ms = 3800) {
  $('toast').textContent = msg
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('toast').textContent = ''), ms)
}
function report(e) {
  console.error(e)
  toast(e.message || String(e), 7200)
}
window.addEventListener('unhandledrejection', (e) => report(e.reason))
document.addEventListener('pointerover', (e) => {
  clearTimeout(hover)
  $('tip').textContent = ''
  const el = e.target.closest('[data-tip]')
  if (el)
    hover = setTimeout(() => {
      const box = el.getBoundingClientRect(),
        tip = $('tip')
      tip.textContent = el.dataset.tip
      tip.style.left = clamp(box.left, 6, innerWidth - tip.offsetWidth - 10) + 'px'
      tip.style.top =
        (box.bottom + tip.offsetHeight + 12 < innerHeight
          ? box.bottom + 7
          : box.top - tip.offsetHeight - 7) + 'px'
    }, 480)
})
document.addEventListener('pointerout', () => {
  clearTimeout(hover)
  $('tip').textContent = ''
})
document.addEventListener('pointerdown', () => {
  clearTimeout(hover)
  $('tip').textContent = ''
})
let seed = 71
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
$('dust').innerHTML = Array.from({ length: 480 }, () => {
  let k = rand(),
    x = 57 + k * 98 + (rand() - 0.5) * 15,
    y = 58 - 40 * k + 8 * Math.sin(5 * k) + (rand() + rand() - 1) * (7 + 30 * k)
  return (
    '<circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="' +
    (0.38 + rand() * 1.12) +
    '" opacity="' +
    (0.28 + rand() * 0.72) +
    '"/>'
  )
}).join('')
for (const brand of all('.brandmark'))
  for (let i = 0; i < 25; i++) {
    let el = document.createElement('b')
    el.style.transform = 'scale(' + clamp(((i % 5) + 4 - ((i / 5) | 0)) / 5, 0.18, 1.14) + ')'
    brand.append(el)
  }
function showModal(html) {
  $('modalContent').innerHTML = html
  if (!$('modal').open) $('modal').showModal()
  const close = $('close')
  if (close) close.onclick = () => $('modal').close()
}
const actions = (label, id) =>
  '<div class="actions"><button id="close">Cancel</button><button class="primary" id="' +
  id +
  '">' +
  label +
  '</button></div>'
const initialPrefs = { accent: '#ffffff', names: false, timeline: true }
let prefs = { ...initialPrefs }
try {
  const saved = JSON.parse(
    localStorage.getItem('splatreel.appearance') ?? localStorage.getItem('splatcut.appearance')
  )
  if (saved && /^#[0-9a-f]{6}$/i.test(saved.accent))
    prefs = { accent: saved.accent, names: !!saved.names, timeline: !!saved.timeline }
} catch {}
function applyPrefs(save = false) {
  const root = document.documentElement,
    { accent, names, timeline } = prefs
  const [r, g, b] = accent
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16))
  root.style.setProperty('--accent', accent)
  root.style.setProperty(
    '--accent2',
    r * 0.21 + g * 0.72 + b * 0.07 < 120 ? 'color-mix(in srgb,var(--accent) 60%,white)' : accent
  )
  root.style.setProperty('--onAccent', r * 0.21 + g * 0.72 + b * 0.07 < 145 ? 'white' : '#161616')
  root.classList.toggle('names', names)
  root.classList.toggle('noTimeline', !timeline)
  for (const el of all('.swatch')) el.textContent = names ? el.getAttribute('aria-label') : ''
  if (save)
    try {
      localStorage.setItem('splatreel.appearance', JSON.stringify(prefs))
    } catch {
      toast('Appearance applied for this session.')
    }
}
applyPrefs()
$('appearance').onclick = () => {
  pause()
  const palette = {
    '#ffffff': 'White',
    '#ff995a': 'Orange',
    '#7cbaff': 'Blue',
    '#9cdeb6': 'Mint',
    '#b7a1ff': 'Violet',
    '#ff8591': 'Rose',
  }
  showModal(
    '<h2>Appearance</h2><div class="note">These settings only change the editor. Your video keeps its own colors.</div>' +
      '<div class="field">Interface accent</div><div id="palette">' +
      Object.entries(palette)
        .map(
          ([c, name]) =>
            '<button aria-label="' +
            name +
            '" title="' +
            name +
            '" data-chip="' +
            c +
            '" style="--chip:' +
            c +
            '"></button>'
        )
        .join('') +
      '<label title="Custom accent"><i data-lucide="pipette"></i><input id="uiAccent" type="color" aria-label="Custom interface accent"></label><output id="uiHex"></output></div>' +
      '<label class="appearanceRow">Reveal color selector<select id="swatchStyle"><option value="dots">Color circles</option><option value="names">Color names</option></select></label>' +
      '<label class="switch">Colored timeline<input type="checkbox" id="timelineColor"></label>' +
      '<div class="actions"><button class="plain" id="appearanceReset">Restore defaults</button><button class="primary" id="close">Done</button></div>'
  )
  icons()
  function sync(save = true) {
    $('uiHex').textContent = prefs.accent.toUpperCase()
    $('uiAccent').value = prefs.accent
    $('swatchStyle').value = prefs.names ? 'names' : 'dots'
    $('timelineColor').checked = prefs.timeline
    for (const el of all('[data-chip]')) el.classList.toggle('chosen', prefs.accent === el.dataset.chip)
    applyPrefs(save)
  }
  for (const el of all('[data-chip]'))
    el.onclick = () => {
      prefs.accent = el.dataset.chip
      sync()
    }
  $('uiAccent').oninput = (e) => {
    prefs.accent = e.target.value
    sync()
  }
  $('timelineColor').oninput = (e) => {
    prefs.timeline = e.target.checked
    sync()
  }
  $('swatchStyle').oninput = (e) => {
    prefs.names = e.target.value === 'names'
    sync()
  }
  $('appearanceReset').onclick = () => {
    prefs = { ...initialPrefs }
    sync()
  }
  sync(false)
}
const presets = {
  trail: ['Trail scan', 'Moving camera'],
  survey: ['Orbit build', 'Interval cameras'],
  split: ['Split view', 'Frustum spray'],
}
const colors = ['#ffa247', '#ff654b', '#e6ddbf', '#80cda7', '#4bafff', '#ad8afb']
const defaultState = {
  preset: 'trail',
  cloudZoom: 1,
  brightness: 1,
  splitTitle: null,
  name: 'Lucerne Fountain',
  effect: 'path',
  resolve: 'grow',
  color: colors[0],
  marker: 'cone',
  markerSize: 1,
  trail: true,
  feed: 'pano',
  inset: 0.62,
  spread: 1.12,
  density: 0.7,
  track: 0,
  start: 0,
  end: 100,
  auto: 'orbit',
  mode: 'auto',
  flight: 'smooth',
  coverage: 'all',
  height: 0,
  look: 0,
  orbitTarget: 'scene',
  distance: 1,
  reverse: false,
  focal: 0.79,
  zoom: 1,
  angle: 0,
  smoothing: 10,
  duration: 25,
  scan: 0.5,
  reveal: 0.645,
  back: 0.967,
  ratio: '9:16',
  keys: [],
}
let s = { ...defaultState },
  g,
  meta,
  assets,
  sel,
  busy = false,
  exporting = false,
  playing = false,
  loop = true,
  t = 0.238,
  base,
  anchor,
  dirty = true,
  drawing = false,
  revision = 0,
  initialized = false,
  pending = 0,
  tab = 0,
  job = 0
let worker,
  requests = new Map(),
  seq = 0,
  localAudio,
  audioUrl
const sound = createSound({
  scene: () => ({ s, g }),
  seek,
  position: () => ({
    time: playing
      ? base * s.duration + ((performance.now() - anchor) / 1000) * +$('rate').value
      : t * s.duration,
    playing,
    rate: +$('rate').value,
    loop,
  }),
  removeFile: () => $('removeAudio').click(),
  save: (blob) => download(blob, filename() + '-soundtrack.wav'),
  error: report,
  icons,
})
const screen = $('screen'),
  ctx = screen.getContext('2d', { alpha: false })
// Never expose the cleared intermediate canvas during an asynchronous sort.
const staging = document.createElement('canvas'),
  backCtx = staging.getContext('2d', { alpha: false })
let gpu,
  preparing = false
function resetWorker() {
  if (worker) worker.terminate()
  for (const { reject } of requests.values()) reject(Error('Previous scene cleared'))
  requests.clear()
  worker = new Worker(URL.createObjectURL(new Blob([__WORKER__], { type: 'text/javascript' })))
  worker.onmessage = ({ data }) => {
    if (data.what) {
      progress(data.what, data.f)
      return
    }
    const cb = requests.get(data.id)
    if (!cb) return
    requests.delete(data.id)
    if (data.error) cb.reject(Error(data.error))
    else cb.resolve(data)
  }
  worker.onerror = (e) => {
    for (const r of requests.values()) r.reject(Error(e.message))
    requests.clear()
  }
}
function call(type, args) {
  return new Promise((resolve, reject) => {
    const id = ++seq
    requests.set(id, { resolve, reject })
    worker.postMessage({ ...args, type, id })
  })
}
function progress(text, value) {
  if (!$('welcome').hidden) {
    $('introWork').hidden = false
    $('browse').hidden = true
    $('introWork').querySelector('b').textContent = text
    $('introWork').querySelector('progress').value = value
    $('example').disabled = $('resume').disabled = true
  }
  $('loading').hidden = false
  $('loading').querySelector('b').textContent = text
  $('loading').querySelector('progress').value = value
  if (exporting && $('exportProgress')) {
    $('exportProgress').value = value
    $('exportStatus').textContent = text
  }
}
function hideProgress() {
  $('loading').hidden = $('introWork').hidden = true
  $('browse').hidden = $('example').disabled = $('resume').disabled = false
}
async function readModel(limit, hq = limit > 500000) {
  const { ply, poses, axis } = sel
  limit = clamp(Number(limit) || 6000000, 1, 30000000)
  if (!assets.plys[ply]) throw Error('Reconnect the original PLY first.')
  const matching = assets.tracks[poses]?.path.replace(/images\.(bin|txt)$/i, 'cameras.$1')
  const intrinsics = assets.lenses?.find((item) => item.path === matching)?.file
  let data = await call('load', {
    intrinsics,
    ply: assets.plys[ply].file,
    poses: assets.tracks[poses]?.file,
    axis,
    limit,
    hq,
    compressed: assets.sample,
  })
  gpu.model(data)
  delete data.coords
  delete data.attrib
  delete data.geometry
  delete data.lighting
  meta = data
}
async function background() {
  const file = assets.bgs[sel.bg]?.file
  if (!file) {
    gpu.background(null)
    return
  }
  let bitmap = await createImageBitmap(file)
  gpu.background(bitmap)
  bitmap.close()
}
async function refreshTimes() {
  let id = ++revision,
    cur = g
  preparing = true
  try {
    let { out } = await call('arrival', {
      path: cur.path,
      center: cur.center,
      span: cur.span,
      kind: s.effect,
      orbit: cur.orbit,
      shots: cur.shots,
      preset: s.preset,
      sphere: s.marker === 'sphere',
      directions: s.preset === 'split' ? cur.path.map((_, i) => cur.cam(i / 240).f) : null,
    })
    if (id === revision) {
      gpu.times(out, cur)
      dirty = true
    }
  } finally {
    if (id === revision) preparing = false
  }
}
async function openScene(next, choice, settings) {
  if (exporting || busy) return
  pause()
  busy = true
  initialized = false
  clearTimeout(pending)
  pending = 0
  $('modal').close()
  progress('Opening dataset', 0)
  try {
    while (drawing) await wait(15)
    assets = next
    sel = choice
    resetWorker()
    await readModel(sel.limit)
    await background()
    if (localAudio && settings !== s) $('removeAudio').click()
    const keepFile = !!localAudio
    s = { ...defaultState, ...detect(meta, 0), name: next.name, keys: [], ...settings }
    sound.init(settings?.sound, !!settings)
    if (keepFile) sound.file(true)
    if (s.preset === 'survey' && s.marker === 'cone') s.marker = 'array'
    if (s.track >= meta.tracks.length) s.track = 0
    if (!meta.tracks.length) s.mode = 'orbit'
    if (meta.tracks.length) {
      let last = meta.tracks[s.track].points.length - 1
      s.start = clamp(s.start, 0, last - 1)
      s.end = clamp(s.end, s.start + 1, last)
    }
    g = plan(meta, s)
    await refreshTimes()
    t = next.sample ? 0.287 : 0.195
    $('demoTag').hidden = !next.sample
    renderUI()
    resize()
    $('welcome').hidden = true
    for (const el of all('[inert]')) el.inert = false
    initialized = true
    dirty = true
  } catch (e) {
    report(e)
    $('status').textContent = 'Open another dataset'
    if (!next.sample) {
      configure(next, choice)
      $('info').textContent = e.message
    }
  } finally {
    busy = false
    hideProgress()
  }
}
// The hosted build fetches these public assets only on an explicit sample request.
// User-selected files follow the separate local import path below.
async function loadDemo(options, settings) {
  if (busy || exporting) return
  busy = true
  progress('Opening sample scene', 0)
  let scene
  try {
    const [ply, poses, bg] = await Promise.all(
      ['Fountain.ply.gz', 'images.bin', 'background.webp'].map(async (path, index) => {
        const name = index === 0 ? 'Fountain.ply' : path
        let data
        if (__OFFLINE__) {
          const str = __DEMO__[index]
          data = Uint8Array.from(atob(str), (c) => c.charCodeAt(0))
        } else {
          const res = await fetch('./sample/' + path)
          if (!res.ok) throw Error('Sample download failed. Please retry or open a local dataset.')
          if (index === 0 && res.body) {
            const total = Number(res.headers.get('Content-Length'))
            const reader = res.body.getReader(),
              parts = []
            let bytes = 0
            for (;;) {
              const { done, value } = await reader.read()
              if (done) break
              parts.push(value)
              bytes += value.byteLength
              progress(
                'Downloading fountain · ' + (bytes / 1048576).toFixed(1) + ' MB',
                total ? bytes / total : 0
              )
            }
            data = new Blob(parts)
          } else data = await res.blob()
        }
        return { path: name, file: new File([data], name) }
      })
    )
    scene = { name: 'Lucerne Fountain', sample: true, plys: [ply], tracks: [poses], bgs: [bg] }
  } finally {
    busy = false
    hideProgress()
  }
  return openScene(scene, options, settings)
}
function filesIn(list) {
  let items = list.map((v) => (v.file ? v : { file: v, path: v.webkitRelativePath || v.name }))
  let plys = items
    .filter((v) => /\.ply$/i.test(v.path))
    .sort(
      (a, b) =>
        Number(/outputs\//i.test(a.path)) - Number(/outputs\//i.test(b.path)) ||
        b.file.size - a.file.size
    )
  let tracks = items
    .filter((v) => /(^|\/)images\.(bin|txt)$/i.test(v.path))
    .sort((a, b) => b.file.size - a.file.size)
  let bgs = items
    .filter(
      (v) =>
        /\.(webp|png|jpg|jpeg|avif)$/i.test(v.path) &&
        (!/\/(images|masks|depths|normals|frames|thumbs|\.progress)\//i.test(v.path) ||
          /background/i.test(v.path))
    )
    .sort((a, b) => Number(!/background/i.test(a.path)) - Number(!/background/i.test(b.path)))
  if (!plys.length) throw Error('No PLY was found. Choose the dataset root or the output folder.')
  return {
    plys,
    tracks,
    bgs,
    lenses: items.filter((v) => /(^|\/)cameras\.(bin|txt)$/i.test(v.path)),
    name: plys[0].file.name.replace(/(?:[ _-]P)?\.ply$/i, '').replaceAll('_', ' '),
  }
}
async function collect(dir, base = dir.name) {
  let a = []
  for await (let h of dir.values()) {
    if (h.kind === 'directory') {
      if (
        !/^(\.\S+|images|frames|features|masks|depths|normals|tracks|logs|node_modules)$/i.test(h.name)
      )
        a.push(...(await collect(h, base + '/' + h.name)))
    } else if (/(\.ply|\.(png|jpe?g|avif|webp)|^(images|cameras)\.(bin|txt))$/i.test(h.name))
      a.push({ file: await h.getFile(), path: base + '/' + h.name })
  }
  return a
}
const pick = (id, label, a, v, tip = '') =>
  '<label data-tip="' +
  esc(tip) +
  '">' +
  label +
  '<select id="' +
  id +
  '">' +
  options(a, v) +
  '</select></label>'
function fileMap(arr, none) {
  const o = {}
  if (none) o[-1] = none
  arr.forEach((v, i) => {
    o[i] = v.path.split('/').slice(-2).join('/')
  })
  return o
}
function matchingBg(a, i) {
  let dir = a.plys[i].path.split('/').slice(0, -1).join('/')
  let q = a.bgs.findIndex(
    (v) => v.path.split('/').slice(0, -1).join('/') === dir && /background/i.test(v.path)
  )
  return q < 0 ? (a.bgs.length ? 0 : -1) : q
}
const limits = {
  500000: 'Light · 500k · base color',
  1500000: 'Fast · 1.5M',
  3500000: 'Medium · 3.5M',
  6000000: 'Balanced · 6M',
  12000000: 'Detailed · 12M',
  30000000: 'Full · up to 30M',
}
function configure(
  a,
  choice = {
    ply: 0,
    poses: a.tracks.length ? 0 : -1,
    axis: 'auto',
    limit: 6000000,
    bg: matchingBg(a, 0),
  }
) {
  pause()
  showModal(
    '<h2>Set up scene</h2><p class="note">' +
      a.plys.length +
      ' PLY files · ' +
      a.tracks.length +
      ' camera models · ' +
      a.bgs.length +
      ' background candidates</p>' +
      pick(
        'chooseP',
        'Final Gaussian splat',
        fileMap(a.plys),
        choice.ply,
        'Choose the cleaned PLY or a training output'
      ) +
      '<p id="info" class="note" style="overflow-wrap:anywhere"></p>' +
      pick(
        'chooseC',
        'COLMAP poses',
        fileMap(a.tracks, 'None · orbit the geometry'),
        choice.poses,
        'Camera positions from sparse/0/images.bin or images.txt'
      ) +
      pick(
        'chooseB',
        'Background',
        fileMap(a.bgs, 'None · dark studio'),
        choice.bg,
        'Use a panorama from this run or keep a dark backdrop'
      ) +
      '<button class="wide" id="browseImage">Choose another image</button>' +
      pick(
        'chooseU',
        'PLY orientation',
        { auto: 'Automatic', z: 'Z up · raw output', y: 'Y down · processed PLY' },
        choice.axis,
        'Changes the splat orientation relative to the camera track'
      ) +
      pick(
        'chooseL',
        'Working set',
        limits,
        choice.limit,
        'Light uses base color. Balanced and higher include available SH lighting. Full export loads up to 30 million splats.'
      ) +
      actions('Create animation', 'create')
  )
  const info = () => {
    let item = a.plys[+$('chooseP').value]
    $('info').textContent = item.path + ' · ' + (item.file.size / 1048576).toFixed(1) + ' MB'
  }
  info()
  $('chooseP').onchange = () => {
    info()
    $('chooseB').value = matchingBg(a, +$('chooseP').value)
  }
  $('browseImage').onclick = () =>
    pickExtra(a, (v) => {
      $('chooseB').innerHTML = options(fileMap(a.bgs, 'None · dark studio'), v)
    })
  $('create').onclick = () =>
    openScene(
      a,
      {
        ply: +$('chooseP').value,
        poses: +$('chooseC').value,
        bg: +$('chooseB').value,
        axis: $('chooseU').value,
        limit: +$('chooseL').value,
      },
      a === assets && +$('chooseC').value === sel.poses ? s : undefined
    )
}
function pickExtra(a, done) {
  let f = $('external')
  f.value = ''
  f.onchange = () => {
    if (f.files[0]) {
      a.bgs.push({ file: f.files[0], path: f.files[0].name })
      done(a.bgs.length - 1)
    }
  }
  f.click()
}
let waitingProject
function gotFiles(entries) {
  let a = filesIn(entries)
  if (waitingProject) {
    let { state, selection, paths } = waitingProject
    waitingProject = null
    let index = (q, path) =>
      q.findIndex((x) => x.path === path || x.file.name === path?.split('/').at(-1))
    let ply = index(a.plys, paths.ply)
    if (ply >= 0)
      return openScene(
        a,
        { ...selection, ply, bg: index(a.bgs, paths.bg), poses: index(a.tracks, paths.poses) },
        state
      )
    toast('The project PLY was not found. Choose a file to create a new scene.')
  }
  configure(a)
}
async function choose() {
  if (busy || exporting) return
  if (!window.showDirectoryPicker) {
    $('files').value = ''
    $('files').click()
    return
  }
  try {
    let dir = await window.showDirectoryPicker({ mode: 'read' })
    progress('Finding splats and camera files', 0.25)
    gotFiles(await collect(dir))
  } catch (e) {
    if (e.name !== 'AbortError') {
      if (e.name === 'SecurityError' || e.name === 'NotAllowedError') {
        $('files').value = ''
        $('files').click()
      } else report(e)
    }
  } finally {
    if (!busy) hideProgress()
  }
}
$('open').onclick = () => {
  waitingProject = null
  choose()
}
$('files').onchange = (e) => {
  try {
    gotFiles([...e.target.files])
  } catch (e) {
    report(e)
  }
  e.target.value = ''
}
document.ondragover = (e) => {
  e.preventDefault()
  if (gpu && !busy && !exporting) document.body.classList.add('drop')
}
document.ondragleave = (e) => {
  if (!e.relatedTarget) document.body.classList.remove('drop')
}
document.ondrop = async (e) => {
  e.preventDefault()
  document.body.classList.remove('drop')
  if (!gpu || busy || exporting || $('modal').open || $('siteDialog').open) return
  progress('Finding splats and camera files', 0.25)
  try {
    let entries = [...e.dataTransfer.items].filter((x) => x.kind === 'file')
    if (entries[0]?.getAsFileSystemHandle) {
      let all = await Promise.all(entries.map((x) => x.getAsFileSystemHandle())),
        items = []
      for (let h of all)
        if (h.kind === 'directory') items.push(...(await collect(h)))
        else items.push(await h.getFile())
      gotFiles(items)
    } else gotFiles([...e.dataTransfer.files])
  } catch (e) {
    report(e)
  } finally {
    if (!busy) hideProgress()
  }
}

function drawThumb(canvas, id) {
  const w = (canvas.width = 150),
    h = (canvas.height = 118),
    c = canvas.getContext('2d')
  c.fillStyle = '#0b0d10'
  c.fillRect(0, 0, w, h)
  let seed = 4829,
    R = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  let split = id === 'split',
    survey = id === 'survey'
  if (split) {
    c.fillStyle = '#71615b'
    c.fillRect(0, 0, w, 52)
    for (let i = 0; i < 9; i++) {
      let a = i * 8
      c.strokeStyle = i % 2 ? '#c38d60' : '#46362d'
      c.lineWidth = 4
      c.beginPath()
      c.moveTo(a, 50)
      c.lineTo(a, 13)
      c.lineTo(75, 32 - i * 3)
      c.lineTo(w - a, 13)
      c.lineTo(w - a, 50)
      c.stroke()
    }
    c.fillStyle = '#fc9b55'
    c.fillRect(0, 51, w, 2)
  }
  c.translate(75, split ? 86 : 60)
  c.rotate(survey ? -0.32 : -0.53)
  for (let i = 0; i < 2700; i++) {
    let a = 2 * Math.PI * R(),
      r = R() ** 0.35,
      x = survey ? 54 * r * Math.cos(a) : 115 * R() - 57,
      y = survey ? 33 * r * Math.sin(a) - 12 * R() : Math.sin(x * 0.064) * 9 + 14 * (R() + R() - 1)
    c.fillStyle = R() < 0.22 ? '#ff9340' : '#e7dccd'
    c.globalAlpha = R() * 0.87
    c.fillRect(x, y, 1.6, 1.6)
  }
  c.globalAlpha = 1
  c.lineWidth = 2
  c.strokeStyle = '#ffa452'
  c.beginPath()
  if (survey) c.ellipse(0, -6, 59, 39, 0, 0, Math.PI * 2)
  else for (let i = -61; i < 34; i++) c.lineTo(i, Math.sin(i * 0.064) * 9)
  c.stroke()
  for (let i = 0; i < (survey ? 6 : 1); i++) {
    c.save()
    if (survey) {
      c.translate(Math.cos(i * 1.047) * 56, Math.sin(i * 1.047) * 36 - 6)
      c.rotate(i * 1.047 + Math.PI)
      c.scale(0.62, 0.62)
    } else c.translate(22, 6)
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(24, -16)
    c.lineTo(24, 12)
    c.closePath()
    c.stroke()
    c.restore()
  }
}
const sec = (label, fields) => '<div class="section"><h3>' + label + '</h3>' + fields + '</div>'
const select = (k, l, a, tip) => pick(k, l, a, s[k], tip)
const range = (k, l, min, max, step, tip, unit = '') =>
  '<div class="row sliderLabel"><label for="' +
  k +
  '" data-tip="' +
  esc(tip) +
  '">' +
  l +
  '</label><label class="val exact"><input type="number" class="exactValue" inputmode="decimal" id="v_' +
  k +
  '" aria-label="' +
  esc(l + ' value') +
  '">' +
  unit +
  '</label></div><input id="' +
  k +
  '" type="range" min="' +
  min +
  '" max="' +
  max +
  '" step="' +
  step +
  '" value="' +
  s[k] +
  '" data-unit="' +
  unit +
  '" data-tip="' +
  esc(tip) +
  '">'
const toggle = (k, l, tip) =>
  '<label class="switch" data-tip="' +
  esc(tip) +
  '">' +
  l +
  '<input type="checkbox" id="' +
  k +
  '" ' +
  (s[k] ? 'checked' : '') +
  '></label>'
// Keep the displayed number in user units. The paired range owns limits and step.
const unitScale = (r) => (r.dataset.unit === '%' ? 100 : r.dataset.unit === 's' ? s.duration : 1)
const cleanNumber = (n) => +n.toFixed(8)
function sliderLimits(r) {
  const k = r.id
  if (k === 'start') return [+r.min, s.end - 1]
  if (k === 'end') return [s.start + 1, +r.max]
  if (r.dataset.unit === 's') return [timing(k, +r.min), timing(k, +r.max)]
  return [+r.min, +r.max]
}
function updateLimits(r) {
  const field = $('v_' + r.id),
    factor = unitScale(r),
    [min, max] = sliderLimits(r)
  field.min = cleanNumber(min * factor)
  field.max = cleanNumber(max * factor)
  field.parentNode.dataset.tip =
    'Enter a value from ' + field.min + ' to ' + field.max + ' ' + r.dataset.unit
}
function fill(r) {
  const field = $('v_' + r.id),
    factor = unitScale(r)
  r.style.setProperty('--pos', ((+r.value - r.min) / (r.max - r.min || 1)) * 100 + '%')
  updateLimits(r)
  if (r.dataset.unit === 's')
    for (const k of ['scan', 'reveal', 'back']) if (k !== r.id) updateLimits($(k))
  if (r.id === 'start' || r.id === 'end') updateLimits($(r.id === 'start' ? 'end' : 'start'))
  field.step = r.step === 'any' ? 'any' : cleanNumber(r.step * factor)
  field.value = +(r.value * factor).toFixed(r.dataset.unit === 's' ? 4 : 3)
}
function bindExact(r) {
  const field = $('v_' + r.id)
  let initial
  fill(r)
  field.onfocus = () => {
    initial = field.value
    field.select()
  }
  field.onclick = () => field.select()
  field.onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      field.value = initial
      field.blur()
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      field.blur()
    }
  }
  field.onblur = () => {
    const n = field.valueAsNumber
    if (!Number.isFinite(n) || field.value === initial) {
      fill(r)
      return
    }
    const value = clamp(n, +field.min, +field.max)
    r.value = (r.dataset.unit === 's' ? +value.toFixed(4) : value) / unitScale(r)
    r.dispatchEvent(new Event('input', { bubbles: true }))
  }
}
function updatePlan(times = false) {
  if (!meta) return
  g = plan(meta, s)
  dirty = true
  if (times) {
    revision++
    clearTimeout(pending)
    pending = setTimeout(() => {
      pending = 0
      refreshTimes().catch(report)
    }, 95)
  }
}
function renderUI() {
  $('name').value = s.name
  $('ratio').value = s.ratio
  const a = assets,
    track = meta.tracks[s.track],
    total = track?.points.length || 0
  $('stats').innerHTML =
    '<strong>' +
    esc(a.plys[sel.ply].file.name) +
    '</strong>' +
    meta.source.toLocaleString('en-US') +
    ' splats' +
    (meta.degree > 0 ? ' · SH ' + meta.degree + (meta.hq ? '' : ' at export') : '') +
    ' · ' +
    (total ? total.toLocaleString('en-US') + ' cameras' : 'Geometry orbit') +
    '<br>' +
    meta.count.toLocaleString('en-US') +
    ' in preview'
  $('assets').innerHTML =
    pick(
      'ply',
      'Final splat',
      fileMap(a.plys),
      sel.ply,
      'Change the model used for the entire animation'
    ) +
    pick(
      'bg',
      'Background',
      { ...fileMap(a.bgs, 'None · dark studio'), other: 'Browse for image…' },
      sel.bg,
      'Equirectangular environment for the final render and camera feed'
    ) +
    '<button id="config" class="plain wide" style="height:23px;margin-top:6px" data-tip="Choose camera files, orientation and preview detail">Import settings</button>'
  $('config').onclick = () => configure(assets, sel)
  $('ply').onchange = (e) => {
    let ply = +e.target.value
    openScene(a, { ...sel, ply, bg: matchingBg(a, ply) }, s)
  }
  $('bg').onchange = async (e) => {
    let set = async (v) => {
      sel.bg = +v
      await background()
      dirty = true
      renderUI()
    }
    if (e.target.value === 'other') {
      e.target.value = sel.bg
      pickExtra(a, set)
    } else await set(e.target.value)
  }
  $('presets').innerHTML = Object.entries(presets)
    .map(
      ([k, v]) =>
        '<button class="preset ' +
        (s.preset === k ? 'active' : '') +
        '" data-id="' +
        k +
        '" data-tip="Apply ' +
        v[0] +
        ' camera, timing and reveal defaults"><canvas></canvas><span><strong>' +
        v[0] +
        '</strong><small>' +
        v[1] +
        '</small></span></button>'
    )
    .join('')
  all('.preset').forEach((b) => {
    drawThumb(b.querySelector('canvas'), b.dataset.id)
    b.onclick = () => {
      pause()
      const preset = b.dataset.id
      Object.assign(
        s,
        { preset, keys: [] },
        preset === 'survey'
          ? {
              scan: 0.31,
              reveal: 0.44,
              back: 0.875,
              marker: 'array',
              feed: 'none',
              mode: 'auto',
              effect: 'views',
              trail: false,
            }
          : preset === 'split'
            ? {
                scan: 0.39,
                reveal: 0.54,
                back: 0.94,
                marker: 'cone',
                feed: 'pinhole',
                mode: 'auto',
                effect: 'emit',
                trail: true,
              }
            : {
                scan: 0.5,
                reveal: 0.645,
                back: 0.967,
                marker: 'cone',
                feed: 'pano',
                mode: 'auto',
                effect: 'path',
                trail: true,
              }
      )
      t = s.scan * 0.54
      updatePlan(true)
      renderUI()
    }
  })
  $('lookPanel').innerHTML =
    sec(
      'Reveal',
      (s.preset === 'trail'
        ? select(
            'effect',
            'Effect',
            { path: 'Path scan', sweep: 'Linear sweep', bloom: 'Radial bloom', rise: 'Rising wave' },
            'How the point cloud builds before the full splat appears'
          )
        : '<div class="note">' +
          (s.preset === 'survey'
            ? 'Each fixed camera adds surfaces from its view. Set coverage and reveal motion in Camera.'
            : 'Points follow the camera projection. Choose 360° sphere for radial emission.') +
          '</div>') +
        '<div class="row field" style="display:flex;justify-content:space-between">Accent color<span class="val" id="hex">' +
        esc(s.color.toUpperCase()) +
        '</span></div><div class="colors">' +
        colors
          .map(
            (c, i) =>
              '<button class="swatch ' +
              (s.color === c ? 'selected' : '') +
              '" style="--color:' +
              c +
              '" aria-label="' +
              ['Orange', 'Red', 'Sand', 'Mint', 'Blue', 'Violet'][i] +
              '" data-tip="' +
              ['Orange', 'Red', 'Sand', 'Mint', 'Blue', 'Violet'][i] +
              ' ' +
              c +
              '" data-color="' +
              c +
              '">' +
              (prefs.names ? ['Orange', 'Red', 'Sand', 'Mint', 'Blue', 'Violet'][i] : '') +
              '</button>'
          )
          .join('') +
        '<label class="custom" data-tip="Pick any accent color"><i data-lucide="pipette"></i><input id="color" type="color" aria-label="Custom color" value="' +
        esc(s.color) +
        '"></label></div>' +
        range(
          'cloudZoom',
          'Point cloud zoom',
          0.4,
          3,
          0.01,
          'Zoom the full build without adding keys. Returns to normal during the transition.',
          '×'
        ) +
        range(
          'brightness',
          'Point brightness',
          0.2,
          1.4,
          0.01,
          'Dim the cloud to make camera outlines clearer. The final splat keeps its original brightness.',
          '%'
        ) +
        range('spread', 'Point size', 0.4, 2.8, 0.02, 'Adjust the radius of the particles', '×') +
        range(
          'density',
          'Point density',
          0.03,
          1,
          0.01,
          'Fraction of the working set shown as particles',
          '%'
        ) +
        select(
          'resolve',
          'Transition',
          { grow: 'Gaussian growth', fade: 'Soft dissolve' },
          'Grow each Gaussian from a dot or blend smoothly into the final view'
        )
    ) +
    sec(
      'Camera overlay',
      (s.preset === 'split'
        ? '<label class="splitField" data-tip="Edit the overlay separately from the project name. Clear the field to hide the title.">Split view title<input type="text" id="splitTitle" maxlength="140" autocomplete="off" placeholder="No title" value="' +
          esc(displayTitle(s)) +
          '"></label>'
        : '') +
        select(
          'marker',
          'Representation',
          s.preset === 'survey'
            ? { array: 'Fixed frustums', sphere: 'Fixed spheres', none: 'Hidden' }
            : {
                cone: 'Single frustum',
                sphere: '360° sphere',
                array: 'Camera sequence',
                none: 'Hidden',
              },
          'Choose a moving camera or static cameras revealed in sequence'
        ) +
        range(
          'markerSize',
          'Marker size',
          0.15,
          2.5,
          0.01,
          'Adjust the size of the wireframe in the scene',
          '×'
        ) +
        toggle('trail', 'Show camera trail', 'Draw the captured trajectory behind the camera') +
        select(
          'feed',
          'Video inset',
          { pano: 'Equirectangular · 360°', pinhole: 'Pinhole', none: 'Hidden' },
          'Rendered from the selected splat at the moving camera position'
        ) +
        (s.preset === 'split' || s.feed === 'none'
          ? ''
          : range('inset', 'Inset width', 0.3, 0.9, 0.01, 'Width of the live inset', '%'))
    )
  let tracks = Object.fromEntries(
    meta.tracks.map((tr, i) => [i, 'Camera ' + tr.id + ' · ' + tr.points.length + ' poses'])
  )
  $('motion').innerHTML =
    sec(
      'Capture route',
      (total ? select('track', 'Track', tracks, 'Select one camera stream from the COLMAP model') : '') +
        select(
          'mode',
          'Motion',
          total
            ? {
                auto: 'Automatic · ' + (s.auto === 'fly' ? 'Flythrough' : 'Orbit'),
                fly: 'Flythrough',
                orbit: 'Orbit',
              }
            : { orbit: 'Orbit' },
          'Auto detects a circular capture or a linear traversal'
        ) +
        (g.orbit
          ? range(
              'distance',
              'Reveal orbit distance',
              0.05,
              4,
              0.01,
              'Move the final camera closer to the subject to stay inside nearby walls. The point cloud keeps its own zoom.',
              '×'
            ) +
            '<div class="orbitHelp"><span>Smaller values move closer.</span><button id="previewOrbit" data-tip="Jump to the middle of the final orbit">Preview orbit</button></div>'
          : s.preset === 'survey'
            ? '<div class="note">Choose Orbit under Motion to adjust the final orbit distance.</div>'
            : '') +
        (g.orbit && total && s.preset === 'survey'
          ? select(
              'orbitTarget',
              'Orbit center',
              { scene: 'Whole scene', capture: 'Capture route' },
              'Use the selected camera range to center and size the reveal around the captured subject. The build still frames the scene.'
            )
          : '') +
        (total && s.preset === 'survey'
          ? select(
              'coverage',
              'Interval coverage',
              { all: 'Whole scan', range: 'Selected track and range' },
              'Whole scan uses all available capture passes and lenses. The final flight uses the selected range.'
            )
          : '') +
        (total
          ? range(
              'start',
              'First camera',
              0,
              total - 2,
              1,
              'First pose in the capture. The reveal flies back along this selection.'
            ) +
            range('end', 'Last camera', 1, total - 1, 1, 'Last pose in the selection') +
            toggle('reverse', 'Reverse direction', 'Turn the scan around and reverse the final flight') +
            (!g.orbit
              ? select(
                  'flight',
                  'Flythrough path',
                  { smooth: 'Stabilized', recorded: 'Recorded' },
                  'Stabilized averages camera positions and direction. Recorded follows the original camera centers at an even pace.'
                )
              : '') +
            range(
              'smoothing',
              g.orbit || s.flight === 'recorded' ? 'Scan smoothing' : 'Path smoothing',
              2,
              32,
              1,
              'Smooth the scan path and stabilized flight. Recorded flight always uses the captured positions.'
            )
          : '<div class="note">No camera track. An orbit was created from the splat bounds.</div>')
    ) +
    sec(
      'Framing',
      range('angle', 'Starting angle', -180, 180, 1, 'Rotate the scan overview', '°') +
        range('zoom', 'Overview distance', 0.45, 3, 0.01, 'Pull back to fit more of the scene', '×') +
        range(
          'focal',
          'Reveal lens',
          0.32,
          1.75,
          0.01,
          'Focal length relative to the width of the video',
          '×'
        ) +
        range(
          'height',
          'Reveal height',
          -0.15,
          0.15,
          0.001,
          'Vertical offset relative to the length of the route',
          '%'
        ) +
        (g.orbit
          ? range('look', 'Orbit start', -180, 180, 1, 'Change where the final orbit begins', '°')
          : range('look', 'Look offset', -150, 150, 1, 'Turn the camera to the side as it travels', '°'))
    ) +
    sec(
      'Camera keys',
      '<div class="note">Drag or scroll on the preview to set a key at the playhead. Move to a second time to change the framing. The start and end share a key for a seamless loop.</div><button class="wide" id="clearKeys">Clear camera keys</button>'
    )
  $('timing').innerHTML = sec(
    'Animation',
    '<label class="row">Duration (seconds)<input type="number" id="duration" min="3" max="120" step=".5" value="' +
      s.duration +
      '"></label>' +
      range('scan', 'Scan ends', 0.13, 0.73, 'any', 'When the camera trail finishes', 's') +
      range(
        'reveal',
        'Full reveal',
        0.23,
        0.86,
        'any',
        'When the viewer reaches the full color scene',
        's'
      ) +
      range(
        'back',
        'Return to points',
        0.4,
        0.99,
        'any',
        'Start blending back into the opening scan',
        's'
      ) +
      '<div class="note">Drag the dividers on the timeline to change the timing. The last phase returns to the first pose.</div>'
  )
  if ($('previewOrbit')) $('previewOrbit').onclick = () => seek((s.reveal + s.back) / 2)
  $('clearKeys').onclick = () => {
    s.keys = []
    dirty = true
    timeline()
  }
  for (let el of all('#right input:not(.exactValue),#right select')) {
    if (el.closest('#soundPanel')) continue
    let k = el.id
    if (el.type === 'range') bindExact(el)
    el[el.type === 'number' ? 'onchange' : 'oninput'] = () => {
      let v = el.type === 'checkbox' ? el.checked : typeof s[k] === 'number' ? +el.value : el.value
      if (k === 'track') {
        Object.assign(s, detect(meta, v))
        s.keys = []
      }
      if (k === 'start') v = Math.min(v, s.end - 1)
      if (k === 'end') v = Math.max(v, s.start + 1)
      if (k === 'duration') {
        pause()
        v = clamp(v, 3, 120)
      }
      if (['scan', 'reveal', 'back'].includes(k)) {
        pause()
        v = timing(k, v)
      }
      s[k] = v
      if (el.type === 'range') {
        el.value = v
        fill(el)
      }
      if (k === 'color') showColor()
      if (
        ['cloudZoom', 'brightness', 'splitTitle', 'markerSize', 'density', 'spread', 'color'].includes(k)
      ) {
        dirty = true
        return
      }
      updatePlan(
        (k === 'marker' && s.preset === 'split') ||
          ['coverage', 'effect', 'start', 'end', 'smoothing', 'reverse', 'mode', 'track'].includes(k)
      )
      if (!g.orbit && Math.abs(s.look) > 150) {
        s.look = clamp(s.look, -150, 150)
        updatePlan()
      }
      if (['track', 'flight', 'duration', 'mode', 'feed'].includes(k) || !!$('distance') !== g.orbit)
        renderUI()
      timeline()
    }
  }
  all('.swatch').forEach(
    (b) =>
      (b.onclick = () => {
        s.color = b.dataset.color
        showColor()
        dirty = true
      })
  )
  sound.panel()
  icons()
  timeline()
  clock()
}
function showColor() {
  $('color').value = s.color
  $('hex').textContent = s.color.toUpperCase()
  all('.swatch').forEach((b) => b.classList.toggle('selected', b.dataset.color === s.color))
}
function timing(k, v) {
  return k === 'scan'
    ? clamp(v, 0.13, Math.min(0.73, s.reveal - 0.08))
    : k === 'reveal'
      ? clamp(v, Math.max(0.23, s.scan + 0.08), Math.min(s.back - 0.14, 0.86))
      : clamp(v, Math.max(0.4, s.reveal + 0.14), 0.99)
}
all('#tabs button').forEach(
  (b, i) =>
    (b.onclick = () => {
      tab = i
      all('#tabs button').forEach((a, j) => a.classList.toggle('active', j === i))
      $('right').scrollTop = 0
      ;['lookPanel', 'motion', 'timing', 'soundPanel'].forEach((p, j) => ($(p).hidden = i !== j))
    })
)
$('reset').onclick = () => {
  if (!meta) return
  pause()
  const { name, ratio, track } = s
  s = { ...defaultState, sound: s.sound, name, ratio, track, ...detect(meta, track), keys: [] }
  t = 0.24
  updatePlan(true)
  renderUI()
}
$('name').oninput = (e) => {
  s.name = e.target.value
  if (s.splitTitle == null && $('splitTitle')) $('splitTitle').value = displayTitle(s)
  dirty = true
}
function dims(width) {
  let [a, b] = s.ratio.split(':').map(Number)
  return a > b
    ? [Math.round((width * a) / b / 2) * 2, width]
    : [width, Math.round((width * b) / a / 2) * 2]
}
function previewDims() {
  const [a, b] = s.ratio.split(':').map(Number),
    h = playing ? 720 : 800
  return [Math.round((h * a) / b / 2) * 2, h]
}
function resize() {
  const [w, h] = previewDims(),
    rect = $('viewport').getBoundingClientRect(),
    factor = Math.min(rect.width / w, rect.height / h)
  screen.style.width = w * factor + 'px'
  screen.style.height = h * factor + 'px'

  dirty = true
}
$('ratio').oninput = (e) => {
  s.ratio = e.target.value
  resize()
}
$('expand').onclick = () => {
  document.body.classList.toggle('large')
  resize()
}
new ResizeObserver(resize).observe($('viewport'))

function clock() {
  sound.clock(t)
  let fmt = (x) =>
    String(Math.floor(x / 60)).padStart(2, '0') + ':' + (x % 60).toFixed(2).padStart(5, '0')
  $('clock').innerHTML = '<strong>' + fmt(t * s.duration) + '</strong> / ' + fmt(s.duration)
  $('head').style.left = t * 100 + '%'
  $('trash').disabled = !s.keys.some((k) => Math.abs(k.t - t) < 0.003)
}
function timeline() {
  sound.sync()
  let ts = [0, s.scan, s.reveal, s.back, 1]
  $('ruler').innerHTML = Array.from(
    { length: 11 },
    (_, i) => '<span>' + +((s.duration * i) / 10).toFixed(1) + 's</span>'
  ).join('')
  all('#track div').forEach((el, i) => {
    el.style.width = 100 * (ts[i + 1] - ts[i]) + '%'
  })
  $('keys').innerHTML =
    ['scan', 'reveal', 'back']
      .map(
        (k, i) =>
          '<span class="handle" data-field="' +
          k +
          '" style="left:' +
          s[k] * 100 +
          '%" data-tip="Drag to adjust ' +
          ['scan end', 'full reveal', 'return to points'][i] +
          '"></span>'
      )
      .join('') +
    s.keys
      .map(
        (k, i) =>
          '<span class="diamond ' +
          (Math.abs(k.t - t) < 0.003 ? 'on' : '') +
          '" data-index="' +
          i +
          '" style="left:' +
          k.t * 100 +
          '%" data-tip="Jump to camera key"></span>'
      )
      .join('')
  clock()
}
function seek(time) {
  pause()
  t = clamp(time)
  dirty = true
  clock()
}
let handle
const tl = $('timeline')
function scrub(e) {
  const box = tl.getBoundingClientRect(),
    v = clamp((e.clientX - box.left) / box.width)
  if (handle) {
    s[handle] = timing(handle, v)
    $(handle).value = s[handle]
    fill($(handle))
    timeline()
    seek(s[handle])
  } else seek(v)
}
tl.onpointerdown = (e) => {
  if (e.target.dataset.index != null) {
    seek(s.keys[e.target.dataset.index].t)
    timeline()
    return
  }
  handle = e.target.dataset.field
  tl.setPointerCapture(e.pointerId)
  scrub(e)
}
tl.onpointermove = (e) => {
  if (tl.hasPointerCapture(e.pointerId)) scrub(e)
}
tl.onpointerup = () => timeline()
function addKey(v = offsets(t, s.keys)) {
  pause()
  s.keys = s.keys.filter((k) => Math.min(Math.abs(k.t - t), 1 - Math.abs(k.t - t)) > 0.002)
  s.keys.push({ t, v })
  s.keys.sort((a, b) => a.t - b.t)
  timeline()
  dirty = true
}
$('key').onclick = () => addKey()
$('trash').onclick = () => {
  s.keys = s.keys.filter((k) => Math.abs(k.t - t) > 0.003)
  timeline()
  dirty = true
}
let drag
screen.onpointerdown = (e) => {
  if (!initialized) return
  pause()
  screen.setPointerCapture(e.pointerId)
  drag = { x: e.clientX, y: e.clientY, pan: e.shiftKey || e.button === 2, val: offsets(t, s.keys) }
}
screen.oncontextmenu = (e) => e.preventDefault()
screen.onpointermove = (e) => {
  if (!screen.hasPointerCapture(e.pointerId) || !drag) return
  let dx = (e.clientX - drag.x) / ((screen.clientHeight * 9) / 16),
    dy = (e.clientY - drag.y) / ((screen.clientHeight * 9) / 16),
    v = drag.val.slice()
  if (drag.pan) {
    let d = t > s.reveal ? 0.05 : 0.7
    v[3] -= dx * d
    v[4] += dy * d
  } else {
    v[0] += dx * 125
    v[1] += dy * 95
  }
  addKey(v)
}
screen.onwheel = (e) => {
  e.preventDefault()
  let v = offsets(t, s.keys).slice()
  v[2] = clamp(v[2] - e.deltaY * 0.001, -2, 2)
  addKey(v)
}
function pause() {
  if (!playing) return
  playing = false
  sound.stop()
  localAudio?.pause()
  $('play').innerHTML = '<i data-lucide="play"></i>'
  icons()
  dirty = true
}
function play() {
  if (!initialized || exporting) return
  if (playing) return pause()
  if (t >= 0.9999) t = 0
  anchor = performance.now()
  base = t
  playing = true
  sound.start()
  if (localAudio) {
    localAudio.currentTime = t * s.duration
    localAudio.playbackRate = +$('rate').value
    localAudio.play().catch(report)
  }
  $('play').innerHTML = '<i data-lucide="pause"></i>'
  icons()
}
$('play').onclick = play
$('loop').onclick = () => {
  loop = !loop
  if (playing && sound.enabled()) sound.start()
  $('loop').classList.toggle('active', loop)
}
$('rate').onchange = () => {
  if (playing) {
    pause()
    play()
  }
}
$('first').onclick = () => seek(0)
$('lastFrame').onclick = () => seek(1 - 1 / (30 * s.duration))
document.onkeydown = (e) => {
  if (
    !initialized ||
    exporting ||
    $('siteDialog').open ||
    $('modal').open ||
    ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)
  )
    return
  if (e.code === 'Space') {
    e.preventDefault()
    play()
  }
  if (e.key === 'Home') seek(0)
  if (e.key === 'End') $('lastFrame').click()
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    seek(t + (e.key === 'ArrowLeft' ? -1 : 1) / (30 * s.duration))
  }
}
async function frame() {
  requestAnimationFrame(frame)
  if (!initialized || busy || exporting || drawing || pending || preparing || (!dirty && !playing))
    return
  if (playing) {
    t = base + ((performance.now() - anchor) / 1000 / s.duration) * +$('rate').value
    if (t >= 1) {
      if (loop) {
        t %= 1
        anchor = performance.now()
        base = t
        if (localAudio) {
          localAudio.currentTime = t * s.duration
          localAudio.play().catch(() => {})
        }
      } else {
        t = 1
        pause()
      }
    }
    clock()
  }
  dirty = false
  drawing = true
  try {
    let [w, h] = previewDims()
    if (staging.width !== w || staging.height !== h) {
      staging.width = w
      staging.height = h
    }
    backCtx.save()
    try {
      await compose(backCtx, gpu, g, { ...s, live: playing }, t, false)
    } finally {
      backCtx.restore()
    }
    if (screen.width !== w || screen.height !== h) {
      screen.width = w
      screen.height = h
    }
    ctx.drawImage(staging, 0, 0)
    $('status').textContent = playing
      ? 'Playing'
      : t >= s.reveal
        ? 'Splat reveal'
        : t >= s.scan
          ? 'Transition'
          : 'Scan preview'
  } catch (e) {
    pause()
    report(e)
  } finally {
    drawing = false
  }
}
const filename = () => s.name.trim().replace(/[\\/:*?"<>|]/g, '_') || 'SplatReel'
function download(blob, name) {
  let url = URL.createObjectURL(blob),
    link = document.createElement('a')
  link.download = name
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
$('save').onclick = () => {
  if (!initialized) return
  let project = {
    version: 1,
    sample: !!assets.sample,
    state: s,
    selection: sel,
    paths: {
      ply: assets.plys[sel.ply].path,
      poses: assets.tracks[sel.poses]?.path,
      bg: assets.bgs[sel.bg]?.path,
    },
  }
  download(
    new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }),
    filename() + '.splatreel.json'
  )
  toast('Settings saved. Keep the original dataset and audio for reopening.')
}
$('load').onclick = () => {
  $('projectFile').value = ''
  $('projectFile').click()
}
$('projectFile').onchange = async (e) => {
  let file = e.target.files[0]
  if (!file) return
  let p = JSON.parse(await file.text()),
    v = p.state
  if (
    p.version !== 1 ||
    !v ||
    !Array.isArray(v.keys) ||
    !Object.hasOwn(presets, v.preset) ||
    !/^#[0-9a-f]{6}$/i.test(v.color) ||
    !['9:16', '1:1', '16:9', '4:5'].includes(v.ratio)
  )
    throw Error('Invalid SplatReel Studio project.')
  // Projects predating the build controls use the original neutral values.
  v.distance = clamp(v.distance ?? 1, 0.05, 4)
  v.cloudZoom = clamp(v.cloudZoom ?? 1, 0.4, 3)
  v.brightness = clamp(v.brightness ?? 1, 0.2, 1.4)
  if (v.splitTitle != null && typeof v.splitTitle !== 'string') throw Error('Invalid split view title')
  for (const k in defaultState)
    if (typeof defaultState[k] === 'number' && !Number.isFinite(v[k])) throw Error('Invalid field ' + k)
  for (const k of v.keys)
    if (!Number.isFinite(k.t) || !Array.isArray(k.v) || !k.v.every(Number.isFinite))
      throw Error('Invalid camera key')
  if (p.sample) return loadDemo({ ...p.selection, bg: p.selection.bg === 0 ? 0 : -1 }, v)
  if (assets?.plys[sel.ply].path === p.paths.ply) {
    waitingProject = p
    return gotFiles([...assets.plys, ...assets.tracks, ...(assets.lenses || []), ...assets.bgs])
  }
  waitingProject = p
  showModal(
    '<h2>Reconnect the dataset</h2><div class="note">Choose the original folder containing ' +
      esc(p.paths.ply) +
      '. Reattach any separate audio or custom background.</div>' +
      actions('Choose folder', 'reconnect')
  )
  $('reconnect').onclick = () => {
    $('modal').close()
    choose()
  }
}
$('audioBtn').onclick = () => $('soundTab').click()
$('removeAudio').onclick = () => {
  pause()
  localAudio = null
  if (audioUrl) URL.revokeObjectURL(audioUrl)
  $('audioBtn').querySelector('span').textContent = 'Add soundtrack'
  $('audioFile').value = ''
  $('removeAudio').hidden = true
  if (s.sound) {
    s.sound.enabled = false
    sound.file(false)
  }
}
$('audioFile').onchange = (e) => {
  let file = e.target.files[0]
  if (!file) return
  pause()
  if (audioUrl) URL.revokeObjectURL(audioUrl)
  audioUrl = URL.createObjectURL(file)
  localAudio = new Audio(audioUrl)
  $('audioBtn').querySelector('span').textContent = file.name
  $('removeAudio').hidden = false
  sound.file(true)
}

let canceled = false
$('modal').oncancel = (e) => {
  if (exporting) {
    e.preventDefault()
    canceled = true
  }
}
$('export').onclick = () => {
  if (!initialized || busy) return
  pause()
  showModal(
    '<h2>Export video</h2><div class="note">H.264 MP4 · ' +
      s.ratio +
      ' · ' +
      s.duration +
      ' seconds · ' +
      (sound.enabled() ? 'Auto soundtrack · Stereo' : localAudio ? 'Stereo soundtrack' : 'Silent') +
      '</div>' +
      pick(
        'resolution',
        'Resolution',
        { 360: '360p · Test', 720: '720p · HD', 1080: '1080p · Full HD', 2160: '2160p · 4K' },
        1080,
        'Short side of the video'
      ) +
      pick('fps', 'Frame rate', { 24: '24 fps', 30: '30 fps', 60: '60 fps' }, 30, 'Frames per second') +
      pick(
        'quality',
        'Model detail',
        {
          preview: 'Working set',
          full: 'Full · ' + (meta.degree > 0 ? 'SH ' + meta.degree : 'Base color') + ' · up to 30M',
        },
        'full',
        'Uses high precision geometry and available spherical harmonics'
      ) +
      pick(
        'motionBlur',
        'Motion sampling',
        {
          0: 'Studio · 3 to 8 samples',
          1: 'Single sample',
          2: 'Smooth · 2 samples',
          4: 'Smooth · 4 samples',
          8: 'Smooth · 8 samples',
        },
        0,
        'Subframe samples for motion blur'
      ) +
      '<div class="note">Studio uses up to 8 samples per frame for smooth motion. For a quick test choose Single sample. Keep this tab open during rendering.</div>' +
      actions('Export MP4', 'render')
  )
  $('render').onclick = () =>
    encode(+$('resolution').value, +$('fps').value, $('quality').value, +$('motionBlur').value)
}
async function encode(width, fps, quality, samples) {
  if (exporting) return
  exporting = true
  canceled = false
  pause()
  let [w, h] = dims(width),
    n = Math.round(s.duration * fps),
    reload = quality === 'full' && (!meta.hq || meta.count < Math.min(30000000, meta.source)),
    err,
    video,
    audio,
    restored = false
  const target = new ArrayBufferTarget(),
    useAudio = !!localAudio || sound.enabled()
  showModal(
    '<h2>Rendering video</h2><div id="exportStatus" class="note">Preparing encoder</div><progress max="1" id="exportProgress"></progress><div class="actions"><button id="cancel">Cancel</button></div>'
  )
  $('cancel').onclick = () => {
    canceled = true
  }
  const check = () => {
    if (canceled) throw Error('Export canceled')
    if (err) throw err
  }
  try {
    while (pending || drawing || preparing) await wait(20)
    clearTimeout(pending)
    if (!window.VideoEncoder)
      throw Error('MP4 export needs a recent Chrome or Edge browser with WebCodecs.')
    const cfg = {
      codec: w * h > 2200000 ? 'avc1.640034' : 'avc1.64002a',
      width: w,
      height: h,
      bitrate: Math.round(clamp(w * h * fps * (quality === 'full' ? 0.63 : 0.32), 3000000, 140000000)),
      framerate: fps,
      avc: { format: 'avc' },
    }
    if (!(await VideoEncoder.isConfigSupported(cfg)).supported)
      throw Error('Video codec unavailable. Try 1080p at 30 fps in Chrome.')
    const mux = new Muxer({
      target,
      video: { codec: 'avc', width: w, height: h, frameRate: fps },
      ...(useAudio ? { audio: { codec: 'aac', numberOfChannels: 2, sampleRate: 48000 } } : {}),
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    })
    video = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: (e) => (err = e) })
    video.configure(cfg)
    if (useAudio) {
      let cfg = { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 }
      if (!window.AudioEncoder || !(await AudioEncoder.isConfigSupported(cfg)).supported)
        throw Error('AAC unavailable. Use Chrome or remove the soundtrack for silent export.')
      let ac = new OfflineAudioContext(2, Math.round((n / fps) * 48000), 48000),
        source = ac.createBufferSource()
      source.buffer = sound.enabled()
        ? await sound.buffer()
        : await ac.decodeAudioData(await $('audioFile').files[0].arrayBuffer())
      source.connect(ac.destination)
      source.start()
      const track = await ac.startRendering()
      audio = new AudioEncoder({ output: (c, m) => mux.addAudioChunk(c, m), error: (e) => (err = e) })
      audio.configure(cfg)
      for (let i = 0; i < track.length; i += 1024) {
        check()
        const m = Math.min(1024, track.length - i),
          arr = new Float32Array(2 * m)
        for (let j = 0; j < 2; j++) arr.set(track.getChannelData(j).subarray(i, i + m), j * m)
        let block = new AudioData({
          format: 'f32-planar',
          sampleRate: 48000,
          numberOfFrames: m,
          numberOfChannels: 2,
          timestamp: Math.round((i * 1e6) / 48000),
          data: arr,
        })
        audio.encode(block)
        block.close()
        while (audio.encodeQueueSize > 16) {
          check()
          await wait(3)
        }
      }
      await audio.flush()
    }
    if (reload) {
      await readModel(30000000, true)
      check()
    }
    await refreshTimes()
    let out = document.createElement('canvas')
    out.width = w
    out.height = h
    const dest = out.getContext('2d', { alpha: false }),
      a = document.createElement('canvas')
    a.width = w
    a.height = h
    let sample = a.getContext('2d', { alpha: false })
    for (let i = 0; i < n; i++) {
      check()
      // Match the shot-dependent sampling of the earlier bridge films.
      const phase = i / n
      const fastMove = (phase >= s.scan + 0.04 && phase < s.back) || (phase > 0.015 && phase < 0.062)
      const passes = samples || (fastMove ? 8 : phase > s.scan - 0.08 ? 3 : 4)
      for (let j = 0; j < passes; j++) {
        let at = (1 + (i + (phase < s.reveal ? 0.46 : 0.51) * ((j + 0.5) / passes - 0.5)) / n) % 1
        await compose(passes === 1 ? dest : sample, gpu, g, s, at, quality)
        if (passes !== 1) {
          dest.globalAlpha = 1 / (j + 1)
          dest.drawImage(a, 0, 0)
        }
      }
      let timestamp = Math.round((i * 1e6) / fps),
        frame = new VideoFrame(out, {
          timestamp,
          duration: Math.round(((i + 1) * 1e6) / fps) - timestamp,
        })
      // Keep inter-frame prediction from carrying dim particles across the loop seam.
      video.encode(frame, { keyFrame: i % (fps * 2) === 0 || (s.preset === 'trail' && i === n - 1) })
      frame.close()
      $('exportProgress').value = (i + 1) / n
      $('exportStatus').textContent = 'Frame ' + (i + 1) + ' of ' + n + ' · ' + w + ' × ' + h
      while (video.encodeQueueSize > 4) {
        check()
        await wait(6)
      }
      if (i % 4 === 0) await wait(0)
    }
    await video.flush()
    check()
    mux.finalize()
    download(new Blob([target.buffer], { type: 'video/mp4' }), filename() + '.mp4')
    toast('MP4 exported to your downloads.')
  } catch (e) {
    if (canceled) toast('Export canceled')
    else report(e)
  } finally {
    if (video?.state === 'configured') video.close()
    if (audio?.state === 'configured') audio.close()
    if (reload) {
      try {
        await readModel(sel.limit)
        await refreshTimes()
      } catch (e) {
        report(e)
      }
    }
    $('loading').hidden = true
    $('modal').close()
    exporting = false
    dirty = true
  }
}
async function init() {
  icons()
  gpu = renderer(call)
  requestAnimationFrame(frame)
  $('browse').onclick = () => $('open').click()
  $('resume').onclick = () => $('load').click()
  $('example').onclick = () => {
    waitingProject = null
    return loadDemo({ ply: 0, bg: 0, axis: 'auto', poses: 0, limit: 6000000 })
  }
}
setupSite(() =>
  init().catch((e) => {
    $('loading').hidden = true
    report(e)
  })
)
