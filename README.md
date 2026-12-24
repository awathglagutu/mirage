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
| Pull a card to the middle         | Opens the big view, with the visualizer                               |
| Rest your mouse on the player     | It opens: seek, volume, shuffle, repeat, love                         |
| Scroll on the player              | Volume                                                                |
| Drag the player, from any part    | It snaps to the closest edge, on any screen                           |
| Slide a knob, or click its line   | Seek or volume. Dragging from the line moves the player instead       |
| Press the arrow with a line       | The player tucks away until only its edge shows                       |
| Type while the songs are open     | Search by title, artist or album                                      |
| Arrow keys, `Page Up`/`Page Down` | Move through the songs. `Enter` plays the selected one after a search |
| The three dots on a song          | Open the studio, add it to a playlist, or show the file               |
| `Ctrl` + `E`                      | Opens the selected song, folder or playlist in the studio             |
| `Esc`                             | Clears the search, then closes the songs                              |

Media keys work, and so does the Mirage icon next to the clock.

## The big view

Take a song card and pull it towards the middle of the screen. It holds on at first, then lets go,
opens up and plays. Let go early and it springs back. The small player hides while the big view is
open, and comes back when you close it.

It comes in two looks, Sliver and Horizon. You choose one under **Big view** in the settings, and you
can switch while it is open. This works in both:

| Do this                                   | What happens                                      |
| ----------------------------------------- | ------------------------------------------------- |
| Press the buttons, or drag the seek bar   | Love, shuffle, previous, play, next, repeat, seek |
| `Space`                                   | Pause or play                                     |
| `←` `→`                                   | 5 seconds back or ahead                           |
| `↑` `↓`                                   | Volume                                            |
| The list icon, top left                   | The songs come out, and the big view makes room   |
| Drag it                                   | It goes where you put it                          |
| Scroll on it                              | Larger or smaller                                 |
| Drag or throw it to the edge, press `Esc` | It closes                                         |

### Sliver

Loose pieces of dark glass that float over your desktop, all cut at the same angle. There is no
window around them: clicks right beside the pieces go to whatever is behind.

The jacket is the visualizer: it is cut into seven slivers that slide with the music, and close into
one clean picture when you pause. The thin covers beside it are the songs before and after this one.
Point at one to see more of it, or press it to play it. With shuffle on, Mirage picks the next three
songs ahead, so you can see those too.

The buttons fold away when your mouse is somewhere else, and come back when it gets close. Scroll on
the volume to change it, or press the speaker to mute.

### Horizon

One big piece of glass with a landscape in it. The jacket stands in front, with its own light and its own reflection. Bass, voices and high notes
shape the hills beside it, move the water and light up the dust in the air. With each new song the
old jacket goes under water and the next one comes up. When you pause, it turns to dusk.

The buttons are glass drops on the water: they bend whatever is behind them. Point at the speaker and
it stretches into a volume slider. Click it to mute.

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
    sliver/     The big view as loose pieces of glass
    horizon/    The big view with the landscape. Its window shows either look
    common/     The glass, icons, shared styles, and what both big views use
  shared/     Rules both sides use: playback, search, card positions. All tested
tests/
```

The main process owns all state. Windows send it actions and get the new state back, so the player
and the songs can never disagree.

Good places to start changing things:

- How cards fade and curve: `src/shared/carousel.ts`
- Where Sliver's pieces are, how they lean and how they open: `src/shared/sliver.ts`
- How Sliver's glass looks: `src/renderer/src/sliver/shader.ts`. How it moves: `stage.ts` next to it
- The landscape and the glass of its buttons: `src/renderer/src/horizon/shader.ts`
- Where Horizon's buttons are: `src/renderer/src/horizon/Controls.tsx` and `horizon.css`
- Which window gets a click: `src/main/clicks.ts`
- When a press on the player slides a knob, and when it drags: `src/shared/slide.ts`
- When a press on a button is a click, even if the hand or the button moves:
  `src/shared/press.ts` and `src/renderer/src/common/steady-clicks.ts`
- How sound becomes movement: `src/shared/sound.ts`
- Drawn jackets and their colours: `src/shared/art.ts`
- Sizes and snapping: `src/shared/geometry.ts`
- The glass: `src/renderer/src/common/backdrop.ts` and `base.css`
- The shortcut: `SONGS_SHORTCUT` in `src/main/index.ts`
