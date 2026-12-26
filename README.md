# Mirage

A tiny glass music player for Windows that floats on top of your desktop. It has no window of its
own: the player sits at the edge of your screen, and your songs slide in when you want them.

![Sliver, the big view, floating over a desktop](docs/images/sliver.jpg)

- **Out of the way.** A small glass player that snaps to any edge, fades when you don't need it, and
  tucks away completely.
- **Your songs as cards.** They slide in from the edge. Type to search, scroll to browse, click to
  play.
- **Two big views.** Pull a card to the middle of the screen, and it opens into Sliver or Horizon.
  Both move with the music.
- **A studio for every song.** Give songs, albums and playlists their own jacket, glass colour and
  shine.
- **Only your own files.** No account and no internet. Mirage reads your music and never changes it.

It plays MP3, M4A, AAC, FLAC, OGG, Opus, WAV and WEBA.

## Start it

You need Windows and [Node.js](https://nodejs.org) 22.12 or newer. Do this once, in the project
folder:

```
npm install
npm run shortcut
```

That puts a **Mirage** icon on your desktop. From then on, just click it. There is no terminal to
keep open. When the code has changed, the icon builds the new version first, which takes a few
seconds longer.

The first start reads your Windows Music folder. You can add other folders in the settings.

## The basics

| Do this                       | What happens                                             |
| ----------------------------- | -------------------------------------------------------- |
| Click the cover               | The songs come in, or go away                            |
| `Ctrl` + `Alt` + `M`          | The same, from any app                                   |
| Rest your mouse on the player | It opens: seek, volume, shuffle, repeat, love            |
| Scroll on the player          | Volume                                                   |
| Drag the player               | It snaps to the closest edge, on any screen              |
| Pull a card to the middle     | Opens the big view                                       |
| The three dots on a song      | The studio, playlists, the big view, and the file itself |

Media keys work, and so does the Mirage icon next to the clock. That is also where you quit. If Mirage
ever gets stuck, `Ctrl` + `Alt` + `Shift` + `M` restarts it.

Everything else is in the [guide](docs/guide.md).

## The songs and the studio

| ![The song cards next to the player](docs/images/songs.jpg) | ![The studio](docs/images/studio.jpg) |
| ----------------------------------------------------------- | ------------------------------------- |

Songs without a cover get a jacket that Mirage draws for them, like the ones here.

## Sliver and Horizon

Sliver, at the top of this page, is loose pieces of dark glass over your desktop. Its jacket is cut
into seven slivers that slide with the music.

Horizon is one big piece of glass with a landscape in it. The music shapes the hills and moves the
water.

![Horizon, the other big view](docs/images/horizon.jpg)

Choose one under **Big view** in the settings. You can switch while it is open.

## Work on it

`npm run dev` starts Mirage and reloads it when you save. `npm run check` runs lint, types and tests.
Quit Mirage before you start it another way: only one can run at a time.

How the code is put together, and where to change what, is in [docs/code.md](docs/code.md). It is
made with Electron, React, TypeScript and Vite.
