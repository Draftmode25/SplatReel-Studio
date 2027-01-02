# SplatReel Studio

Turn a 3D Gaussian splat into a short reveal video. Watch the point cloud build along a capture path, move into the rendered scene, and export a looping MP4. SplatReel Studio runs in a desktop browser and processes your files on your device.

**[Open the editor](https://splatreel.com/)** · [Download the offline edition](https://github.com/Draftmode25/SplatReel-Studio/releases/latest) · [Illustrated user guide](docs/guide.md)

[![SplatReel Studio showing a moving camera, a 360-degree inset and the fountain taking shape in the point cloud](docs/images/studio.png)](docs/images/studio.png)

## Quick start

1. Open the editor in desktop Chrome or Edge with hardware acceleration enabled. Click **Try sample scene** for the Lucerne fountain (44 MB), or drop a folder containing a binary Gaussian `.ply`.
2. For your own scene, choose the final splat, optional COLMAP poses and optional background. Click **Create animation**.
3. Pick **Trail scan**, **Orbit build** or **Split view**. Press **Space** to play. Click the timeline to inspect the transition.
4. Choose an aspect ratio above the preview. In **Look**, adjust the color and marker. In **Camera**, set the route or orbit. In **Timing**, set the length. Click any slider value to type an exact number.
5. Open **Sound** to choose a profile. Click **New mix** to hear another variation, or switch **Auto soundtrack** off for a silent video.
6. Click **Save** to download your settings, including the generated mix. Keep your dataset and any imported audio with the project.
7. Choose **Export video**. For a quick check use **360p**, **24 fps**, **Working set** and **Single sample**. For the finished video, try **1080p**, **30 fps**, **Full** and **Studio**.

## Choose a reveal

| Style | What the viewer sees | Good starting point |
| --- | --- | --- |
| Trail scan | A moving camera traces the path as points appear. | A walk through a street or across a bridge |
| Orbit build | Fixed cameras appear in scattered order and add surfaces from their views. | An object captured from multiple sides |
| Split view | A live camera view sits above particles projected into the reconstruction. | Showing how a capture becomes a scene |

The marker and the inset are independent. For example, pair a single frustum with an equirectangular view. A scene with no poses gets a generated orbit.

[![Fixed cameras surrounding the fountain during Orbit build](docs/images/orbit.png)](docs/images/orbit.png)

## Sound designer

SplatReel composes music on your device and times the effects to the scan, camera movement and reveal. Choose **Glass**, **Dew**, **Timber** or **Carbon**. Adjust **Melody** and **Chords** separately, click a speaker to mute a layer, and click the waveform to jump to a cue. **Save WAV** downloads a stereo mix. **Export video** includes the active soundtrack.

[![Sound inspector showing the waveform and ten layer controls](docs/images/sound.png)](docs/guide.md#sound-designer)

[Learn how to edit sound and use your own audio](docs/guide.md#sound-designer)

## Requirements and privacy

The renderer needs WebGL 2. MP4 export uses WebCodecs with H.264, plus AAC for an optional soundtrack. Export options depend on browser and GPU support. A 30 million splat limit is available on capable hardware. Start with a smaller working set on a laptop.

Your datasets, soundtrack and exports stay on your device. The hosted site offers optional Google Analytics after opt-in. **Decline** leaves every editor feature available. You can withdraw via **Cookie settings** at any time. GitHub Pages processes technical requests to deliver the site. The downloadable HTML has no analytics. Saved JSON may include your project title and filenames.

Open the hosted site on desktop Chrome and choose **Install SplatReel Studio** if available or use the browser’s install icon. The installed app caches the interface for offline use. The included sample requires a connection in the hosted edition. Phones show a desktop recommendation. Tablets can enter the editor directly.

## Development disclosure and use at your own risk

SplatReel Studio was developed with substantial assistance from OpenAI ChatGPT Codex. The repository owner is not a professional software developer and has not independently reviewed every part of the implementation. AI assistance does not replace testing, security review, or legal review.

The software is provided "as is", without warranties to the extent permitted by applicable law. Use it at your own risk and keep backups of your work. This notice describes the project's status. It does not exclude liability or rights that applicable law does not allow anyone to waive.

[Legal notice and contact](LEGAL.md) · [Privacy and cookie controls](PRIVACY.md) · [Report a security issue](SECURITY.md) · [Changelog](CHANGELOG.md)

## Documentation

- [Prepare a dataset, edit the camera and export](docs/guide.md)
- [Troubleshoot loading, framing and export](docs/guide.md#troubleshooting)
- [Build, test and contribute](CONTRIBUTING.md)
- [Publish with GitHub Pages and configure a custom domain](docs/publishing.md)

## Run locally

Install Node.js 22 or newer. With the repository checked out, run these commands from its root.

```sh
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). The build produces the hosted site in `dist/` and the standalone editor in `release/SplatReel Studio.html`.

## License and credits

The source code is available under the [MIT License](LICENSE). The [Lucerne fountain example](sample/README.md) is a reduced scan by Draftmode25 and carries separate terms. The [bundled effects](effects/README.md) are included for use in soundtracks and exports. The build includes notices for Lucide, Inter and mp4-muxer. See [third-party notices](THIRD-PARTY-NOTICES.txt).
