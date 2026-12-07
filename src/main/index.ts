import path from 'node:path'
import { app, BrowserWindow, ipcMain, shell } from 'electron'
import { AppDatabase } from './database'
import { resolveAppPaths, type AppPaths } from './paths'
import { importDocuments } from './import/importer'
import { exportHistoriesDocx, exportHistoryDocx } from './export/docx'
import {
  archiveHistory,
  createHistory,
  getHistory,
  getHistoryRevisions,
  getIssueList,
  getNextHistoryNumber,
  getPatientProfile,
  getSettings,
  getStatus,
  getTutorProfile,
  listHistories,
  restoreHistoryRevision,
  unarchiveHistory,
  updateHistory,
  updateSettings
} from './repositories/histories'
import type {
  AppSettings,
  HistoryCreateInput,
  HistoryFilters,
  HistoryUpdateInput,
  Species
} from '../shared/types'

let mainWindow: BrowserWindow | null = null
let database: AppDatabase | null = null
let appPaths: AppPaths | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    backgroundColor: '#f4f7f6',
    title: 'Vet Companion',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function requireDatabase(): AppDatabase {
  if (!database) throw new Error('La base de datos aún no está inicializada.')
  return database
}

function requirePaths(): AppPaths {
  if (!appPaths) throw new Error('Las rutas de la aplicación aún no están inicializadas.')
  return appPaths
}

function registerIpcHandlers(): void {
  ipcMain.handle('app:status', () => {
    const db = requireDatabase()
    const paths = requirePaths()
    return getStatus(db, paths)
  })

  ipcMain.handle('import:run', async () => {
    const db = requireDatabase()
    const paths = requirePaths()
    return importDocuments(db, paths.sourceDir, paths.dataDir)
  })

  ipcMain.handle('histories:list', (_event, filters: HistoryFilters) => {
    return listHistories(requireDatabase(), filters)
  })

  ipcMain.handle('histories:get', (_event, id: string) => {
    return getHistory(requireDatabase(), id, { includeArchived: true })
  })

  ipcMain.handle('histories:revisions', (_event, id: string) => {
    return getHistoryRevisions(requireDatabase(), id)
  })

  ipcMain.handle('patients:get', (_event, id: string) => {
    return getPatientProfile(requireDatabase(), id)
  })

  ipcMain.handle('tutors:get', (_event, id: string) => {
    return getTutorProfile(requireDatabase(), id)
  })

  ipcMain.handle('histories:update', (_event, input: HistoryUpdateInput) => {
    return updateHistory(requireDatabase(), input)
  })

  ipcMain.handle('histories:create', (_event, input: HistoryCreateInput) => {
    return createHistory(requireDatabase(), input)
  })

  ipcMain.handle(
    'histories:restore-revision',
    (_event, historyId: string, revisionId: string) => {
      return restoreHistoryRevision(requireDatabase(), historyId, revisionId)
    }
  )

  ipcMain.handle('histories:archive', (_event, id: string, reason: string) => {
    return archiveHistory(requireDatabase(), id, reason)
  })

  ipcMain.handle('histories:unarchive', (_event, id: string) => {
    return unarchiveHistory(requireDatabase(), id)
  })

  ipcMain.handle('histories:export-docx', (_event, id: string) => {
    return exportHistoryDocx(requireDatabase(), id, requirePaths().exportsDir)
  })

  ipcMain.handle('histories:export-docx-batch', (_event, filters: HistoryFilters) => {
    return exportHistoriesDocx(requireDatabase(), filters, requirePaths().exportsDir)
  })

  ipcMain.handle(
    'histories:next-number',
    (_event, tutorName: string, species: Species, date: string) => {
      return getNextHistoryNumber(requireDatabase(), tutorName, species, date)
    }
  )

  ipcMain.handle('import:issues', () => {
    return getIssueList(requireDatabase())
  })

  ipcMain.handle('settings:get', () => {
    const paths = requirePaths()
    return getSettings(requireDatabase(), paths)
  })

  ipcMain.handle('settings:update', (_event, settings: Partial<AppSettings>) => {
    const paths = requirePaths()
    return updateSettings(requireDatabase(), settings, paths)
  })

  ipcMain.handle('shell:open-path', async (_event, target: string) => {
    if (!target) throw new Error('Ruta vacía.')
    const error = await shell.openPath(target)
    if (error) throw new Error(error)
  })

  ipcMain.handle('backup:create', () => {
    const db = requireDatabase()
    const paths = requirePaths()
    return db.backup(paths.backupsDir)
  })
}

async function bootstrap(): Promise<void> {
  appPaths = resolveAppPaths()
  database = await AppDatabase.open(appPaths.dbPath)

  const status = getStatus(database, appPaths)
  if (status.totalHistories === 0) {
    try {
      const report = await importDocuments(database, appPaths.sourceDir, appPaths.dataDir)
      console.log(
        `[import] ${report.imported} historias importadas, ${report.skipped} omitidas, ` +
          `${report.warnings} advertencias, ${report.errors} errores.`
      )
    } catch (error) {
      console.error('[import] No se pudo realizar la importación inicial:', error)
    }
  }

  registerIpcHandlers()
  createWindow()
}

app.whenReady().then(bootstrap).catch((error) => {
  console.error('No se pudo iniciar Vet Companion:', error)
  app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  database?.close()
  database = null
})
