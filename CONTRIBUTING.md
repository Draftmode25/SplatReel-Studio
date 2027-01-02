# Working on SplatReel Studio

Use Node.js 22 or newer and npm. Run the following from the repository root.

```sh
npm ci
npm run build
npm start
```

Visit [the local editor](http://127.0.0.1:4173). Rebuild after editing source and refresh the page. The development server listens on the local computer and only serves files under `dist/`.

## Project layout

| Path | Purpose |
| --- | --- |
| `src/main.js` | Editor state, imports, project files, timing, playback and WebCodecs export |
| `src/sound.js`, `src/score-worker.js`, `src/sound-panel.js` | Mix rendering, procedural music and sound controls |
| `effects/` | Embedded stereo effects and usage notice |
| `src/worker.js` | Gaussian PLY and COLMAP parsing, point scheduling and sorting |
| `src/gpu.js` | WebGL 2 renderer and shaders |
| `src/motion.js` | Capture analysis, camera planning and keyframes |
| `src/compose.js` | Camera markers, insets and final frame composition |
| `src/ui.html`, `src/style.css` | App layout and styles |
| `sample/` | Reduced demonstration assets and their terms |
| `scripts/` | Build and local server |
| `tests/` | Browser smoke tests and screenshot capture |

## Check a change

1. Run `npm run format` and `npm run build`. Generated files under `dist/` and `release/` stay outside Git.
2. Run `npm test` with Chrome installed. Set `BROWSER_CHANNEL=msedge` for Edge. The tests use the local build and check loading, number limits, saved projects, a short MP4 export and the offline editor. Run `npm run test:sound` to test offline generation, editing, project recall and audio exports. To check a deployed site, set `SITE_URL` to its full HTTPS address with a trailing slash.
3. For changes to rendering, scrub each style, check the loop seam, and inspect a real exported video. Use local datasets with permission and keep them out of commits.
4. If the UI changed, run `npm run screenshots` and review the 3200 × 2000 images in `docs/images/`. The script uses the included fountain.
5. If a bundled dependency changes, update the lockfile and third-party notices. Keep standalone builds free of analytics. The hosted edition must make no measurement requests without opt-in. Run `npm run test:site` for the consent, phone, tablet and installation tests. The consent test uses a simulated tag and sends no visits to Analytics.

Read [the legal notice](LEGAL.md) and [privacy notice](PRIVACY.md). Submit only work you can license under the project terms. State any substantial AI assistance and what you verified. Use [private reporting](SECURITY.md) for security issues.

Open a pull request with a short description and the checks performed. For visible changes include a screenshot from the sample. See [Publishing](docs/publishing.md) for release steps.
