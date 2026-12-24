// What the Mirage icon starts. Electron runs this instead of Node, so no terminal shows up.
// It builds the app again if anything changed since the last time, and then starts it.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { app, dialog } from 'electron'

const project = dirname(import.meta.dirname)
const builder = join(project, 'node_modules/electron-vite/bin/electron-vite.js')
/** The pages are built last, so this file is only new when everything is. */
const built = join(project, 'out/renderer/player.html')
const sources = ['src', 'resources', 'package.json', 'package-lock.json', 'electron.vite.config.ts']

/** When something in here changed last. Folders count too: they change when a file goes away. */
function changedAt(path) {
  const info = statSync(path)
  if (!info.isDirectory()) return info.mtimeMs
  return Math.max(info.mtimeMs, ...readdirSync(path).map((name) => changedAt(join(path, name))))
}

function build() {
  const { status, stdout, stderr, error } = spawnSync(process.execPath, [builder, 'build'], {
    cwd: project,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', NO_COLOR: '1' },
    encoding: 'utf8',
    windowsHide: true
  })
  return status === 0 ? null : String(error ?? (stderr || stdout)).slice(-1200)
}

function start() {
  if (!existsSync(builder)) return 'Run "npm install" in the project folder first.'
  const newest = Math.max(...sources.map((name) => changedAt(join(project, name))))
  if (!existsSync(built) || statSync(built).mtimeMs < newest) {
    const problem = build()
    if (problem) return problem
  }
  const mirage = [project, ...process.argv.slice(2)]
  spawn(process.execPath, mirage, { cwd: project, detached: true, stdio: 'ignore' }).unref()
  return null
}

// Building takes a few seconds. Whoever clicks again meanwhile must not start a second build.
const own = join(tmpdir(), 'mirage-launcher')
mkdirSync(own, { recursive: true })
app.setPath('userData', own)

const problem = app.requestSingleInstanceLock() ? start() : null
if (problem) dialog.showErrorBox('Mirage could not start', problem)
app.exit(problem ? 1 : 0)
