import { useEffect, useState, type JSX } from 'react'
import {
  Database,
  FolderOpen,
  HardDriveDownload,
  Loader2,
  Save,
  ShieldCheck,
  Stethoscope
} from 'lucide-react'
import type { AppSettings, AppStatus } from '../../../shared/types'
import { formatDateTime } from '../utils/format'

interface SettingsViewProps {
  status: AppStatus | null
  settings: AppSettings | null
  busy: boolean
  onBackup: () => void
  onImport: () => void
  onSave: (vetName: string) => void
  onOpenDataFolder: () => void
}

export function SettingsView({
  status,
  settings,
  busy,
  onBackup,
  onImport,
  onSave,
  onOpenDataFolder
}: SettingsViewProps): JSX.Element {
  const [vetName, setVetName] = useState(settings?.vetName ?? '')

  useEffect(() => {
    setVetName(settings?.vetName ?? '')
  }, [settings?.vetName])

  return (
    <section className="stack">
      <div className="page-intro">
        <div>
          <p className="eyebrow">Configuración local</p>
          <h2>Tu consulta, en este equipo</h2>
          <p>
            Vet Companion funciona sin conexión. La base de datos, los respaldos y los documentos
            originales viven en tu carpeta de datos.
          </p>
        </div>
        <button className="button button-secondary" onClick={onOpenDataFolder}>
          <FolderOpen size={16} />
          Abrir carpeta de datos
        </button>
      </div>

      <div className="settings-grid">
        <article className="record-card">
          <header className="record-card-header">
            <div>
              <h3>Identificación del veterinario</h3>
              <p>Se usará en los documentos que genere la aplicación.</p>
            </div>
            <span className="stat-icon green">
              <Stethoscope size={18} />
            </span>
          </header>
          <div className="form-grid">
            <label className="form-field full-width">
              <span>Nombre del veterinario</span>
              <input
                value={vetName}
                onChange={(event) => setVetName(event.target.value)}
                placeholder="Dra. / Dr. Nombre Apellidos"
              />
            </label>
          </div>
          <div className="settings-actions">
            <button
              className="button button-primary"
              onClick={() => onSave(vetName.trim())}
              disabled={busy}
            >
              {busy ? <Loader2 className="spin" size={16} /> : <Save size={16} />}
              Guardar ajustes
            </button>
          </div>
        </article>

        <article className="record-card">
          <header className="record-card-header">
            <div>
              <h3>Datos y respaldos</h3>
              <p>Controla el origen de los documentos y las copias de seguridad.</p>
            </div>
            <span className="stat-icon blue">
              <Database size={18} />
            </span>
          </header>

          <div className="settings-list">
            <div className="settings-row">
              <div>
                <strong>Carpeta de datos</strong>
                <code>{status?.dataDir ?? '—'}</code>
              </div>
              <span className="settings-tag">Base local</span>
            </div>
            <div className="settings-row">
              <div>
                <strong>Carpeta de documentos originales</strong>
                <code>{status?.sourceDir ?? '—'}</code>
              </div>
              <span className="settings-tag">Solo lectura</span>
            </div>
            <div className="settings-row">
              <div>
                <strong>Base de datos</strong>
                <code>{status?.dbPath ?? '—'}</code>
              </div>
              <span className="settings-tag">SQLite</span>
            </div>
            <div className="settings-row">
              <div>
                <strong>Historias clínicas</strong>
                <code>
                  {status?.totalHistories ?? 0} activas · {status?.archivedHistories ?? 0}{' '}
                  archivadas
                </code>
              </div>
              <span className="settings-tag">Archivo local</span>
            </div>
            {status?.lastImport && (
              <div className="settings-row">
                <div>
                  <strong>Última importación</strong>
                  <code>{formatDateTime(status.lastImport.finishedAt)}</code>
                </div>
                <span className="settings-tag">
                  {status.lastImport.imported} nuevas · {status.lastImport.totalFiles} archivos
                </span>
              </div>
            )}
          </div>

          <div className="settings-actions">
            <button className="button button-secondary" onClick={onBackup} disabled={busy}>
              {busy ? <Loader2 className="spin" size={16} /> : <HardDriveDownload size={16} />}
              Crear copia de seguridad
            </button>
            <button className="button button-secondary" onClick={onImport} disabled={busy}>
              {busy ? <Loader2 className="spin" size={16} /> : <FolderOpen size={16} />}
              Revisar documentos de nuevo
            </button>
          </div>
        </article>
      </div>

      <div className="info-callout">
        <ShieldCheck size={18} />
        <div>
          <strong>Privacidad por diseño</strong>
          <p>
            No se envía información a ningún servidor. Los datos clínicos permanecen en esta
            computadora y las copias de seguridad se guardan en la carpeta de datos.
          </p>
        </div>
      </div>
    </section>
  )
}
