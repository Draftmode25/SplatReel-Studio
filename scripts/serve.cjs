const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '../dist')
function serve(port = 4173) {
  return http
    .createServer((req, res) => {
      const url = new URL(req.url, 'http://localhost')
      const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
      const filename = path.resolve(root, rel)
      if (
        !filename.startsWith(root + path.sep) ||
        !fs.statSync(filename, { throwIfNoEntry: false })?.isFile()
      ) {
        res.writeHead(404)
        res.end('Not found')
        return
      }
      const type = {
        '.html': 'text/html; charset=utf-8',
        '.webp': 'image/webp',
        '.svg': 'image/svg+xml',
        '.webmanifest': 'application/manifest+json',
        '.png': 'image/png',
        '.js': 'text/javascript',
        '.xml': 'application/xml',
        '.txt': 'text/plain; charset=utf-8',
      }[path.extname(filename)]
      res.writeHead(200, {
        'Content-Type': type || 'application/octet-stream',
        'Content-Length': fs.statSync(filename).size,
      })
      fs.createReadStream(filename).pipe(res)
    })
    .listen(port, '127.0.0.1')
}
if (require.main === module)
  serve().on('listening', () => console.log('SplatReel Studio at http://127.0.0.1:4173'))
module.exports = serve
