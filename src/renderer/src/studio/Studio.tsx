import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactElement,
  type ReactNode
} from 'react'
import { drawJacket, jacketFor, PALETTES, SHAPE_NAMES, SHAPES } from '@shared/art'
import { distinct, glassTint, toPalette } from '@shared/colour'
import { songs as countSongs } from '@shared/format'
import type { Group } from '@shared/groups'
import { applyEdit, jacketTint, mergeEdit, MIDDLE } from '@shared/looks'
import type {
  DrawnJacket,
  Jacket,
  Look,
  Palette,
  Patch,
  PictureJacket,
  Side,
  Track,
  TrackEdit
} from '@shared/types'
import { pictureUrl } from '../common/cover'
import { Icon } from '../common/icons'
import { artBox } from '../songs/Card'
import { Panel, Switch } from '../songs/Panel'
import { Cropper } from './Cropper'
import { takePicture, usePicture } from './picture'
import './studio.css'

const { mirage } = window
/** Below the card, which moves to the top of the screen while it is worked on. */
export const STUDIO_TOP = 104
const INNER = 304

export type Target =
  | {
      kind: 'song'
      /** The song as its file describes it, and everything on the same album. */
      track: Track
      saved: TrackEdit | undefined
      album: Track[]
    }
  | { kind: 'group'; group: Group }

/** Work in progress. It lives outside the panel, so hiding the songs doesn't lose it. */
export interface Draft {
  /** The card in the list. */
  row: string
  id: string
  patch: Patch<TrackEdit>
  whole: boolean
  /** Asking whether to save before closing. */
  leaving: boolean
}

/** True when saving would change something. */
export function isDirty(target: Target, draft: Draft): boolean {
  const { patch, whole } = draft
  if (whole) return Object.keys(patch).length > 0
  const { title, ...rest } = patch
  if (target.kind === 'group' && title && title.trim() !== target.group.name) return true
  const saved = savedIn(target) ?? null
  const after = mergeEdit(saved ?? undefined, target.kind === 'song' ? patch : rest)
  return JSON.stringify(after) !== JSON.stringify(saved)
}

const savedIn = (target: Target): TrackEdit | undefined =>
  target.kind === 'song' ? target.saved : target.group.look

/** The song or group with the unsaved changes on it. */
export function preview(target: Target, patch: Patch<TrackEdit>): Look & { title: string } {
  if (target.kind === 'song') {
    return applyEdit(target.track, mergeEdit(target.saved, patch) ?? undefined)
  }
  const { title, ...rest } = patch
  return { title: title || target.group.name, ...mergeEdit(target.group.look, rest) }
}

const NOTHING: Patch<TrackEdit> = {
  title: null,
  artist: null,
  album: null,
  jacket: null,
  tint: null,
  fill: null,
  shine: null
}

const hasLook = (edit: TrackEdit | undefined): boolean =>
  !!edit && !!(edit.jacket || edit.tint || edit.fill || edit.shine)

type Tab = 'jacket' | 'glass' | 'details'
type Source = 'original' | 'picture' | 'drawn'

export function Studio(props: {
  side: Side
  open: boolean
  target: Target
  draft: Draft
  onChange(change: Partial<Draft>): void
  onSave(): void
  onLeave(): void
  onDiscard(): void
}): ReactElement {
  const { side, open, target, draft, onChange } = props
  const { patch, whole } = draft
  const song = target.kind === 'song' ? target : null
  const look = preview(target, patch)
  const set = (change: Patch<TrackEdit>): void =>
    onChange({ patch: { ...patch, ...change }, leaving: false })

  const playlist = target.kind === 'group' && target.group.playlistId !== undefined
  const tabs: [Tab, string][] = [
    ['jacket', 'Jacket'],
    ['glass', 'Glass'],
    ...(song || playlist ? [['details', song ? 'Details' : 'Name'] as [Tab, string]] : [])
  ]
  const [tab, setTab] = useState<Tab>('jacket')
  const [resets, setResets] = useState(0)
  const dirty = isDirty(target, draft)
  const saved = savedIn(target)
  const touched = whole || saved !== undefined || dirty
  const count = song && whole ? song.album.length : 1

  const footer = draft.leaving ? (
    <>
      <span className="ask">Keep your changes?</span>
      <button type="button" className="wide" onClick={props.onDiscard}>
        Discard
      </button>
      <button type="button" className="wide main" autoFocus onClick={props.onSave}>
        Save
      </button>
    </>
  ) : (
    <>
      <button
        type="button"
        className="wide quiet"
        disabled={!touched}
        title="Go back to how it was before you changed anything"
        onClick={() => {
          onChange({ patch: song ? NOTHING : { ...NOTHING, title: undefined } })
          setResets(resets + 1)
        }}
      >
        <Icon name="undo" size={15} />
        Reset
      </button>
      <button type="button" className="wide main" disabled={!dirty} onClick={props.onSave}>
        {count > 1 ? `Save to ${countSongs(count)}` : 'Save'}
      </button>
    </>
  )

  return (
    <Panel
      side={side}
      open={open}
      top={STUDIO_TOP}
      title="Studio"
      footer={footer}
      onClose={props.onLeave}
    >
      {song && song.album.length > 1 && (
        <Pick<'one' | 'all'>
          label="What to change"
          value={whole ? 'all' : 'one'}
          options={{
            one: 'This song',
            all: song.track.album === 'Unknown album' ? 'Whole folder' : 'Whole album'
          }}
          onChange={(v) => onChange({ whole: v === 'all' })}
        />
      )}
      {song && whole && !dirty && hasLook(saved) && (
        <button
          type="button"
          className="wide"
          onClick={() => {
            const { jacket, tint, fill, shine } = saved!
            set({ jacket: jacket ?? null, tint: tint ?? null, fill: !!fill, shine: !!shine })
          }}
        >
          <Icon name="brush" />
          Give them all this look
        </button>
      )}

      <div className="tabs" role="tablist" aria-label="Studio">
        {tabs.map(([id, name]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
          >
            {name}
          </button>
        ))}
      </div>

      {tab === 'jacket' && (
        <JacketTab key={resets} side={side} song={song?.track ?? null} look={look} set={set} />
      )}
      {tab === 'glass' && (
        <GlassTab song={song?.track ?? null} look={look} patch={patch} set={set} />
      )}
      {tab === 'details' && song && (
        <>
          {whole ? (
            <p>These go on all {song.album.length} songs. Titles stay as they are.</p>
          ) : (
            <Field name="title" label="Title" target={song} look={look as Track} set={set} />
          )}
          <Field name="artist" label="Artist" target={song} look={look as Track} set={set} />
          <Field name="album" label="Album" target={song} look={look as Track} set={set} />
        </>
      )}
      {tab === 'details' && playlist && (
        <label className="labelled">
          <span>Name</span>
          <input
            className="field"
            maxLength={60}
            value={patch.title ?? target.group.name}
            onChange={(e) => set({ title: e.target.value })}
          />
        </label>
      )}
    </Panel>
  )
}

function Field(props: {
  name: 'title' | 'artist' | 'album'
  label: string
  target: Target & { kind: 'song' }
  look: Track
  set(change: Patch<TrackEdit>): void
}): ReactElement {
  const { name, label, target, look, set } = props
  const original = target.track[name]
  // While typing, show exactly what was typed. An empty field goes back to the original.
  const [typed, setTyped] = useState<string | null>(null)
  const value = typed ?? look[name]
  return (
    <div className="labelled">
      <label htmlFor={`studio-${name}`}>{label}</label>
      <div className="with-undo">
        <input
          id={`studio-${name}`}
          className="field"
          maxLength={200}
          placeholder={original}
          value={value}
          onChange={(e) => {
            setTyped(e.target.value)
            set({ [name]: e.target.value.trim() === original ? null : e.target.value })
          }}
          onBlur={() => setTyped(null)}
        />
        {look[name] !== original && (
          <button
            type="button"
            className="icon"
            aria-label={`Back to the original ${label.toLowerCase()}`}
            title={`Back to "${original}"`}
            onClick={() => {
              setTyped(null)
              set({ [name]: null })
            }}
          >
            <Icon name="undo" size={15} />
          </button>
        )}
      </div>
    </div>
  )
}

function JacketTab(props: {
  side: Side
  song: Track | null
  look: Look
  set(change: Patch<TrackEdit>): void
}): ReactElement {
  const { side, song, look, set } = props
  const { jacket } = look
  const now: Source = !jacket
    ? 'original'
    : jacket.kind === 'drawn'
      ? 'drawn'
      : jacket.picture === 'own'
        ? 'original'
        : 'picture'
  const [source, setSource] = useState<Source>(now)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  // The last picture and drawing come back when you switch away and return.
  const [kept, setKept] = useState<{ picture?: PictureJacket; drawn?: DrawnJacket }>({})
  if (jacket?.kind === 'drawn' && kept.drawn !== jacket) setKept({ ...kept, drawn: jacket })
  if (jacket?.kind === 'picture' && jacket.picture !== 'own' && kept.picture !== jacket) {
    setKept({ ...kept, picture: jacket })
  }

  const own = usePicture(song?.cover ? pictureUrl('own', song.id) : null)
  const cover: PictureJacket | null =
    song && own
      ? {
          kind: 'picture',
          picture: 'own',
          ratio: own.ratio,
          card: MIDDLE,
          disc: MIDDLE,
          tint: song.tint
        }
      : null
  const shown =
    jacket?.kind === 'picture' ? jacket : source === 'original' && !jacket ? cover : null

  const take = async (blob: Blob | null | undefined, address = false): Promise<void> => {
    if (!blob) {
      setSource('picture')
      setProblem(
        address
          ? 'That picture is still on a web page. Copy it there, then press Ctrl + V here.'
          : 'There was no picture in that.'
      )
      return
    }
    setBusy(true)
    const picture = await takePicture(blob)
    setBusy(false)
    setSource('picture')
    setProblem(picture ? null : "Mirage can't open that as a picture. Try a JPG, PNG or WebP.")
    if (!picture) return
    set({
      jacket: {
        kind: 'picture',
        picture: picture.id,
        ratio: picture.ratio,
        card: MIDDLE,
        disc: MIDDLE,
        tint: glassTint(picture.colours[0] ?? '#1f3d4d')
      }
    })
  }
  const taken = useEffectEvent(take)

  useEffect(() => {
    const onPaste = (e: ClipboardEvent): void => {
      const picture = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
      if (!picture) return
      e.preventDefault()
      void taken(picture)
    }
    const onDrop = (e: DragEvent): void => {
      e.preventDefault()
      const types = e.dataTransfer?.types ?? []
      void taken(e.dataTransfer?.files[0], types.includes('text/uri-list'))
    }
    window.addEventListener('paste', onPaste)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('paste', onPaste)
      window.removeEventListener('drop', onDrop)
    }
  }, [])

  const choose = (next: Source): void => {
    setSource(next)
    setProblem(null)
    if (next === 'original') set({ jacket: null })
    else if (next === 'picture') set({ jacket: kept.picture ?? null })
    else set({ jacket: kept.drawn ?? jacketFor(song?.id ?? String(Math.random())) })
  }

  const crop = (change: Partial<PictureJacket>): void => {
    if (shown) set({ jacket: { ...shown, ...change } })
  }
  const box = artBox(look, side)
  const hasPicture = now === 'picture'

  return (
    <div className="tab" role="tabpanel" aria-label="Jacket">
      <Pick<Source>
        label="Jacket"
        value={source}
        options={{ original: song ? 'Original' : 'Mixed', picture: 'Picture', drawn: 'Drawn' }}
        onChange={choose}
      />

      {source === 'picture' && (
        <button
          type="button"
          className={`drop ${hasPicture ? 'small' : ''}`}
          disabled={busy}
          onClick={() => file.current?.click()}
        >
          <Icon name="picture" size={hasPicture ? 17 : 26} />
          <span>
            {busy
              ? 'Opening the picture'
              : hasPicture
                ? 'Use another picture'
                : 'Drop a picture here, paste one, or click to choose'}
          </span>
        </button>
      )}
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const [picture] = e.target.files ?? []
          e.target.value = ''
          if (picture) void take(picture)
        }}
      />
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}

      {source !== 'drawn' && shown && (
        <>
          <Cropper
            label="On the card"
            jacket={shown}
            trackId={song?.id ?? null}
            crop={shown.card}
            width={INNER}
            height={Math.round(INNER / box)}
            onChange={(card) => crop({ card })}
          />
          {song && (
            <Cropper
              label="On the player"
              jacket={shown}
              trackId={song.id}
              crop={shown.disc}
              width={76}
              height={76}
              round
              onChange={(disc) => crop({ disc })}
            />
          )}
        </>
      )}
      {source === 'original' && !shown && (
        <p>
          {!song
            ? 'Mirage mixes the covers of the songs inside.'
            : song.cover
              ? 'This is the cover inside the music file.'
              : 'This file has no cover, so Mirage drew one.'}
        </p>
      )}
      {source === 'drawn' && jacket?.kind === 'drawn' && (
        <Drawing jacket={jacket} onChange={(next) => set({ jacket: next })} />
      )}

      <Switch label="Cover the whole card" on={!!look.fill} onChange={(fill) => set({ fill })} />
    </div>
  )
}

function Drawing(props: {
  jacket: DrawnJacket
  onChange(jacket: DrawnJacket): void
}): ReactElement {
  const { jacket, onChange } = props
  const random = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!
  const surprise = (): void => {
    const others = SHAPE_NAMES.filter((s) => s !== jacket.shape)
    onChange({ kind: 'drawn', shape: random(others), colours: random(PALETTES) })
  }
  const names = ['Light', 'Middle', 'Dark'] as const
  return (
    <>
      <div className="shapes">
        {SHAPE_NAMES.map((shape) => (
          <button
            key={shape}
            type="button"
            aria-label={SHAPES[shape].name}
            title={SHAPES[shape].name}
            aria-pressed={shape === jacket.shape}
            style={{ background: drawJacket({ ...jacket, shape }) }}
            onClick={() => onChange({ ...jacket, shape })}
          />
        ))}
      </div>
      <div className="palettes">
        {PALETTES.map((colours, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Colours ${i + 1}`}
            aria-pressed={colours.join() === jacket.colours.join()}
            onClick={() => onChange({ ...jacket, colours })}
          >
            {colours.map((c) => (
              <i key={c} style={{ background: c }} />
            ))}
          </button>
        ))}
      </div>
      <div className="colours">
        {names.map((name, i) => (
          <label key={name}>
            <input
              type="color"
              value={jacket.colours[i]}
              onChange={(e) => {
                const colours: Palette = [...jacket.colours]
                colours[i] = e.target.value
                onChange({ ...jacket, colours })
              }}
            />
            {name}
          </label>
        ))}
        <button type="button" className="wide" onClick={surprise}>
          <Icon name="dice" />
          Surprise me
        </button>
      </div>
    </>
  )
}

function GlassTab(props: {
  song: Track | null
  look: Look
  patch: Patch<TrackEdit>
  set(change: Patch<TrackEdit>): void
}): ReactElement {
  const { song, look, set } = props
  const { jacket } = look
  const picture =
    jacket?.kind === 'picture' ? jacket.picture : !jacket && song?.cover ? 'own' : null
  const loaded = usePicture(picture && pictureUrl(picture, song?.id ?? null))
  const drawn = jacket?.kind === 'drawn' ? jacket : !picture && song ? jacketFor(song.id) : null
  const found = drawn ? drawn.colours : (loaded?.colours ?? [])
  const own = jacket ? jacketTint(jacket as Jacket) : (song?.tint ?? null)

  // Different colours can look the same once they are dark enough for glass.
  const dark = [...found, ...toPalette([...found])].map(glassTint)
  const choices = distinct(dark, own ? [own] : []).slice(0, 5)
  const chosen = look.tint && look.tint !== own ? look.tint : null
  return (
    <div className="tab" role="tabpanel" aria-label="Glass">
      <h2>Glass colour</h2>
      <div className="swatches">
        <Swatch
          label={own ? 'The colour that goes with the jacket' : 'Clear'}
          colour={own ?? '#7fa9b5'}
          on={!chosen}
          onPick={() => set({ tint: null })}
        />
        {choices.map((c) => (
          <Swatch
            key={c}
            label={`Colour ${c}`}
            colour={c}
            on={chosen === c}
            onPick={() => set({ tint: c })}
          />
        ))}
        <label className="own-colour" title="Any other colour">
          <input
            type="color"
            aria-label="Any other colour"
            value={chosen ?? own ?? '#7fa9b5'}
            onChange={(e) => set({ tint: e.target.value })}
          />
          <Icon name="plus" size={16} />
        </label>
      </div>
      <p>Bright colours are darkened a little, so the title stays readable.</p>
      <Switch
        label="Shine"
        hint="Light runs over the card when you select it or point at it."
        on={!!look.shine}
        onChange={(shine) => set({ shine })}
      />
    </div>
  )
}

function Swatch(props: {
  label: string
  colour: string
  on: boolean
  onPick(): void
}): ReactElement {
  return (
    <button
      type="button"
      className="swatch"
      aria-label={props.label}
      title={props.label}
      aria-pressed={props.on}
      style={{ background: props.colour }}
      onClick={props.onPick}
    >
      {props.on && <Icon name="check" size={16} />}
    </button>
  )
}

function Pick<T extends string>(props: {
  label: string
  value: T
  options: Record<T, ReactNode>
  onChange(value: T): void
}): ReactElement {
  const options = Object.entries(props.options) as [T, ReactNode][]
  return (
    <div
      className="choice"
      role="group"
      aria-label={props.label}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map(([value, text]) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === props.value}
          onClick={() => props.onChange(value)}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

/** Sends a finished draft to the main process, which keeps it. */
export function saveDraft(target: Target, draft: Draft): void {
  const { patch, whole } = draft
  if (target.kind === 'group') {
    const { group } = target
    const { title, jacket, tint, fill, shine } = patch
    if (group.playlistId && title) {
      mirage.user({ type: 'playlist:rename', id: group.playlistId, name: title })
    }
    mirage.user({ type: 'look', key: group.key, patch: { jacket, tint, fill, shine } })
    return
  }
  const ids = whole ? target.album.map((t) => t.id) : [target.track.id]
  const change = { ...patch }
  // One title for a whole album is never what anyone wants. Resetting them all is fine.
  if (whole && change.title) delete change.title
  mirage.user({ type: 'edit', ids, patch: change })
}
