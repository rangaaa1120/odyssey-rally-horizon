# Final package verification — 12 October 2026

- Production export and TypeScript: passed.
- Windows ZIP refreshed; standalone archive integrity: passed.
- Android `assembleDebug`: BUILD SUCCESSFUL. Root APK updated from its output.
- APK and Windows ZIP embedded index hashes match the current production export; bundled LAN server matches source bundle.
- Audio, engine input/determinism, garage/save, all 16 vehicle meshes and all 16 cockpit checks: passed.
- Production browser smoke check: audio-unlock notice clears following a real click; all four audio sliders and mute controls present and usable; Alpine starts, throttle/RPM respond, AI cars advance checkpoints, recovery works, chase/cockpit camera switching and pause/resume work. No browser console errors observed.
- Physical Android testing and actual speaker listening remain unverified. Synthesized audio is not represented as real-engine recordings.

SHA-256:

- APK: `9334376169629EFA144D06B73F4A6EF99FF69A0A271DE695EFC2FD6071F313E8`
- Windows ZIP: `9B743FFF7416D4D8E43CA3E99BABACAC513060A7747182205539173C05E94E41`
- Windows standalone: `F2595BB86DB99C87C47ADD8DEB5141D3549D05877C9621358572F6A0253B9810`
