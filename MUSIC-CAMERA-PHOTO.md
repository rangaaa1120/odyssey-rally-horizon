# Music, free-look and photo controls

- **F / FREE-LOOK**: toggle 360° orbit while driving. Move the mouse over the scene, or touch-drag the scene. The pedals and steering remain independent. F or Escape returns to the previous camera. C still cycles the existing driving cameras.
- **P / PHOTO**: pause a local rally and compose a photograph. Also available in Pause. Drag to orbit; scroll or use Distance to zoom. Height, Pan, FOV and Exposure affect presentation only. Reset restores the photo defaults. Framing guides and the normal HUD are not included in the captured image.
- **TAKE PHOTO** captures the actual rendered canvas as PNG. DOWNLOAD PNG uses the browser/Electron download mechanism. SHARE / SAVE uses file sharing when supported. Embedded Android WebViews may not support either export: the actual captured preview remains available for long-press saving or a device screenshot. A physical-device export test has not been performed.
- **P / Escape / EXIT** restores the prior camera, exposure, and pause state. Entering from Pause returns to Pause; entering during driving resumes driving with neutral inputs. Photo Mode is disabled in live LAN races because the shared race cannot be frozen. Free-look still works in LAN.
- **Pause** offers music volume/mute and independent look sensitivity, horizontal/vertical multipliers and invert Y. Look settings are also available in Settings. Local single-player changes are saved on this device.

## Original score

Six original synthesized instrumental arrangements are stored in `public/audio/odyssey`: menu, garage, road, intense, finale and results. The score is authored in `scripts/render-soundtrack.cjs` with original melody, synth pads, plucked power chords, bass and percussion; no third-party recordings or copied compositions are used. Run the script only to regenerate assets, never during gameplay.

Tracks load/decode once per session, reuse their buffers and use bounded crossfades. Story stages 8–11 use the intense arrangement; the final stage uses the finale. Engine and effects retain their independent buses. Audio begins after a real user gesture and respects existing volume/mute controls.

## Verification

`scripts/verify-photo-music.ts` covers all 22 stages × 16 vehicles, original camera modes, complete orbit, terrain/car bounds, immutable car state, exact camera snapshot restoration, local pause/resume, neutral inputs, LAN photo guard, actual renderer readback invocation, cached music loading and rapid scene-switch races. Existing driving, release/input, audio, cockpit/save and AI-stage tests also pass.
