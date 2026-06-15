# Open Glucose Bridge Sync Issue Log

This is a living implementation record for defects, device behavior, and lessons learned during mobile testing.

## Test Environment

| Field | Value |
| --- | --- |
| Project | Open Glucose Bridge Sync |
| Branch | `live` |
| App version | `0.0.1` / display version `0.01` |
| iOS bundle id | `com.uniworldtechnologies.oneglucosebridgesync` |
| Android package | `com.uniworldtechnologies.oneglucosebridgesync` |
| iOS build under test | TestFlight build `4`, submitted June 14, 2026 |
| Android device | Samsung `SM-A236E` |
| Android test device id | `RZCW92YRXKP` |
| Android health target | Health Connect / Samsung Health Share where supported |
| iOS health target | Apple HealthKit |

## Issues And Resolutions

| Date | Issue | Resolution | Verification |
| --- | --- | --- | --- |
| 2026-06-14 | iPhone build did not make the health target clear and user could not see blood glucose writes in Apple Health. | Platform health routing uses Apple HealthKit on iOS and Health Connect on Android. iOS TestFlight build `4` was submitted with the latest sync fixes. | `npm run typecheck` passed; `npm test -- --runInBand` passed; EAS iOS build `3ebe4355-1f7c-4b4d-a385-1795ca17aae7` uploaded to App Store Connect. |
| 2026-06-14 | Live login still allowed preview/demo language and fallback behavior. | After LibreLinkUp login, the app shows live readings or an explicit no-reading state. It does not silently fall back to preview data when live connection is active. | Text scan found no `demo` or `sample data` wording in app/docs scope after the fix. |
| 2026-06-14 | Sync failed with `date value out of bounds`. | LibreLinkUp timestamps are normalized before display and health-store writes. Invalid timestamps are rejected before writing. | Added timestamp and Apple Health adapter unit tests; 44 Jest tests passed. |
| 2026-06-14 | Samsung deployment needed direct device verification. | Rebuilt Android release APK, installed it on Samsung, and launched the package directly. | `adb install -r` returned `Success`; app launched through `monkey`; logcat showed no startup `FATAL EXCEPTION` / `AndroidRuntime` crash. |
| 2026-06-14 | User could not tell whether sync was writing to Apple Health or when the last sync happened. | Added explicit last synced and next sync timestamps, renamed the old sync cursor label, and made Sync now write only live LibreLinkUp data after login. | `npm run typecheck` passed; 45 Jest tests passed. |
| 2026-06-14 | Sync needed to run at least hourly and allow user interval changes. | Added foreground automatic sync, enabled by default at 60 minutes, with selectable 15, 30, 60, and 120 minute intervals. | Typecheck and unit tests passed. Android release APK installed and launched on Samsung `SM-A236E`; iOS TestFlight build `5` uploaded for processing. Background exact-hour scheduling remains a platform-specific follow-up. |
| 2026-06-14 | Open health app button did not open a useful destination on iPhone. | Changed connected permission action to open platform health settings. Android opens Health Connect settings; iOS opens the app settings page where Health permissions are managed. | Added iOS settings unit coverage in `platformHealth.test.ts`. |
| 2026-06-14 | Recent Readings looked like navigable graph data and had a non-working arrow. | Removed the arrow affordance. After login, the list now shows readings that were written during sync attempts, including sync time and verification state. | Typecheck and unit tests passed. |
| 2026-06-14 | LibreLinkUp login stayed expanded after connection, increasing accidental disconnect risk. | Connected login state now collapses into a compact account summary; disconnect is only visible after selecting Manage login. | Typecheck passed. |
| 2026-06-14 | Background sync approach needed a clear product decision. | Chose app-only best-effort background sync. Server-side sync is deferred because it would require managing user accounts, Libre credentials, tokens, and medical sync state for an open-source project. | README updated with expected behavior, OS limitations, and non-intrusive user guidance. |
| 2026-06-14 | App-only background sync needed implementation. | Added Expo Background Task / Task Manager registration, persisted background sync settings/status, headless LibreLinkUp-to-health write task, and non-intrusive missed-sync/settings guidance in the Auto sync panel. | `npm run typecheck` passed; 50 Jest tests passed. Android release APK installed and launched on Samsung `SM-A236E`; iOS TestFlight build `6` uploaded for processing. |

## Mobile Development Lessons

- Always test platform-specific health behavior on the physical device for that platform. Simulator and web previews are not enough for HealthKit or Health Connect.
- Do not use Android/Samsung terminology on iOS screens. The app must select Apple Health on iPhone and Health Connect on Android at runtime.
- Do not silently write preview data after a live account is connected. A connected live state must either use live data or show a clear no-reading message.
- Normalize external API timestamps before calling health-store write APIs. Reject invalid dates before they reach native modules.
- Keep read and write health permissions explicit and verify both permission state and read-back behavior.
- Keep TestFlight build numbers in source control after EAS auto-increments them.
- Do not label a timestamp cursor unless it is clear what data it points to. Use user-facing labels like last synced and next sync.
- Avoid navigation-style arrows unless the row actually opens a detail screen.
- On iOS, use precise wording for Health permissions. Opening the Health app itself is not the same as opening permission settings.
- Do not promise exact hourly background sync on mobile. Document it as best-effort and provide clear settings actions plus manual sync fallback.
