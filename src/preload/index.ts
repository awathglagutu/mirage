import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { MirageApi } from '@shared/types'
import { reportHold } from './hold'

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
  parts: (parts) => ipcRenderer.send('parts', parts),
  onMouse: (listener) => listen('mouse', listener),
  sendSound: (sound) => ipcRenderer.send('sound', sound),
  onSound: (listener) => listen('sound', listener),
  sendTime: (time) => ipcRenderer.send('time', time),
  onTime: (listener) => listen('time', listener),
  control: (control) => ipcRenderer.send('control', control),
  onControl: (listener) => listen('control', listener),
  drag: (phase) => ipcRenderer.send('drag', phase),
  addPicture: (jpeg) => ipcRenderer.invoke('add-picture', jpeg),
  screenSource: (displayId) => ipcRenderer.invoke('screen-source', displayId)
}

contextBridge.exposeInMainWorld('mirage', api)
reportHold()
