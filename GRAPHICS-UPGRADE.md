# Graphics update — 14 October 2026

The original project is still the source of truth. Vehicle handling, stage routes,
checkpoint logic, AI and progression were not replaced.

Implemented: smoother body surfaces and wheels, opaque textured cockpits,
distinct generated PBR road/ground/rock/bark surfaces, branched trees with near/far
detail levels, roadside grass, shaped rocks, detailed village houses, animated
coastal water, cloud depth, static sky reflections, contact shadows and fading
tire particles. Low/Medium/High presets control pixel ratio, shadows and detail.
The existing music, free-look and Photo Mode remain present.

Verified:
- Production static export: `npm run build -- --webpack` (successful).
- `verify-graphics.ts`: finite geometry, surface variation, detail budgets,
  shader injection, water normals and three presets.
- `verify-vehicle-models.ts`: all 16 silhouettes, wheel attachment, round tires,
  ground contact and bounded exterior geometry.
- `verify-prompt11.ts`: opaque interiors, AI resume and saved race state.
- `verify-release.ts`: immediate independent input sources and unchanged
  deterministic driving signatures.
- `verify-photo-music.ts`: 22 stages × 16 vehicles, camera restoration,
  local photo pause, render/readback path and cached original music.
- Windows standalone/ZIP packaging and Android `assembleDebug` succeeded.
  The Android APK is a debug-signed demo, not a store release.

Verification limit: the final automated browser run could not start reliably
(Chrome crash reporter startup failure; Edge renderer protocol timeout).
No final live-render or physical Android frame-rate pass is claimed. The opt-in
`verify-browser-graphics.cjs` fixture uses an isolated temporary browser profile
and never modifies the player's real save. Browser screenshots from older passes
are not evidence of this final build.

Artifacts: `Odyssey-Rally-Horizon-Standalone.exe`,
`Odyssey-Rally-Horizon-Windows-x64.zip`, `Odyssey-Rally-Horizon.apk`.
The unpacked Windows app and Android bundle both contain the current export.
