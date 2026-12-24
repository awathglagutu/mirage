import { Menu, nativeImage, Tray } from 'electron'
import { applyEdit } from '@shared/looks'
import type { AppState } from '@shared/types'
import icon from '../../resources/tray.png?asset'

export interface TrayActions {
  songs(): void
  show(): void
  toggle(): void
  horizon(): void
  next(): void
  prev(): void
  addFolder(): void
  quit(): void
}

/** The icon next to the clock. It is the way back when the player is tucked away. */
export function createTray(actions: TrayActions): { refresh(state: AppState): void } {
  const tray = new Tray(nativeImage.createFromPath(icon))
  tray.on('click', () => actions.songs())
  let shown = ''

  return {
    refresh({ library, playback, user, ui, horizon }) {
      const found = library.tracks.find((t) => t.id === playback.trackId)
      const track = found && applyEdit(found, user.edits[found.id])
      const key = [
        track?.title,
        track?.artist,
        playback.playing,
        ui.songsOpen,
        ui.tucked,
        horizon.phase
      ].join()
      if (key === shown) return
      shown = key
      tray.setToolTip(track ? `${track.title} – ${track.artist}`.slice(0, 120) : 'Mirage')
      tray.setContextMenu(
        Menu.buildFromTemplate([
          {
            label: track ? track.title.slice(0, 60).replace(/&/g, '&&') : 'Nothing playing',
            enabled: false
          },
          { type: 'separator' },
          { label: playback.playing ? 'Pause' : 'Play', click: actions.toggle },
          { label: 'Next song', click: actions.next },
          { label: 'Previous song', click: actions.prev },
          { type: 'separator' },
          { label: ui.songsOpen ? 'Hide songs' : 'Show songs', click: actions.songs },
          {
            label: horizon.phase === 'open' ? 'Close the big view' : 'Show the big view',
            enabled: !!track,
            click: actions.horizon
          },
          {
            label: 'Bring the player back',
            visible: ui.tucked && horizon.phase !== 'open',
            click: actions.show
          },
          { label: 'Add a music folder…', click: actions.addFolder },
          { type: 'separator' },
          { label: 'Quit Mirage', click: actions.quit }
        ])
      )
    }
  }
}
