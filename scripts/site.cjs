const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { marked } = require('marked')
const { Resvg } = require('@resvg/resvg-js')
const read = (p) => fs.readFileSync(p, 'utf8')
const out = (file, data) => fs.writeFileSync('dist/' + file, data)
const legal = marked.parse(read('LEGAL.md'))
const privacy = marked.parse(read('PRIVACY.md'))
const head = `<link rel="manifest" href="./manifest.webmanifest">
<link rel="icon" type="image/x-icon" href="./favicon.ico" sizes="16x16 32x32 48x48 64x64 96x96 128x128 256x256">
<link rel="icon" type="image/png" href="./favicon.png" sizes="96x96">
<link rel="apple-touch-icon" href="./apple-touch-icon.png">
<link rel="canonical" href="https://splatreel.com/">`
// Windows ICO directory followed by one PNG payload for each shortcut size.
function windowsIcon(images) {
  const table = Buffer.alloc(6 + images.length * 16)
  table.writeUInt16LE(1, 2)
  table.writeUInt16LE(images.length, 4)
  let offset = table.length
  images.forEach(([size, png], i) => {
    const entry = 6 + i * 16
    table[entry] = table[entry + 1] = size === 256 ? 0 : size
    table.writeUInt16LE(1, entry + 4)
    table.writeUInt16LE(32, entry + 6)
    table.writeUInt32LE(png.length, entry + 8)
    table.writeUInt32LE(offset, entry + 12)
    offset += png.length
  })
  return Buffer.concat([table, ...images.map(([, png]) => png)])
}
function publish(icon) {
  const windows = []
  const icons = []
  for (const [file, n, mask] of [
    ...[16, 32, 48, 64, 96, 128, 192, 256, 512].map((n) => [
      n === 96 ? 'favicon.png' : 'charcoal-' + n + '.png',
      n,
      false,
    ]),
    ['charcoal-maskable-512.png', 512, true],
    ['charcoal-maskable-1024.png', 1024, true],
    ['apple-touch-icon.png', 180, true],
  ]) {
    // System masks need opaque edges. Desktop shortcuts keep their own transparent corners.
    const size = mask && n !== 180 ? 44 : 40
    const edge = 16 - size / 2
    const box = [edge, edge, size, size].join(' ')
    const tile = `<rect x="${edge}" y="${edge}" width="${size}" height="${size}" rx="${mask ? 0 : 9}" fill="#38393d"/>`
    const svg = icon
      .replace('viewBox="0 0 32 32"', 'width="' + n + '" height="' + n + '" viewBox="' + box + '"')
      .replace('<g ', tile + '<g ')
    const png = new Resvg(svg).render().asPng()
    if (!mask && n <= 256 && n !== 192) windows.push([n, png])
    if (n < 48) continue
    out(file, png)
    if (n !== 180)
      icons.push({
        src: './' + file,
        sizes: n + 'x' + n,
        type: 'image/png',
        purpose: mask ? 'maskable' : 'any',
      })
  }
  out('favicon.ico', windowsIcon(windows))
  out(
    'manifest.webmanifest',
    JSON.stringify(
      {
        name: 'SplatReel Studio',
        short_name: 'SplatReel',
        id: './',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#151515',
        theme_color: '#151515',
        description: 'Create animated Gaussian splat reveal videos on your device.',
        lang: 'en',
        icons,
      },
      null,
      2
    )
  )
  for (let [file, title, content] of [
    ['legal.html', 'Legal notice', legal],
    ['privacy.html', 'Privacy', privacy],
  ]) {
    out(
      file,
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 <meta name="referrer" content="no-referrer"><link rel="icon" href="./favicon.svg"><title>${title} | SplatReel Studio</title><style>
 body{margin:0 auto;padding:clamp(20px,6vw,70px) 24px;max-width:730px;background:#151515;color:#d0d0d0;font:16px/1.65 system-ui;overflow-wrap:anywhere}
 h1,h2,a{color:#fff}h1,h2{letter-spacing:-.035em;line-height:1.3}h2{font-size:1.25rem;margin-top:2rem}nav{display:flex;gap:18px;flex-wrap:wrap;font-size:14px;border-bottom:1px solid #414141;padding-bottom:22px;margin-bottom:32px}nav a:first-child{margin-right:auto;font-weight:700}a{text-underline-offset:3px}
 </style></head><body><nav><a href="./">SplatReel Studio</a><a href="legal.html">Legal notice</a><a href="privacy.html">Privacy</a><a href="./#cookies">Cookie settings</a></nav><main>${content}</main></body></html>`
    )
  }
  out('statistics.html', read('src/statistics.html'))
  out('robots.txt', 'User-agent: *\nAllow: /\nSitemap: https://splatreel.com/sitemap.xml\n')
  out(
    'sitemap.xml',
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      ['', 'legal.html', 'privacy.html']
        .map((path) => '<url><loc>https://splatreel.com/' + path + '</loc></url>')
        .join('\n') +
      '\n</urlset>'
  )
  const hash = createHash('sha256')
  for (const file of fs.readdirSync('dist').sort())
    if (file !== 'sw.js' && fs.statSync('dist/' + file).isFile())
      hash.update(fs.readFileSync('dist/' + file))
  out('sw.js', read('src/sw.js').replace('__VERSION__', hash.digest('hex').slice(0, 14)))
}
module.exports = { legal, privacy, head, publish }
