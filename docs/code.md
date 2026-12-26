# Working on Mirage

| Command            | What it does                                                  |
| ------------------ | ------------------------------------------------------------- |
| `npm run dev`      | Starts the app and reloads when you save                      |
| `npm run check`    | Lint, types and tests                                         |
| `npm run format`   | Formats the code                                              |
| `npm run build`    | Builds the app into `out`                                     |
| `npm run shortcut` | Puts the Mirage icon on the desktop                           |
| `npm run dist`     | Builds a Windows installer in `release`. Not tried out so far |

Changes in `src/main` and `src/preload` need a restart, also with `npm run dev`.

## Where things are

```
build/        The app icon
docs/         The guide, this page and the pictures
resources/    The icon next to the clock
scripts/      The desktop icon, and what it starts
src/
  main/       The desktop side: windows, music folders, tray icon, saving
  preload/    The only door between the windows and the desktop side
  renderer/   What you see
    player/     The small player, and the audio itself
    songs/      The song cards, search, playlists and settings
    studio/     The studio
    sliver/     The big view as loose pieces of glass
    horizon/    The big view with the landscape. Its window shows either look
    common/     The glass, icons, shared styles, and what both big views use
  shared/     Rules both sides use: playback, search, card positions. All tested
tests/
```

The main process owns all state. Windows send it actions and get the new state back, so the player
and the songs can never disagree. It also means that a page that crashes can simply be loaded again.

## Good places to start

- How cards fade and curve: `src/shared/carousel.ts`
- Where Sliver's pieces are, how they lean and how they open: `src/shared/sliver.ts`
- How Sliver's glass looks: `src/renderer/src/sliver/shader.ts`. How it moves: `stage.ts` next to it
- The landscape and the glass of its buttons: `src/renderer/src/horizon/shader.ts`
- Where Horizon's buttons are: `src/renderer/src/horizon/Controls.tsx` and `horizon.css`
- Which window gets a click: `src/main/clicks.ts`
- When a press on the player slides a knob, and when it drags: `src/shared/slide.ts`
- When a press on a button is a click, even if the hand or the button moves:
  `src/shared/press.ts` and `src/renderer/src/common/steady-clicks.ts`
- What happens when a page crashes: `src/main/recover.ts`
- What the desktop icon does: `scripts/launch.mjs`. Starting with Windows does the same, see
  `src/main/start-up.ts`
- How sound becomes movement: `src/shared/sound.ts`
- Drawn jackets and their colours: `src/shared/art.ts`
- Sizes and snapping: `src/shared/geometry.ts`
- The glass: `src/renderer/src/common/backdrop.ts` and `base.css`
- The shortcut for the songs: `SONGS_SHORTCUT` in `src/main/index.ts`
- Restarting a stuck Mirage, and the helper that listens for that: `src/main/restart.ts`
