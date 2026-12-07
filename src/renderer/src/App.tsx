import { useCallback, useEffect, useMemo, useState, type JSX } from 'react'
import { AlertCircle, CheckCircle2, Database, Loader2, X } from 'lucide-react'
import type {
  AppSettings,
  AppStatus,
  HistoryDetail,
  HistoryFilters,
  HistoryListItem,
  HistorySavePayload,
  ImportIssue,
  PatientProfile,
  TutorProfile
} from '../../shared/types'
import { nowIso, todayIso } from '../../shared/normalize'
import { Sidebar } from './components/Sidebar'
import { HistoryList } from './components/HistoryList'
import { HistoryDetailView } from './components/HistoryDetailView'
import { HistoryEditor } from './components/HistoryEditor'
import { ImportView } from './components/ImportView'
import { SettingsView } from './components/SettingsView'
import { PatientView } from './components/PatientView'
import { TutorView } from './components/TutorView'

type View =
  | { name: 'list' }
  | { name: 'detail'; id: string }
  | { name: 'edit'; id: string }
  | { name: 'new' }
  | { name: 'patient'; id: string }
  | { name: 'tutor'; id: string }
  | { name: 'import' }
  | { name: 'settings' }

interface ToastState {
  message: string
  folder?: string
  file?: string
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function createDraft(): HistoryDetail {
  const date = todayIso()
  const timestamp = nowIso()
  return {
    id: '',
    historyNumber: '',
    recordDate: date,
    consultDate: date,
    patientName: '',
    tutorName: '',
    species: 'Sin especificar',
    sex: 'Sin especificar',
    reason: '',
    status: 'draft',
    sourceFile: '',
    issueCount: 0,
    followUpCount: 0,
    archivedAt: '',
    archiveReason: '',
    patient: {
      id: '',
      tutorId: '',
      name: '',
      species: 'Sin especificar',
      speciesRaw: '',
      breed: '',
      sex: 'Sin especificar',
      sexRaw: '',
      age: '',
      weight: '',
      bodyCondition: ''
    },
    tutor: { id: '', name: '', address: '', phone: '' },
    data: {
      historyNumber: '',
      recordDate: date,
      consultDate: date,
      tutorName: '',
      patientName: '',
      species: 'Sin especificar',
      speciesRaw: '',
      sex: 'Sin especificar',
      sexRaw: '',
      prognosis: ''
    },
    followUps: [],
    extraContent: '',
    rawText: '',
    issues: [],
    createdAt: timestamp,
    updatedAt: timestamp
  }
}

export default function App(): JSX.Element {
  const [status, setStatus] = useState<AppStatus | null>(null)
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [histories, setHistories] = useState<HistoryListItem[]>([])
  const [issues, setIssues] = useState<ImportIssue[]>([])
  const [filters, setFilters] = useState<HistoryFilters>({})
  const [view, setView] = useState<View>({ name: 'list' })
  const [viewStack, setViewStack] = useState<View[]>([])
  const [selected, setSelected] = useState<HistoryDetail | null>(null)
  const [patientProfile, setPatientProfile] = useState<PatientProfile | null>(null)
  const [tutorProfile, setTutorProfile] = useState<TutorProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)

  const showToast = (
    message: string,
    options: { folder?: string; file?: string } = {}
  ): void => {
    setToast({ message, ...options })
  }

  const navigate = (next: View): void => {
    setViewStack((stack) => [...stack, view])
    setView(next)
  }

  const goBack = (): void => {
    const previous = viewStack[viewStack.length - 1] ?? ({ name: 'list' } as View)
    setViewStack((stack) => stack.slice(0, -1))
    setView(previous)
  }

  const refreshAll = useCallback(async (showLoading = false): Promise<void> => {
    if (showLoading) setLoading(true)
    try {
      const [nextStatus, nextHistories, nextIssues, nextSettings] = await Promise.all([
        window.vet.getStatus(),
        window.vet.listHistories(filters),
        window.vet.getIssues(),
        window.vet.getSettings()
      ])
      setStatus(nextStatus)
      setHistories(nextHistories)
      setIssues(nextIssues)
      setSettings(nextSettings)
      setError(null)
    } catch (nextError) {
      setError(errorMessage(nextError))
    } finally {
      setLoading(false)
    }
  }, [filters])

  useEffect(() => {
    void refreshAll(true)
  }, [refreshAll])

  useEffect(() => {
    if (!status) return
    const timer = window.setTimeout(() => {
      window.vet
        .listHistories(filters)
        .then(setHistories)
        .catch((nextError) => setError(errorMessage(nextError)))
    }, 220)
    return () => window.clearTimeout(timer)
  }, [filters, status])

  useEffect(() => {
    if (!toast) return
    const hasActions = Boolean(toast.folder || toast.file)
    const timer = window.setTimeout(() => setToast(null), hasActions ? 8000 : 4200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const refreshProfiles = async (): Promise<void> => {
    if (patientProfile) {
      const updated = await window.vet.getPatientProfile(patientProfile.patient.id)
      if (updated) setPatientProfile(updated)
    }
    if (tutorProfile) {
      const updated = await window.vet.getTutorProfile(tutorProfile.tutor.id)
      if (updated) setTutorProfile(updated)
    }
  }

  const openHistory = async (id: string): Promise<void> => {
    setDetailLoading(true)
    setError(null)
    try {
      const detail = await window.vet.getHistory(id)
      if (!detail) throw new Error('No se encontró la historia clínica.')
      setSelected(detail)
      navigate({ name: 'detail', id })
    } catch (nextError) {
      setError(errorMessage(nextError))
    } finally {
      setDetailLoading(false)
    }
  }

  const openNewHistory = (): void => {
    setError(null)
    setSelected(createDraft())
    navigate({ name: 'new' })
  }

  const openNewConsultation = (profile: PatientProfile): void => {
    const draft = createDraft()
    const { patient, tutor } = profile
    draft.patientName = patient.name
    draft.tutorName = tutor.name
    draft.species = patient.species
    draft.sex = patient.sex
    draft.patient = { ...patient }
    draft.tutor = { ...tutor }
    draft.data = {
      ...draft.data,
      patientName: patient.name,
      tutorName: tutor.name,
      species: patient.species,
      speciesRaw: patient.speciesRaw || patient.species,
      breed: patient.breed,
      sex: patient.sex,
      sexRaw: patient.sexRaw || patient.sex,
      age: patient.age,
      weight: patient.weight,
      bodyCondition: patient.bodyCondition,
      address: tutor.address,
      phone: tutor.phone
    }
    setError(null)
    setSelected(draft)
    navigate({ name: 'new' })
  }

  const openEditor = async (id: string): Promise<void> => {
    setDetailLoading(true)
    setError(null)
    try {
      const detail = await window.vet.getHistory(id)
      if (!detail) throw new Error('No se encontró la historia clínica.')
      setSelected(detail)
      navigate({ name: 'edit', id })
    } catch (nextError) {
      setError(errorMessage(nextError))
    } finally {
      setDetailLoading(false)
    }
  }

  const openPatientProfile = async (id: string): Promise<void> => {
    setDetailLoading(true)
    setError(null)
    try {
      const profile = await window.vet.getPatientProfile(id)
      if (!profile) throw new Error('No se encontró el paciente.')
      setPatientProfile(profile)
      navigate({ name: 'patient', id })
    } catch (nextError) {
      setError(errorMessage(nextError))
    } finally {
      setDetailLoading(false)
    }
  }

  const openTutorProfile = async (id: string): Promise<void> => {
    setDetailLoading(true)
    setError(null)
    try {
      const profile = await window.vet.getTutorProfile(id)
      if (!profile) throw new Error('No se encontró el tutor.')
      setTutorProfile(profile)
      navigate({ name: 'tutor', id })
    } catch (nextError) {
      setError(errorMessage(nextError))
    } finally {
      setDetailLoading(false)
    }
  }

  const handleSave = async (payload: HistorySavePayload): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const isNew = view.name === 'new'
      const result = isNew
        ? await window.vet.createHistory(payload)
        : await window.vet.updateHistory({ id: selected?.id ?? '', ...payload })
      setSelected(result.history)
      // El editor se sustituye por el detalle; al volver se regresa a la vista anterior.
      setViewStack((stack) => stack.slice(0, -1))
      setView({ name: 'detail', id: result.history.id })
      await refreshAll()
      await refreshProfiles()

      showToast(
        isNew
          ? 'Historia clínica creada correctamente.'
          : 'Historia clínica actualizada correctamente.'
      )
    } catch (nextError) {
      setError(errorMessage(nextError))
    } finally {
      setBusy(false)
    }
  }

  const handleRestoreRevision = async (revisionId: string): Promise<void> => {
    if (!selected) return
    setBusy(true)
    setError(null)
    try {
      const result = await window.vet.restoreHistoryRevision(selected.id, revisionId)
      setSelected(result.history)
      await refreshAll()
      await refreshProfiles()
      showToast('Versión restaurada correctamente.')
    } catch (nextError) {
      setError(errorMessage(nextError))
    } finally {
      setBusy(false)
    }
  }

  const handleArchive = async (reason: string): Promise<void> => {
    if (!selected) return
    setBusy(true)
    setError(null)
    try {
      await window.vet.archiveHistory(selected.id, reason)
      await refreshAll()
      await refreshProfiles()
      showToast('Historia archivada. Puedes recuperarla desde el filtro «Archivadas».')
      goBack()
    } catch (nextError) {
      setError(errorMessage(nextError))
    } finally {
      setBusy(false)
    }
  }

  const handleUnarchive = async (id: string): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const restored = await window.vet.unarchiveHistory(id)
      if (selected?.id === id) setSelected(restored)
      await refreshAll()
      await refreshProfiles()
      showToast('Historia restaurada del archivo.')
    } catch (nextError) {
      setError(errorMessage(nextError))
    } finally {
      setBusy(false)
    }
  }

  const handleExportHistory = async (id: string): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const result = await window.vet.exportHistoryDocx(id)
      showToast('Historia exportada a DOCX.', { folder: result.folder, file: result.files[0] })
      if (result.errors.length > 0) setError(result.errors.join(' · '))
    } catch (nextError) {
      setError(errorMessage(nextError))
    } finally {
      setBusy(false)
    }
  }

  const handleExportFiltered = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const result = await window.vet.exportHistoriesDocx(filters)
      const count = result.files.length
      const errorNote =
        result.errors.length > 0 ? ` ${result.errors.length} con error.` : ''
      showToast(
        `Exportadas ${count} ${count === 1 ? 'historia' : 'historias'} a DOCX.${errorNote}`,
        {
          folder: result.folder,
          file: count === 1 ? result.files[0] : undefined
        }
      )
      if (result.errors.length > 0) setError(result.errors.join(' · '))
    } catch (nextError) {
      setError(errorMessage(nextError))
    } finally {
      setBusy(false)
    }
  }

  const handleImport = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const report = await window.vet.importDocuments()
      await refreshAll()
      setView({ name: 'import' })
      showToast(
        `Importación completada: ${report.imported} nuevas, ${report.skipped} omitidas.`
      )
    } catch (nextError) {
      setError(errorMessage(nextError))
    } finally {
      setBusy(false)
    }
  }

  const handleBackup = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const target = await window.vet.createBackup()
      showToast(`Copia de seguridad creada en ${target}`)
    } catch (nextError) {
      setError(errorMessage(nextError))
    } finally {
      setBusy(false)
    }
  }

  const handleOpenOriginal = async (history: HistoryDetail): Promise<void> => {
    if (!status) return
    setError(null)
    try {
      await window.vet.openPath(`${status.dataDir}/originals/${history.sourceFile}`)
    } catch (nextError) {
      setError(errorMessage(nextError))
    }
  }

  const handleSettingsSave = async (vetName: string): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const updated = await window.vet.updateSettings({ vetName })
      setSettings(updated)
      showToast('Ajustes guardados.')
    } catch (nextError) {
      setError(errorMessage(nextError))
    } finally {
      setBusy(false)
    }
  }

  const sectionTitle = useMemo(() => {
    if (view.name === 'list') return 'Historias clínicas'
    if (view.name === 'detail') return 'Detalle de la historia'
    if (view.name === 'edit') return 'Editar historia clínica'
    if (view.name === 'new') return 'Nueva historia clínica'
    if (view.name === 'patient') return 'Ficha del paciente'
    if (view.name === 'tutor') return 'Ficha del tutor'
    if (view.name === 'import') return 'Importación de documentos'
    return 'Ajustes'
  }, [view.name])

  if (loading && !status) {
    return (
      <div className="loading-screen">
        <div className="loading-mark">
          <Database size={30} />
        </div>
        <Loader2 className="spin" size={22} />
        <p>Preparando la base de datos y las historias clínicas…</p>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <Sidebar
        active={
          view.name === 'new' || view.name === 'patient' || view.name === 'tutor'
            ? 'list'
            : view.name
        }
        status={status}
        onNavigate={(name) => {
          setError(null)
          setViewStack([])
          if (name === 'list') setView({ name: 'list' })
          if (name === 'import') setView({ name: 'import' })
          if (name === 'settings') setView({ name: 'settings' })
        }}
      />

      <div className="main-shell">
        <header className="topbar">
          <div>
            <p className="eyebrow">Vet Companion</p>
            <h1>{sectionTitle}</h1>
          </div>
          <div className="topbar-meta">
            <span className="status-pill">
              <span className="status-dot" />
              Base local
            </span>
            {status && (
              <span className="topbar-count">
                {status.totalHistories} historias · {status.totalPatients} pacientes
              </span>
            )}
          </div>
        </header>

        <main className="main-content">
          {error && (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={18} />
              <span>{error}</span>
              <button className="icon-button" onClick={() => setError(null)} aria-label="Cerrar error">
                <X size={16} />
              </button>
            </div>
          )}

          {detailLoading && (
            <div className="inline-loading">
              <Loader2 className="spin" size={18} />
              Cargando historia clínica…
            </div>
          )}

          {view.name === 'list' && (
            <HistoryList
              histories={histories}
              filters={filters}
              status={status}
              busy={busy}
              onFiltersChange={setFilters}
              onOpen={(id) => void openHistory(id)}
              onNew={openNewHistory}
              onImport={() => void handleImport()}
              onOpenImport={() => setView({ name: 'import' })}
              onUnarchive={(id) => void handleUnarchive(id)}
              onExport={() => void handleExportFiltered()}
            />
          )}

          {view.name === 'detail' && selected && (
            <HistoryDetailView
              history={selected}
              busy={busy}
              onBack={goBack}
              onEdit={() => void openEditor(selected.id)}
              onOpenOriginal={() => void handleOpenOriginal(selected)}
              onOpenPatient={() => void openPatientProfile(selected.patient.id)}
              onOpenTutor={() => void openTutorProfile(selected.tutor.id)}
              onArchive={(reason) => void handleArchive(reason)}
              onUnarchive={() => void handleUnarchive(selected.id)}
              onRestoreRevision={(revisionId) => void handleRestoreRevision(revisionId)}
              onExport={() => void handleExportHistory(selected.id)}
            />
          )}

          {view.name === 'patient' && patientProfile && (
            <PatientView
              profile={patientProfile}
              onBack={goBack}
              onOpenHistory={(id) => void openHistory(id)}
              onOpenPatient={(id) => void openPatientProfile(id)}
              onOpenTutor={() => void openTutorProfile(patientProfile.tutor.id)}
              onNewConsultation={() => openNewConsultation(patientProfile)}
            />
          )}

          {view.name === 'tutor' && tutorProfile && (
            <TutorView
              profile={tutorProfile}
              onBack={goBack}
              onOpenHistory={(id) => void openHistory(id)}
              onOpenPatient={(id) => void openPatientProfile(id)}
            />
          )}

          {view.name === 'edit' && selected && (
            <HistoryEditor
              history={selected}
              busy={busy}
              onCancel={goBack}
              onSave={(payload) => void handleSave(payload)}
            />
          )}

          {view.name === 'new' && selected && (
            <HistoryEditor
              history={selected}
              isNew
              busy={busy}
              onCancel={goBack}
              onSave={(payload) => void handleSave(payload)}
            />
          )}

          {view.name === 'import' && (
            <ImportView
              status={status}
              issues={issues}
              busy={busy}
              onImport={() => void handleImport()}
              onOpenHistory={(id) => void openHistory(id)}
            />
          )}

          {view.name === 'settings' && (
            <SettingsView
              status={status}
              settings={settings}
              busy={busy}
              onBackup={() => void handleBackup()}
              onImport={() => void handleImport()}
              onSave={handleSettingsSave}
              onOpenDataFolder={() => {
                if (status) void window.vet.openPath(status.dataDir)
              }}
            />
          )}
        </main>
      </div>

      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={18} />
          <span>{toast.message}</span>
          {toast.folder && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                if (toast.folder) void window.vet.openPath(toast.folder)
              }}
            >
              Abrir carpeta
            </button>
          )}
          {toast.file && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                if (toast.file) void window.vet.openPath(toast.file)
              }}
            >
              Abrir DOCX
            </button>
          )}
        </div>
      )}
    </div>
  )
}
