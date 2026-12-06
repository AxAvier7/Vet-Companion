import path from 'node:path'
import fs from 'node:fs'
import { app } from 'electron'

export interface AppPaths {
  dataDir: string
  sourceDir: string
  dbPath: string
  backupsDir: string
  originalsDir: string
  exportsDir: string
}

export function resolveAppPaths(): AppPaths {
  const dataDir =
    process.env.VET_DATA_DIR?.trim() ||
    path.join(app.getPath('documents'), 'VetCompanion')

  const sourceDir =
    process.env.VET_SOURCE_DIR?.trim() ||
    (app.isPackaged
      ? path.join(process.resourcesPath, 'data')
      : path.join(app.getAppPath(), 'data'))

  const dbPath = path.join(dataDir, 'vetcompanion.sqlite')
  const backupsDir = path.join(dataDir, 'backups')
  const originalsDir = path.join(dataDir, 'originals')
  const exportsDir = path.join(dataDir, 'exports')

  for (const directory of [dataDir, backupsDir, originalsDir, exportsDir]) {
    fs.mkdirSync(directory, { recursive: true })
  }

  return { dataDir, sourceDir, dbPath, backupsDir, originalsDir, exportsDir }
}
