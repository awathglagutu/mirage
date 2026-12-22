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
| Pull a card to the middle         | Opens Horizon, the big view with the visualizer                       |
| Rest your mouse on the player     | It opens: seek, volume, shuffle, repeat, love                         |
| Scroll on the player              | Volume                                                                |
| Drag the player                   | It snaps to the closest edge, on any screen                           |
| Press the arrow with a line       | The player tucks away until only a sliver shows                       |
| Type while the songs are open     | Search by title, artist or album                                      |
| Arrow keys, `Page Up`/`Page Down` | Move through the songs. `Enter` plays the selected one after a search |
| The three dots on a song          | Open the studio, add it to a playlist, or show the file               |
| `Ctrl` + `E`                      | Opens the selected song, folder or playlist in the studio             |
| `Esc`                             | Clears the search, then closes the songs                              |

Media keys work, and so does the Mirage icon next to the clock.

## Horizon

Take a song card and pull it towards the middle of the screen. It holds on at first, then lets go,
grows into a big piece of glass and plays. Let go early and it springs back.

The jacket stands in front, with its own light and its own reflection. Bass, voices and high notes
shape the hills beside it, move the water and light up the dust in the air. With each new song the
old jacket goes under water and the next one comes up. When you pause, it turns to dusk.

The buttons are glass drops on the water: they bend whatever is behind them.

| Do this                                   | What happens                                        |
| ----------------------------------------- | --------------------------------------------------- |
| Press the buttons, or drag the bead       | Love, shuffle, previous, play, next, repeat, seek   |
| Point at the speaker                      | It stretches into a volume slider. Click it to mute |
| `Space`                                   | Pause or play                                       |
| `←` `→`                                   | 5 seconds back or ahead                             |
| `↑` `↓`                                   | Volume                                              |
| The list icon, top left                   | The songs come out, and Horizon makes room for them |
| Drag it                                   | It goes where you put it                            |
| Scroll on it                              | Larger or smaller                                   |
| Drag or throw it to the edge, press `Esc` | It turns back into a card and goes                  |

## The studio

Open it from the three dots on a song, or from the brush on a playlist, folder, artist or album.
Every change shows on the real card right away, and nothing is kept until you press Save.

- **Jacket:** drop in, paste or choose a picture, and drag it into place for the card and the player.
  Or draw one from ten shapes and any colours. It can also cover the whole card.
- **Glass:** pick a colour that fits the jacket, or any other, and add a shine.
- **Details:** fix the title, artist and album.
- **Whole album:** makes a change on every song of the album at once.
- **Reset:** goes back to what the music file says.

All of this stays inside Mirage. Your music files are never changed, so other players won't show it.
Mirage recognises a song by its sound, so you can move or rename the file and keep everything.

## Good to know

- **Live glass** blurs what is really behind the player. To do that, Mirage watches a small, blurry
  copy of your screen. It is never saved or sent anywhere. While this is on, Mirage doesn't show up
  in screenshots or screen sharing. You can turn it off in the settings.
- Mirage only reads your music. It never changes, moves or deletes a file.
- Your settings, playlists and studio work are in `%APPDATA%\Mirage`, or `%APPDATA%\mirage` when you use
  `npm run dev`. The pictures you add are copied into the `jackets` folder there.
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
    studio/     The studio
    horizon/    The big view and its landscape
    common/     The glass, icons and shared styles
  shared/     Rules both sides use: playback, search, card positions. All tested
tests/
```

The main process owns all state. Windows send it actions and get the new state back, so the player
and the songs can never disagree.

Good places to start changing things:

- How cards fade and curve: `src/shared/carousel.ts`
- The landscape and the glass of its buttons: `src/renderer/src/horizon/shader.ts`
- Where Horizon's buttons are: `src/renderer/src/horizon/Controls.tsx` and `horizon.css`
- Which window gets a click: `src/main/clicks.ts`
- How sound becomes movement: `src/shared/sound.ts`
- Drawn jackets and their colours: `src/shared/art.ts`
- Sizes and snapping: `src/shared/geometry.ts`
- The glass: `src/renderer/src/common/backdrop.ts` and `base.css`
- The shortcut: `SONGS_SHORTCUT` in `src/main/index.ts`
