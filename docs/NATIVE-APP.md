# DAWG native apps (iOS and Android)

The DAWG Clothing storefront ships as native iOS and Android apps built with [Capacitor 9](https://capacitorjs.com/).
The website and the apps share one codebase (`src/`). The apps bundle the storefront locally, so they open
instantly and keep working offline, and they use native platform features where these help.

| Item | Value |
| --- | --- |
| App name | DAWG |
| Bundle ID / application ID | `com.dawgclothing.app` (permanent once published; change it in `capacitor.config.ts`, `android/app/build.gradle` and the Xcode project **before** the first store upload) |
| Deep-link scheme | `com.dawgclothing.app://` |
| Native projects | `android/` (Gradle, minSdk 26, target/compile SDK 37) and `ios/` (Xcode + Swift Package Manager, iOS 16+) |
| Web bundle for apps | `npm run build:native` → `dist-native/` (no Cloudflare plugin) |

## What the app adds on top of the website

- **Durable storage.** The bag and the last good public catalogue are mirrored to native Preferences (UserDefaults or SharedPreferences), so iOS WebView storage eviction can't empty a customer's bag. The Supabase session is stored there too.
- **Offline-first catalogue.** If the network is down, the app shows the cached catalogue and an offline banner. It refreshes automatically on reconnect. Staff and draft data is never cached on the device.
- **Auth that returns to the app.** Email confirmation and password-reset links use PKCE and the `com.dawgclothing.app://auth/callback` scheme. Opening one signs the user in inside the app, and a recovery link opens a *Choose a new password* dialog. The website gained the same password-update dialog.
- **In-app account deletion** (required by Apple and Google). This is the `supabase/functions/delete-account` Edge Function plus a *Delete my account* button on the Account page. Staff accounts and accounts with order history are refused with a clear message, because `orders.customer_id` is `ON DELETE RESTRICT` and those records must be kept.
- **Native polish:**
  - Edge-to-edge layout with safe-area insets: notch, Dynamic Island, Android gesture bar.
  - Status-bar icons switch between light (over the homepage hero) and dark (over paper pages).
  - The Android back button closes dialogs and menus, then goes back through pages, then backgrounds the app.
  - Haptic feedback on add-to-bag.
  - External links open in an in-app browser.
  - No zoom when a form field is focused.
  - Native keyboard resize.
  - Token refresh pauses in the background.
  - Branded launch screen and icons.
- **Self-hosted fonts.** DM Sans and Manrope are bundled through Fontsource instead of Google Fonts, so text renders correctly offline. Manrope was referenced in the CSS but never loaded before, so headings now render in the intended typeface on the website too.
- **Brand artwork.** The DAWG word art replaces the text wordmark in the header and footer, using a CSS mask so it follows the header colour. The wolf mark is the app icon.

## Brand assets

- `assets/brand/source-wolf.jpg` and `assets/brand/source-wordmark.png` are the original artwork.
- `assets/brand/wolf-mark.png` and `assets/brand/dawg-wordmark.png` are cleaned, transparent versions of that artwork.
- `npm run assets:generate` (Python 3 + Pillow) regenerates all of these from those files:
  - Android launcher, round and adaptive icons
  - Android splash screens, including the Android 12+ system splash
  - iOS AppIcon and launch image
  - Web favicon, apple-touch-icon and PWA icons

  Replace the source artwork with higher-resolution or vector originals when available, then re-run it. The wolf source is only ~340 px, so the icon is an upscaled trace.

## One-time setup before testing on devices

1. **Supabase Auth redirect URLs.** In the Supabase dashboard, under Authentication → URL Configuration → Redirect URLs, add:
   - `com.dawgclothing.app://auth/callback`
   - `com.dawgclothing.app://**`

   Without these, confirmation and reset emails won't return to the app.
2. **Deploy the account-deletion function:** `supabase functions deploy delete-account` (Supabase CLI, linked to the DAWG project). Until it is deployed, the delete button shows an error.
3. **Build-time config.** Create `.env.local` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the same browser-safe values Cloudflare uses). These are baked into the app bundle. Never put a service-role key here.

## Local development

Requirements: Node.js 24+ (Capacitor CLI 9), Android Studio with JDK 21 for Android, and macOS with Xcode 26+ for iOS.

```bash
npm install
npm run android      # build web → sync → open Android Studio
npm run ios          # build web → sync → open Xcode
npm run android:run  # build, sync and run on a connected device/emulator
npm run ios:run
```

After changing anything in `src/`, run `npm run cap:sync` (or one of the commands above) so the native projects get the new bundle.

## CI

`.github/workflows/native-apps.yml` builds an **Android debug APK** and an **unsigned iOS Simulator build** on every push to `main`, `claude/**` and `feature/**` branches, and on pull requests. Both builds are uploaded as workflow artifacts. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as repository secrets so these test builds connect to the store.

## Releasing to the stores (not yet done)

- **Android.** Create an upload keystore, configure `signingConfigs` (keep the keystore out of git), bump `versionCode`/`versionName` in `android/app/build.gradle`, and run `./gradlew bundleRelease`. Upload the `.aab` to Google Play Console, then complete the Data safety form (email, name, auth tokens; no payment data).
- **iOS.** Set the signing team in Xcode, bump the version/build, archive, and upload to App Store Connect. Complete the App Privacy questionnaire and provide a demo account for review.
- **Review risks to address first:**
  - Apple 4.2 (minimum functionality): the store needs real products and photography. An empty "catalogue in preparation" app is likely to be rejected.
  - Live checkout: none exists yet (see the README). Physical goods may use an external payment provider (not Apple/Google in-app purchase) when it is added.
  - Privacy policy and support URLs are required by both stores.
- **Optional later:**
  - Universal Links / Android App Links on the production domain, so `https://…` product links open the app.
  - Push notifications for order updates (needs Firebase/APNs).
  - Native share sheet for products.
