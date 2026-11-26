# ODYSSEY audio pass — 12 October 2026

The game uses one gesture-unlocked Web Audio context with separate master, music, engine and effects gains. Existing saves keep their master volume and mute state; new channel settings default to music 45, engine 85 and effects 75. Tap or press a key when the audio-unlock notice appears. Returning from a hidden/suspended page requires another real interaction.

All new music, engine harmonics and effects are original synthesis. No copyrighted game recordings or real manufacturer recordings were imported. Existing audio assets were searched; suitable full-range engine recordings were not present. Kenney Interface Sounds and the CC0 qubodup truck idle recording were reviewed, but neither provided the matched idle/load/high-RPM coverage needed for the roster. Layered synthesis is the brief's permitted fallback, not an authentic recording of a real engine.

All 16 vehicle IDs map to fictional turbo rally four, classic four, naturally aspirated sport six, V8, rotary or heavy compression-six profiles in `engine-audio-profiles.ts`. Exhaust pulse harmonics, intake, rumble and turbo layers follow actual local RPM and load; shift/lift, landing and impact events use state changes and cooldowns. Tires use the actual surface and ground contact; wind follows speed and rain follows the stage. Continuous voices and noise buffers are reused.

An original eight-bar score has scene-specific arrangements for opening, menu, garage, race, results, ending and credits. Menu/garage transitions retain the musical clock. Countdown, start, checkpoint and finish cues duck the score. Pause silences driving voices while retaining a quieter score.

LAN audio uses at most three nearby remote voices, chosen at 20 Hz with distance attenuation. The unchanged protocol supplies road speed, not RPM/throttle: remote RPM/load are estimates for sound only. Local sound and controls never wait for network messages. No raw audio is transmitted.

Reproducible checks: `npx tsx scripts/verify-audio.ts`. These exercise an instrumented Web Audio graph (profile distinction, RPM/load, steady-state node reuse, surface/event transitions, immediate mute, remote gain and disposal). They do not replace a listening test on Windows speakers or a physical Android device.
