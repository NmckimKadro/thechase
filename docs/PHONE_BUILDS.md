# Playing on a phone

Three ways to get The Chase onto a phone, from quickest to most native.

## 1. Same Wi-Fi, no setup

```bash
npm run dev
```

Vite prints a `Network:` address such as `http://192.168.1.20:5173/`. Open it on your phone (on the same Wi-Fi) and turn the phone sideways.

## 2. Preview builds on Vercel (one-time setup, about 2 minutes)

Every branch and pull request gets its own link you can open on any phone.

1. Sign in at [vercel.com](https://vercel.com) with GitHub.
2. Choose **Add New… → Project** and import `NmckimKadro/thechase`.
3. Keep the detected settings (`vercel.json` sets Vite, `npm run build` and `dist/`) and choose **Deploy**.

From then on, Vercel comments a preview link on every pull request, and `main` deploys to the production link.

### Install it as an app

The game is an installable web app: once it's on your home screen it opens full screen in landscape, with no browser bars, and plays offline.

- **iPhone (Safari):** open the production link, tap **Share → Add to Home Screen**. Launch it from the new icon.
- **Android (Chrome):** open the link, tap **⋮ → Install app** (or **Add to Home screen**).

Updates arrive on their own: after a new deploy, the next launch loads the latest build. Played in a normal browser tab on a phone, the game goes full screen when you press **Roll to green**.

## 3. Native app with Capacitor

The `android/` and `ios/` projects wrap the web build. They're locked to landscape and hide the status bar.

**Android** (needs [Android Studio](https://developer.android.com/studio)):

```bash
npm run cap:android   # builds the web app, syncs it, opens Android Studio
```

Turn on Developer options and USB debugging on the phone, plug it in, and press **Run** in Android Studio.

**iPhone** (needs a Mac with Xcode):

```bash
npm run cap:ios       # builds the web app, syncs it, opens Xcode
```

In Xcode, pick the **App** target, set **Signing & Capabilities → Team** to your Apple ID (a free account works for your own phone), plug in the phone and press **Run**. On the phone, trust the developer under **Settings → General → VPN & Device Management**.

The native apps use the game's own icon (the #88 from behind) and a dark splash screen with the name. Both are drawn by `node tools/make-native-assets.cjs`, from the same art as the web icons. They run full screen: `SystemBars` in `capacitor.config.ts` hides the status and navigation bars, and lays the page out edge to edge with the notch and home indicator passed to the CSS safe areas.

After changing game code, run `npm run cap:sync` (or the `cap:android` / `cap:ios` scripts again) to copy the new build into the native projects.

## What to check on the phones (Phase 0 exit check)

- Touch lag: steering, Gas and Brake feel instant.
- The game holds 60 fps with 10 cars on the Android phone.
- Safe areas: nothing hides under the notch or the home indicator.
- Audio unlocking (once audio exists in Phase 1).
