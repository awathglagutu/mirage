import { useEffect } from 'react'
import { toBands } from '@shared/sound'

/** `captureStream` is missing from the DOM types. */
type Capturable = HTMLAudioElement & { captureStream(): MediaStream }

const EVERY = 1000 / 60

/**
 * Sends what is playing to the visualizer. It listens to a copy of the sound,
 * so the music itself takes the same path as always, and the volume makes no
 * difference to the picture.
 */
export function useSoundFeed(audio: HTMLAudioElement, active: boolean): void {
  useEffect(() => {
    if (!active) return
    const context = new AudioContext()
    const analyser = context.createAnalyser()
    // Short enough to catch a drum hit, long enough to tell low notes apart.
    analyser.fftSize = 2048
    analyser.smoothingTimeConstant = 0.1
    analyser.minDecibels = -72
    analyser.maxDecibels = -14

    let stream: MediaStream | null = null
    let source: MediaStreamAudioSourceNode | null = null
    const disconnect = (): void => {
      source?.disconnect()
      source = null
      for (const track of stream?.getTracks() ?? []) track.stop()
      stream = null
    }
    // A copy only lasts as long as its song, so take a new one for each.
    const connect = (): void => {
      disconnect()
      stream = (audio as Capturable).captureStream()
      if (!stream.getAudioTracks().length) return
      source = context.createMediaStreamSource(stream)
      source.connect(analyser)
    }
    connect()
    audio.addEventListener('playing', connect)

    const bins = new Uint8Array(analyser.frequencyBinCount)
    const timer = window.setInterval(() => {
      analyser.getByteFrequencyData(bins)
      window.mirage.sendSound(toBands(bins, context.sampleRate))
    }, EVERY)

    return () => {
      window.clearInterval(timer)
      audio.removeEventListener('playing', connect)
      disconnect()
      void context.close()
    }
  }, [audio, active])
}
