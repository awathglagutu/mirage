import type { MirageApi } from '@shared/types'

declare global {
  interface Window {
    mirage: MirageApi
  }
}
