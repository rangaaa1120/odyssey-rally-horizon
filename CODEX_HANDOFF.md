# ODYSSEY: RALLY HORIZON — Codex Handoff

## Project purpose

ODYSSEY is an existing playable rally game. Continue this source tree in place. Preserve vehicle IDs, physics, progression, save formats, authored stage routes, and the mobile control bindings. Avoid rebuilding systems that already exist.

## Architecture map

- `app/layout.tsx` and `app/globals.css` define the viewport, local font faces, safe-area behavior, and game UI styling.
- `components/rally/` contains the menu, garage, race screen, touch controls, and settings UI.
- `lib/rally/engine.ts` owns the Three.js scene and links simulation, world, effects, rendering, camera, and input.
- `lib/rally/physics.ts`, `handling.ts`, and `powertrain.ts` are the established car simulation. Do not replace them for visual changes.
- `lib/rally/car-model.ts` builds the physics-aligned vehicle rig and procedural fallback.
- `lib/rally/polyfork-visual.ts` asynchronously loads locally bundled GLBs, hides the whole fallback (including its interior), rejects stale selection callbacks, and clones shared texture resources safely. Keep the single-active-visual lifecycle intact.
- `lib/rally/vehicles.ts`, `imported-vehicle-data.json`, and `imported-vehicles.ts` define the stable vehicle roster and model mapping. Do not rename IDs; saves and unlocks depend on them.
- `lib/rally/garage-scene.ts` assembles the preview and uses the same selected vehicle representation.
- `lib/rally/stages.ts`, `folded-route.ts`, `folded-world.ts`, and `world.ts` implement campaign routes, terrain, stage geometry, gates, and stage landmarks.
- `lib/rally/open-world-data.ts` authors the six-region road graph and navigation. `open-world.ts` streams nearby terrain and roadside objects. Routes are authored and sampled; do not replace them with straight-line shortcuts.
- `surface-materials.ts`, `atmosphere.ts`, `render-lighting.ts`, and `effects.ts` provide local PBR maps, sky/fog/light, and pooled weather/tire effects.
- `lib/rally/save.ts` validates/migrates progression and exploration saves. Preserve compatibility.

## Recent world work

The authored open world contains six regions, 51 connected roads, and about 34.2 km of routes. Existing roadside structures, signs, trees, rocks, and vehicle/world GLBs are locally bundled. Road surface UVs now repeat less often along the drive direction, and terrain vertex tint uses an additional broad color scale without altering the shared physical height field. Rain adds one bounded instanced puddle pool: campaign puddles are placed along the current route; open-world puddles are refreshed locally as the car moves. The dry-weather path allocates no puddle mesh. No route, collider, checkpoint, or handling data was changed by this pass.

## Input and display

`components/rally/race-view.tsx` uses pointer IDs and window-level release cleanup for simultaneous touch inputs. Keep `touchcancel`, pointer capture, and keyboard pathways. Android is sensor-landscape and `MainActivity.java` hides status/navigation bars with immersive insets while allowing cutout edges; CSS uses `viewportFit: cover` and safe-area insets. Windows uses Electron's `BrowserWindow`; it starts fullscreen and F11 / Alt+Enter toggles windowed mode. Keep Electron's loopback origin on port 37847 so existing localStorage saves retain the same origin.

## Builds and portability

Use npm and `package-lock.json` (`npm ci`). Node 24.19.0 is recorded in `.nvmrc`; `package.json` declares Node 22–24 support. Fonts are local under `app/fonts/`. The Windows runtime archive is bundled under `tools/`, and the packager also accepts `ODYSSEY_ELECTRON_ZIP`. Android uses JDK 17 and Android SDK 36; set `JAVA_HOME` and `ANDROID_HOME` or `ANDROID_SDK_ROOT`. Never include or copy `android/local.properties` into another machine's project. The production static build uses one worker to avoid Windows export-directory access errors; it has no runtime effect.

Run `npm run build` for the static web export, `npm run desktop:build` for Windows, and `npm run android:build` for a debug APK. The Android debug output is `android/app/build/outputs/apk/debug/app-debug.apk`. Release signing credentials are not included.

## Latest validation and limits

- `npm run build` — passed.
- `npm run test:handling`, `npm run test:road-weather`, `npx tsx scripts/verify-vehicle-models.ts`, `npx tsx scripts/verify-open-world.ts`, and `npm run test:lan` — passed. LAN validation used two local clients; physical two-device Wi-Fi still needs a device check.
- Clean portable copy `npm ci`, `npm run build`, and Windows packaging with the bundled Electron runtime — passed.
- Windows package `ODYSSEY_RALLY_HORIZON_World_Overhaul_Windows.zip` — built. Android debug APK `ODYSSEY_RALLY_HORIZON_World_Overhaul_Android.apk` — built successfully.
- `npm test` currently reports a stage geometry mobile-budget failure; the same assertion fails in the pre-change backup, so it predates this work.
- No Android device is connected. Native installation, touch, pause/resume, and fullscreen behavior remain unverified on hardware.
- Electron GUI launch has exited immediately in the current automation environment for both the new and previous Windows package. Packaged archive contents can be checked, but do not claim a visual garage/fullscreen test from that result.
- npm reports 22 audit findings in the locked dependency tree (1 low, 13 moderate, 7 high, 1 critical). Dependencies were not broadly upgraded.

## Safe change guide

1. Make a backup before broad changes.
2. Use `withEnvironment()` to select weather and time without changing physics.
3. Keep rendered terrain and collision queries on the same existing height helpers.
4. Keep world assets local, deterministic, and in instanced/bounded pools where repeated.
5. Do not dispose shared GLTF source-cache textures from an individual clone.
6. Keep one visible vehicle root: imported model or procedural fallback, never both.
7. Run `npm run test:handling`, `npm run test:road-weather`, `npx tsx scripts/verify-vehicle-models.ts`, and `npx tsx scripts/verify-open-world.ts` after relevant edits.
8. For full builds use the steps in `README.md`; test on actual desktop/mobile hardware before calling interactive behavior verified.
