# Mirage

A tiny glass music player for Windows. It has no window of its own: the player floats on top of
everything else, and your songs slide in from the edge of the screen when you want them.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```
npm install
npm run dev
```

The first start reads your Windows Music folder. You can add other folders in the settings.

To make a normal installer, run `npm run dist`. You'll find it in the `release` folder.
Windows may warn that the publisher is unknown, because the installer isn't signed.

## Use it

| Do this                           | What happens                                                          |
| --------------------------------- | --------------------------------------------------------------------- |
| Click the cover                   | The songs come in, or go away                                         |
| `Ctrl` + `Alt` + `M`              | The same, from any app                                                |
| Rest your mouse on the player     | It opens: seek, volume, shuffle, repeat, love                         |
| Scroll on the player              | Volume                                                                |
| Drag the player                   | It snaps to the closest edge, on any screen                           |
| Press the arrow with a line       | The player tucks away until only a sliver shows                       |
| Type while the songs are open     | Search by title, artist or album                                      |
| Arrow keys, `Page Up`/`Page Down` | Move through the songs. `Enter` plays the selected one after a search |
| The three dots on a song          | Add it to a playlist, or show the file                                |
| `Esc`                             | Clears the search, then closes the songs                              |

Media keys work, and so does the Mirage icon next to the clock.

## Good to know

- **Live glass** blurs what is really behind the player. To do that, Mirage watches a small, blurry
  copy of your screen. It is never saved or sent anywhere. While this is on, Mirage doesn't show up
  in screenshots or screen sharing. You can turn it off in the settings.
- Mirage only reads your music. It never changes, moves or deletes a file.
- Your settings and playlists are in `%APPDATA%\Mirage`, or `%APPDATA%\mirage` when you use
  `npm run dev`.
- Games in exclusive fullscreen mode can still cover the player. Borderless mode works.

## Work on it

| Command          | What it does                              |
| ---------------- | ----------------------------------------- |
| `npm run dev`    | Starts the app and reloads when you save  |
| `npm run check`  | Lint, types and tests                     |
| `npm run format` | Formats the code                          |
| `npm run build`  | Builds the app into `out`                 |
| `npm run dist`   | Builds the Windows installer in `release` |

It is made with Electron, React, TypeScript and Vite.

```
src/
  main/       The desktop side: windows, music folders, tray icon, saving
  preload/    The only door between the windows and the desktop side
  renderer/   What you see
    player/     The small player, and the audio itself
    songs/      The song cards, search, playlists and settings
    common/     The glass, icons and shared styles
  shared/     Rules both sides use: playback, search, card positions. All tested
tests/
```

The main process owns all state. Windows send it actions and get the new state back, so the player
and the songs can never disagree.

Good places to start changing things:

- How cards fade and curve: `src/shared/carousel.ts`
- Sizes and snapping: `src/shared/geometry.ts`
- The glass: `src/renderer/src/common/backdrop.ts` and `base.css`
- The shortcut: `SONGS_SHORTCUT` in `src/main/index.ts`
