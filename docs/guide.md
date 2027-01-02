# SplatReel Studio user guide

[Open the editor](https://splatreel.com/) · [Quick start](../README.md#quick-start) · [Offline download](https://github.com/Draftmode25/SplatReel-Studio/releases/latest)

[First video](#first-video) · [Prepare a dataset](#prepare-a-dataset) · [Choose a style](#choose-a-style) · [Camera](#camera) · [Timing and keys](#timing-and-keys) · [Sound designer](#sound-designer) · [Export](#export) · [Projects](#projects) · [Troubleshooting](#troubleshooting)

## Install the app

Open [splatreel.com](https://splatreel.com/) in a regular desktop Chrome window. Select **Install SplatReel Studio** when offered, or select the install icon in the address bar. Confirm in Chrome. The app opens in a separate window with the dotted SplatReel logo. An existing installation, a private session or a managed browser can hide the install prompt.

Once the first online load has cached the interface, you can launch it offline and work with your own local folders. For the fountain without a connection, use the standalone download. Installing the editor does not copy your project files. Save your project before updating the app.

Phones show a desktop recommendation. Tablets go straight to the editor, where landscape orientation gives you more room. If your tablet identifies itself as a phone, use **Continue to Studio**.

Optional traffic measurement is off until you allow it. Revisit **Cookie settings** on the welcome screen or **Cookies** in the editor sidebar to change your decision. See [Privacy](../PRIVACY.md) and the [legal notice and development disclosure](../LEGAL.md).

## First video

Open the editor in a current desktop version of Chrome or Edge with hardware acceleration enabled. For an offline session, extract the release ZIP and open **SplatReel Studio.html**. No account or server is required for the offline file.

[![Welcome screen with a folder drop area and buttons for the sample and existing projects](images/welcome.png)](images/welcome.png)

1. Select **Try sample scene**. The web edition downloads the reduced Lucerne fountain (about 44 MB). The standalone file already includes it.
2. Keep **Trail scan** and select **9:16** above the preview. Click the timeline around six seconds. Look for the small wireframe moving around the fountain.
3. In **Look**, change the accent color. Try **Point cloud zoom** at 1.2× and **Point brightness** at 75% to make the camera easier to follow. These controls leave the final splat unchanged.
4. Scrub into **Reveal** to inspect the finished scene. Return to the start with **Home**, press **Space** to play and press it again to pause.
5. Enter a project name in the header. Choose **Save** for a settings file and **Export video** for an MP4. See [Export](#export) for a fast test render.

[![Trail scan at six seconds. The left column selects a style, the right inspector controls the look, and the timeline runs across the bottom.](images/studio.png)](images/studio.png)

## Prepare a dataset

Start with an existing reconstruction. The editor animates Gaussian data. It cannot train a splat from raw photos, a video or a sparse point cloud.

Only a compatible Gaussian PLY is required. A typical folder looks like this.

```text
My scene/
  Sculpture_P.ply
  sparse/
    0/
      images.bin
      cameras.bin
  outputs/
    run-01/
      point_cloud.ply
      background.webp
```

Drop **My scene** on the welcome screen or use **Choose folder**. In the editor, choose **Open dataset** to switch folders or **Import settings** to revisit the current selection.

[![Set up scene dialog showing Gaussian splat, camera, background, orientation and preview choices](images/import.png)](images/import.png)

| Field | How to choose |
| --- | --- |
| Final Gaussian splat | Select the cleaned model when both raw and edited PLY files are present. The preview points come from the selected splats. |
| COLMAP poses | Pick the matching `images.bin` or `images.txt`. Matching `cameras.bin` or `cameras.txt` in the same directory helps estimate fields of view. Select **None** to generate an orbit from the geometry. |
| Background | Choose a panoramic WebP, PNG, JPEG or AVIF. Check the suggested background when changing runs. Use **None** for a dark backdrop or **Choose another image** to browse. |
| PLY orientation | Try **Automatic** first. If the model is tipped over or inverted, compare **Z up** and **Y down**. A transformed PLY still needs camera poses aligned to that same coordinate system. |
| Working set | Start with **Balanced**. Reduce the count for slower hardware. **Light** uses base colors. Higher settings use available directional lighting. |

Press **Create animation**. The scene summary shows the source count, preview count, cameras and spherical harmonics (SH) degree when available. The preview count can be lower than the file count.

### File compatibility

Use a binary little-endian 3D Gaussian Splatting PLY. Standard float fields include position (`x, y, z`), color (`f_dc_0` through `f_dc_2`), `opacity`, three `scale_*` values and four `rot_*` values. Optional `f_rest_*` coefficients provide view-dependent color through SH degree 3. A mesh, XYZ/RGB point set, or an unrelated packed PLY format will need conversion first.

The sample in this repository is gzip-compressed for distribution. When importing it as an ordinary folder, decompress `Fountain.ply.gz` to `Fountain.ply` first. **Try sample scene** handles decompression automatically.

## Choose a style

Choose your style before making camera keys. Switching styles resets the keys, timing and several style-specific options. Save a project first if you want to compare variants.

### Trail scan

The moving marker follows the route while points appear. **Look > Effect** offers Path scan, Linear sweep, Radial bloom and Rising wave. The trail and the marker can be hidden independently. The opening and closing fade to black for a clean seam.

For a 360-degree walkthrough with a clear sense of direction, pair **Single frustum** with **Equirectangular**. The inset is a live rendering from the splat. Original footage is unnecessary.

### Orbit build

Stationary cameras appear in a scattered order. Each contributes surfaces visible from that viewpoint. **Camera > Interval coverage > Whole scan** samples different passes and lenses. **Selected track and range** limits the build to one part of the route. Visibility is estimated, so obscured surfaces may appear only when the final splat resolves.

[![Orbit build showing scattered fixed frustums with the Capture route orbit center selected](images/orbit.png)](images/orbit.png)

For a narrow courtyard, choose **Camera > Motion > Orbit**. Set **Orbit center** to **Capture route** and try **Reveal orbit distance** at 0.4×. Click **Preview orbit** to jump to the middle, then scrub the entire reveal. Increase distance for more context or reduce it if you cross a wall. A single value cannot guarantee clearance at every angle.

### Split view

A rendered camera view sits above the map. Scene-colored particles travel from the marker toward the reconstructed surfaces. **Single frustum** directs particles along camera rays. **360° sphere** sends them out in all directions. The upper view fades away before the full splat takes over.

[![Split view with a mint camera marker, rendered inset and a partially assembled fountain](images/split.png)](images/split.png)

Edit **Look > Camera overlay > Split view title** to set a short caption independently of the project name. Clear the field to hide the caption.

### Look and appearance

**Point size** changes the size of each dot. **Point density** changes how many preview points are drawn. **Point brightness** helps separate bright points from the camera wireframes. **Point cloud zoom** scales the buildup and eases back during the transition. Use **Gaussian growth** to expand points into splats or **Soft dissolve** for a gradual blend.

The sliders icon in the header opens **Appearance**. Set the interface accent, switch color circles to names, or disable timeline colors. These preferences stay in the browser. Use **Look > Accent color** for the color visible in the video.

## Camera

**Automatic** selects a route or orbit from the available poses. Override it in **Camera > Motion**. Select a track when a reconstruction includes multiple camera streams. **First camera** and **Last camera** are zero-based positions in filename order. **Reverse direction** flips traversal.

- **Flythrough** returns along the selected route. **Stabilized** smooths the positions and aim. Increase **Path smoothing** for walking shake and reduce it near tight bends. **Recorded** follows the captured centers at an even pace.
- **Orbit** turns around a target. **Reveal orbit distance** ranges from 0.05× to 4×. In Orbit build, **Whole scene** uses the model bounds. **Capture route** uses the selected camera range to center and size the final orbit when poses are available.
- **Framing** controls starting angle, overview distance, reveal lens, height and viewing direction. Changing the lens affects framing. Changing orbit distance physically moves the virtual camera.

For a long street, try Orbit build with **Whole scan** coverage for the point cloud and **Flythrough** for the reveal. This lets the scan show side streets while the finished view stays on the recorded path.

## Timing and keys

[![The Timing inspector and its matching timeline dividers during the finished reveal](images/reveal.png)](images/reveal.png)

Choose **Timing** to set a duration from 3 to 120 seconds. Drag a divider in the timeline or type into its corresponding value field.

| Boundary | What happens |
| --- | --- |
| Scan ends | The point buildup finishes and the transition begins. |
| Full reveal | The rendered splat takes over. |
| Return to points | The final phase moves back toward the opening pose. |

Click any slider number to type a value. Use the displayed unit, for example 75 for 75% and 12.34 for 12.34 seconds. Press **Enter**, **Tab** or click away to apply. **Escape** cancels. Values respect the control limits, available increments and neighboring timeline boundaries.

Drag the preview to rotate, Shift-drag to pan, or scroll to zoom. These actions create or update a camera key at the playhead. Move to another time and repeat. Select a diamond to revisit the key and use the trash button to remove it. **Clear camera keys** removes manual adjustments. The first and last poses share a key to keep the loop continuous.

| Shortcut | Action |
| --- | --- |
| Space | Play or pause |
| Left / Right | Step by 1/30 second |
| Home / End | Jump to the opening or last preview frame |

Click outside an input before using playback shortcuts. The playback speed menu changes the preview rate. Change **Duration** to change the exported length.

## Sound designer

New animations open with **Auto soundtrack** enabled. Select **Sound** in the Inspector or **Sound designer** in the sidebar. Wait for the waveform, then press **Space**. Click or drag across the waveform to check a cue against the video. The colors mark the same phases as the timeline.

[![Sound inspector with a waveform, profile selector and layer levels](images/sound.png)](images/sound.png)

### Choose a sound

| Profile | Musical character |
| --- | --- |
| Glass | Crystal bells and airy chords |
| Dew | Soft harp and a warm sustained pad |
| Timber | Wooden mallets and strings |
| Carbon | Electric keys and a darker pad |

**Auto** starts with Dew for an orbit and Glass for a flythrough. **New mix** writes a new variation while keeping your profile, levels, timing and source choices. Each variation uses one steady tuning throughout the video. Moving a phase divider or changing the duration schedules the music and effects again.

### Fine-tune the mix

- **Levels** controls ten layers. Lower **Ambience** if the surroundings mask the melody. Mute **Melody** and **Chords** for effects only. Use the speaker beside a layer to mute it without losing its setting.
- **Offsets** moves cues up to 1,000 milliseconds earlier or later. A negative value brings a cue forward. The hum runs continuously. A cue moved across the loop boundary wraps around.
- **Sources** lets you pick an instrument or effect for one layer. Choose the entry beginning with **Kit** to follow the profile again.
- **Master** sets the output level. **Tick rate** changes how often camera accents play. **Reset mix** restores the default controls for the current variation.

### Save or replace the soundtrack

**Save WAV** exports the generated mix as 48 kHz stereo audio. **Save** keeps the variation and settings in your project so you can edit it again. Projects saved before the sound designer open with automatic audio off.

**Import audio file** replaces the generated mix with your own track. Use a file you have permission to publish. Turning **Auto soundtrack** back on removes the imported track from the session. For a silent MP4, turn off the generated mix or remove the imported file. Check the audio status in the export dialog.

## Export

[![MP4 export dialog with resolution, frame rate, model detail and motion sampling controls](images/export.png)](images/export.png)

Choose **9:16**, **4:5**, **1:1** or **16:9** above the preview. Resolution sets the short edge. A 9:16 project at 1080p produces 1080 × 1920 pixels.

| Use | Resolution | Frame rate | Model detail | Motion sampling |
| --- | --- | --- | --- | --- |
| Quick timing check | 360p | 24 fps | Working set | Single sample |
| Social video | 1080p | 30 fps | Full | Studio |
| Large display | 4K | 30 fps | Full | Studio |

**Working set** renders the loaded preview. **Full** loads high-precision geometry and available SH terms up to 30 million splats, then restores the preview. **Studio** combines several samples for smoother motion. Higher resolution, frame rate and sample counts cost render time and memory.

MP4 sound requires AAC support. If unavailable, use **Save WAV** and export a silent MP4. Keep the tab open while rendering. The MP4 downloads when complete. Check the first and last frames and listen across the seam, especially with a custom soundtrack.

## Projects

**Save** downloads a `.splatreel.json` file with settings, keys and relative asset references. Keep the dataset folder and any external image or audio beside it. The JSON contains no scan, audio or video. Rename the project in the header before saving different versions.

Use **Open project** and select the JSON. If asked, choose the same dataset root. Reattach external images and imported audio. Generated soundtracks reopen automatically. Earlier version 1 `.splatcut.json` settings are accepted. Sample projects load the included fountain.

## Troubleshooting

| Symptom | Try this |
| --- | --- |
| Empty preview or WebGL 2 unavailable | Enable graphics acceleration, restart Chrome or Edge, and try the sample. |
| No camera tracks | Select the parent of both the PLY and the sparse model. Check that the pose file is named images.bin or images.txt. |
| Cameras far from the object | Check PLY orientation and the selected training run. If the model was rescaled or translated, apply the matching transform to its poses. |
| Only part of a street appears | Choose Whole scan coverage, increase point density and check Overview distance. Check whether the PLY itself was cropped. |
| Camera clips walls | Reduce orbit distance, change the start angle, or use the recorded flythrough. Inspect each tight section. There is no collision solver. |
| Preview slows down or turns blank | Reopen Import settings and choose a smaller working set. Close other GPU-heavy tabs. If the graphics context was lost, reload the page and reconnect the project. |
| Export fails | Try 1080p or 720p at 30 fps with Working set and Single sample. If AAC is unavailable, remove the soundtrack and export silent video. |
| Sample download fails | Retry online or use the standalone release. You can still import your own local folder. |

If a problem persists, [open an issue](https://github.com/Draftmode25/SplatReel-Studio/issues). Include the browser, GPU, working set, model size, steps and exact error. Remove private filenames and locations from screenshots before posting.
