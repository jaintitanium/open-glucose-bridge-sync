# Open Glucose Bridge Sync

![Version](https://img.shields.io/badge/version-0.01-173B57)
![React Native](https://img.shields.io/badge/React%20Native-0.85.3-61DAFB)
![Expo](https://img.shields.io/badge/Expo-56-000020)
![Android](https://img.shields.io/badge/Android-Health%20Connect-3DDC84)
![Status](https://img.shields.io/badge/status-prototype-D97706)

Open Glucose Bridge Sync is an open-source React Native prototype for bridging glucose readings into mobile health
platforms. Android routes through Health Connect and iPhone routes through Apple HealthKit. The live Libre data path is
based on transparent community research around unofficial LibreLinkUp behavior.

> Medical and product disclaimer: Open Glucose Bridge Sync is not authorized, endorsed, or supported by Abbott,
> Libre, LibreLink, or LibreLinkUp. Pre-login preview data is for UI testing only. Live readings depend on unofficial
> LibreLinkUp behavior and the app must not be used for medical decisions.

## Why This Exists

People should be able to inspect and control how their glucose data moves between systems. This project is intended
to become an open-source bridge that makes the data path visible, auditable, and reusable.

The app detects the platform health target: Apple Health on iPhone, Health Connect on Android, and Samsung Health through
Health Connect where Samsung supports it.

## Current Capabilities

| Area | Status |
| --- | --- |
| Android app shell | Working on physical Android device |
| Health Connect permission detection | Working |
| Blood glucose write | Working with current preview or live LibreLinkUp reading |
| Health Connect read-back verification | Working |
| LibreLinkUp live data | Working in the prototype build |
| Apple Health / HealthKit | EAS/TestFlight build path documented |
| Duplicate protection | Planned |

## Tech Stack

| Layer | Technology |
| --- | --- |
| Mobile framework | React Native `0.85.3` |
| App platform | Expo `56` with generated native Android project |
| Language | TypeScript |
| UI icons | `lucide-react-native` |
| Vector rendering | `react-native-svg` |
| First-run consent flag | `@react-native-async-storage/async-storage` for non-sensitive acceptance state only |
| Android health integration | `react-native-health-connect` |
| Android health platform | Android Health Connect |
| Android build | Gradle / Android SDK, JDK 17 |
| iOS health target | Apple HealthKit via `@kingstinct/react-native-healthkit` |
| iOS/TestFlight build path | EAS Build configured; iOS signing credentials still need setup for this bundle id |
| Package manager | npm / `package-lock.json` |
| Native config preservation | Expo config plugin: `plugins/withHealthConnectAndroid.js` |

## App Identifiers

| Platform | Identifier |
| --- | --- |
| Android package | `com.uniworldtechnologies.oneglucosebridgesync` |
| iOS bundle identifier | `com.uniworldtechnologies.oneglucosebridgesync` |
| Expo project | Not committed. Configure your own Expo project with `eas init`. |

Store-facing copy, review notes, privacy notes, and asset checklist are maintained in
[docs/store-metadata.md](docs/store-metadata.md).

Device issues, resolutions, and mobile development lessons are maintained in
[docs/issue-log.md](docs/issue-log.md).

Full local setup and release configuration instructions are maintained in
[docs/setup.md](docs/setup.md).

## Screenshots

These screenshots use preview data only. They do not show real LibreLinkUp credentials, account names, or live health data.

| Preview and Login | Permissions and Sync | Background Sync |
| --- | --- | --- |
| ![Preview glucose card and LibreLinkUp login](docs/screenshots/android-home.png) | ![Health Connect permission and sync panel](docs/screenshots/android-sync-controls.png) | ![Background sync interval and settings notice](docs/screenshots/android-background-sync.png) |

## Testing

Run static type checks:

```powershell
npm run typecheck
```

Run unit tests with coverage:

```powershell
npm test
```

Current unit coverage focuses on:

- App metadata and public project URL consistency.
- LibreLinkUp payload redaction, connection summaries, trend mapping, and reading parsing.
- Health Connect permission, read, settings, and write-record adapter contracts through native-module mocks.

Device smoke testing is still required for Health Connect permission screens and Android/iOS store builds.

## Screens and UX

- First-screen glucose card that clearly distinguishes preview and live LibreLinkUp states.
- Health Connect permission state card.
- Non-intrusive permission rationale before opening Health Connect.
- Sync status that reflects the actual permission state.
- First-run terms, privacy, and responsibility acceptance screen before Health Connect is initialized.
- Short first-screen disclaimer.
- Detailed footer explaining unofficial API and open-source risks.
- Public acknowledgements, disclaimers, and open-source notices.

## Versioning

The product version shown in the app is:

```text
0.01
```

The npm/package version is stored as `0.0.1` to stay compatible with semantic versioning.

## Unofficial LibreLinkUp API Notice

Future Libre connectivity is expected to use community reverse-engineered LibreLinkUp API behavior, including research
from the `libre-link-unofficial-api` GitHub project. Reverse-engineered endpoints can change without notice, may stop
working, and may conflict with service terms.

Before public release:

- Do not commit Libre credentials, refresh tokens, screenshots with private data, or local logs.
- Store Libre credentials, refresh tokens, access tokens, and cached health readings only through reviewed encrypted
  platform storage such as Android Keystore-backed storage or iOS Keychain-backed storage.
- Do not use AsyncStorage for medical data, credentials, or tokens. The current AsyncStorage usage is only for the
  non-sensitive local flag that records whether the user accepted the first-run notice.
- Keep all Health Connect and Apple Health writes explicit, permission-based, and auditable.
- Clearly label preview, test, and live data states.

## First-Run Consent

The app now shows a first-run terms, privacy, and responsibility page before checking Health Connect permissions or
allowing sync actions. The user must explicitly accept that the app is provided as-is, is not a medical device, is not
an official Abbott/Libre integration, and must not be used for treatment decisions.

This acceptance is stored locally as a non-sensitive flag. It is not a substitute for a lawyer-reviewed Terms of Use or
Privacy Policy before public distribution.

## Medical Data Storage Rule

Treat glucose readings, Libre credentials, API tokens, and sync logs as sensitive health data.

Required for live-data handling:

- Use encrypted platform-backed storage for credentials and tokens.
- Minimize local caching of readings.
- Redact logs, screenshots, crash reports, and support exports.
- Make every health write explicit and auditable.
- Document what data is stored, where it is stored, and how users can remove it.

## Acknowledgements

This application would not be possible without public work shared by open-source maintainers, reverse-engineering
researchers, and the diabetes technology community.

Special acknowledgement:

- `DRFR0ST/libre-link-unofficial-api` for documenting and packaging an unofficial LibreLinkUp API client.
- `@diakem/libre-link-up-api-client` for earlier LibreLinkUp client work referenced by the community.
- `react-native-health-connect` for making Android Health Connect integration practical in React Native.
- Expo and React Native contributors for the mobile application foundation.
- Lucide contributors for the open-source icon set used in the app UI.
- Community members who document compatibility issues, endpoint changes, and responsible personal interoperability patterns.

This project should preserve attribution, link upstream projects where practical, and contribute improvements back when
possible.

## Android Development

Required local tools:

- Node.js
- npm
- Android SDK
- JDK 17
- Physical Android device with Health Connect support

Install dependencies:

```powershell
npm install
```

Build release APK:

```powershell
$env:NODE_ENV='production'
npx expo prebuild --platform android
.\android\gradlew.bat -p .\android assembleRelease
```

Install release APK:

```powershell
adb install -r .\android\app\build\outputs\apk\release\app-release.apk
```

## Health Connect Notes

The app requests:

- `android.permission.health.READ_BLOOD_GLUCOSE`
- `android.permission.health.WRITE_BLOOD_GLUCOSE`

The tracked Expo config plugin `plugins/withHealthConnectAndroid.js` preserves native Health Connect setup when the
generated Android project is recreated.

## Background Sync Approach

The project will use an app-only background sync approach. We are intentionally not adding a server-side sync worker at
this stage because a server would require managing user accounts, Libre credentials, tokens, and medical sync state. That
is not the right default for an open-source personal interoperability project.

Current behavior:

- Manual `Sync now` writes the latest live LibreLinkUp glucose reading into the platform health store.
- Foreground auto sync runs while the app is open, enabled by default every 60 minutes.
- The user can change the foreground sync interval to 15, 30, 60, or 120 minutes.
- The app shows last synced and next sync timestamps.
- Native background tasks are registered with Expo Background Task / Task Manager.
- Best-effort periodic sync is scheduled around the user-selected interval.
- Keep all Libre credentials and sync state on the device using reviewed platform-backed secure storage.
- Do not send Libre credentials, health readings, or sync state to a third-party server.
- Background sync requires saved LibreLinkUp credentials because the app may wake without mounted UI state.

Important limitation:

Mobile operating systems do not guarantee exact hourly execution for normal apps. If the user force-quits the app,
disables background refresh, enables battery saver, restricts background activity, or the OS decides not to wake the app,
background sync can be delayed or skipped.

User-facing handling:

- Show a non-intrusive background sync notice when the app detects missed sync windows.
- Explain that background sync is best-effort and depends on iOS/Android settings.
- Provide an `Open Settings` action so the user can review app settings.
- On iPhone, guide the user to allow Background App Refresh and Health permission for the app.
- On Android/Samsung, guide the user to allow background activity, disable battery optimization for the app when needed,
  and confirm Health Connect glucose access.
- Keep `Sync now` available as the reliable manual fallback.

## Store Deployment Notes

### Apple TestFlight

- Bundle ID: `com.uniworldtechnologies.oneglucosebridgesync`
- Required capability: HealthKit
- Required health access: read glucose records and write glucose records
- Purpose of write access: sync Libre-shaped glucose readings into Apple Health
- Purpose of read access: verify synced samples, support duplicate protection, and show recently available readings
- Current release target: TestFlight internal testing only. This is not a public App Store release submission.

Build and submit:

```powershell
npx eas-cli init
npx eas-cli build --platform ios --profile production
npx eas-cli submit --platform ios --latest --asc-app-id <APP_STORE_CONNECT_APP_ID>
```

Use EAS-managed Apple credentials unless your organization has manually managed certificates and provisioning profiles.
Do not commit App Store Connect API key paths, issuer IDs, key IDs, `.p8` files, or Expo tokens. After upload, wait for
App Store Connect processing and add internal testers under TestFlight.

### Google Play Internal Testing

- Package name: `com.uniworldtechnologies.oneglucosebridgesync`
- Required Android health permissions: Health Connect read/write access for `BloodGlucose`
- Play Store artifact: Android App Bundle (`.aab`), not the APK used for direct Samsung testing

Build and submit:

```powershell
npx eas-cli init
npx eas-cli build --platform android --profile playStore
npx eas-cli submit --platform android --latest
```

Automated Google Play submission requires a Google service account JSON key configured in EAS credentials. Without that
key, upload the generated `.aab` manually in Google Play Console under Release > Testing > Internal testing.

## Icon and Logo Attribution

- README badges are generated by Shields.io. Some badges may use Simple Icons brand glyphs where supported by Shields.io.
- App icon and splash image are stored in `assets/`. The current artwork is a custom glucose bridge mark for this project.
- In-app UI icons are rendered with `lucide-react-native`; Lucide icons are open-source and should retain their upstream license notices when redistributed.
- Android, Expo, and React Native names/logos belong to their respective owners and are used only as technology identifiers.
- Abbott, Libre, LibreLink, and LibreLinkUp names belong to their respective owners and are referenced only for compatibility and disclaimer context.

## Roadmap

- Harden the LibreLinkUp data adapter for broader testing.
- Validate app-only best-effort background sync over 24-48 hours on real iPhone and Samsung devices.
- Add duplicate detection before writing multiple samples.
- Add encrypted local token storage after credential handling is reviewed.
- Replace draft artwork with final app icon and splash design if needed.
- Continue validating Apple Health / HealthKit write behavior on physical iPhone builds.
- Add automated smoke tests for permission state, sync status, and footer disclaimers.

## License

This repository currently contains a `LICENSE` file. Confirm the final license before public release, especially before
accepting outside contributions.
