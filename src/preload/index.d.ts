import type { IpcApi } from '../shared/types'

declare global {
  interface Window {
    vet: IpcApi
  }
}

export {}
