const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { marked } = require('marked')
const { Resvg } = require('@resvg/resvg-js')
const read = (p) => fs.readFileSync(p, 'utf8')
const out = (file, data) => fs.writeFileSync('dist/' + file, data)
const legal = marked.parse(read('LEGAL.md'))
const privacy = marked.parse(read('PRIVACY.md'))
const head = `<link rel="manifest" href="./manifest.webmanifest">
<link rel="apple-touch-icon" href="./apple-touch-icon.png">
<link rel="canonical" href="https://splatreel.com/">`
function publish(icon) {
  const icons = []
  for (const [file, n, mask] of [
    ['charcoal-192.png', 192, false],
    ['charcoal-512.png', 512, false],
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
    out(file, new Resvg(svg).render().asPng())
    if (n !== 180)
      icons.push({
        src: './' + file,
        sizes: n + 'x' + n,
        type: 'image/png',
        purpose: mask ? 'maskable' : 'any',
      })
  }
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
