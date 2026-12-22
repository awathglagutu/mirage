import { useEffect, useRef, useState } from 'react'

/** The volume can change in two windows. Follow the other one, but never fight the hand. */
export function useVolume(saved: number): [volume: number, change: (volume: number) => void] {
  const [volume, setVolume] = useState(saved)
  const touched = useRef(0)
  useEffect(() => {
    // What comes back while a slider moves is already old.
    const wait = Math.max(0, 300 - (performance.now() - touched.current))
    const timer = window.setTimeout(() => setVolume(saved), touched.current ? wait : 0)
    return () => window.clearTimeout(timer)
  }, [saved])
  const change = (value: number): void => {
    const next = Math.max(0, Math.min(100, Math.round(value)))
    touched.current = performance.now()
    setVolume(next)
    window.mirage.settings({ volume: next })
  }
  return [volume, change]
}
