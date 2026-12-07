import { contextBridge, ipcRenderer } from 'electron'
import type { IpcApi } from '../shared/types'

const api: IpcApi = {
  getStatus: () => ipcRenderer.invoke('app:status'),
  importDocuments: () => ipcRenderer.invoke('import:run'),
  listHistories: (filters) => ipcRenderer.invoke('histories:list', filters),
  getHistory: (id) => ipcRenderer.invoke('histories:get', id),
  getHistoryRevisions: (id) => ipcRenderer.invoke('histories:revisions', id),
  getPatientProfile: (id) => ipcRenderer.invoke('patients:get', id),
  getTutorProfile: (id) => ipcRenderer.invoke('tutors:get', id),
  updateHistory: (input) => ipcRenderer.invoke('histories:update', input),
  createHistory: (input) => ipcRenderer.invoke('histories:create', input),
  restoreHistoryRevision: (historyId, revisionId) =>
    ipcRenderer.invoke('histories:restore-revision', historyId, revisionId),
  archiveHistory: (id, reason) => ipcRenderer.invoke('histories:archive', id, reason),
  unarchiveHistory: (id) => ipcRenderer.invoke('histories:unarchive', id),
  exportHistoryDocx: (id) => ipcRenderer.invoke('histories:export-docx', id),
  exportHistoriesDocx: (filters) => ipcRenderer.invoke('histories:export-docx-batch', filters),
  nextHistoryNumber: (tutorName, species, date) =>
    ipcRenderer.invoke('histories:next-number', tutorName, species, date),
  getIssues: () => ipcRenderer.invoke('import:issues'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (settings) => ipcRenderer.invoke('settings:update', settings),
  openPath: (path) => ipcRenderer.invoke('shell:open-path', path),
  createBackup: () => ipcRenderer.invoke('backup:create')
}

contextBridge.exposeInMainWorld('vet', api)
