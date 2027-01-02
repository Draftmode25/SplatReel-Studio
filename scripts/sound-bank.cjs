const fs = require('node:fs')
// Order matches Glass, Dew, Timber and Carbon in src/sound.js.
// Embed the same short effects in the cached web app and standalone HTML.
module.exports = function soundBank() {
  const bank = {}
  for (const key of ['intro', 'scan', 'marks', 'rise', 'hit', 'place', 'tail']) {
    bank[key] = [0, 1, 2, 3].map((i) =>
      fs.readFileSync('effects/' + key + '-' + i + '.mp3').toString('base64')
    )
  }
  return bank
}
