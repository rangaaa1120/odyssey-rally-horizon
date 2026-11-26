# ODYSSEY: RALLY HORIZON — Demo RC1
Superseded by the final control/performance build dated 2026-10-11. The RC1 hashes below are historical; see FINAL-BUILD.md for the current packages.

Frozen candidate: 2026-10-04. No further feature changes in this pass.

Use Odyssey-Rally-Horizon-Standalone.exe for Windows, or extract Odyssey-Rally-Horizon-Windows-x64.zip and run Odyssey Rally Horizon.exe. Odyssey-Rally-Horizon.apk is the existing debug-signed Android demo package, not a store-signed release. Keep the existing app installed when updating to preserve its local save.

Final changes: bounded route/collision lookup caches; fewer input/AI loop allocations; one save write per mutation; no continuous paused 3D rendering; immediate neutral input on recovery/reset/pause; rejected non-primary pointer presses and lost-context input; actual team/guide credits.

Verified: production compilation, Windows packaging, Android assembleDebug, package assets; identical pre/post simulation hashes on Alpine Pass and Leaving; all four AI finish both routes through ordered gates; 16 stock vehicle/garage/save and opaque cockpit checks; input source/release tests; browser credits, launch/resume, camera/cockpit and landscape HUD smoke checks.
Measured story workload: 222.6 ms before, 169.0 ms after (median of three runs); this is a CPU microbenchmark, not an FPS or device-performance guarantee.
Physical Android device performance and a full manual playthrough remain unverified.

SHA-256:
- Windows standalone: F91C4A4B64AEF9711106B7F1996E32B9FF896EA1CD6F199A5F5C751F80EC190D
- Windows ZIP: 2E02B267EB96E741D451DD09D1E7A29128A236AD0E3DF0B9A4F6619615CB8310
- Android APK: 38FB60BCB9401A2F2EE0C39FC7800F73C2EFD1855A0F421606009AADBE2821B3
- Production index: BFA69E62DD142A84A6E49403F2370694707AB5F9AF74C4E4C8F020D0F96AABE2

