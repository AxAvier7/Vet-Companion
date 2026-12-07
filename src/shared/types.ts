export type Species = 'Canino' | 'Felino' | 'Otro' | 'Sin especificar'
export type Sex = 'Macho' | 'Hembra' | 'Mixto' | 'Sin especificar'
export type Prognosis = 'Favorable' | 'Reservado' | 'Grave' | ''
export type IssueSeverity = 'info' | 'warning' | 'error'
export type FollowUpKind = 'seguimiento' | 'reconsulta' | 'informe' | 'otro'
export type RevisionKind = 'edit' | 'restore' | 'archive' | 'unarchive'
export type RevisionScope = 'history' | 'followUp' | 'issues'

export interface Tutor {
  id: string
  name: string
  address: string
  phone: string
}

export interface Patient {
  id: string
  tutorId: string
  name: string
  species: Species
  speciesRaw: string
  breed: string
  sex: Sex
  sexRaw: string
  age: string
  weight: string
  bodyCondition: string
}

export interface FollowUp {
  id: string
  kind: FollowUpKind
  label: string
  date: string
  dateRaw: string
  evolution: string
  results: string
  treatmentAdjustments: string
  tutorObservations: string
  nextReviewDate: string
  nextReviewDateRaw: string
  extraText: string
  sortOrder: number
}

export interface ClinicalData {
  [key: string]: string
}

export interface ImportIssue {
  id: string
  historyId: string
  historyNumber: string
  patientName: string
  severity: IssueSeverity
  field: string
  message: string
  resolved: boolean
  createdAt: string
}

export interface RevisionChange {
  scope: RevisionScope
  field: string
  label: string
  before: string
  after: string
  fieldType?: 'text' | 'textarea' | 'date' | 'select'
}

export interface HistoryRevision {
  id: string
  historyId: string
  kind: RevisionKind
  note: string
  createdAt: string
  changes: RevisionChange[]
  changeCount: number
}

export interface HistoryListItem {
  id: string
  historyNumber: string
  recordDate: string
  consultDate: string
  patientName: string
  tutorName: string
  species: Species
  sex: Sex
  reason: string
  status: string
  sourceFile: string
  issueCount: number
  followUpCount: number
  archivedAt: string
  archiveReason: string
}

export interface PatientSummary {
  id: string
  name: string
  species: Species
  sex: Sex
  breed: string
  age: string
  historyCount: number
  lastVisit: string
}

export interface PatientProfile {
  patient: Patient
  tutor: Tutor
  histories: HistoryListItem[]
  otherPatients: PatientSummary[]
  stats: {
    totalHistories: number
    totalFollowUps: number
    firstVisit: string
    lastVisit: string
    nextReviewDate: string
    issueCount: number
  }
}

export interface TutorProfile {
  tutor: Tutor
  patients: PatientSummary[]
  histories: HistoryListItem[]
  stats: {
    totalPatients: number
    totalHistories: number
    firstVisit: string
    lastVisit: string
    issueCount: number
  }
}

export interface HistoryDetail extends HistoryListItem {
  patient: Patient
  tutor: Tutor
  data: ClinicalData
  followUps: FollowUp[]
  extraContent: string
  rawText: string
  issues: ImportIssue[]
  createdAt: string
  updatedAt: string
}

export interface ExportResult {
  folder: string
  files: string[]
  errors: string[]
}

export interface ImportReport {
  runId: string
  startedAt: string
  finishedAt: string
  sourceDir: string
  totalFiles: number
  imported: number
  skipped: number
  warnings: number
  errors: number
  issues: ImportIssue[]
  histories: Array<{
    id: string
    historyNumber: string
    patientName: string
    warnings: number
  }>
}

export interface HistoryFilters {
  query?: string
  species?: Species[]
  sex?: Sex[]
  prognosis?: Prognosis[]
  dateFrom?: string
  dateTo?: string
  onlyIssues?: boolean
  hasFollowUp?: boolean
  archived?: boolean
  patientId?: string
  tutorId?: string
}

export interface AppStatus {
  dbPath: string
  dataDir: string
  sourceDir: string
  totalHistories: number
  totalPatients: number
  totalTutors: number
  archivedHistories: number
  issueCount: number
  lastImport: ImportReport | null
  initialized: boolean
}

export interface AppSettings {
  dataDir: string
  sourceDir: string
  vetName: string
}

export interface HistorySavePayload {
  data: ClinicalData
  followUps: Array<Partial<FollowUp> & { id?: string }>
  extraContent: string
}

export interface HistoryUpdateInput extends HistorySavePayload {
  id: string
}

export type HistoryCreateInput = HistorySavePayload

export interface SaveResult {
  ok: boolean
  history: HistoryDetail
}

export interface IpcApi {
  getStatus: () => Promise<AppStatus>
  importDocuments: () => Promise<ImportReport>
  listHistories: (filters: HistoryFilters) => Promise<HistoryListItem[]>
  getHistory: (id: string) => Promise<HistoryDetail | null>
  getHistoryRevisions: (id: string) => Promise<HistoryRevision[]>
  getPatientProfile: (id: string) => Promise<PatientProfile | null>
  getTutorProfile: (id: string) => Promise<TutorProfile | null>
  updateHistory: (input: HistoryUpdateInput) => Promise<SaveResult>
  createHistory: (input: HistoryCreateInput) => Promise<SaveResult>
  restoreHistoryRevision: (historyId: string, revisionId: string) => Promise<SaveResult>
  archiveHistory: (id: string, reason: string) => Promise<HistoryDetail>
  unarchiveHistory: (id: string) => Promise<HistoryDetail>
  exportHistoryDocx: (id: string) => Promise<ExportResult>
  exportHistoriesDocx: (filters: HistoryFilters) => Promise<ExportResult>
  nextHistoryNumber: (tutorName: string, species: Species, date: string) => Promise<string>
  getIssues: () => Promise<ImportIssue[]>
  getSettings: () => Promise<AppSettings>
  updateSettings: (settings: Partial<AppSettings>) => Promise<AppSettings>
  openPath: (path: string) => Promise<void>
  createBackup: () => Promise<string>
}
