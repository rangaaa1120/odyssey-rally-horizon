# Content expansion — 15–16 October 2026

## Measured baseline (before this pass)

Android APK: **19,095,837 bytes (18.21 MiB)**, SHA-256 `1AB48A1BFEF0B5E1637ED90833E177D4AACEE74DC79075E328ABDFC3542C7740`. This is the existing debug-signed APK, not a Play Store download measurement.

APK inventory: 438 Android runtime entries (4,037,697 compressed bytes), 6 music WAVs (8,313,056 bytes, stored), 21 other web assets (1,894,741 compressed bytes), 253 JavaScript/font/web-code entries (4,712,780 compressed bytes). Previous incremental packaging retained obsolete hashed web chunks; final staging was refreshed from the new export.

16 procedural, distinct vehicles: approximately 12,954–14,176 exterior triangles and 57–61 meshes each. Bodies, wheels, dashboard, hands and interiors already exist; no external 3D model downloads. Nine world surface kinds generate 256² RGBA albedo, height and roughness maps at runtime; cockpit grain is 64². No authored world texture image files existed. Public images are the 1.87 MB title image, app icons and template placeholders. Six original mono 22,050 Hz PCM soundtrack assets exist; engine, tires, impact, suspension, rain and wind use a reusable Web Audio synthesizer.

Worlds already include 10 quick stages, 12 campaign stages, six-region Free Roam with 37 roads / 25.7 km and 27 discoverable locations. The Free Roam source was newer than the baseline APK. Terrain, roads, three tree families, rocks, grass and village houses are procedural. Many Free Roam destinations only have marker boards. Standard/physical materials, a sky reflection probe, directional shadows, fog and pooled particles are already implemented. No renderer replacement is needed.

Core assets are local (`webDir: out`), not remotely loaded. Android uses normal asset packaging; no deliberate size inflation or compression disabling. Next's font fetch is a build-time requirement, not a gameplay network dependency. No release signing key is configured.

## Content actually added

- **77 bundled texture maps / 15 material families:** cellular gravel, rutted dirt, wet-patch mud, worn asphalt, stratified rock, bark, rippled sand, grass, foliage, weathered wood, concrete, rubber, woven fabric, brushed metal and paint roughness. Ground shares the dirt atlas instead of duplicating it. These are original, deterministic, offline-authored stylized images, not downloaded art. The existing renderer uses them in quick stages, campaign stages, Free Roam and vehicles.
- **Ten reusable, batched roadside models:** branched fallen pine, cut-log stack, rail fence, utility pole, veranda cabin, two-bay workshop with lean-to, broken stone rally-control building, coastal beacon, viewing deck and rally shelter. Each template has 60–582 triangles and 1–7 material batches. Added instanced shrub clusters and denser woodland/roadside vegetation. Every one of the 35 discoverable locations has a successfully placed model; solid scenery is kept off driving approaches.
- **Eight additional destinations and fourteen connected roads:** Pinecut Timber Yard, Northwatch Cabin, Redstone Quarry, Quarry Pass Control, Dune Survey Camp, Saltworks Service Yard, Valley Farmstead and Southshore Landing. Free Roam grows from **37 roads / 25.7 km / 27 locations** to **51 roads / 34.223 km / 35 locations**. Existing road IDs, campaign portals and discoveries remain valid. Shared terrain/physics height remains authoritative; new routes reach a maximum tested grade of 14.3%.
- **Vehicle materials:** fine paint roughness, metal/rubber grain, woven cockpit upholstery and lower-body dirt accumulation driven by actual distance and surface. All 16 distinct repaired bodies, wheel geometry, suspension pivots and cockpit components are retained. No physics coefficients were changed.
- **Six original 20-second ambient loops:** forest birds/rustle, coastal surf/calls, highland wind, desert wind, valley birds and nighttime insects. Region/time-of-day select the loop through the existing effects-volume bus, with bounded crossfades and pause/mute handling. Existing engine, gear, tire, impact, suspension and music systems remain in place. New image/audio payloads total **12,355,084 bytes**; model geometry is constructed from bundled code.
- Removed the unused production analytics component so an offline build does not request a nonexistent remote analytics script. Fresh packaging replaces only generated staging, excludes unused starter-template images, and eliminates obsolete hashed chunks. Authored source and player saves are not deleted.

## Resolutions, compression and budgets

| Asset class | High | Medium | Low |
|---|---:|---:|---:|
| Road/ground/rock/sand/grass maps | 1024² | 512² | 256² |
| Bark/foliage/wood/concrete/metal | 512² | 256² | 128² |
| Vehicle rubber, fabric, paint roughness | 128² shared-size tier | 128² | 128² |

Albedo uses WebP quality 91 in sRGB. Surface maps use lossless WebP with height in R and roughness in G; a single linear GPU texture serves both channels. Paint tint stays a material color, so no flat paint-color bitmap is shipped. Mipmaps and bounded anisotropy remain enabled. Images are fetched locally with two decode jobs at a time, shared within each world and protected against late uploads after disposal. Small procedural fallbacks keep rendering functional if a file cannot be decoded.

WebP reduces disk/download bytes, **not GPU memory**. The conservative sum of all unique full-size material maps with RGBA8 mipmaps is approximately **88 MiB High / 22 MiB Medium / 5.92 MiB Low**, before models, render targets, sky, decoded CPU copies, driver overhead or repeated vehicle instances. A given scene loads only its required tier/materials. Medium is the intended mid-range phone preset; High is not an assurance of suitability for every phone.

New audio is 22,050 Hz mono 16-bit PCM WAV for reliable Web Audio decoding. The ambient cache holds at most three decoded loops, with at most two crossfading voices; roughly 5.05 MiB for those three decoded float buffers, plus transient/current voice references. Android's normal packaging rules are retained—compression was not disabled to inflate size. No runtime asset CDN, KTX2/transcoder dependency or optional download pack was introduced.

## Checks completed

- TypeScript and production webpack/static export build passed.
- All 16 vehicle constructions: finite geometry, distinct shells, round tires, open wheel arches, physics-aligned pivots and ground contact. Exterior complexity remains 12,954–14,176 triangles.
- Deterministic driving/AI checks retained the pre-change state signatures for Alpine Pass and Leaving. Keyboard/touch source separation, neutral release, opposing steering, pedals, pause and context-loss checks passed.
- All 22 stages × 16 vehicles passed existing camera/photo bounds and restoration checks. Representative quick/campaign worlds passed finite geometry, road material groups, weather/wind/water shader and rendering-budget checks.
- Six-region Free Roam: connected routes, navigation along actual roads, all twelve campaign portals/unlocks, safe save migration, discovery/challenge persistence, all-vehicle ground contact, unrestricted off-road travel and bounded 49-tile loading passed. Maximum observed one-tile CPU update was **15.3 ms** in the final run—not an Android frame-time measurement.
- Asset manifest checks passed: 77 unique, non-flat material maps; six audible original ambient files; exact hashes and dimensions; no duplicate payloads or orphan generated texture variants; every location has placed scenery; clear road approaches; bounded ambient voices and cache.
- Real desktop Chromium/WebGL fixture rendered all 16 cars, new roadside props, chase/cockpit driving, Low/dust/sunset and High/rain/night. All 77 images and six new audio clips decoded successfully, with no recorded shader/runtime errors. Medium home-area samples reported **54–56 FPS**, **128–184 draws** and **79,534–101,214 triangles** at the fixture's view; these are short desktop samples, not a device performance guarantee. Images and machine-readable results are in `content-checks/`.

## Deliberate limits / not implemented

This pass adds real scenery/routes/materials/audio, but is not an exhaustive replacement of every asset. No new vehicle roster/body architecture, drivable bridge system, new large-scale terrain-height redesign, unique region-specific lighting controller, GPU-compressed KTX2 textures or optional HD download packs were added. Existing low-poly tree families, terrain/road construction, time/weather lighting, particles and engine/music systems were preserved and reused rather than represented as new work. Ambient clips are original synthesis, not field recordings. Building interiors are not enterable gameplay spaces.

No Android device or emulator was attached (`adb devices` was empty), so touch feel, mobile GPU memory, thermal throttling, long-session stability and actual on-device asset playback remain unverified. APK integrity plus byte-identical browser decoding do not substitute for device QA. No store-ready signed release can be supplied without the owner's release signing configuration; the installable demo uses the existing debug signature.

## Final packages

Both Android variants and the Windows package built successfully on 16 October 2026. Exact final file sizes:

| Package | Bytes | MiB | Status |
|---|---:|---:|---|
| `Odyssey-Rally-Horizon.apk` | 27,649,853 | 26.369 | Installable demo; existing debug signature verified |
| `Odyssey-Rally-Horizon-release-unsigned.apk` | 26,535,128 | 25.306 | Release build; needs owner's release signing before installation/distribution |
| `Odyssey-Rally-Horizon-Standalone.exe` | 127,629,041 | 121.717 | Windows portable self-extracting executable |
| `Odyssey-Rally-Horizon-Windows-x64.zip` | 184,626,166 | 176.073 | Windows portable folder archive |

The comparable debug APK grew from **18.21 MiB to 26.37 MiB**, an increase of **8.16 MiB (44.8%)**. The new asset payload is larger than that net increase because stale chunks and unused template images were removed from packaging. These are actual local package sizes, not store download-size estimates.

Both APKs contain all **83 new image/audio assets**, verified against the manifest by SHA-256. Each contains exactly **159 current exported web files**, with no stale or duplicate entries. The Windows ZIP also contains 159 byte-identical exported web files. Its unpacked executable is `dist-windows-content/Odyssey Rally Horizon.exe`.

The final production-export check passed: visible garage preview, main menu, keyboard acceleration, Free Roam, expanded 51-road map, 844 × 390 emulated landscape touch-control bounds, return to menu, quick-stage loading and exploration save. No missing asset requests or console errors were recorded. Screenshots were captured with offscreen rendering to avoid stale hidden-window frames. This test used an isolated temporary desktop Chromium profile; it does not establish physical Android touch feel or completion of every stage.

Final SHA-256 hashes:

- Installable APK: `E5F241A1A9714458240F57CD9FF29D63F173DDAF61F0F9D8713AB4E508EE1D52`
- Unsigned release APK: `683EFC26454780B06B24C483C84DD55CB4742630A42595B8C1D1D9D7D4323135`
- Windows standalone: `70EDA3D740D5EA25623534B261880C665EB4772356072E368D8429C250B6ED70`
- Windows ZIP: `7EAD74E31BFAE96CBE2681EB253964C1512EAC3FBB8CCD4E99C697BC727E5B88`
