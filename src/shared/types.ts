import type { Part } from './geometry'

export type Side = 'left' | 'right'
export type GroupBy = 'folder' | 'artist' | 'album'
/** The two looks of the big view. */
export type BigView = 'sliver' | 'horizon'

/** Which part of a picture shows, and how close. `x` and `y` run from 0 to 1. */
export interface Crop {
  x: number
  y: number
  zoom: number
}

export interface PictureJacket {
  kind: 'picture'
  /** Id of a picture the user added, or 'own' for the cover inside the music file. */
  picture: string
  /** Width divided by height. */
  ratio: number
  /** The same picture is cropped twice: a wide strip on the card, a circle on the player. */
  card: Crop
  disc: Crop
  tint: string
}

export type ShapeName =
  | 'sun'
  | 'mirage'
  | 'stripes'
  | 'rings'
  | 'moons'
  | 'dots'
  | 'slices'
  | 'blinds'
  | 'peaks'
  | 'tiles'

/** Light, middle and dark. */
export type Palette = [light: string, middle: string, dark: string]

export interface DrawnJacket {
  kind: 'drawn'
  shape: ShapeName
  colours: Palette
}

export type Jacket = PictureJacket | DrawnJacket

/** Everything that changes how a card looks. Anything left out stays as it was. */
export interface Look {
  jacket?: Jacket
  /** Colour of the glass. */
  tint?: string
  /** The jacket covers the whole card instead of fading in at one end. */
  fill?: boolean
  /** Light runs over the card when it is selected or pointed at. */
  shine?: boolean
}

/** What the user changed about a song. Kept in Mirage, never written to the file. */
export interface TrackEdit extends Look {
  title?: string
  artist?: string
  album?: string
}

/** A change to an edit. `null` goes back to the original. */
export type Patch<T> = { [K in keyof T]?: T[K] | null }

export interface Track extends Look {
  /** Worked out from the sound itself, so it survives moving or renaming the file. */
  id: string
  title: string
  artist: string
  album: string
  /** Seconds. */
  duration: number
  /** Position on the album, 0 when the file doesn't say. */
  no: number
  /** Name of the folder the file is in. */
  folder: string
  /** True when the file carries its own cover picture. */
  cover: boolean
  /** Dark colour taken from the cover, used to tint the glass. */
  tint: string
  /** What the file says. Only there when the user changed something. */
  original?: { title: string; artist: string; album: string; tint: string }
}

export interface Library {
  tracks: Track[]
  scan: { busy: boolean; done: number; total: number }
}

export interface Playback {
  trackId: string | null
  playing: boolean
  /** Goes up each time a song has to start from the beginning. */
  startId: number
  shuffle: boolean
  repeat: boolean
  /** Songs marked "play next". */
  queue: string[]
  /** What shuffle picked to come after those. Empty while shuffle is off. */
  ahead: string[]
  /** The list the current song was picked from. */
  context: string[]
  contextKey: string
  history: string[]
}

export interface Playlist {
  id: string
  name: string
  trackIds: string[]
}

export interface UserData {
  loved: string[]
  playlists: Playlist[]
  /** Changes made in the studio, by song. */
  edits: Record<string, TrackEdit>
  /** The same for playlists, folders, artists and albums, by the key of their group. */
  looks: Record<string, Look>
}

export interface Settings {
  folders: string[]
  groupBy: GroupBy
  /** 0 to 100. */
  volume: number
  /** How dark the glass is, 30 to 90. */
  darkness: number
  /** Blur what is really behind the player, instead of a flat tint. */
  liveGlass: boolean
  /** Let screenshots, recordings and screen sharing see Mirage. The live glass rests meanwhile. */
  inScreenshots: boolean
  /** Which edge the songs come from. */
  songsFrom: 'auto' | Side
  fadeWhenIdle: boolean
  startWithWindows: boolean
  bigView: BigView
  /** Size of the big view, 1 being normal. Both looks share it. */
  horizonScale: number
}

/** Where the player sits. `y` is a fraction of the free height of the screen. */
export interface Dock {
  displayId: number
  side: Side
  y: number
}

export interface Ui {
  songsOpen: boolean
  /** Side the player is docked to. */
  side: Side
  /** Side the songs are shown on. */
  songsSide: Side
  /** True when the player opens upwards. */
  growUp: boolean
  tucked: boolean
  /** While the studio is open, the songs stay when another app gets the focus. */
  studio: boolean
  displayId: number
  shortcut: string | null
  /** Restarts Mirage when it is stuck. */
  restartShortcut: string | null
}

/**
 * The big view with the visualizer, whichever look it has.
 * - pulling: a card is being pulled, but has not let go yet
 * - back: it was not pulled far enough and springs back
 * - loose: it let go and grows, still under the pointer
 * - open: it was put down
 * - closing: it turns back into a card at the edge
 */
export interface HorizonView {
  phase: 'hidden' | 'pulling' | 'back' | 'loose' | 'open' | 'closing'
  /** The song on the card that was pulled. */
  trackId: string | null
  /** The edge the card came from, or goes to. */
  side: Side
  displayId: number
}

/** A card being pulled out of the list. `x` and `y` are its middle on the screen. */
export interface Pull {
  id: string
  context: string[]
  contextKey: string
  side: Side
  x: number
  y: number
  /** Where the pointer took hold of it. */
  from: { x: number; y: number }
}

export interface AppState {
  library: Library
  playback: Playback
  user: UserData
  settings: Settings
  ui: Ui
  horizon: HorizonView
}

export type Action =
  | { type: 'play'; id: string; context?: string[]; contextKey?: string }
  | { type: 'toggle' }
  | { type: 'pause' }
  | { type: 'next'; steps?: number }
  | { type: 'prev'; steps?: number }
  | { type: 'ended' }
  | { type: 'shuffle' }
  | { type: 'repeat' }
  | { type: 'queue'; id: string }

export type UserAction =
  | { type: 'love'; id: string }
  | { type: 'playlist:create'; name: string; trackId?: string }
  | { type: 'playlist:rename'; id: string; name: string }
  | { type: 'playlist:delete'; id: string }
  | { type: 'playlist:toggle'; id: string; trackId: string }
  | { type: 'edit'; ids: string[]; patch: Patch<TrackEdit> }
  | { type: 'look'; key: string; patch: Patch<Look> }

export type Command =
  | { type: 'songs'; open?: boolean }
  | { type: 'tuck'; on: boolean }
  | { type: 'studio'; on: boolean }
  | { type: 'horizon:pull'; pull: Pull }
  | { type: 'horizon:release' }
  | { type: 'horizon:drag'; phase: 'start'; from: { x: number; y: number } }
  | { type: 'horizon:drag'; phase: 'end' }
  | { type: 'horizon:show'; pull?: Pull }
  | { type: 'horizon:close' }
  | { type: 'folder:add' }
  | { type: 'folder:remove'; path: string }
  | { type: 'rescan' }
  | { type: 'show-file'; id: string }
  | { type: 'quit' }

/** How far the song is, in seconds. */
export interface Clock {
  at: number
  length: number
}

export type Control = { type: 'seek'; to: number } | { type: 'previous' }

/** What the preload script exposes as `window.mirage`. */
export interface MirageApi {
  platform: string
  getState(): Promise<AppState>
  getResume(): Promise<number>
  onState(listener: (patch: Partial<AppState>) => void): () => void
  onAnnounce(listener: (message: { title: string; detail: string }) => void): () => void
  dispatch(action: Action): void
  user(action: UserAction): void
  settings(patch: Partial<Settings>): void
  command(command: Command): void
  /** Tells the main process how far the song is, so it can carry on after a restart. */
  progress(seconds: number): void
  /** Tells which parts of this window can be seen. The rest of it lets the mouse through. */
  parts(parts: Part[]): void
  /**
   * Where the mouse is in this window, also over the empty parts, where the page
   * can't feel it. Null once it is gone. Only the big view hears this.
   */
  onMouse(listener: (at: { x: number; y: number } | null) => void): () => void
  /** How loud each band is, many times a second. */
  sendSound(sound: Float32Array): void
  onSound(listener: (sound: Float32Array) => void): () => void
  sendTime(time: Clock): void
  onTime(listener: (time: Clock) => void): () => void
  /** For what only the player can do, because it holds the audio. */
  control(control: Control): void
  onControl(listener: (control: Control) => void): () => void
  drag(phase: 'start' | 'end'): void
  /** Keeps a picture for a jacket and returns its id, or null when it can't be used. */
  addPicture(jpeg: ArrayBuffer): Promise<string | null>
  /** Capture source id of the screen the player is on. */
  screenSource(displayId: number): Promise<ScreenSource | null>
}

export interface ScreenSource {
  id: string
  /** Bounds of the screen in window coordinates. */
  bounds: { x: number; y: number; width: number; height: number }
}
