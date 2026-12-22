import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { MirageApi } from '@shared/types'

function listen<T>(channel: string, listener: (value: T) => void): () => void {
  const handler = (_: IpcRendererEvent, value: T): void => listener(value)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.off(channel, handler)
}

const api: MirageApi = {
  platform: process.platform,
  getState: () => ipcRenderer.invoke('state'),
  getResume: () => ipcRenderer.invoke('resume'),
  onState: (listener) => listen('state', listener),
  onAnnounce: (listener) => listen('announce', listener),
  dispatch: (action) => ipcRenderer.send('dispatch', action),
  user: (action) => ipcRenderer.send('user', action),
  settings: (patch) => ipcRenderer.send('settings', patch),
  command: (command) => ipcRenderer.send('command', command),
  progress: (seconds) => ipcRenderer.send('progress', seconds),
  solid: (on) => ipcRenderer.send('solid', on),
  drag: (phase) => ipcRenderer.send('drag', phase),
  screenSource: (displayId) => ipcRenderer.invoke('screen-source', displayId)
}

contextBridge.exposeInMainWorld('mirage', api)
