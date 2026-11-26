# ODYSSEY vehicle, driving and audio demo — 2026-10-12

Windows: extract `Odyssey-Rally-Horizon-Windows-x64.zip`, or use `Odyssey-Rally-Horizon-Standalone.exe`.
Android: `Odyssey-Rally-Horizon.apk` (debug-signed demo, not a store release). Update the existing installation to preserve saves.

## Included

- Sixteen distinct sculpted vehicle bodies, open wheel arches, detailed wheels/brakes, glass, rally equipment and opaque animated cockpits, shared across garage, menus, racing and LAN.
- Six fictional synthesized engine families responding to RPM/load/gears, surface tires, wind/rain, impacts/landings, original adaptive music and event cues. See `VEHICLE-MODELS.md` and `AUDIO-NOTES.md` for original-asset provenance.
- Persisted master/music/engine/effects volumes and mute, gesture unlock and suspension feedback; nearby LAN engine sounds with bounded voices and distance attenuation.
- Progressive, speed-sensitive steering with faster response/centering and saved sensitivity adjustment; braking and drift stability refined within the existing physics system.
- LAN racing for two to four human drivers, optional server AI, existing garage vehicles/appearance/setup, host-selected stages/weather/time, readiness and shared countdown.
- Server-validated gate order, shared timing/results, remote car interpolation, reconnect recovery and rematch. Single-player saves/progression remain separate.
- Loading-barrier fix: leaving, reconnecting or timing out cannot strand otherwise-ready drivers; fewer than two remaining drivers return to the lobby.

Run `Start-LAN-Server.cmd` from the extracted Windows game folder, keep it open, then enter its displayed address, port and room code under Multiplayer on each device. See `LAN-PLAY.md`. Android joins the PC-hosted server; it does not run a server. Opponent cars are non-contact. Use trusted private Wi-Fi only; LAN traffic is unencrypted and is not hardened internet multiplayer.

## Verification

Current production compilation, TypeScript, focused audio and actual engine-input tests passed. Deterministic physics/AI snapshots remain identical to the preceding handling pass. Audio tests use an instrumented Web Audio graph; they do not establish audible output on physical speakers.

During the preceding LAN pass, two independent headless clients completed a real-network race using the actual driving simulation, including reconnect/recovery, ordered checkpoints, matching results, server AI and rematch. Separate browser instances connected and launched the same race. Loading-barrier tests and all 22 stage AI completion checks passed. Networking gameplay has not been rewritten by the audio pass. Model/garage/cockpit tests cover the 16-car roster.

Limitations: physical Android-to-PC LAN play, audible speaker output and device-specific frame rates are not verified. No FPS or recording-realism guarantee. The existing broad verification script still flags a pre-existing stage geometry mobile vertex budget; this pass did not change map geometry or relax that threshold.

Release packages must use the current `out` export and LAN server bundle.
