import { useState, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import type { BigView, GroupBy, Settings as SettingsState, Side, Track } from '@shared/types'
import { useApp } from '../common/app-state'
import { Icon } from '../common/icons'
import { Behind } from './glass'

const { mirage } = window
const MARGIN = 16
/** Just below the search bar. */
const TOP = 76

/** A larger piece of glass, for settings and menus. */
export function Panel(props: {
  side: Side
  title: string
  open: boolean
  /** Distance from the top of the screen. */
  top?: number
  /** Stays in view below the part that scrolls. */
  footer?: ReactNode
  onClose(): void
  children: ReactNode
}): ReactElement {
  const { side, open, top = TOP } = props
  return (
    <section
      className="panel glass"
      aria-label={props.title}
      data-open={open || undefined}
      data-side={side}
      style={{ [side]: MARGIN, top, '--top': `${top}px`, '--mix': '20%' } as CSSProperties}
    >
      <Behind style={{ [side]: -MARGIN, top: -top }} />
      <div className="tint" />
      <div className="edge" />
      <div className="panel-body">
        <header>
          <h1 className="cut">{props.title}</h1>
          <button
            type="button"
            className="icon"
            aria-label="Close"
            title="Close"
            onClick={props.onClose}
          >
            <Icon name="close" />
          </button>
        </header>
        {props.children}
      </div>
      {props.footer && <footer>{props.footer}</footer>}
    </section>
  )
}

/** Shown in place of the cards while there is no music. */
export function Empty({ side, open }: { side: Side; open: boolean }): ReactElement {
  const { library, settings } = useApp()
  const { busy, done, total } = library.scan
  return (
    <Panel
      side={side}
      open={open}
      title={busy ? 'Reading your music' : 'No songs yet'}
      onClose={() => mirage.command({ type: 'songs', open: false })}
    >
      <p>
        {busy
          ? total
            ? `${done} of ${total} songs`
            : 'Looking through your folders'
          : settings.folders.length
            ? 'There are no songs in the folders you added. Pick the folder where you keep your music.'
            : 'Pick the folder where you keep your music. Mirage only reads it and never changes your files.'}
      </p>
      {!busy && (
        <button
          type="button"
          className="wide"
          onClick={() => mirage.command({ type: 'folder:add' })}
        >
          <Icon name="folder" />
          Choose a folder
        </button>
      )}
    </Panel>
  )
}

/** Adds one song to playlists. */
export function SongMenu(props: {
  side: Side
  open: boolean
  track: Track
  onStudio(): void
  onBigView(): void
  onClose(): void
}): ReactElement {
  const { user } = useApp()
  const { track } = props
  const [name, setName] = useState('')
  return (
    <Panel side={props.side} open={props.open} title={track.title} onClose={props.onClose}>
      <button type="button" className="wide" onClick={props.onStudio}>
        <Icon name="brush" />
        Open in the studio
      </button>
      <button type="button" className="wide" onClick={props.onBigView}>
        <Icon name="sun" />
        Open the big view
      </button>
      <h2>Playlists</h2>
      {user.playlists.length > 0 && (
        <ul className="choices">
          {user.playlists.map((p) => {
            const on = p.trackIds.includes(track.id)
            return (
              <li key={p.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    mirage.user({ type: 'playlist:toggle', id: p.id, trackId: track.id })
                  }
                >
                  <span className="box">{on && <Icon name="check" size={14} />}</span>
                  <span className="cut">{p.name}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <form
        className="new"
        onSubmit={(e) => {
          e.preventDefault()
          mirage.user({ type: 'playlist:create', name, trackId: track.id })
          setName('')
        }}
      >
        <input
          className="field"
          aria-label="Name of the new playlist"
          placeholder="New playlist"
          autoFocus
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          type="submit"
          className="icon"
          aria-label="Make this playlist"
          disabled={!name.trim()}
        >
          <Icon name="plus" />
        </button>
      </form>
      <button
        type="button"
        className="wide"
        onClick={() => mirage.command({ type: 'show-file', id: track.id })}
      >
        <Icon name="folder" />
        Show the file in its folder
      </button>
    </Panel>
  )
}

export function SettingsPanel(props: { side: Side; open: boolean; onClose(): void }): ReactElement {
  const { settings, ui, library } = useApp()
  const { scan } = library
  return (
    <Panel {...props} title="Settings">
      <h2>Music folders</h2>
      <ul className="folders">
        {settings.folders.map((path) => (
          <li key={path}>
            <span className="cut" title={path}>
              {path}
            </span>
            <button
              type="button"
              className="icon"
              aria-label={`Remove ${path}`}
              title="Remove"
              onClick={() => mirage.command({ type: 'folder:remove', path })}
            >
              <Icon name="close" size={15} />
            </button>
          </li>
        ))}
      </ul>
      <div className="pair">
        <button
          type="button"
          className="wide"
          onClick={() => mirage.command({ type: 'folder:add' })}
        >
          Add a folder
        </button>
        <button
          type="button"
          className="wide"
          disabled={scan.busy}
          onClick={() => mirage.command({ type: 'rescan' })}
        >
          {scan.busy
            ? scan.total
              ? `${scan.done} of ${scan.total}`
              : 'Looking'
            : 'Look for new songs'}
        </button>
      </div>

      <Choice<GroupBy>
        label="Sort songs by"
        value={settings.groupBy}
        options={{ folder: 'Folder', artist: 'Artist', album: 'Album' }}
        onChange={(groupBy) => mirage.settings({ groupBy })}
      />
      <Choice<SettingsState['songsFrom']>
        label="Songs come from"
        value={settings.songsFrom}
        options={{ left: 'Left', auto: 'Player side', right: 'Right' }}
        onChange={(songsFrom) => mirage.settings({ songsFrom })}
      />
      <Choice<BigView>
        label="Big view"
        value={settings.bigView}
        options={{ sliver: 'Sliver', horizon: 'Horizon' }}
        onChange={(bigView) => mirage.settings({ bigView })}
      />

      <h2 id="darkness">Glass darkness</h2>
      <input
        className="slider"
        type="range"
        aria-labelledby="darkness"
        min={30}
        max={90}
        value={settings.darkness}
        style={{ '--value': `${((settings.darkness - 30) / 60) * 100}%` } as CSSProperties}
        onChange={(e) => mirage.settings({ darkness: Number(e.target.value) })}
      />

      <Switch
        label="Live glass"
        hint={
          settings.liveGlass && settings.inScreenshots
            ? 'Resting while Mirage shows up in screenshots.'
            : 'Blurs what is really behind it.'
        }
        on={settings.liveGlass}
        onChange={(liveGlass) => mirage.settings({ liveGlass })}
      />
      <Switch
        label="Show in screenshots"
        hint="Also in recordings and screen sharing. The glass is plain while this is on."
        on={settings.inScreenshots}
        onChange={(inScreenshots) => mirage.settings({ inScreenshots })}
      />
      <Switch
        label="Fade the player when idle"
        on={settings.fadeWhenIdle}
        onChange={(fadeWhenIdle) => mirage.settings({ fadeWhenIdle })}
      />
      <Switch
        label="Start with Windows"
        on={settings.startWithWindows}
        onChange={(startWithWindows) => mirage.settings({ startWithWindows })}
      />
      {ui.shortcut && (
        <p>
          Press <kbd>{ui.shortcut}</kbd> anywhere to open the songs.
        </p>
      )}
      {ui.restartShortcut && (
        <p>
          If Mirage gets stuck, <kbd>{ui.restartShortcut}</kbd> restarts it.
        </p>
      )}
      <button type="button" className="wide" onClick={() => mirage.command({ type: 'quit' })}>
        Quit Mirage
      </button>
    </Panel>
  )
}

function Choice<T extends string>(props: {
  label: string
  value: T
  options: Record<T, string>
  onChange(value: T): void
}): ReactElement {
  return (
    <fieldset className="choice">
      <legend>{props.label}</legend>
      {(Object.entries(props.options) as [T, string][]).map(([value, text]) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === props.value}
          onClick={() => props.onChange(value)}
        >
          {text}
        </button>
      ))}
    </fieldset>
  )
}

export function Switch(props: {
  label: string
  hint?: string
  on: boolean
  onChange(on: boolean): void
}): ReactElement {
  return (
    <label className="switch">
      <span>
        {props.label}
        {props.hint && <small>{props.hint}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={props.on}
        onChange={(e) => props.onChange(e.target.checked)}
      />
    </label>
  )
}
