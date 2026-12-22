export type Side = 'left' | 'right'
export type GroupBy = 'folder' | 'artist' | 'album'

export interface Track {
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
  /** Which edge the songs come from. */
  songsFrom: 'auto' | Side
  fadeWhenIdle: boolean
  startWithWindows: boolean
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
  displayId: number
  shortcut: string | null
}

export interface AppState {
  library: Library
  playback: Playback
  user: UserData
  settings: Settings
  ui: Ui
}

export type Action =
  | { type: 'play'; id: string; context?: string[]; contextKey?: string }
  | { type: 'toggle' }
  | { type: 'pause' }
  | { type: 'next' }
  | { type: 'prev' }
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

export type Command =
  | { type: 'songs'; open?: boolean }
  | { type: 'tuck'; on: boolean }
  | { type: 'folder:add' }
  | { type: 'folder:remove'; path: string }
  | { type: 'rescan' }
  | { type: 'show-file'; id: string }
  | { type: 'quit' }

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
  /** Lets clicks through the empty parts of the player window. */
  solid(on: boolean): void
  drag(phase: 'start' | 'end'): void
  /** Capture source id of the screen the player is on. */
  screenSource(displayId: number): Promise<ScreenSource | null>
}

export interface ScreenSource {
  id: string
  /** Bounds of the screen in window coordinates. */
  bounds: { x: number; y: number; width: number; height: number }
}
