import type { JSX } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Database,
  FileText,
  FolderUp,
  Loader2,
  RefreshCw,
  Users
} from 'lucide-react'
import type { AppStatus, ImportIssue } from '../../../shared/types'
import { formatDateTime, severityLabel } from '../utils/format'
import { Badge } from './Badge'

interface ImportViewProps {
  status: AppStatus | null
  issues: ImportIssue[]
  busy: boolean
  onImport: () => void
  onOpenHistory: (id: string) => void
}

function issueTone(severity: string): 'red' | 'amber' | 'blue' {
  if (severity === 'error') return 'red'
  if (severity === 'warning') return 'amber'
  return 'blue'
}

export function ImportView({
  status,
  issues,
  busy,
  onImport,
  onOpenHistory
}: ImportViewProps): JSX.Element {
  const unresolved = issues.filter((issue) => !issue.resolved)
  const lastImport = status?.lastImport

  return (
    <section className="stack">
      <div className="page-intro">
        <div>
          <p className="eyebrow">Proceso de importación</p>
          <h2>Documentos existentes y control de calidad</h2>
          <p>
            La aplicación importa los DOCX a la base local, conserva una copia de los originales y
            señala los datos que necesitan revisión.
          </p>
        </div>
        <button className="button button-primary" onClick={onImport} disabled={busy}>
          {busy ? <Loader2 className="spin" size={16} /> : <RefreshCw size={16} />}
          Importar / actualizar
        </button>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-icon blue">
            <FileText size={19} />
          </span>
          <div>
            <strong>{status?.totalHistories ?? 0}</strong>
            <span>Historias clínicas</span>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon green">
            <Users size={19} />
          </span>
          <div>
            <strong>{status?.totalPatients ?? 0}</strong>
            <span>Pacientes</span>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon purple">
            <Database size={19} />
          </span>
          <div>
            <strong>{status?.totalTutors ?? 0}</strong>
            <span>Tutores</span>
          </div>
        </div>
        <div className="stat-card">
          <span className={`stat-icon ${unresolved.length > 0 ? 'amber' : 'green'}`}>
            {unresolved.length > 0 ? <AlertTriangle size={19} /> : <CheckCircle2 size={19} />}
          </span>
          <div>
            <strong>{unresolved.length}</strong>
            <span>Incidencias pendientes</span>
          </div>
        </div>
      </div>

      {lastImport && (
        <article className="record-card">
          <header className="record-card-header">
            <div>
              <h3>Última importación</h3>
              <p>{formatDateTime(lastImport.finishedAt)}</p>
            </div>
            <Badge tone={lastImport.errors > 0 ? 'red' : lastImport.warnings > 0 ? 'amber' : 'green'}>
              {lastImport.errors > 0
                ? 'Con errores'
                : lastImport.warnings > 0
                  ? 'Con advertencias'
                  : 'Completada'}
            </Badge>
          </header>
          <div className="import-summary">
            <div>
              <span>Archivos revisados</span>
              <strong>{lastImport.totalFiles}</strong>
            </div>
            <div>
              <span>Historias nuevas</span>
              <strong>{lastImport.imported}</strong>
            </div>
            <div>
              <span>Omitidas por ya existir</span>
              <strong>{lastImport.skipped}</strong>
            </div>
            <div>
              <span>Advertencias</span>
              <strong>{lastImport.warnings}</strong>
            </div>
            <div>
              <span>Errores</span>
              <strong>{lastImport.errors}</strong>
            </div>
          </div>
          <p className="path-line">
            <FolderUp size={15} />
            Origen: <code>{lastImport.sourceDir}</code>
          </p>
        </article>
      )}

      <article className="record-card">
        <header className="record-card-header">
          <div>
            <h3>Incidencias de importación</h3>
            <p>
              Revisa los avisos y abre la historia para corregir los campos. Al guardar una
              historia, sus incidencias se marcan como resueltas.
            </p>
          </div>
          <Badge tone={unresolved.length > 0 ? 'amber' : 'green'}>
            {unresolved.length} pendientes
          </Badge>
        </header>

        {issues.length === 0 ? (
          <div className="empty-inline">
            <CheckCircle2 size={18} />
            No hay incidencias registradas.
          </div>
        ) : (
          <div className="issue-table-wrap">
            <table className="issue-table">
              <thead>
                <tr>
                  <th>Severidad</th>
                  <th>Historia</th>
                  <th>Paciente</th>
                  <th>Mensaje</th>
                  <th>Estado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {issues.map((issue) => (
                  <tr key={issue.id} className={issue.resolved ? 'resolved-row' : ''}>
                    <td>
                      <Badge tone={issueTone(issue.severity)}>
                        {issue.severity === 'error' ? (
                          <AlertCircle size={12} />
                        ) : issue.severity === 'warning' ? (
                          <AlertTriangle size={12} />
                        ) : (
                          <CheckCircle2 size={12} />
                        )}
                        {severityLabel(issue.severity)}
                      </Badge>
                    </td>
                    <td>
                      <code className="history-number">{issue.historyNumber}</code>
                    </td>
                    <td>{issue.patientName || '—'}</td>
                    <td className="issue-message">{issue.message}</td>
                    <td>
                      <Badge tone={issue.resolved ? 'green' : 'amber'}>
                        {issue.resolved ? 'Resuelta' : 'Pendiente'}
                      </Badge>
                    </td>
                    <td>
                      {issue.historyId && (
                        <button
                          className="text-button"
                          onClick={() => onOpenHistory(issue.historyId)}
                        >
                          Ver historia
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>

      <div className="info-callout">
        <Database size={18} />
        <div>
          <strong>La base local es la fuente de verdad</strong>
          <p>
            Los DOCX originales se copian a la carpeta <code>originals</code> como respaldo. La
            aplicación no los modifica y no depende de Word para consultar las historias.
          </p>
        </div>
      </div>
    </section>
  )
}
