import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listenForRestart, runHelper } from '../src/main/restart'

const mocks = vi.hoisted(() => ({
  register: vi.fn(),
  spawn: vi.fn(),
  exit: vi.fn(),
  relaunch: vi.fn()
}))
vi.mock('node:child_process', () => ({ spawn: mocks.spawn }))
vi.mock('electron', () => ({
  app: {
    isPackaged: false,
    setPath: () => {},
    disableHardwareAcceleration: () => {},
    commandLine: { appendSwitch: () => {} },
    whenReady: () => Promise.resolve(),
    exit: mocks.exit,
    relaunch: mocks.relaunch
  },
  globalShortcut: { register: mocks.register }
}))

beforeEach(() => vi.clearAllMocks())

describe('Mirage with its helper', () => {
  let helper: EventEmitter
  const close = vi.fn()
  const available = vi.fn()

  beforeEach(() => {
    helper = new EventEmitter()
    mocks.spawn.mockReturnValue(helper)
    listenForRestart(close, available)
  })

  it('starts a helper that outlives it', () => {
    expect(mocks.spawn.mock.lastCall![2]).toMatchObject({ detached: true })
  })

  it('says whether the shortcut works', () => {
    helper.emit('message', 'taken')
    expect(available).toHaveBeenLastCalledWith(false)
    helper.emit('message', 'ready')
    expect(available).toHaveBeenLastCalledWith(true)
    expect(close).not.toHaveBeenCalled()
  })

  it('closes when the helper says so', () => {
    helper.emit('message', 'close')
    expect(close).toHaveBeenCalledOnce()
  })

  it('listens by itself when the helper is gone', () => {
    mocks.register.mockReturnValue(true)
    helper.emit('exit', 1)
    expect(available).toHaveBeenLastCalledWith(true)
    mocks.register.mock.lastCall![1]()
    expect(mocks.relaunch).toHaveBeenCalledOnce()
    expect(close).toHaveBeenCalledOnce()
  })
})

describe('the helper', () => {
  const real = { send: process.send, connected: process.connected }
  const send = vi.fn()
  const kill = vi.spyOn(process, 'kill').mockReturnValue(true)

  beforeEach(async () => {
    vi.useFakeTimers()
    Object.assign(process, { send, connected: true })
    mocks.register.mockReturnValue(true)
    runHelper()
    await Promise.resolve()
  })

  afterEach(() => {
    vi.useRealTimers()
    process.removeAllListeners('disconnect')
    Object.assign(process, real)
  })

  const press = (): void => mocks.register.mock.lastCall![1]()

  it('asks first, and only then closes Mirage by force', () => {
    expect(send.mock.lastCall![0]).toBe('ready')
    press()
    expect(send.mock.lastCall![0]).toBe('close')
    vi.advanceTimersByTime(900)
    expect(kill).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(kill).toHaveBeenCalledWith(process.ppid)
  })

  it('starts Mirage again once it has closed', () => {
    mocks.spawn.mockReturnValue({ unref: () => {} })
    press()
    expect(mocks.spawn).not.toHaveBeenCalled()
    Object.assign(process, { connected: false })
    process.emit('disconnect')
    expect(mocks.spawn.mock.lastCall![1][0]).toMatch(/scripts[\\/]launch\.mjs$/)
    expect(mocks.exit).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(2000)
    expect(kill).not.toHaveBeenCalled()
  })

  it('only goes away when Mirage was closed normally', () => {
    process.emit('disconnect')
    expect(mocks.spawn).not.toHaveBeenCalled()
    expect(mocks.exit).toHaveBeenCalledOnce()
  })
})
