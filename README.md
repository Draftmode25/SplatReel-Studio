# SplatReel Studio

Turn a 3D Gaussian splat into a short reveal video. Watch the point cloud build along a capture path, move into the rendered scene, and export a looping MP4. SplatReel Studio runs in a desktop browser and processes your files on your device.

**[Open the editor](https://draftmode25.github.io/splatreel/)** · [Download the offline edition](https://github.com/Draftmode25/splatreel/releases/latest) · [Illustrated user guide](docs/guide.md)

[![SplatReel Studio showing a moving camera, a 360-degree inset and the fountain taking shape in the point cloud](docs/images/studio.png)](docs/images/studio.png)

## Quick start

1. Open the editor in desktop Chrome or Edge with hardware acceleration enabled. Click **Try sample scene** for the Lucerne fountain (44 MB), or drop a folder containing a binary Gaussian `.ply`.
2. For your own scene, choose the final splat, optional COLMAP poses and optional background. Click **Create animation**.
3. Pick **Trail scan**, **Orbit build** or **Split view**. Press **Space** to play. Click the timeline to inspect the transition.
4. Choose an aspect ratio above the preview. In **Look**, adjust the color and marker. In **Camera**, set the route or orbit. In **Timing**, set the length. Click any slider value to type an exact number.
5. Click **Save** to download your project settings. Keep the dataset and audio with the project.
6. Choose **Export video**. For a quick check use **360p**, **24 fps**, **Working set** and **Single sample**. For the finished video, try **1080p**, **30 fps**, **Full** and **Studio**.

## Choose a reveal

| Style | What the viewer sees | Good starting point |
| --- | --- | --- |
| Trail scan | A moving camera traces the path as points appear. | A walk through a street or across a bridge |
| Orbit build | Fixed cameras appear in scattered order and add surfaces from their views. | An object captured from multiple sides |
| Split view | A live camera view sits above particles projected into the reconstruction. | Showing how a capture becomes a scene |

The marker and the inset are independent. For example, pair a single frustum with an equirectangular view. A scene with no poses gets a generated orbit.

[![Fixed cameras surrounding the fountain during Orbit build](docs/images/orbit.png)](docs/images/orbit.png)

## Requirements and privacy

The renderer needs WebGL 2. MP4 export uses WebCodecs with H.264, plus AAC for an optional soundtrack. Export options depend on browser and GPU support. A 30 million splat limit is available on capable hardware. Start with a smaller working set on a laptop.

There is no upload service, sign-in or analytics in the app. The hosted edition fetches the editor and, on request, the sample. The offline edition is one self-contained HTML file. Saved JSON can contain relative filenames and your project title. Review it before sharing.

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

The source code is available under the [MIT License](LICENSE). The [Lucerne fountain example](sample/README.md) is a reduced scan by Draftmode25 and carries separate terms. The build includes notices for Lucide, Inter and mp4-muxer. See [third-party notices](THIRD-PARTY-NOTICES.txt).
