# TWA (Trusted Web Activity) — Play Store Build Guide

Generate a Play-Store-ready Android APK/AAB from the deployed Flavor PWA using **Bubblewrap**.

## Prerequisites
- Node.js 18+
- JDK 17 (`brew install --cask temurin@17` or `sudo apt install openjdk-17-jdk`)
- Android SDK (Bubblewrap installs it on first run)
- A **published & HTTPS** Flavor URL (e.g. `https://your-domain.com` or `https://table-tray-joy.lovable.app`)

## 1. Install Bubblewrap

```bash
npm i -g @bubblewrap/cli
```

## 2. Initialize the project (one-time)

```bash
mkdir flavor-twa && cd flavor-twa
bubblewrap init --manifest=https://YOUR-DOMAIN.com/manifest.webmanifest
```

Answer prompts:
- **Domain**: `your-domain.com`
- **Package ID**: `app.flavor.twa` (must match `public/.well-known/assetlinks.json`)
- **App name**: `Flavor`
- **Theme color**: `#D6246E`
- **Background**: `#FFFFFF`
- **Display mode**: `standalone`
- **Orientation**: `portrait`
- **Signing key**: let Bubblewrap generate one — **keep `android.keystore` + password safe**, you need them for every future update.

## 3. Build the APK / AAB

```bash
bubblewrap build
```

Outputs:
- `app-release-signed.apk` — sideload test
- `app-release-bundle.aab` — upload to Play Console

## 4. Get the SHA-256 fingerprint and update `assetlinks.json`

After uploading the AAB to Play Console:
1. **Play Console → Setup → App Integrity → App signing** → copy the **SHA-256 certificate fingerprint**.
2. Open `public/.well-known/assetlinks.json` in this repo.
3. Replace `REPLACE_WITH_YOUR_APP_SIGNING_SHA256_FINGERPRINT_FROM_PLAY_CONSOLE` with that fingerprint (uppercase, colon-separated).
4. **Re-deploy the web app** so `https://YOUR-DOMAIN.com/.well-known/assetlinks.json` returns the new value.

Verify:
```bash
curl https://YOUR-DOMAIN.com/.well-known/assetlinks.json
```

Without a valid fingerprint match, the TWA shows a URL bar instead of full-screen — that's the #1 mistake.

## 5. Local test

```bash
bubblewrap install   # installs on a connected Android device/emulator
```

## 6. Submit to Play Store

Upload `app-release-bundle.aab`, fill listing, submit for review.

## Updates later

Each web app deploy is **instant** — TWA always loads the latest. You only rebuild the AAB when you bump the **Android version code** (e.g. for a new icon, splash, or permission). To bump:

```bash
bubblewrap update
bubblewrap build
```

## iOS

iOS has no TWA equivalent. Use the existing PWA install prompt (`InstallAppBanner.tsx`) — iOS users get **Add to Home Screen** via Safari Share menu, and the manifest produces a near-native experience.
