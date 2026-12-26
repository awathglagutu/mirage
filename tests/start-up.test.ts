import { beforeEach, describe, expect, it, vi } from 'vitest'

const app = {
  isPackaged: false,
  setLoginItemSettings: vi.fn(),
  getLoginItemSettings: vi.fn()
}
vi.mock('electron', () => ({ app }))

async function load(isPackaged: boolean) {
  app.isPackaged = isPackaged
  vi.resetModules()
  return import('../src/main/start-up')
}

const windowsSays = (openAtLogin: boolean, executableWillLaunchAtLogin: boolean) =>
  app.getLoginItemSettings.mockReturnValue({ openAtLogin, executableWillLaunchAtLogin })

beforeEach(() => {
  app.setLoginItemSettings.mockReset()
  app.getLoginItemSettings.mockReset()
})

describe('starting with Windows', () => {
  it('starts what the desktop icon starts, without adding quotes', async () => {
    const { startWithWindows } = await load(false)
    startWithWindows(true)
    const { openAtLogin, args } = app.setLoginItemSettings.mock.lastCall![0]
    expect(openAtLogin).toBe(true)
    expect(args).toHaveLength(1)
    expect(args[0]).toMatch(/scripts[\\/]launch\.mjs$/)
  })

  it('starts the app itself when it was installed', async () => {
    const { startWithWindows } = await load(true)
    startWithWindows(false)
    expect(app.setLoginItemSettings).toHaveBeenCalledWith({ openAtLogin: false, args: [] })
  })

  it('leaves Windows alone while the setting is off', async () => {
    const { checkStartUp } = await load(false)
    expect(checkStartUp(false)).toBe(false)
    expect(app.setLoginItemSettings).not.toHaveBeenCalled()
  })

  it('stays off after it was turned off in Windows', async () => {
    const { checkStartUp } = await load(false)
    windowsSays(true, false)
    expect(checkStartUp(true)).toBe(false)
    expect(app.setLoginItemSettings).not.toHaveBeenCalled()
  })

  it('signs up again when the folder moved', async () => {
    const { checkStartUp } = await load(false)
    windowsSays(false, false)
    expect(checkStartUp(true)).toBe(true)
    expect(app.setLoginItemSettings).toHaveBeenCalledWith(
      expect.objectContaining({ openAtLogin: true })
    )
  })
})
