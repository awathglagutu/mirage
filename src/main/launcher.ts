import { join } from 'node:path'
import { app } from 'electron'

/**
 * What to start for a new Mirage, next to `process.execPath`. Without an installer,
 * that is the same as the desktop icon.
 */
export const launcher = app.isPackaged
  ? []
  : [join(import.meta.dirname, '../../scripts/launch.mjs')]
