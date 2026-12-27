# Using Mirage

## The player and the songs

| Do this                           | What happens                                                          |
| --------------------------------- | --------------------------------------------------------------------- |
| Click the cover                   | The songs come in, or go away                                         |
| `Ctrl` + `Alt` + `M`              | The same, from any app                                                |
| `Ctrl` + `Alt` + `Shift` + `M`    | Restarts Mirage when it is stuck, from any app                        |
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

One big piece of glass with a landscape in it. The jacket stands in front, with its own light and its
own reflection. Bass, voices and high notes shape the hills beside it, move the water and light up
the dust in the air. With each new song the old jacket goes under water and the next one comes up.
When you pause, it turns to dusk.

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

## If Mirage gets stuck

Press `Ctrl` + `Alt` + `Shift` + `M`. Mirage saves your settings and your place in the song, closes and
starts again, paused. When it hangs so badly that it can't close anymore, it is closed by force after a
second.

This works because a tiny helper listens for the shortcut, separate from the rest. In Task Manager you
see it as another **Electron**. It uses about 30 MB of memory, and closes together with Mirage.

## Good to know

- **Live glass** blurs what is really behind the player. To do that, Mirage watches a small, blurry
  copy of your screen. It is never saved or sent anywhere. While this is on, Mirage doesn't show up
  in screenshots or screen sharing.
- **Show in screenshots** lets the Snipping Tool, recordings and screen sharing see Mirage. The live
  glass rests while this is on, because it would only blur a picture of itself. It comes back when you
  turn this off.
- Mirage only reads your music. It never changes, moves or deletes a file.
- Your settings, playlists and studio work are in `%APPDATA%\Mirage`. The pictures you add are copied
  into the `jackets` folder there.
- **Start with Windows** starts Mirage the same way as the desktop icon. In Windows' own list of
  startup apps it is called Electron. Turn it off before you delete the project folder.
- If you move the project folder, run `npm run shortcut` again to fix the desktop icon, and open
  Mirage once. That also fixes **Start with Windows**.
- Games in exclusive fullscreen mode can still cover the player. Borderless mode works.
