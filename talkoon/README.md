# Talkoon

A language-learning app with a coach that notices what you need next. 11 languages, any of them taught from any other: English, Spanish, French, German, Italian, Portuguese, Japanese, Korean, Mandarin, Arabic, Hindi. Spanish from English goes all the way from zero to conversational fluency, with a plan for every day.

It runs on the web (and offline once opened), Android, Windows and Linux from one set of files.

| Folder | What's in it |
|---|---|
| `content/` | The courses, as plain text you can edit |
| `src/engine/` | Memory model, skill ratings, coach, session builder, answer checking |
| `src/ui/`, `src/strings.txt` | Screens, and every phrase of the interface in 11 languages |
| `public/audio/` | Recorded voices, made by `scripts/make_audio.py` |
| `server/` | Optional: payments and the AI tutor. Off until you add keys |
| `android/`, `electron/` | The Android app and the Windows and Linux app |
| `docs/` | [How to launch](docs/LAUNCH.md), [the research behind it](docs/RESEARCH.md), [about the voices](docs/VOICES.md) |

## Commands

| Command | Does |
|---|---|
| `npm install` | Gets everything ready (once). Needs [Node 24](https://nodejs.org) |
| `npm run dev` | Opens the app for editing at the address it prints |
| `npm test` | Checks the engine, including pretend learners practising for five months |
| `npm run build` then `npm run e2e` | Builds the app and tests it in a real browser |
| `npm run dist:win`, `npm run dist:linux` | Makes the installers in `release/` |
| `npm run android` | Puts the latest build into the Android project |

After changing `content/`, run `python scripts/build_content.py` and `python scripts/build_road.py`, then remake the voices ([docs/VOICES.md](docs/VOICES.md)).
