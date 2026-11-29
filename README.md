# ODYSSEY: RALLY HORIZON

A stylized 3D rally racing game by **REXYS STUDIO**, built with Three.js, React, TypeScript, and Next.js. Drive a 16-car roster across rally stages and open-world roads with changing weather, day and night settings, garage selection, saved progress, and LAN play. The same game source supports browser, Windows Electron, and Android Capacitor builds.

## Controls

| Action | Keyboard | Android |
| --- | --- | --- |
| Steer | A / D or Left / Right | On-screen steering controls |
| Accelerate | W or Up | Accelerator |
| Brake / reverse | S or Down | Brake / reverse |
| Handbrake | Space | Handbrake |
| Camera | C | Camera button |
| Pause | Escape | Pause button |
## Requirements

- Windows 10 or 11 for the Windows and Android build scripts.
- Node.js 24.19.0 and npm 11.17.0 (`.nvmrc` records the tested Node version).
- JDK 17 for Android.
- Android Studio with Android SDK Platform 36 and Android Build Tools installed.
- PowerShell 5.1 or later for Windows packaging.
- Electron 44.4.5 runtime archive placed at `tools/electron-v44.4.5-win32-x64.zip` for Windows packaging. Download the Windows x64 release from Electron before packaging.

The first dependency install and first Android build need network access to fetch locked npm and Gradle/Maven dependencies. Driving, stages, weather, fonts, models, textures, and audio use local project assets after installation. The static exporter uses one build worker for reliable Windows file output; this does not affect runtime performance.

## Install and run

From the project root:

```powershell
npm ci
npm run dev
```

Open the local address printed by Next.js. The Windows desktop app starts fullscreen; use **F11** or **Alt+Enter** to switch to a normal window. The Electron app uses a stable loopback origin so browser save data persists between launches.

## Build

```powershell
npm run build
npm run desktop:build
```

The web export is written to `out/`. Windows packaging writes `dist-windows/` and `Odyssey-Rally-Horizon-Windows-x64.zip`. Existing ZIPs are not overwritten; pass a new `-ArchiveName` when packaging another copy:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/package-windows.ps1 `
  -OutputName dist-windows-release `
  -ArchiveName ODYSSEY_RALLY_HORIZON_Windows_Release.zip
```

For Android, install JDK 17 and Android SDK 36, then set `JAVA_HOME` and `ANDROID_HOME` in the build shell. `ANDROID_SDK_ROOT` is also accepted. The SDK normally lives under `%LOCALAPPDATA%\Android\Sdk`.

```powershell
npm run android:build
```

The installable debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. It uses Android's debug signing key; release signing credentials are not stored in this project.

The portable source package `ODYSSEY_RALLY_HORIZON_PORTABLE.zip` includes this source tree, lockfile, local assets, Windows Electron runtime archive, and build instructions. It intentionally excludes machine-specific SDK settings, generated build folders, and release binaries. The updated Windows and Android artifacts are delivered separately.

## Validation

```powershell
npm run test:handling
npm run test:road-weather
npx tsx scripts/verify-vehicle-models.ts
npx tsx scripts/verify-open-world.ts
```

Other `scripts/verify-*.ts` files cover rally stages, AI, garage models, graphics, save migration, LAN play, and related systems. `npm test` runs the general rally geometry budget check; it currently reports a stage-geometry budget failure that is also present in the pre-overhaul backup.

## Project layout

- `app/` — Next.js root layout, viewport configuration, styles, and local fonts.
- `components/` — React menus, garage, HUD, touch controls, and game views.
- `lib/rally/` — Three.js world, vehicles, physics, weather, effects, stages, saves, and UI-facing game systems.
- `public/` — locally served game artwork, GLB models, audio, materials, and icons.
- `asset-sources/` — retained source/credit information for imported local assets.
- `android/` — Capacitor and native Android project. Per-computer `android/local.properties` is intentionally not portable.
- `electron/` — Windows desktop application entry point.
- `tools/` — place the Electron runtime archive here for Windows packaging.
- `scripts/` — build and verification scripts.
- `package.json` / `package-lock.json` — npm manifest and authoritative reproducible lockfile. The older pnpm files are retained for source history; project build scripts use npm.

## Troubleshooting

- If `npm ci` fails, use Node 24.19.0 and ensure the machine can reach the npm registry.
- If Next.js cannot load a font, confirm `app/fonts/` is present; the fonts are local and do not require Google Fonts access.
- If Windows packaging cannot find Electron, restore `tools/electron-v44.4.5-win32-x64.zip` or set `ODYSSEY_ELECTRON_ZIP` to a local copy.
- If Android Gradle cannot find the SDK, set `ANDROID_HOME` or `ANDROID_SDK_ROOT`; do not copy another computer's `android/local.properties`.
- To preserve campaign progress in the Windows app, keep its local server on port 37847. Changing the port changes its localStorage origin.
- On Windows, fullscreen can be toggled with F11 or Alt+Enter. Android launches in landscape immersive mode and hides system bars during use.
- Android builds need JDK 17, Android SDK 36, and a writable Gradle user cache. An Android device is needed to validate touch controls and immersive behavior.

## Third-party assets

See `POLYFORK-MODEL-CREDITS.md`, `VEHICLE-MODELS.md`, `app/fonts/FONTS.md`, the bundled Electron license files, and the individual license files shipped with this project.
