# iOS build without a Mac or a paid Apple account

Ondarco is an Expo (React Native) app, so iOS uses Expo's own native build, not a WebView wrapper. GitHub Actions builds an **unsigned Release IPA** for physical iPhones on a GitHub-hosted Mac. You download it on Windows and sign it with your **free Apple ID** through Sideloadly (or AltStore / SideStore). No certificates, provisioning profiles or Apple credentials ever go to GitHub.

## How it works

| Step | Where | What happens |
| --- | --- | --- |
| 1 | [.github/workflows/build-ios.yml](.github/workflows/build-ios.yml) | Manual run on `macos-26-intel` (default) or `macos-26` (Apple Silicon, chosen in the run form) with the image's default stable Xcode, Node 24 and `npm ci` (which also applies [patches/expo-audio+58.0.12.patch](patches/expo-audio+58.0.12.patch)). Lint, typecheck and unit tests run first, on Linux: the Mac only starts if they pass. |
| 2 | [scripts/build-unsigned-ipa.sh](scripts/build-unsigned-ipa.sh) | `expo prebuild --platform ios` generates `ios/` from [app.json](app.json), the config plugins and the native modules in [modules/](modules). `ios/` is generated every time and never committed. |
| 3 | same | Entitlements audit, `pod install`, workspace and scheme detection. |
| 4 | same | `xcodebuild` Release for `generic/platform=iOS`, `ARCHS=arm64`, with `CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY=""`. Hermes bytecode and assets are embedded (`main.jsbundle`), so no Metro server is needed. |
| 5 | same | `Payload/Ondarco.app` → `Ondarco-<version>-unsigned.ipa`. Then it checks: executable and `Info.plist` present, arm64 only, iOS **device** platform (not simulator), JS bundle embedded, every framework has an arm64 slice, and no signature. |
| 6 | workflow | Uploaded as an Actions artifact (kept 7 days). It can also go to a GitHub Release. |

The iOS features come from the app's existing native stack, which works the same on iPhone:

- **Background audio and the locked screen**: `UIBackgroundModes: audio` from the `expo-audio` plugin (`enableBackgroundPlayback`). The audio session is `playsInSilentMode`, `shouldPlayInBackground`, `interruptionMode: doNotMix` ([src/playback/usePlayback.js](src/playback/usePlayback.js)).
- **Lock screen and Control Center**: native `MPNowPlayingInfoCenter` / `MPRemoteCommandCenter` through `expo-audio` (`setActiveForLockScreen`, `updateLockScreenMetadata`) shows the artwork, title, artist, position, play/pause and ±10 s. Next and previous come from the expo-audio patch, which forwards them to the app's own queue (this includes AirPods and car controls).
- **Dynamic Island**: iOS draws it all, as for any music app: empty while Ondarco is on screen, the window flying into it on the way out and coming out of it on the way back. For that iOS must recognise the app that plays as the one on screen, which can fail when the signature carries another identifier than the app. `NowPlayingOwner`, in the expo-audio patch, names the installed app as the owner of the music, with a private call of iOS that only an app outside the App Store can use. If the song still stays in the island over the open app, **Ajustes → Reproducción → Vaciar la isla a mano** keeps it out while the app is open; the window then closes into its icon.
- **Interruptions** (calls, Siri, other apps' videos): the music stops and goes on by itself when the other app gives the sound back, unless it was already paused, the sleep timer came or the headphones went away meanwhile. It is in the expo-audio patch, because expo-audio only did so when it could still see the player running. After a pause the audio session stays active, so the song keeps its place in the island and on the lock screen for as long as iOS leaves it there. Bluetooth, AirPods and AirPlay go through the system route. The in-app output picker is a native `AVRoutePickerView` ([modules/folio-audio-route/ios](modules/folio-audio-route/ios)). The same module tells the app what the music sounds through, for the button's icon, and lets its volume bar move the iPhone's volume and follow its buttons.
- **UI**: safe areas, Dynamic Island and the home indicator (`react-native-safe-area-context`), Liquid Glass on iOS 26+, light/dark mode, haptics (`expo-haptics`), keyboard avoidance, 120 Hz ProMotion (`CADisableMinimumFrameDurationOnPhone`), and the native splash screen and icons (light, dark and tinted) from `assets/branding`.
- **Storage**: SQLite (favorites, playlists, history, statistics) and AsyncStorage live in the app container and survive re-signing.
- **Security**: App Transport Security stays on (no arbitrary loads), so streams and APIs must be HTTPS. The app has **no entitlements** at all.

## 1. (Optional) add the MusicBrainz contact as a repository secret

YouTube Music needs no key: search, the catalog, MusicBrainz matching and the audio all use its internal API. The only build-time value is optional. Add it under **GitHub → repo → Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Purpose |
| --- | --- |
| `EXPO_PUBLIC_MUSICBRAINZ_CONTACT` | Optional contact sent to MusicBrainz |

It ends up inside the app bundle, as it does in any local build. If it is missing, the build still succeeds and the run shows a notice.

## 2. Run the build

1. Open the repository on GitHub → **Actions** → **Build iOS (unsigned IPA)** → **Run workflow**.
2. Keep `main`. Leave **Run lint, typecheck and unit tests** ticked. Tick **Also attach the IPA to a GitHub Release** if you want a plain download link instead of a ZIP behind GitHub sign-in.
3. **Run workflow**. A build takes about 15 minutes (the first one took 14), and the result is a ~42 MB IPA.

If the [GitHub CLI](https://cli.github.com/) is installed, `npm run ios:ipa:remote` does the same thing.

Always start a **new** run from **Run workflow**. **Re-run jobs** repeats an old run with its old workflow and options.

### If GitHub has no Mac free

When **Unsigned IPA** stays queued and after 15 minutes fails with "The job was not acquired by Runner", GitHub gave it no Mac, and nothing in the project can change that. Run the workflow again later, with the other Mac in the run form, or build on [Codemagic](https://codemagic.io/) instead. Personal accounts there get 250 free minutes a month on Apple Silicon Macs:

1. Sign in to Codemagic with GitHub and add this repository.
2. Codemagic reads [codemagic.yaml](codemagic.yaml): start the **iOS unsigned IPA** workflow on `main`.
3. Download the `.ipa` from the finished build's **Artifacts** and install it as in step 4.

### Without GitHub: Expo's Macs

[EAS Build](https://docs.expo.dev/build/introduction/) takes the project straight from this computer, uncommitted changes included. The free plan has 15 iOS builds a month, a low-priority queue and a limit of 45 minutes per build. It needs an [Expo account](https://expo.dev/signup), but no Apple one: [eas.json](eas.json) asks for no credentials, and [.eas/build/unsigned-ipa.yml](.eas/build/unsigned-ipa.yml) runs the same script as the other two.

1. Once: `npx eas-cli@latest login`, then `npx eas-cli@latest init`, which creates the project in the account and writes its id into [app.json](app.json).
2. `npm run lint`, `npm run typecheck` and `npm test`: this route doesn't run them.
3. `npm run ios:ipa:eas`. It prints the address of the build, where the `.ipa` can be downloaded when it finishes.

## 3. Download the IPA

- **Artifact**: open the finished run → **Artifacts** → `Ondarco-<version>-unsigned`. The version is the one written in `app.json`, and no build changes it: the run number only goes inside the app, as its build number. GitHub delivers it as a `.zip`; extract it to get the `.ipa`.
- **Release** (if you ticked it): **Releases** → `ios-build-<run>` → download the `.ipa` directly.

## 4. Install on your iPhone with Sideloadly (Windows)

One-time setup:

1. Install **iTunes** and **iCloud** from Apple's website. Use the **non-Microsoft-Store** installers that Sideloadly links to, because the Store versions don't expose the device services it needs.
2. Install **Sideloadly** from [sideloadly.io](https://sideloadly.io/).
3. Connect the iPhone by USB, unlock it and tap **Trust This Computer**.

Install:

1. Drag the `.ipa` onto Sideloadly. Select your iPhone and enter your **Apple ID**. A secondary Apple ID used only for sideloading is a good idea. Sideloadly sends the credentials to Apple only, and nothing goes to GitHub.
2. Leave **Advanced options → Change bundle ID** unticked, so updates replace the same app.
3. Click **Start**. Enter the 2FA code if asked.
4. On the iPhone: **Settings → General → VPN & Device Management** → your Apple ID → **Trust**.

### Enable Developer Mode (iOS 16 and later)

After the first sideload, iOS asks for Developer Mode before the app will open:

1. **Settings → Privacy & Security → Developer Mode** → on. The option appears once a sideloaded app is installed or the phone has been connected to a computer that sideloads.
2. The iPhone restarts. After unlocking, tap **Turn On** and enter your passcode.

### AltStore Classic / SideStore

- **AltStore Classic**: install AltServer for Windows (it also needs iTunes and iCloud), install AltStore on the phone, then open the `.ipa` in AltStore (**My Apps → +**). AltStore appends your team ID to the bundle ID. That doesn't affect the app (see the note on API keys above), but keep using the same tool for updates.
- **SideStore**: after its one-time pairing setup, it signs and refreshes on the device with its VPN app. Use **My Apps → +** with the `.ipa`.

## 5. Renew every 7 days

Apps signed with a free Apple ID expire after **7 days** and then won't open. Your data stays on the phone until you delete the app. To renew:

- **Sideloadly**: install the same IPA again with the same Apple ID (steps above). It installs over the existing app. Optional: enable Sideloadly's **automatic refresh** so it re-signs over Wi-Fi while the PC is on.
- **AltStore / SideStore**: **My Apps → Refresh All**. AltStore also refreshes in the background when AltServer is running on the same Wi-Fi.

## 6. Update without losing data

Your library (SQLite, settings, imported files) lives in the app's container. It survives an update as long as iOS sees the **same app**:

- Install the new IPA **over** the existing app with the **same Apple ID** and the **same bundle ID** (`fm.folio.listener`; don't tick "Change bundle ID").
- **Don't delete** the app first, even if it has expired. An expired app keeps its data.
- Changing Apple ID or tool can change the bundle ID, which installs a second, empty copy of the app.

## Free Apple ID limits

| Limit | Value |
| --- | --- |
| Signature validity | 7 days |
| Sideloaded apps active at once | 3 per device |
| New App IDs | 10 per 7 days |
| Push notifications (APNs), iCloud, App Groups, Associated Domains, Sign in with Apple, HealthKit, etc. | Not available |

Ondarco uses **none** of the restricted capabilities: its entitlements file is empty, and the build warns if a future change adds one. Background audio is a plain `UIBackgroundModes` value, not an entitlement, so it works with a free Apple ID.

## GitHub Actions usage

- **Public repository** (this one today): standard GitHub-hosted runners, macOS included, are **free with no minute limit**.
- **Private repository**: every minute draws from the usage included in the account's plan, and a Mac costs ten times what Linux does. The Free plan includes $12 a month and a Mac is $0.062 a minute: about 190 minutes, or 12 builds of 15 minutes. When it runs out, jobs don't start until the next month unless the account has a payment method and a budget. See **your avatar → Settings → Billing and licensing**.
- Artifacts and logs are kept for 7 days, as they count toward the account's storage. A new run on the same branch cancels a running one.

## Known iOS limitations

- **YouTube video fallback**: when YouTube doesn't deliver audio for a track, the app opens YouTube's video player (WebView) instead. That mode needs the app in the foreground. iOS pauses it when you lock the screen or switch apps. Everything that plays through native audio (YouTube audio, Audius, radio, local files) keeps playing in the background.
- **Titles on other devices**: with **Vaciar la isla a mano** on, an Apple Watch or a car's Bluetooth radio may not show the title while Ondarco is on screen. CarPlay always gets it.
- The YouTube audio extraction is for personal use only, as the README says. Don't redistribute the IPA.
- HTTP-only (non-HTTPS) radio streams are filtered out by the app and would be blocked by App Transport Security anyway.
- Minimum iOS 16.4 (Expo SDK 58). Liquid Glass needs iOS 26, and earlier versions use the built-in imitation.
- The IPA is **unsigned**: it can't be installed until Sideloadly, AltStore or SideStore signs it. No tool can avoid the 7-day free-account expiry, and this project doesn't try to bypass code signing.

## Building on a Mac (optional)

```bash
npm ci
npm run ios:ipa            # same script as CI → build/ios/Ondarco-<version>-unsigned.ipa
npm run ios:prebuild       # just regenerate ios/ (e.g. to open it in Xcode)
```

This needs Xcode 26.4+ (GitHub's Macs and Codemagic build with 26.6) and CocoaPods.

## Troubleshooting

### Build (GitHub Actions)

| Symptom | Fix |
| --- | --- |
| No step runs: "The job was not started because recent account payments have failed or your spending limit needs to be increased" | The usage included for private repositories ran out (see above). Wait for the next month, add a payment method and a budget, make the repository public, or build on Codemagic (section 2). |
| No step runs: "The job was not acquired by Runner" | GitHub has no Mac free: choose the other one in the run form, or see section 2. |
| Fails at **Lint, typecheck and test** | Run `npm run lint`, `npm run typecheck` and `npm test` locally and fix the issue. To skip the checks for one build, untick the option. |
| `patch-package` error during `npm ci` | `expo-audio` was updated and the patch no longer applies. Pin `expo-audio` back to `~58.0.12` or regenerate the patch (`npx patch-package expo-audio`). |
| `pod install` fails | Usually a transient CDN error, so re-run the job. If it persists, delete the cache under **Actions → Caches** and re-run. |
| `xcodebuild failed` | The first compiler errors are on the run's **Summary** page. The full log is in the `xcodebuild-log-<run>` artifact. Swift or Xcode-version errors after a runner image update: pin Xcode by adding `sudo xcode-select -s /Applications/Xcode_26.6.app` before the build step. |
| `main.jsbundle is not embedded` | The JS bundling phase failed. Search the log for `Bundle React Native code and images`. |
| App opens but YouTube search is empty | YouTube is limiting requests from this network, or changed its internal API: update the client version in `src/services/youtubeMusic.js`. |

### Install (Sideloadly / iPhone)

| Symptom | Fix |
| --- | --- |
| Sideloadly doesn't see the iPhone | Reinstall iTunes from Apple's website (not the Microsoft Store), use a data cable, unlock the phone and tap **Trust**. |
| "Your maximum App ID limit has been reached" | Free accounts get 10 new App IDs per 7 days. Wait, or reuse the same bundle ID (don't tick "Change bundle ID"). |
| "Maximum number of apps for free development profiles" | Only 3 sideloaded apps can be active. Remove another sideloaded app. |
| "Untrusted Developer" | **Settings → General → VPN & Device Management → Trust**. |
| "Developer Mode required" / app won't open after install | Enable Developer Mode (section 4). |
| App suddenly won't open after a week | The signature expired. Re-install over it (section 5); your data is kept. |
| Login/2FA errors in Sideloadly | Sign in to the Apple ID once at appleid.apple.com, make sure 2FA works, update Sideloadly, and retry. |
