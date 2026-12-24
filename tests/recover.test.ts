import type { BrowserWindow } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { recover } from '../src/main/recover'

describe('a page that crashes', () => {
  let crash: (reason?: string) => void
  let reload: ReturnType<typeof vi.fn>
  let told: boolean[]

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    reload = vi.fn()
    told = []
    const window = {
      isDestroyed: () => false,
      getTitle: () => 'Mirage',
      webContents: {
        reload,
        on: (_: string, gone: (event: unknown, details: { reason: string }) => void) => {
          crash = (reason = 'crashed') => gone({}, { reason })
        }
      }
    }
    recover(window as unknown as BrowserWindow, (again) => told.push(again))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('comes back', () => {
    crash()
    expect(reload).toHaveBeenCalledTimes(1)
    expect(told).toEqual([true])
  })

  it('stays away when it keeps crashing', () => {
    crash()
    crash()
    crash()
    expect(reload).toHaveBeenCalledTimes(2)
    expect(told).toEqual([true, true, false])
  })

  it('may crash again much later', () => {
    for (let i = 0; i < 5; i++) {
      crash()
      vi.advanceTimersByTime(61_000)
    }
    expect(reload).toHaveBeenCalledTimes(5)
  })

  it('is left alone when it was meant to go', () => {
    crash('clean-exit')
    expect(reload).not.toHaveBeenCalled()
  })
})
