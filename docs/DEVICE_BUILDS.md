# Personal-device builds

Hoppin uses Expo SDK 58 and Node 24. Native projects are generated from source. The personal variant uses separate application identifiers and the display name Hoppin Dev; it is for sideloading, not store publication.

```sh
npm ci
HOPPIN_PERSONAL_BUILD=1 npx expo prebuild --no-install
```

For live-data testing, configure the public client settings from `.env.example` in an ignored `.env.local`. Never expose service-role credentials or private server API keys to the client. An unconfigured checkout uses local demonstration data. Keep automated writes confined to a disposable test backend.

## iOS

Install a compatible Xcode and CocoaPods, connect and trust the device, and enable Developer Mode. Open the generated HoppinDev workspace, select the Personal Team in Signing & Capabilities, select the device and run. A free personal provisioning profile expires after seven days. Sign with the same team when updating a device to preserve its installed app data.

## Android

Install a compatible Android SDK and Java. To build an ARM64 personal installer:

```sh
cd android
./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
```

Use the same local signing key and application ID for in-place updates. A generated debug-signed APK is only suitable for local personal testing. Back up the signing key privately; never commit keystores, passwords or signed APKs. Verify the certificate and signature with apksigner before distribution. Keep one current installer for personal distribution. A native Android Maps key is optional; do not reuse the web key.

## Verification

Run `npx tsc --noEmit`, `npm test`, `npm run vercel-build`, and the local database tests for migrations. Use existing generic iPhone and foldable simulators, and Android compact and expanded emulators; do not create project-specific simulators. Check light/dark themes, sign-in/cancel, navigation, category filtering, stamp creation and post-save celebration, and folding/unfolding. The `qa/` directory contains offline browser and native test harnesses. Generated screenshots, native projects and signing material stay local.
