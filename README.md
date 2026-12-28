# Descent 5

[Play Descent 5 in your browser](https://supercolin.github.io/descent-5/)

For offline play, run `npm run bundle` after installing dependencies and open **Descent 5.html** in a desktop browser with WebGL 2. It contains the complete game, fonts, artwork and sounds, and works offline.

## Free Flight

Choose Mission Brief → Free Flight on the title screen to explore without enemy spawns or attacks. The exploration counter tracks distinct rooms, and guidance points to unvisited rooms. You can keep flying after exploring all 14. Weapons still open vents and debris.

The top-right map stays north-up as you roll. The white arrow marks your position and heading. Cyan highlights the current room, arrows beside rooms show vertical shafts, and orange marks blocked passages. Fly through a shaft to switch decks. Press M to hide or show the map.

## The Silent Mine

Choose Start Mission or press Enter for combat. Dock 05 is safe. Fly straight ahead to encounter the first two drones in the Refinery. Reloading the game returns you to the title screen and resets the current flight.

Destroy the orange relays at Deep Bore, Research Lab and Crater Outpost. Then reach Orbital Array and defeat the Warden. The amber diamond guides you toward the next exit or target. If it moves to the edge, turn in that direction. Shoot vent slats and rockfalls to clear a path. Explore unmarked side tunnels for shield cells. Each relay restores full shields.

## Controls

Under **Controls → Joystick & gamepad**, press a controller button with the game focused. Select the device, click a flight function and move the stick in the desired direction or press a button. For example, click **Pitch up** and pull back to set both pitch directions. The assignment saves immediately. Esc cancels, Delete clears the selected function and **Undo** restores the last binding. In **Advanced setup**, move a control and use **Locate** to find its calibration and manual options. Each enabled device contributes to flight. Device profiles save locally by browser-reported name and control count. Identical devices use connection order.

The stick preset starts with yaw, pitch, bank and thrust on axes 1–4. Buttons 1–3 fire primary, fire secondary and boost. The standard gamepad preset uses left stick for strafe and thrust, right stick for aim, bumpers to roll, triggers for weapons and the D-pad to slide. Check live values before launching. Expand an axis to invert, adjust dead zone or sensitivity, or set its neutral position. Center the throttle for zero thrust. Use **Separate directions** for independent actions on each half. Assign **POV hat** for eight evenly spaced directions on one axis, or map the four direction buttons individually. Only inputs the browser exposes can be assigned.

Under **Keyboard & mouse**, choose **Flight · A / Z** for A/Z thrust, Q/E roll, numpad 8/2/4/6 slide, S afterburner, left Ctrl primary and Space secondary. Each preset has two editable slots per action. Click a slot and press a key or click a mouse button outside the menu controls. Esc always pauses or cancels assignment.

The default **Classic · WASD** preset uses the following bindings.

| Action | Input |
| --- | --- |
| Fly and strafe | W A S D |
| Rise and descend | Space and left Shift |
| Aim | Mouse or arrows |
| Roll | Q and E |
| Pulse cannon | Hold left mouse button or F |
| Heavy cannon | Right mouse button or R, four damage and 0.85 seconds to recharge |
| Boost | B or left Ctrl |
| Switch cockpit / chase view | V |
| Inspect ship in flight | Hold C in open space |
| Toggle guidance | G |
| Toggle deck map | M |
| Show frame rate and frame time | F3 |
| Pause | Esc or P |

The ship moves relative to its own orientation. Look up and fly forward to enter a ceiling shaft. Settings persist locally. Mission progress lasts for the current session.

## Deployment

Push to `main` to deploy the site through GitHub Pages. The workflow builds with `npm run build -- --base=./` so scripts, fonts and images load from the project directory.

## Development

Use Node 24 and run `npm ci`, then `npm run dev`. Open the URL Vite reports. Use `npm run bundle` to regenerate both the site in dist and the offline HTML.

For browser tests install Chromium with `npx playwright install chromium`, or set BROWSER to a Chromium executable. Run `node test.mjs` for the standalone file. Run `URL=http://localhost:5175 node verify.mjs` using the actual Vite URL to check Free Flight, the deck map and collision paths. Append `--combat` to test the default combat mission. The latter instruments the development page only and positions the ship at individual test points.

The title artwork was generated with ImageGen. Sound supplied the industrial ambience, cannon and explosion recordings, converted to MP3 for playback. The hull, machinery, terrain and lighting are modeled in Three.js. ImageGen supplied the steel panel texture. Nearby explosions push the ship away from the blast. Disable **Blast shake** in Settings to keep the camera steady.

Press V to switch between cockpit and chase views. The game remembers your choice. In tight spaces the chase camera moves closer and keeps the ship in frame. Inspection leaves the simulation running and suspends firing while C is held.

## Rendering

For older PCs, [launch Lite with the FPS counter](https://supercolin.github.io/descent-5/?quality=lite). Balanced is the default graphics preset. Try Performance for a lower GPU workload or High for live shadows and finer detail. The upper-left HUD shows FPS, average frame time and the selected pacing mode by default. V-Sync follows the browser’s animation frames. Press F3 to toggle the readout. A 30 or 60 FPS limit is available for reducing load. See [the performance report](PERFORMANCE.md) for measurements and tradeoffs.

The build uses precomputed tangent-space normals and combined occlusion, roughness and metalness textures. Run `npm run bake` to regenerate those assets before bundling if the source materials change. The steel shader treats warm stains as rougher and less metallic. Relay diffusers and shield cells approximate subsurface scattering using a short optical path near the silhouette and a backlighting term. These are real-time approximations.

The HDR scene feeds a depth-limited volumetric fog pass and full-resolution highlight extraction with a multiscale Gaussian blur before Three.js applies ACES Filmic tone mapping. Deep Bore, Pump Station and Coolant Vault have the thickest fog. Watch for glowing drone sensors in those sectors. Settings → Glow intensity adjusts the halos independently of the light sources. At zero the renderer skips the blur passes. Run `node glow-test.mjs` after bundling to check idle and moving lights and the zero setting.
