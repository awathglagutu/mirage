import { useCallback, useEffect, useRef, useState } from 'react'
import type { Playback, Track } from '@shared/types'

/** Pressing "previous" later than this goes back to the start of the song first. */
const RESTART_AFTER = 3
const SAVE_EVERY = 5

export interface AudioControls {
  element: HTMLAudioElement
  time: number
  length: number
  seek(seconds: number): void
  previous(): void
}

/** Plays whatever the state says is playing, and reports back how it goes. */
export function useAudio(
  playback: Playback,
  track: Track | undefined,
  volume: number,
  resume: number,
  onProblem: (track: Track) => void
): AudioControls {
  const [audio] = useState(() => {
    const element = new Audio()
    // Without this, the browser hands the visualizer only silence.
    element.crossOrigin = 'anonymous'
    return element
  })
  const [time, setTime] = useState(resume)
  const [length, setLength] = useState(0)
  const failures = useRef(0)
  const loaded = useRef<string | null>(null)
  const [opened] = useState(playback.startId)
  const latest = useRef({ playback, track, onProblem })
  useEffect(() => {
    latest.current = { playback, track, onProblem }
  })

  const id = playback.trackId
  useEffect(() => {
    if (!id) {
      audio.removeAttribute('src')
      audio.load()
      loaded.current = null
      return
    }
    const first = loaded.current === null
    if (loaded.current !== id) {
      audio.src = `mirage://track/${id}`
      loaded.current = id
    }
    // After a restart, or a crash of this page, carry on where the song was left.
    const from = first && playback.startId === opened ? resume : 0
    audio.currentTime = from
    setTime(from)
  }, [audio, id, playback.startId, opened, resume])

  useEffect(() => {
    if (!id) return
    if (playback.playing)
      audio.play().catch(() => {}) // problems arrive as an "error" event
    else audio.pause()
  }, [audio, id, playback.playing, playback.startId])

  useEffect(() => {
    // Loudness is heard on a curve, so a straight line feels wrong at the low end.
    audio.volume = (volume / 100) ** 2
  }, [audio, volume])

  useEffect(() => {
    let saved = 0
    const onTime = (): void => {
      setTime(audio.currentTime)
      if (Math.abs(audio.currentTime - saved) < SAVE_EVERY) return
      saved = audio.currentTime
      window.mirage.progress(saved)
    }
    const onPause = (): void => window.mirage.progress(audio.currentTime)
    const onLength = (): void => setLength(Number.isFinite(audio.duration) ? audio.duration : 0)
    const onPlaying = (): void => {
      failures.current = 0
    }
    const onEnded = (): void => window.mirage.dispatch({ type: 'ended' })
    const onError = (): void => {
      const { playback: p, track: t } = latest.current
      if (!audio.hasAttribute('src') || !t) return
      onProblemOnce(t)
      // Skip a broken file, but don't race through a whole list of them.
      if (p.playing && ++failures.current < 4) {
        setTimeout(() => window.mirage.dispatch({ type: 'next' }), 1500)
      } else window.mirage.dispatch({ type: 'pause' })
    }
    const onProblemOnce = (t: Track): void => latest.current.onProblem(t)

    const events: [string, () => void][] = [
      ['timeupdate', onTime],
      ['pause', onPause],
      ['durationchange', onLength],
      ['playing', onPlaying],
      ['ended', onEnded],
      ['error', onError]
    ]
    for (const [name, listener] of events) audio.addEventListener(name, listener)
    return () => {
      for (const [name, listener] of events) audio.removeEventListener(name, listener)
    }
  }, [audio])

  const seek = useCallback(
    (seconds: number) => {
      audio.currentTime = seconds
      setTime(seconds)
      window.mirage.progress(seconds)
    },
    [audio]
  )

  const previous = useCallback(() => {
    if (audio.currentTime > RESTART_AFTER) seek(0)
    else window.mirage.dispatch({ type: 'prev' })
  }, [audio, seek])

  useMediaKeys(audio, track, playback.playing, seek, previous)

  return { element: audio, time, length: length || track?.duration || 0, seek, previous }
}

/** Media keys, and the song in the Windows volume pop-up and on the lock screen. */
function useMediaKeys(
  audio: HTMLAudioElement,
  track: Track | undefined,
  playing: boolean,
  seek: (seconds: number) => void,
  previous: () => void
): void {
  useEffect(() => {
    const media = navigator.mediaSession
    media.setActionHandler('play', () => window.mirage.dispatch({ type: 'toggle' }))
    media.setActionHandler('pause', () => window.mirage.dispatch({ type: 'pause' }))
    media.setActionHandler('nexttrack', () => window.mirage.dispatch({ type: 'next' }))
    media.setActionHandler('previoustrack', previous)
    media.setActionHandler('seekto', (e) => seek(e.seekTime ?? audio.currentTime))
  }, [audio, seek, previous])

  useEffect(() => {
    navigator.mediaSession.playbackState = track ? (playing ? 'playing' : 'paused') : 'none'
  }, [track, playing])

  useEffect(() => {
    if (!track) {
      navigator.mediaSession.metadata = null
      return
    }
    const { title, artist, album } = track
    const show = (artwork: MediaImage[]): void => {
      navigator.mediaSession.metadata = new MediaMetadata({ title, artist, album, artwork })
    }
    show([])
    const { jacket } = track
    const picture = jacket?.kind === 'picture' && jacket.picture !== 'own' ? jacket.picture : null
    if (jacket?.kind === 'drawn' || (!picture && !track.cover)) return

    // Windows can't open mirage:// addresses, so hand it the picture itself.
    let url: string | null = null
    let stale = false
    fetch(picture ? `mirage://jacket/${picture}` : `mirage://cover/${track.id}`)
      .then((r) => r.blob())
      .then((blob) => {
        if (stale) return
        url = URL.createObjectURL(blob)
        show([{ src: url, sizes: '480x480', type: 'image/jpeg' }])
      })
      .catch(() => {})
    return () => {
      stale = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [track])
}
