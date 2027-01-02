const fs = require('node:fs')
const esbuild = require('esbuild')
const bank = require('./sound-bank.cjs')()
const site = require('./site.cjs')
const read = (name) => fs.readFileSync(name, 'utf8')
const b64 = (name) => fs.readFileSync(name).toString('base64')
const files = ['Fountain.ply.gz', 'images.bin', 'background.webp']
const css = (read('src/style.css') + '\n' + read('src/site.css') + '\n' + read('src/sound.css')).replace(
  '__FONT__',
  b64('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')
)
const dots = Array.from({ length: 25 }, (_, i) => {
  const x = i % 5,
    y = (i / 5) | 0,
    r = Math.min(1.14, Math.max(0.18, (x + 4 - y) / 5)) * 2
  return '<circle cx="' + (6 + x * 5) + '" cy="' + (6 + y * 5) + '" r="' + r + '"/>'
}).join('')
const icon =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><g transform="rotate(-12 16 16)" fill="white">' +
  dots +
  '</g></svg>'
const html = read('src/ui.html')
  .replace('__CSS__', () => css)
  .replace('__THEME__', 'studio')
  .replace('__LEGAL__', () => site.legal)
  .replace('__PRIVACY__', () => site.privacy)
const notices = ['lucide', 'mp4-muxer', '@fontsource-variable/inter']
  .map((lib) => lib + '\n' + read('node_modules/' + lib + '/LICENSE'))
  .join('\n\n')
const licenses = [read('LICENSE'), read('sample/README.md'), read('effects/README.md'), notices].join(
  '\n\n'
)
fs.mkdirSync('dist/sample', { recursive: true })
fs.mkdirSync('release', { recursive: true })
fs.writeFileSync('dist/licenses.txt', licenses)
fs.writeFileSync('dist/favicon.svg', icon)
for (const file of files) fs.copyFileSync('sample/' + file, 'dist/sample/' + file)
for (const offline of [false, true]) {
  const define = {
    __EFFECTS__: JSON.stringify(bank),
    __SCORE_WORKER__: JSON.stringify(read('src/score-worker.js')),
    __WORKER__: JSON.stringify(read('src/worker.js')),
    __OFFLINE__: String(offline),
  }
  let js = esbuild.buildSync({
    entryPoints: ['src/main.js'],
    bundle: true,
    minify: true,
    write: false,
    target: 'es2022',
    define,
  }).outputFiles[0].text
  if (offline)
    js = js.replaceAll('__DEMO__', () => JSON.stringify(files.map((file) => b64('sample/' + file))))
  const page = html
    .replace(
      '__ICON__',
      offline ? 'data:image/svg+xml;base64,' + Buffer.from(icon).toString('base64') : './favicon.svg'
    )
    .replace('__WEB_HEAD__', offline ? '' : site.head)
    .replace('__JS__', () => js.replace(/<\/script/gi, '<\\/script'))
    .replace('</body>', () => '<!--\n' + licenses.replaceAll('--', '- -') + '\n--></body>')
  const out = offline ? 'release/SplatReel Studio.html' : 'dist/index.html'
  fs.writeFileSync(out, page)
  console.log(out, fs.statSync(out).size, 'bytes')
}
site.publish(icon)
