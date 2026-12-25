# Pissicato

An open source music player web app, made for phones first. Dark, glassy, springy, with a deep equaliser.
Plain HTML, CSS and JavaScript: no build step, no framework, no server, no tracking.

## What it does

- **Your music**: MP3, M4A, FLAC, OGG, Opus and WAV, stored on your device and playable offline. Reads titles, covers and lyrics from the files. (Which formats play depends on your browser.)
- **Equaliser**: 5, 10, 15 or 31 bands, or free points you drag around. Draw on the curve, 23 presets, your own presets, headphone corrections (AutoEq `ParametricEQ.txt`), and a separate EQ per song.
- **Effects**: bass, treble, warmth, stereo width, headphone blend, reverb with 5 rooms, circling "8D", loudness levelling, limiter, speed and pitch, song blending. One-tap scenes such as Slowed + reverb.
- **Themes**: 16 ready-made ones, a random mixer, your own saved themes, and short codes to share them. Change colours, moving backgrounds or your own photo, fonts, the bottom bar, the player and the lists.
- **Online music**: free full songs from Audius and Internet Archive (live concerts, small labels, old records), YouTube search with your own free Google key, plus links from YouTube, SoundCloud and Spotify, and your own Spotify account.
- **Import and export**: playlists as M3U8, CSV or a ZIP with the songs inside; whole library in one ZIP.
- **Look**: accent colours (or matched to the cover), backgrounds, glass, corners, text size, cover shape, visualiser, seek bar style, animation style.

## Open it

- **Quick try on a computer:** download the project and double-click `index.html`.
- **On a phone, as a real app:** the files need to be on an `https://` address. Any free static host works: upload the folder as it is. Then open the address on your phone and choose *Add to Home Screen* (iPhone: Share menu in Safari) or *Install app* (Android).
- **On a computer with every feature:** in this folder run `python3 -m http.server 8000 --bind 127.0.0.1` and open <http://127.0.0.1:8000>.

YouTube and Spotify login refuse to work from a double-clicked file. They need one of the last two.

## What works where

| Source | Full songs | Equaliser, speed, blending | Notes |
| --- | --- | --- | --- |
| Your own files | Yes | Yes | Offline |
| Audius | Yes | Yes | Needs internet |
| Internet Archive | Yes | Yes | Needs internet. Can be slow to start |
| YouTube search or link | Yes | No | Official player, stays visible, YouTube's ads |
| SoundCloud link | Usually | No | Official player |
| Spotify | With Premium | No | **Recommended for Spotify Premium.** Free accounts get Spotify's player with ads or previews |

YouTube, SoundCloud and Spotify do not let other apps touch their audio. Pissicato respects that and never downloads or rips from them.

## Connect Spotify

1. Go to <https://developer.spotify.com/dashboard>, log in and create an app. Tick *Web API* and *Web Playback SDK*.
2. As *Redirect URI*, paste the address shown in Pissicato under Discover, Spotify. It must be `https://`, or `http://127.0.0.1` on a computer.
3. Copy the *Client ID* into Pissicato and tap Connect. Never share or paste the Client *Secret*; it is not needed.

Spotify limits personal apps to a small number of people, whom you add in the dashboard. Other people running Pissicato should make their own ID.

## Bring playlists from elsewhere

- **Spotify:** connect your account, or import a CSV made by an export tool. Songs you own as files are used first; the rest play through Spotify.
- **YouTube:** Google Takeout gives playlist CSV files. Import them directly.
- **Other players:** M3U and M3U8. Add your songs first, so the names can be matched.

## If music stops when the phone locks

Some phones pause web audio that goes through an equaliser. Turn on *Settings, Playback, Direct playback*. That turns the effects off.

## Privacy

Songs, playlists and settings stay in your browser. The app only contacts a music service when you open Discover, add a link, or play an online song. Your Spotify login and API keys stay on the device and are left out of every export. Clearing your browser's site data deletes your library, so export a ZIP now and then.

## For developers

| File | Job |
| --- | --- |
| `js/engine.js` | Web Audio chain, two decks, loudness analysis |
| `js/player.js` | Queue, blending, sleep timer, lock screen |
| `js/library.js`, `js/db.js`, `js/tags.js` | Songs, storage, tag reading |
| `js/online.js`, `js/spotify.js` | Audius, Internet Archive, links, Spotify |
| `js/transfer.js` | ZIP, M3U and CSV |
| `js/ui*.js`, `css/style.css` | Interface |
| `sw.js` | Offline copy of the app. Raise the number in it when you change files |

`node tests/run.cjs` runs the tests (needs Playwright and ffmpeg). `node tools/build-single.mjs` makes a one-file version.

## Licence

MIT, see `LICENSE`. The Inter font is under the SIL Open Font License, see `fonts/OFL.txt`.
