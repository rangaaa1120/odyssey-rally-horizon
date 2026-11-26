# ODYSSEY: RALLY HORIZON — Project State

## Source and version

- Source package version: `0.1.0` (`package.json`).
- Windows Electron app version: `1.0.0` in the packaged Electron manifest.
- Authoritative editable project: this directory, based on the confirmed `odyssey-rally-horiz-extract` source.
- Runtime: Node 24.19.0 / npm 11.17.0 tested; supported Node range is 22 through 24.

## Completed systems

- Three.js rally simulation with the existing vehicle roster, physics, steering, wheel/suspension rig, camera modes, AI, collisions, checkpoints, and stage results.
- Garage, vehicle selection, unlock/progression saves, settings, telemetry, photo/music systems, keyboard input, and Android multi-touch controls.
- Authored campaign stages and a six-region open world with connected navigation roads and streamed vegetation/landmarks.
- Clear, cloudy, rain, heavy-rain, fog/mist, dust, sunset, and night environment settings.
- Local Polyfork vehicle/environment GLBs and local PBR textures/audio.
- Single-active-vehicle visual lifecycle fix: imported visual replaces the entire procedural fallback; stale async callbacks cannot attach after a switch.
- Windows starts fullscreen with F11 / Alt+Enter window toggle; Android native activity is landscape immersive with cutout support.
- This pass: less frequent longitudinal road texture repeats, broader non-physical terrain color breakup, and low-cost rain-only pooled wet-road puddles. Font files are now local to remove Google Fonts as a build-time requirement.
- Static exports use one worker to avoid intermittent Windows output-directory access errors; this is a build-time-only setting.
- A dated `out-before-world-portable-20261115/` folder preserves the pre-refresh generated web export. Previous final release ZIP/APK files were not overwritten.

## Latest automated checks

- `npm run test:handling` — passed for all 16 cars, dry/wet steering, braking, drift correction, and 30/60/120 Hz consistency.
- `npx tsx scripts/verify-vehicle-models.ts` — passed for 16 unique cars, wheel pivots, ground contact, and bounded geometry.
- `npx tsx scripts/verify-open-world.ts` — passed for the six regions, 51 roads, navigation, save migration, streaming cap, and terrain contact.
- `npm run test:road-weather` — passed: bounded rain puddles, no puddle allocation in clear weather, finite open-world puddle transforms.
- `npm run test:lan` — passed with two local clients, race progression, results, rematch and cleanup; physical Wi-Fi device testing remains outstanding.
- `npm run build` — passed. A clean portable copy also passed `npm ci`, `npm run build`, and Windows packaging with its bundled Electron runtime.
- `scripts/package-windows.ps1` — built `ODYSSEY_RALLY_HORIZON_World_Overhaul_Windows.zip`.
- Android Gradle — built `ODYSSEY_RALLY_HORIZON_World_Overhaul_Android.apk` successfully.
- The clean editable source package is `ODYSSEY_RALLY_HORIZON_PORTABLE.zip`; it omits generated build folders, machine-local SDK configuration, and prior releases.
- Windows GUI play and Android device install/touch checks were not available. Do not present interactive device tests as passed.

## Known issues and limits

- `npm test` still fails its general stage geometry mobile-budget assertion in the untouched baseline backup as well as current source; it is not a regression from this pass.
- GUI/gameplay verification is unavailable in this environment: the Electron window exits immediately, and no Android device or ADB is attached.
- npm reports 22 audit findings for the locked dependency tree (1 low, 13 moderate, 7 high, 1 critical). No broad dependency upgrade was applied.

## Pending work

- Perform a manual desktop garage/drive/fullscreen test and Android installation/touch/pause/resume test on real devices.
