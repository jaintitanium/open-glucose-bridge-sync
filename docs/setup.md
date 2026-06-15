# Setup Guide

This guide is written for a clean open-source checkout. Do not commit personal credentials, store API keys, screenshots,
logs, generated native folders, or local machine paths.

## Prerequisites

- Node.js LTS
- npm
- Expo CLI through `npx`
- Android Studio with Android SDK for Android builds
- JDK 17 for local Android release builds
- Xcode and Apple Developer access for iOS builds
- Physical Android or iPhone device for Health Connect / Apple Health testing

## Install

```powershell
npm install
```

## Validate

```powershell
npm run typecheck
npm test -- --runInBand
```

## Development

```powershell
npx expo start
```

Expo Go is not enough for native HealthKit, Health Connect, SecureStore, and background task validation. Use a development
build or EAS/TestFlight build for real device testing.

## Android Local Build

Generate native Android files locally:

```powershell
npx expo prebuild --platform android
```

Build release APK:

```powershell
$env:NODE_ENV='production'
.\android\gradlew.bat -p .\android assembleRelease
```

Install on a connected Android device:

```powershell
adb install -r .\android\app\build\outputs\apk\release\app-release.apk
```

## Expo / EAS Setup

This repository does not commit a bound Expo project id, Expo owner, Expo token, App Store Connect API key, or Google Play
service account key.

Create or link your own Expo project:

```powershell
npx eas-cli login
npx eas-cli init
```

EAS may update `app.json` with your project id and update URL. Treat that as local/release metadata unless the repository
maintainers explicitly choose to publish the official Expo project binding.

## iOS TestFlight

Required Apple capability:

- HealthKit

Required health access:

- Read blood glucose
- Write blood glucose

Build:

```powershell
npx eas-cli build --platform ios --profile production
```

Submit with organization-owned credentials configured in EAS, or pass submission settings through the CLI. Do not commit
`.p8` files, API key paths, issuer IDs, key IDs, or personal Apple account metadata.

```powershell
npx eas-cli submit --platform ios --latest --asc-app-id <APP_STORE_CONNECT_APP_ID>
```

## Google Play Internal Testing

Build an Android App Bundle:

```powershell
npx eas-cli build --platform android --profile playStore
```

Submit only after configuring a Google Play service account outside the repository:

```powershell
npx eas-cli submit --platform android --latest
```

## Secret Handling Rules

- Never commit LibreLinkUp credentials.
- Never commit Expo tokens.
- Never commit Apple `.p8`, `.p12`, `.mobileprovision`, key IDs, issuer IDs, or private certificate data.
- Never commit Google Play service account JSON files.
- Never commit screenshots or XML dumps that may show private health data.
- Keep generated `android/` and `ios/` folders out of Git unless the project intentionally moves away from Expo prebuild.
- Store runtime LibreLinkUp credentials only through platform-backed secure storage.

## Open-Source Publishing Checklist

- Run `npm run typecheck`.
- Run `npm test -- --runInBand`.
- Run a secret scan over tracked files.
- Confirm `git remote -v` points to the intended organization repository.
- Publish from a clean history that does not contain personal emails, API key paths, previous credentials, or generated test artifacts.
