# Store Metadata

## App Identity

| Field | Value |
| --- | --- |
| App name | Open Glucose Bridge Sync |
| Short display name | Open Glucose Bridge Sync |
| Version | 0.01 |
| Package version | 0.0.1 |
| Android package | `com.uniworldtechnologies.oneglucosebridgesync` |
| iOS bundle identifier | `com.uniworldtechnologies.oneglucosebridgesync` |
| Expo project | Configure per maintainer with `eas init` |
| Expo setup label | Expo setup complete |
| Company attribution | Uniworld Technologies Pvt. Ltd. |
| Website | https://www.uniworldtechnologies.com/ |
| Support contact | letstalk@uniworldtechnologies.com |

## Short Description

Open-source prototype for bridging glucose readings into Apple Health and Android Health Connect.

## Full Description

Open Glucose Bridge Sync is an open-source mobile prototype for moving glucose readings into mobile health platforms with explicit consent, clear disclaimers, and audit-friendly sync behavior.

The current live branch can connect to LibreLinkUp using community-researched unofficial API behavior, then write the current glucose reading into Apple Health on iPhone or Health Connect on Android after explicit platform health permission is granted. Pre-login preview values are only for UI testing.

This app is not a medical device, is not an emergency monitoring system, and must not be used for diagnosis, treatment, or dosing decisions. Abbott, Libre, LibreLink, and LibreLinkUp do not authorize, endorse, or support this app.

## Keywords

glucose, health connect, apple health, diabetes, libre, open source, health data, sync

## Category

Health & Fitness

## Review Notes

- The current build is a prototype with live LibreLinkUp login on the `live` branch.
- Pre-login preview values are only for UI testing and are clearly labeled.
- The first-run screen requires explicit acceptance of terms, privacy, and responsibility notices.
- Android writes blood glucose only after Health Connect read/write permission is granted.
- iOS writes blood glucose only after Apple HealthKit read/write permission is granted.

## Privacy Notes

- The current prototype stores the local first-run acceptance flag and, when the user opts in, LibreLinkUp credentials in platform-backed secure storage.
- Do not store Libre credentials, API tokens, or health readings in AsyncStorage.
- Live-data builds must continue to use platform-backed encrypted storage such as Android Keystore or iOS Keychain.
- Logs, screenshots, crash reports, and support exports must redact credentials, tokens, and health data.

## Asset Checklist

| Asset | File | Requirement | Status |
| --- | --- | --- | --- |
| App icon | `assets/icon.png` | 1024x1024 PNG, no alpha | Verified |
| Splash icon | `assets/splash-icon.png` | Centered brand mark | Verified |
| Android adaptive foreground | `assets/android-icon-foreground.png` | 512x512 PNG | Verified |
| Android adaptive background | `assets/android-icon-background.png` | 512x512 PNG | Verified |
| Android monochrome icon | `assets/android-icon-monochrome.png` | Monochrome adaptive icon | Verified |
| Favicon | `assets/favicon.png` | 48x48 PNG | Verified |
| Company logo | `assets/uniworld-logo.png` | Footer attribution logo | Verified |
