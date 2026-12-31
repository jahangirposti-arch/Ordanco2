# Ondarco · engineering audit

29 December 2026 · on `main`, from `5208b86`. Section K is a second pass, on speed and design, made after the rest. Section P, of 31 December, is the last one: an Android SDK was there by then, and it says what of the earlier sections is no longer so.

**In short.** The app was in good condition: lint, types and all 541 tests passed before any change. The audit still found real faults, mostly in playback with the Android screen off, the keyboard on Windows, the private session and local files. They are fixed and have tests. Windows was run and tested for real. **iOS, iPadOS and Android were not**: this computer has no Android SDK and no Mac, so there only the shared logic and the JavaScript bundles are proven.

## How things were checked

| Mark | Meaning |
| --- | --- |
| **Verified** | Used in the real app during this audit |
| **Tests** | Covered by automated tests, not used by hand on that platform |
| **Not verified** | The code is there; nobody ran it in this audit |
| **N/A** | Does not exist on that platform, on purpose |

## A. Project overview

One Expo app (SDK 58.1.5, React Native 0.88.2, React 19.3.0, Reanimated 4.7.1, expo-audio 58.0.12 with a patch) in JavaScript with JSDoc types. Phones and tablets run it natively. Windows runs the same code inside Electron 45.8.2 (`desktop/`), where `desktop/bridge` stands in for the native modules. The `web` platform in the configuration exists only for that window: there is no website and no macOS version, and none was added.

- **Audio**: two players that swap roles, needed for preloading and crossfade. It was already so.
- **Data**: SQLite for the library, AsyncStorage for the playback session. No accounts, no server of its own.
- **Sources**: YouTube Music, Audius, Radio Browser, Deezer, MusicBrainz, LRCLIB, local files.

## B. Feature inventory

Windows is what was run. For phones, "Tests" means that the logic they share is tested.

| Feature | Where | Windows | iOS · iPadOS · Android |
| --- | --- | --- | --- |
| Home, moods, "Tu onda", "Hecho para ti" | `src/screens/DiscoverScreen.js`, `src/library/wave.js` | Verified | Tests |
| Search in the catalogues | `src/screens/SearchScreen.js`, `src/services/youtubeMusic.js` | Verified | Tests |
| Streaming of songs | `src/services/youtubeAudio.js` | Verified | Tests |
| Live radio | `src/catalog/providers/radio.js` | Verified | Tests |
| Local files (FLAC, M4A, MP3, WAV) | `src/library/musicFiles.js`, `audioTags.js` | Verified | Tests |
| Local files (AAC) | same | Tests | Tests |
| Queue, shuffle, repeat | `src/playback/playbackQueue.js` | Queue verified, the rest Tests | Tests |
| Crossfade and preloading | `src/playback/usePlayback.js` | Verified, also with the window hidden | Tests |
| Sleep timer | same | Tests | Tests |
| Lyrics (synced and plain) | `src/services/syncedLyrics.js` | Source answers; no song with lyrics was opened | Tests |
| Private session | `src/library/listeningLibrary.js` | Verified against the stored data | Tests |
| History, statistics, profile | `src/screens/ProfileScreen.js` | Profile verified, the rest Tests | Tests |
| Playlists, folders, drawn covers, import | `src/library/`, `src/services/playlistImport.js` | Tests | Tests |
| Backup and restore | `src/library/libraryBackup.js` | Tests | Tests |
| Sync between PC and phone | `src/sync`, `desktop/main/sync.js` | Tests | Tests |
| Themes, reduced motion | `src/theme/tokens.js` | Verified | Tests for contrast |
| Keyboard shortcuts, media session | `src/app/shortcuts.js`, `useDesktop.js` | Verified | N/A |
| Music goes on with the window closed | `desktop/main/index.js` | Verified | N/A |
| Floating record, room mode, installer | `desktop/` | Not verified (some Tests) | N/A |
| Lock screen controls, background audio | `patches/expo-audio+58.0.12.patch` | N/A | Not verified |
| Liquid Glass, dock, gestures | `src/components/LiquidGlass.jsx`, `src/app/FoldingDock.js` | Narrow window looked at | Not verified (some Tests) |
| Car and nightstand modes (one since section P) | `src/playback/StandMode.js` | Not verified | Not verified |

**Not implemented, and documented as such**: equaliser, home-screen Live Activity, browsing from Android Auto, song names on live radio. The README explains why for each.

## C. What was wrong and is fixed

| Severity | Fault | Fix |
| --- | --- | --- |
| High | **Android, screen off:** the system stops the app's timers, so fades, the sleep timer and load time-outs stalled half way | `src/services/steadyTimer.js`: overdue timers run with each report of the player |
| High | **Pause or skip during a crossfade** could leave the wrong player sounding or the wrong volume | `usePlayback.js`; confirmed with the real players |
| High | **Private session leaked** into the saved queue, the history and the names it keeps | Nothing heard in private is written |
| High | **Windows:** a database command could write a file anywhere the user can | `desktop/main/database.js` denies it |
| High | **Windows:** a public address could redirect the app to a device in the home network | Blocked before the request leaves |
| Medium | **Windows:** the installed engine could be launched to run someone else's code | Switches closed in `desktop/brand.mjs` |
| Medium | **Windows keyboard:** Tab went through dozens of invisible controls of the hidden pages | `desktop/bridge/domProps.js`; going back also returns to the card you came from |
| Medium | **Windows keyboard:** no slider could be used without a mouse | Arrows move them; the timeline moves 10 s |
| Medium | **Local files:** FLAC, M4A and WAV showed no title, artist, album or cover; the same file could be added twice | `src/library/audioTags.js`, duplicate check in `musicFiles.js` |
| Medium | A damaged backup or sync could bring in malformed details | Cleaned on the way in |
| Medium | Streams on Windows gave up or repeated data after an empty answer | `desktop/main/requests.js` |
| Low | A page that breaks on Windows was reloaded without pause | Waits longer each time |
| Low | Known weakness in `node-forge` | 1.4.5 → 1.6.0 |
| Low | On dark themes in Windows, the knob of a switch that is on could not be seen | Takes the colour of the type |
| Low | "Descubrimiento" cut mid-word, country names in English in the player, included songs without duration | Fixed |

**Added:** a fifth theme, **Plata** (black and silver). The brief asked for black and silver, and also not to compromise Ondarco's identity, which is teal and cream. So teal stays the default and silver is a choice.

## D. Security: what remains

| Risk | Level | Why it was left |
| --- | --- | --- |
| Song audio from YouTube is obtained by imitating YouTube's own apps, which its terms do not allow | **High, legal** | Already there and central to the app. Removing it needs the owner's decision; it was neither removed nor extended. The app cannot go to a store like this |
| ~~The key that pairs PC and phone is stored unencrypted on both~~ | ~~Medium~~ | Done in section P: each key is in the safe of its system |
| Android allows unencrypted traffic to any address (needed by the sync at home) | Medium | Limiting it to the home network needs a native build to test |
| The sync accepts up to 48 MB per connection before checking the key | Low | Only reachable from the home network, with sync on |
| The Windows installer is not signed | Low | Needs a paid certificate |
| Three moderate `npm audit` notices, in a build tool of Expo | Low | The only fix offered is a breaking downgrade. The Windows app has none |
| Caches of links and covers can keep traces of a private session | Low | They hold no history; now said in the README |

No credentials were found in the code. The Windows page runs isolated, with a strict content policy and one narrow bridge to the system.

## E. Code quality

Consistent and well commented; services and logic are kept apart from the screens. The state of the player lives in one place.

- `Listener.js` (~1,500 lines) and `usePlayback.js` (~1,450) are large. They were not split: it would have been a wide, risky change without a phone to test on.
- One circle of imports among six library files (recommendations, statistics and playlist pictures). Harmless today.
- `src/catalog/useMusicBrainzDiscovery.js` is not used by anything. Left in place, as nothing may be deleted without permission.
- The README described an old coral design; it now matches the app.

## F. Performance

Measured on Windows, on this computer, with a small library. There is no earlier measurement to compare with, so no improvement is claimed.

| Measure | Result |
| --- | --- |
| First paint after a reload | 0.35 s |
| Scrolling Home, 200 frames | 6.9 ms typical, 17.6 ms worst, none slow |
| Song from search to sound | 2.9 s (one try) |
| Live radio to sound | 6.0 s (one try) |
| Memory of the page · of the whole app | 62 MB · 668 MB in 5 processes |
| Mobile bundles | 6.6 MB each |

Start-up, scrolling, battery and memory on phones: **not measured**.

## G. Interface and accessibility

Checked in the real window at 1600, 900 and 420 points wide; light, dark, AMOLED and silver; player, queue, lyrics panel, library, search, radio, profile and settings. Text contrast is tested in all four palettes at 4.5:1 or more. Every control has a role, and reduced motion leaves nothing moving. **Not checked:** VoiceOver, TalkBack, Narrator, and very large text on a phone.

## H. Tests

| Check | Before | After |
| --- | --- | --- |
| Tests | 541 pass | **579 pass** |
| Lint | 0 errors, 1 warning | 0 and 0 |
| Types (selected files) | pass | pass |
| Expo versions | up to date | up to date |
| Windows build | — | completes |
| Android and iOS JavaScript bundles | — | complete |
| Installable Android or iOS app | — | **not built** |

The tests load 155 of 394 source files, about 37% of the lines; 93% of the lines in those files run. Services and logic are well covered. Screens are not (2 of 21 files).

During the live run MusicBrainz answered "currently busy" twice and later worked; the search still gave results from the other sources.

## I. Platform readiness

| Area | Score | Why |
| --- | --- | --- |
| Windows | 86 | Run and tested for real. Not signed; installer not run in this audit |
| Android | 60 | Logic tested, bundle completes. The screen-off fix, which matters most here, has not been on a phone |
| iOS | 56 | Same, and nothing native could be built |
| iPadOS | 52 | Same as iOS; its layout was not seen |
| Security | 76 | Windows is solid now. The pairing key and Android's open traffic remain |
| Performance | 78 | Good on Windows; phones not measured |
| Code quality | 83 | Consistent; two very large files |
| Architecture | 82 | Sound; one circle of imports |
| Playback reliability | 82 | Fixes confirmed on Windows; depends on YouTube not changing |
| Interface | 86 | Coherent and careful; judged on Windows |
| Maintainability | 78 | Good comments; types and tests stop at the screens |
| Test coverage | 64 | Strong logic, hardly any screens |

**Ready for personal use on Windows.** iOS, iPadOS and Android should not be called ready until this list is done on a real device.

## J. What to try on a phone

1. Android, screen off: crossfade between songs, then a 5-minute sleep timer. Both must finish without touching the phone.
2. Pause and skip from the lock screen in the middle of a fade.
3. Import a FLAC and an M4A; check title, cover and duration. Import one again.
4. Turn the private session on, play two songs, close the app, reopen: neither should appear.
5. A call, unplugged headphones and a change to Bluetooth while it plays.
6. Pair with the PC and sync, then change the theme to Plata.
7. VoiceOver or TalkBack over Home and the player; the largest text size.
8. iPhone with a Dynamic Island, a song playing: no island with Ondarco open; go home and the window flies into the island, not into the icon; tap it and Ondarco opens; back in the app it goes. Then, with the app open: pause and skip from the headphones, open Control Center (the song must be there), and lock the phone.
9. The same iPhone, Ondarco playing in the background: watch a video of ten seconds in another app and close it; one of two minutes; the same with Ondarco paused before (it must stay paused); and with the headphones taken off in the middle of the video (it must not sound on the speaker). Pause from the island: the cover stays some seconds, and play goes on from there.

**Known limit on Android:** with the screen off and nothing sounding (a next song that takes long to load), the player sends no reports, so time-outs wait until the app is opened. Curing it needs a change in native code that could not be compiled here.

## K. Second pass: speed and design

Measured on Windows with 2,004 songs, 60 playlists and 716 songs queued, the same steps before and after. Phones were not measured.

| | Before | After |
| --- | --- | --- |
| Scrolling the queue, time per frame (median) | 48.6 ms | 6.9 ms |
| Components drawn again when one song is taken out of the queue | 18,110 | 130 |
| The same when the song changes | 34,157 | 1,010 |
| Elements in the page | 15,682 | 3,781 |
| JavaScript memory | 201 MB | 81 MB |

**Speed**
- `DraggableList` draws only the rows near the screen. The page says where it is through `src/components/pageScroll.js`, in shared values, so nothing is drawn again as it scrolls. It serves the queue and the playlist that is being put in order.
- The sidebar on Windows is no longer drawn again with every song.

**Design**
- New preference `nightTheme` (`dark`, `amoled` or `silver`): the dark theme that Automático uses. Libraries saved before it get `dark`, as until now. Automático is what was called Sistema; both names find it in Ctrl + K.
- At night the genres are graphite tiles with the arcs of the logo in their colour. Avatars and initials follow the theme: graphite in Plata.
- Fewer things repeated on Inicio and Biblioteca, and one filled button for each part.

**Faults found on the way and fixed** (all of them from before)
- A song moved by hand in a playlist with repeated songs, which are hidden, landed some places away from where it was dropped (`placeInList`).
- In a narrow window on Windows, the cover hidden behind the queue of the player took its clicks and drags.
- Without a connection, the page of a genre stayed loading and did not say why.

**To try on a phone**: drag songs in a long queue and in a long playlist, scroll both quickly, and choose Plata as the dark theme of Automático and change the phone from light to dark.

## L. The Dynamic Island with the app open

Section N replaces the change described here, which is now a setting that is off.

**Reported**: on the iPhone, the music stayed in the Dynamic Island with Ondarco open. It had not always been so.

**Cause, not confirmed**: nothing that publishes the song on iOS changed since the first commit (expo-audio and its patch, the now-playing module; the call from `usePlayback.js` only gained the address of the cover). iOS decides when to show the island, and leaves out the app on screen if it recognises it as the one that plays. What is left is outside the code: the signature of the installed copy or the version of iOS. Another music app that is signed at home, YTMACE, had the same fault and cured it in the same way.

**Change**: `NowPlayingBoard` (in `patches/expo-audio+58.0.12.patch`) stands between the app and `MPNowPlayingInfoCenter`. On an iPhone with an island it holds the song's data while the app is active and hands it over, with the position up to date, when it stops being so. `modules/folio-now-playing` writes through it too. iPads, iPhones without an island, CarPlay, Android and Windows are as before.

**Not verified**: there is no Mac here, so the Swift has not been compiled or run. The build on GitHub compiles it; point 8 of section J is what to try.

## M. Reopening, no connection, the opening screen, and no sharing

**Reported**: after closing the app completely, the mini player took several seconds to come back.

**Cause**: the saved session kept only the ids of the songs. Those outside the library were asked of YouTube again, one request each and twelve at most at a time, and the mini player waited for the answer.

**Change**: `src/playback/savedSession.js` keeps the details of up to 400 songs of the session beside it, under a key of its own, so nothing saved before changes. The session and the library are read as the app starts, and the first frame already has the song. What is missing is asked with the app open, a hundred songs in one request (`getSongs`); a song that no longer exists makes YouTube refuse the whole request, which is then split in halves.

| Windows, development build | Before | After |
|---|---:|---:|
| Mini player after opening | 5.1 to 5.5 s | With the first page, about 0.4 s |
| Requests to restore 100 songs | 12 at most, for 12 songs | None, or 1 |

**No connection**: play used to open the video window, as if YouTube had kept the audio back. When nobody answers at all, the app now says that it could not connect and offers to try again.

**Opening screen**: `modules/folio-opening` paints the screen with the logo in the chosen theme. On iOS it colours the view that expo-splash-screen lays over the app; what the system shows before the app runs cannot be changed by any app and only follows the light or dark of the phone. On Android 12 and later the system keeps a style for each theme. Older versions follow the phone. `tests/opening.test.mjs` keeps the colours of the code, the Android styles and `app.json` the same.

**Sharing removed**, as the owner asked: links, texts, QR codes and pictures of songs, lyrics, playlists, artists, the profile and the year, and with them `expo-sharing`. Syncing with the PC and its code, the backup, exporting one's own data and importing playlists stay. Links to playlists made by earlier versions still open. The recap came back later: see section O.

**Requests to YouTube**, counted over ten songs in a row on Windows: one for the audio of each song and one more, for the most played part, when its lyrics do not say where the chorus is.

**Not verified**: the Swift and the Kotlin of the opening screen have not been compiled or run, as there is no Mac or Android SDK here. The JavaScript bundles of iOS and Android are built without errors, and the colours and sizes that the configuration generates for Android were checked. On the phone: open the app with each theme, with the phone in light and in dark; close it completely with a song on pause and open it again; press play in airplane mode.

## N. The island as Spotify does it, and other apps' videos

**Asked for**, with a recording of Spotify on the owner's iPhone: on the way out the window flies into the Dynamic Island; a video in another app stops the music, which goes on by itself afterwards; and a paused song stays some seconds in the island.

**The flight**: iOS draws it, for the app it knows to be playing at the moment it leaves. The change of section L gave iOS the song only as the app left, which is too late. Now iOS always has it, as before section L, and is told whose it is: `NowPlayingOwner` calls `MRMediaRemoteSetParentApplication` with the identifier of the installed app. WebKit makes the same call for the pages that play inside an app, and YTMACE for its signed-at-home copies. A user of BitChord, another app installed this way, reports that a tap on the island opens the app when the identifier in the signature is the one of the app, and nothing when it is not. It is a private function, looked up by name: if iOS does not have it, nothing else changes. What section L did is kept as **Vaciar la isla a mano** in Ajustes → Reproducción, off, on iPhones with an island only.

**After another app's video**: expo-audio went on only with the players it still saw running when the interruption was announced, and AVPlayer has usually stopped by then. The player's own notice says why it stopped (`audioSessionInterrupted`), and that is what counts now. The sound is asked for again during four seconds if the other app is slow to let go, and the app asks iOS for its half a minute awake meanwhile. The song keeps its speed. It does not go on if it was paused before, if the sleep timer came meanwhile or if the headphones went away. When there is nothing to go on with, the sound is no longer taken from the other app, which expo-audio did.

**Pause**: the audio session stays active, instead of being let go a tenth of a second later. How long the cover stays in the island is up to iOS.

**Android and Windows**: as before, but for the sleep timer, which now also stops a song that another app has interrupted.

**Not verified**: the Swift has not been compiled or run; only its syntax was checked, and that the patch applies to the original package. Whether iOS wakes the app after a video of more than half a minute can only be seen on the phone. Points 8 and 9 of section J are what to try.

## O. The play button of a page, the recap shared again, and a light icon

**Play button**: on the pages of playlists, albums, artists and mixes it takes the colour of the picture of the page (`playTone` in `src/theme/coverTone.js`, `src/components/playTone.js`), always one on which its words are read. With a black-and-white picture, or with high contrast on, it stays as it was. The button of Now Playing has not changed.

**The recap is shared again**, and nothing else is: as a picture in the last chapter of **Tu resumen**, and as text there and in the profile. The code is the one that was there before section M, and `expo-sharing` is back with it. The rest of what section M removed stays out.

**Icon**: cream with a teal mark for the light theme, the reverse of the one there was.

| | Follows | What changes |
| --- | --- | --- |
| Windows | The theme chosen in the app | Window, the icon by the clock, and the shortcuts to this program (desktop, Start, pinned to the taskbar). The file of the program keeps the teal one |
| iPhone, iPad (iOS 18 and later) | The light or dark of the device | iOS does it. An app cannot follow a theme of its own without a notice of the system each time. Before iOS 18 it is always the light one |
| Android | The light or dark of the phone | The resources are there for both; whether the home screen draws it again depends on its maker |

**Tried** on Windows, with the development app: both themes, wide and narrow windows, the picture and the text that are copied, the icon that Windows holds for the window, and the change of icon of a shortcut made for the test. `tests/desktopLogo.test.mjs` keeps which shortcuts are touched, and the colours of the phone's icons equal to those of the brand.

**Not verified**: the icons on a real iPhone and a real Android phone, and sharing from them. Both need a new build, as the icons and `expo-sharing` are native. The JavaScript bundles of both are built without errors.

## P. The 3.0.0 overhaul: glass, motion, one catalogue, and a phone at last

31 December 2026, on top of `b15b434`, not committed. An Android SDK with an emulator (Android 17, 1080 × 2400) was there, so Android was built in release and used. **There is still no Mac: nothing of iOS has been compiled or run.** Its JavaScript bundle builds, and that is all that is proven of it.

### What was wrong

| Found | Cured in |
| --- | --- |
| A page opened in half a second of work and appeared already grown: 746 native views at once, 23 rows of songs for the 4 in sight. FlashList takes a tall header for rows to have ready, and pages drew all their songs | `patches/@shopify+flash-list+2.3.2.patch`, `src/components/arrival.js`, `NearRows` in `MusicRows.js` |
| Android had no real glass: its panes were flat tints | `modules/folio-glass`, `src/components/LiquidGlass.jsx` |
| Songs of a music video, with its talking and its intro, sounded instead of the record | `src/services/songVersions.js` |
| MusicBrainz seemed to be off. When it is full it turns away about half of what it is asked (503, "come back in a second"), and one refusal was taken for a failure of all of it. Now each question waits for its turn and is asked again | `src/services/musicBrainzService.js` |
| Two kinds of menu, and sheets of three makes. On iPhone the one that adds a song to a playlist was a page of the system, opaque by nature | `GlassMenu.js`, `GlassSheet.js`, `GlassDialog.js` in `src/components` |
| The keys of the sync were in plain text, one key was shared by all phones, and an old message could be sent again | `src/sync`, `desktop/main/sync.js` |
| Two phones that listened at once lost plays of one of them | `src/sync/merge.js` |
| A code that was no longer good left the phone without the computer it already had, and leaving the app while it looked for the PC stopped the search for ever | `src/sync/syncer.js` |
| Leaving the car or the nightstand mode went through Home before the player came back | `src/playback/StandMode.js` |
| React Native ignores `minimumFontScale` on Android: long titles were cut | `patches/react-native+0.88.2.patch`, `FitText.js` |
| Times and springs were written in some thirty files, each its own | `durations` and `springs` in `src/theme/tokens.js` |
| The three buttons of Android had a white band under a dark app | `plugins/withOwnBars.js`, `src/components/SystemBars.js` |
| With letters at 160 % the library had one cover to a row, and the name of the chorus fell on the timeline | `coverGrid` in `src/theme/layout.js`, `PlaybackTimeline.js` |

### What it is like now

- **Glass** in what floats and nowhere else: dock, mini player, menus, sheets, dialogs. iOS 26 has Apple's own; Android 13 and later one drawn live by a shader, that blurs and bends what is behind (Android 12 only blurs); Windows one of `backdrop-filter` with a map of the bend. Opaque with Reduce Transparency, high contrast, or on a phone with little memory.
- **Motion** takes its times (120, 160, 200, 260, 300 and 400 ms) and its springs from one place, and a test forbids any other. An album, a playlist, a mix, a folder or a genre grows out of its cover, and goes back into it.
- **One catalogue**: no text on screen, and none that a screen reader says, names a service; `tests/unified.test.mjs` keeps it so. The names stay here, in the README and in the code. The visible video player carries the mark of its own service, as its terms ask, and nothing covers it.
- **Sources** have a real state (working, failing, resting) in **Ajustes → Estado del catálogo**, and an option there plays everything in the visible, official player.

### Security of the sync

| | How |
| --- | --- |
| Keys at rest | Windows: `safeStorage` (DPAPI). Phones: Keychain and Android Keystore, by `expo-secure-store`. If Windows cannot close the safe, the keys live only in memory and pairing is asked for again |
| Pairing | The code serves one phone, once, for five minutes; the PC then gives that phone a key of its own that no screen has shown |
| Messages | AES-256-GCM, with a number that only goes up: one that is repeated or old is refused |
| Conflicts | The same merge twice gives the same library, and nothing is overwritten in silence. 260 random storms of cuts, repeats and two phones at once lose nothing |
| Limits | No forward secrecy in the pairing itself. A file deleted on the PC just after a cut at the last answer comes back once. Chromium writes its own key some ten seconds after the very first start: closed before that, it pairs again |

### Checks

| Check | Before | After |
| --- | --- | --- |
| Tests | 612 pass | **740 pass** |
| Lint and types | clean | clean |
| Patches of libraries (`patch-package --error-on-fail`) | — | 3 of 3 apply |
| Android, release build (x86_64) | — | builds, installed and used |
| Windows installer | builds | builds; its 152 files are the ones that were tried |
| iOS, JavaScript bundle and bytecode | — | complete. **No native build** |

Speed on Android: the build of `b15b434` against the final one, twice each, in the emulator, with the same touches. It uses the graphics card of this PC, so the figures only serve to compare the two. Milliseconds per frame.

| Measure | Before | After |
| --- | --- | --- |
| Scrolling Home: typical · slowest 5 % · frames over 100 ms | 28–34 · 73–109 · 3–17 | **26 · 48–57 · 0** |
| Changing tab | 150 · 150–350 · 83–94 | **44 · 109–117 · 20–22** |
| Scrolling the library | 105 · 129 · 45–58 | **24 · 57–65 · 0–3** |
| Opening an album and going back | 32 · 65–85 · 1–9 | **34–36 · 53–57 · 0** |
| Cold start, median of 12 | 796 ms | 811 ms (the same) |
| Memory | 423–429 MB | 413–418 MB |
| Native views when a playlist of 30 songs opens | 746 | 432 |
| JavaScript busy while it opens, on Windows | 606 ms | 188–200 ms |

The sync was tried between the emulator and the window of Windows, both with test data: a phone with the app of before joined by its code, was updated, changed to a key of its own and went on. After that the app of before finds no key where it used to keep it. A spent code is refused, and the phone goes on with its computer.

Not tried: a screen reader being listened to (only the names it would say), Bluetooth, calls, battery, a real phone.

### What is left

| | |
| --- | --- |
| iPhone and iPad | Everything of this section is written for them and none of it has been seen there: glass sheets, pages from their covers, the keys in the Keychain, the merged mode |
| Song audio | It still comes from an unofficial way, as in section D. It was **not** extended. The authorised way is there as an option, off by default: turning it on for good is a decision of the owner |
| Dialogs on Android | Opaque: they live in a window of their own, which cannot see what is behind |
| Android, screen off | The limit at the end of section J stands |
| Large files | `Listener.js` and `usePlayback.js` are as large as they were |
| Installer | Not signed. The three notices of `npm audit` are the same |
