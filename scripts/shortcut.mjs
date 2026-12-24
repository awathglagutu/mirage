// Puts a Mirage icon on the desktop. Run it again after moving the project folder.
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import electron from 'electron'

const project = dirname(import.meta.dirname)
const script = `
  $ErrorActionPreference = 'Stop'
  $path = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Mirage.lnk'
  $link = (New-Object -ComObject WScript.Shell).CreateShortcut($path)
  $link.TargetPath = $env:MIRAGE_ELECTRON
  $link.Arguments = '"' + $env:MIRAGE_LAUNCH + '"'
  $link.WorkingDirectory = $env:MIRAGE_PROJECT
  $link.IconLocation = $env:MIRAGE_ICON + ',0'
  $link.Description = 'Mirage, a tiny glass music player'
  $link.Save()
  $path
`
const made = execFileSync('powershell.exe', ['-NoProfile', '-Command', script], {
  encoding: 'utf8',
  env: {
    ...process.env,
    MIRAGE_ELECTRON: electron,
    MIRAGE_LAUNCH: join(project, 'scripts/launch.mjs'),
    MIRAGE_PROJECT: project,
    MIRAGE_ICON: join(project, 'build/icon.ico')
  }
})
console.log(`Made ${made.trim()}`)
