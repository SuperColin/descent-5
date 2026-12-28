# Descent 5 performance report

## Choosing settings

For older hardware, [open Lite with the FPS counter](https://supercolin.github.io/descent-5/?quality=lite) or select Lite in Settings. The link overrides quality and FPS for that launch only. Balanced is the normal default. Start with that preset, check the upper-left FPS and frame time readout (F3 toggles it), and fly from the dock through the refinery. Try Performance if turns feel uneven. Choose High if the display rate is already steady and you want sharper detail and live shadows. Use the frame limit to trade peak frame rate for lower power use.

The graphics controls are available both at launch and while paused. They preserve the current flight. The map and text remain at browser resolution in all presets.

| Setting | 3D resolution limit | Shadows | Volume buffer |
| --- | --- | --- | --- |
| High | Up to 1.6× CSS size, as before | Live, including moving ships | Half width and height |
| Balanced | Up to 1.3× and 2.08 million pixels | Cached architecture and barriers | Half width and height |
| Performance | Up to 1× and 1.152 million pixels | Cached architecture and barriers | Quarter width and height |
| Lite | Up to 1× and 518,400 pixels | Off | Distance fog only |

Cached shadows update when the light moves to another chamber or a barrier is destroyed. Moving machines and the ship receive shadows but do not cast them in these two modes. High, Balanced and Performance retain four-sample antialiasing on the HDR scene, normal maps, material AO, filmic color, full-resolution glow extraction and the same depth-based fog model. A lower limit can soften fine detail. The Performance fog buffer can produce less precise edges around foreground objects.

### Lite performance check

Lite draws directly to the canvas, skipping multisampled HDR, shadows and post-processing. It keeps normal maps, material AO, sector lighting, particles and ACES tone mapping. The tradeoffs are softer detail, more visible jagged edges and no bloom. The game now splits frames of 50–100 ms into two simulation steps with one render. Longer stalls still count as at most 100 ms.

A separate run of the five-scene benchmark below with 48 frames per batch on the Apple M5 Pro averaged 2.22 ms for Lite, 7.80 ms for Performance and 14.26 ms for Balanced. Conditions varied from the earlier measurements. Compare presets within the same run only. The results do not measure FPS on older devices. Run `node lite-test.mjs` with the dev server at port 5175 to test simulated 15 FPS and graphics switching.

## Measurements

Chromium ran headless on an Apple M5 Pro through ANGLE Metal, at a 1440 × 900 CSS viewport with device pixel ratio 2. These measurements describe this machine, browser and test path. They do not predict FPS in every browser or on other hardware.

### Timed rendering work

The production benchmark sweeps the view in five locations. The tunnel also advances along its axis. It measures batches of 48 frames after a warmup, synchronizes with a one-pixel readback at each batch boundary, and takes the median of three batches per location. These are elapsed milliseconds per frame for batched simulation and rendering, excluding display pacing. Lower is better. They are neither GPU-only timer queries nor FPS measurements. Individual shader compilation delays and startup loading are not measured here.

| Location | Original | High | Balanced | Performance |
| --- | ---: | ---: | ---: | ---: |
| Dock | 5.65 | 4.71 | 3.05 | 1.66 |
| Tunnel | 5.19 | 3.78 | 2.41 | 1.39 |
| Refinery | 5.34 | 4.37 | 3.13 | 1.54 |
| Deep Bore | 5.03 | 4.55 | 3.11 | 1.55 |
| Crater | 8.64 | 3.99 | 2.59 | 1.49 |
| **Mean** | **5.97** | **4.28** | **2.86** | **1.53** |
| Render size | 2304 × 1440 | 2304 × 1440 | 1824 × 1140 | 1357 × 848 |

At equal resolution High used about 28% less frame time. Balanced used 52% less, including savings from reducing pixel count. Procedural rock placement varies with random number consumption during level construction. The benchmark seeds the random source and repeats the same camera paths. Changes to object construction can still change individual rocks.

### CPU and scene workload

| Mean per frame across five scenes | Original | High | Balanced |
| --- | ---: | ---: | ---: |
| Draw calls including shadow and fullscreen passes | 420 | 162 | 100 |
| Triangles across passes | 490,448 | 152,112 | 84,931 |
| Simulation and HUD without WebGL rendering, ms | 0.047 | 0.007 | 0.007 |

The simulation figures use the median of three 120-tick loops per location. They exclude browser compositing and GPU work. For a separate real-time check, the original and updated offline builds flew straight from Dock 05 toward the refinery for 3.6 seconds. Both reached this browser's 60 Hz limit with a 95th percentile animation callback interval of 16.7 ms. Chromium's renderer main-thread TaskDuration fell from 158 to 93 ms per second, about 41%. That measurement includes browser tasks on that thread and excludes other processes and GPU time. It does not establish a system-wide CPU percentage. The slow frame rate reported in the original play session was not reproduced in this short run.

## Findings and decisions

- **Visibility.** The original distance test submitted geometry behind solid walls. The new traversal intersects projected door openings with the visible part of the previous opening. Openings that straddle the near plane use conservative bounds. The immediate room and its tunnels stay available for shadow casting and the chase camera. No GPU query or readback is needed during play.
- **Geometry and draw calls.** Static meshes are grouped by room or tunnel. Identical cylinders, panels, rings and rocks share instance batches, and cables and rigid machine parts are merged. Static transforms are frozen. A fixed pool renders up to 320 laser and debris instances together. Collision volumes and destructible barriers remain independent of the rendering batches.
- **Overdraw.** The crater used to blend 100 large overlapping transparent mountains even after the transition. Instances now use opaque depth rejection at full visibility and blend only during the crossing. This was the largest location-specific gain.
- **Light and shadow cost.** The original refinery measured 5.23 ms with all effects, 4.56 ms without bloom, and 4.29 ms with both bloom and shadows disabled in a separate run. The shipped renderer retains the stable Gaussian glow and the two-room lighting fade. A zero glow setting skips those blur passes. Shaders skip direct lighting outside a light's range or on back-facing surfaces. Fog skips empty ray segments.
- **Ambient occlusion.** The original already calculated material occlusion at load time. The build now bakes normal and packed occlusion, roughness and metalness maps ahead of time. Their shared texture coordinates allow a single packed lookup. This is fine surface relief rather than a room-scale lightmap. The maps increase the standalone file from roughly 11 MB to 24 MB and avoid procedural texture work on the main thread at launch.
- **Screen-space AO.** A 12-sample half-resolution prototype reconstructed normals and contacts from depth in the fog pass. Adding it to an intermediate fixed-resolution build raised mean batch time from 4.23 to 4.44 ms. The added contact shading was subtle in the test views. It can also miss offscreen geometry and would need additional filtering to suppress noise. The probe remains available in the benchmark only. Full-room AO atlases would require unique surface UVs and invalidation or exclusions for destructible vents. They were considered, not benchmarked. The game uses baked material AO and cached or live shadow maps instead.
- **UI and scheduling.** The route search runs when the objective or room changes. The deck plan is cached separately from the player marker. Text and status values are refreshed on changes. Movement and collision code reuses vectors. Pausing stops frame requests. The optional 30 or 60 FPS limit skips simulation and rendering between deadlines. Display rate is the default.
- **Further tradeoffs.** Dynamic resolution, temporal accumulation and aggressive mesh LOD were not enabled. They can cause resolution changes, trails on bright lights or geometry popping during rapid roll. The selectable presets keep the pixel budget predictable. No frame interpolation is used.

## Reproduction

Run `npm ci`, then `npx playwright install chromium` or set BROWSER to the local Chromium executable. The performance tools request Metal on macOS. Check the device printed by the benchmark before comparing machines. The benchmark serves an instrumented production bundle from memory and writes JSON and scene captures to /tmp. The instrumentation is absent from the shipped game.

```sh
npm run bundle
FRAMES=48 QUALITY=high node benchmark.mjs high
FRAMES=48 node benchmark.mjs balanced
FRAMES=48 QUALITY=fast node benchmark.mjs fast
FRAMES=48 SSAO=1 QUALITY=high node benchmark.mjs ao
FRAMES=48 ABLATE=1 node benchmark.mjs passes
node pacing-test.mjs
node test.mjs
node glow-test.mjs
```

For development-server tests, set URL to the actual Vite address, then run `node verify.mjs`, `node verify.mjs --combat` and `node transition-test.mjs`. The tests check the four map decks, all 38 directional paths, barrier destruction, enemy-free exploration, relay and boss logic, and light continuity. The pacing test can also take two standalone HTML file paths for a before-and-after run. Use `npm run bake` only when regenerating the checked-in material maps after changing the steel source or procedural generators.
