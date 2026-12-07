import { useState, type JSX } from 'react'
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Download,
  ExternalLink,
  FileText,
  History,
  Loader2,
  PawPrint,
  Pencil,
  Phone,
  Stethoscope,
  UserRound,
  Users
} from 'lucide-react'
import { SECTIONS } from '../../../shared/schema'
import type { HistoryDetail } from '../../../shared/types'
import {
  displayDate,
  formatDateLong,
  formatDateTime,
  initials,
  sexLabel,
  speciesClass
} from '../utils/format'
import { Badge } from './Badge'
import { HistoryRevisions } from './HistoryRevisions'

interface HistoryDetailViewProps {
  history: HistoryDetail
  busy: boolean
  onBack: () => void
  onEdit: () => void
  onOpenOriginal: () => void
  onOpenPatient: () => void
  onOpenTutor: () => void
  onArchive: (reason: string) => void
  onUnarchive: () => void
  onRestoreRevision: (revisionId: string) => void
  onExport: () => void
}

function valueFor(history: HistoryDetail, key: string, type: string): string {
  const value = history.data[key] ?? ''
  if (!value) return ''
  return type === 'date' ? displayDate(value) : value
}

function FieldValue({
  label,
  value,
  fullWidth = false
}: {
  label: string
  value: string
  fullWidth?: boolean
}): JSX.Element {
  return (
    <div className={`field-value ${fullWidth ? 'full-width' : ''}`}>
      <span className="field-label">{label}</span>
      <div className={`field-content ${value ? '' : 'empty'}`}>{value || '—'}</div>
    </div>
  )
}

export function HistoryDetailView({
  history,
  busy,
  onBack,
  onEdit,
  onOpenOriginal,
  onOpenPatient,
  onOpenTutor,
  onArchive,
  onUnarchive,
  onRestoreRevision,
  onExport
}: HistoryDetailViewProps): JSX.Element {
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [archiveReason, setArchiveReason] = useState('')
  const unresolvedIssues = history.issues.filter((issue) => !issue.resolved)
  const isArchived = Boolean(history.archivedAt)
  const infoCards = [
    { label: 'Fecha de registro', value: displayDate(history.recordDate), icon: CalendarDays },
    {
      label: 'Fecha de consulta',
      value: displayDate(history.consultDate),
      icon: Stethoscope
    },
    { label: 'Raza', value: history.patient.breed, icon: PawPrint },
    { label: 'Edad', value: history.patient.age, icon: CalendarDays },
    { label: 'Peso', value: history.patient.weight, icon: ClipboardList },
    { label: 'Condición corporal', value: history.patient.bodyCondition, icon: ClipboardList },
    { label: 'Teléfono', value: history.tutor.phone, icon: Phone },
    { label: 'Dirección', value: history.tutor.address, icon: UserRound }
  ]

  return (
    <section className="stack detail-page">
      <button className="back-button" onClick={onBack}>
        <ArrowLeft size={17} />
        Volver a historias
      </button>

      <div className="detail-hero">
        <div className="detail-identity">
          <div className="detail-avatar">{initials(history.patientName)}</div>
          <div>
            <div className="detail-title-row">
              <h2>{history.patientName}</h2>
              <Badge tone="slate" className={speciesClass(history.species)}>
                {history.species}
              </Badge>
              <Badge tone="slate">{sexLabel(history.sex)}</Badge>
            </div>
            <p className="detail-subtitle">
              <UserRound size={15} />
              Tutor: <strong>{history.tutorName}</strong>
              <span className="dot-separator">·</span>
              <code className="history-number">{history.historyNumber}</code>
            </p>
            <p className="detail-source">
              <FileText size={14} />
              {history.sourceFile || 'Historia creada en la aplicación'}
            </p>
          </div>
        </div>

        <div className="detail-actions">
          <button className="button button-ghost" onClick={onOpenPatient}>
            <History size={16} />
            Ficha del paciente
          </button>
          <button className="button button-ghost" onClick={onOpenTutor}>
            <Users size={16} />
            Ficha del tutor
          </button>
          {history.sourceFile && (
            <button className="button button-secondary" onClick={onOpenOriginal}>
              <ExternalLink size={16} />
              Abrir original
            </button>
          )}
          <button className="button button-secondary" onClick={onExport} disabled={busy}>
            {busy ? <Loader2 className="spin" size={16} /> : <Download size={16} />}
            Exportar DOCX
          </button>
          {isArchived ? (
            <button className="button button-primary" onClick={onUnarchive} disabled={busy}>
              {busy ? <Loader2 className="spin" size={16} /> : <ArchiveRestore size={16} />}
              Restaurar del archivo
            </button>
          ) : (
            <>
              <button className="button button-primary" onClick={onEdit}>
                <Pencil size={16} />
                Editar historia
              </button>
              <button
                className="button button-ghost button-danger"
                onClick={() => setArchiveOpen((open) => !open)}
                disabled={busy}
              >
                <Archive size={16} />
                Archivar
              </button>
            </>
          )}
        </div>
      </div>

      {isArchived && (
        <div className="archive-banner">
          <Archive size={20} />
          <div>
            <strong>Esta historia está archivada</strong>
            <p>
              Archivada el {formatDateTime(history.archivedAt)}
              {history.archiveReason ? ` · ${history.archiveReason}` : ''}. Restáurala para
              poder editarla o registrar cambios.
            </p>
          </div>
        </div>
      )}

      {archiveOpen && !isArchived && (
        <div className="archive-confirm">
          <div>
            <strong>Archivar esta historia</strong>
            <p>
              Dejará de aparecer en el listado y en las fichas de paciente y tutor. Podrás
              recuperarla desde el filtro «Archivadas».
            </p>
          </div>
          <input
            className="archive-reason"
            value={archiveReason}
            onChange={(event) => setArchiveReason(event.target.value)}
            placeholder="Motivo del archivo (opcional)"
            aria-label="Motivo del archivo"
          />
          <div className="archive-confirm-actions">
            <button
              className="button button-secondary"
              onClick={() => {
                setArchiveOpen(false)
                setArchiveReason('')
              }}
              disabled={busy}
            >
              Cancelar
            </button>
            <button
              className="button button-primary"
              onClick={() => {
                onArchive(archiveReason.trim())
                setArchiveOpen(false)
                setArchiveReason('')
              }}
              disabled={busy}
            >
              {busy ? <Loader2 className="spin" size={16} /> : <Archive size={16} />}
              Archivar historia
            </button>
          </div>
        </div>
      )}

      {unresolvedIssues.length > 0 && (
        <div className="issue-banner">
          <AlertTriangle size={20} />
          <div>
            <strong>Esta historia tiene {unresolvedIssues.length} punto(s) por revisar</strong>
            <p>
              Revisa las incidencias de importación y corrige los campos que lo necesiten.
              Al guardar la historia se marcarán como resueltas.
            </p>
          </div>
        </div>
      )}

      <div className="info-grid">
        {infoCards.map((card) => {
          const Icon = card.icon
          return (
            <div className="info-card" key={card.label}>
              <span className="info-icon">
                <Icon size={16} />
              </span>
              <div>
                <span>{card.label}</span>
                <strong>{card.value || '—'}</strong>
              </div>
            </div>
          )
        })}
      </div>

      <div className="section-stack">
        {SECTIONS.map((section) => {
          const fields = section.fields
          const hasAnyValue = fields.some((field) => Boolean(history.data[field.key]))
          return (
            <article className={`record-card ${hasAnyValue ? '' : 'record-card-empty'}`} key={section.id}>
              <header className="record-card-header">
                <div>
                  <h3>{section.title}</h3>
                  {section.description && <p>{section.description}</p>}
                </div>
                {section.id === 'prognosis' && history.data.prognosis ? (
                  <Badge tone={history.data.prognosis === 'Grave' ? 'red' : history.data.prognosis === 'Reservado' ? 'amber' : 'green'}>
                    {history.data.prognosis}
                  </Badge>
                ) : null}
              </header>
              <div className="field-grid">
                {fields.map((field) => {
                  const value = valueFor(history, field.key, field.type)
                  if (field.key === 'prognosis') {
                    return (
                      <FieldValue
                        key={field.key}
                        label={field.label}
                        value={history.data.prognosis || ''}
                        fullWidth
                      />
                    )
                  }
                  return (
                    <FieldValue
                      key={field.key}
                      label={field.label}
                      value={value}
                      fullWidth={field.type === 'textarea'}
                    />
                  )
                })}
              </div>
            </article>
          )
        })}
      </div>

      <article className="record-card">
        <header className="record-card-header">
          <div>
            <h3>8. Seguimiento y reconsultas</h3>
            <p>Evolución posterior a la consulta inicial.</p>
          </div>
          <Badge tone="blue">{history.followUps.length} registro(s)</Badge>
        </header>

        {history.followUps.length === 0 ? (
          <div className="empty-inline">No hay seguimientos registrados.</div>
        ) : (
          <div className="timeline">
            {history.followUps.map((followUp, index) => (
              <div className="timeline-item" key={followUp.id}>
                <div className="timeline-marker">
                  <span>{index + 1}</span>
                </div>
                <div className="timeline-card">
                  <header>
                    <div>
                      <strong>{followUp.label || 'Seguimiento'}</strong>
                      <span className="timeline-kind">{followUp.kind}</span>
                    </div>
                    <span className="timeline-date">
                      {followUp.date ? formatDateLong(followUp.date) : followUp.dateRaw || 'Sin fecha'}
                    </span>
                  </header>
                  <div className="field-grid compact">
                    <FieldValue label="Evolución clínica" value={followUp.evolution} fullWidth />
                    <FieldValue label="Resultados posteriores" value={followUp.results} fullWidth />
                    <FieldValue
                      label="Ajustes de tratamiento"
                      value={followUp.treatmentAdjustments}
                      fullWidth
                    />
                    <FieldValue
                      label="Observaciones del tutor"
                      value={followUp.tutorObservations}
                      fullWidth
                    />
                    <FieldValue
                      label="Fecha de próxima revisión"
                      value={followUp.nextReviewDate ? displayDate(followUp.nextReviewDate) : ''}
                    />
                    <FieldValue label="Texto adicional" value={followUp.extraText} fullWidth />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </article>

      {history.extraContent && (
        <article className="record-card">
          <header className="record-card-header">
            <div>
              <h3>Contenido adicional</h3>
              <p>Texto conservado de la importación que no coincidió con un campo de la plantilla.</p>
            </div>
          </header>
          <pre className="raw-text">{history.extraContent}</pre>
        </article>
      )}

      <details className="raw-details">
        <summary>
          <FileText size={16} />
          Ver texto original completo del documento
        </summary>
        <pre className="raw-text">{history.rawText}</pre>
      </details>

      {history.issues.length > 0 && (
        <article className="record-card">
          <header className="record-card-header">
            <div>
              <h3>Incidencias de importación</h3>
              <p>Advertencias detectadas al leer el documento original.</p>
            </div>
          </header>
          <div className="issue-list">
            {history.issues.map((issue) => (
              <div className={`issue-row issue-${issue.severity}`} key={issue.id}>
                <span className="issue-icon">
                  {issue.resolved ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                </span>
                <div>
                  <strong>{issue.message}</strong>
                  <span>
                    {issue.resolved ? 'Resuelta' : 'Pendiente'} · Campo: {issue.field}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </article>
      )}

      <HistoryRevisions
        historyId={history.id}
        updatedAt={history.updatedAt}
        archived={isArchived}
        busy={busy}
        onRestore={onRestoreRevision}
      />

      <footer className="detail-footer">
        <span>Creada: {formatDateTime(history.createdAt)}</span>
        <span>Última actualización: {formatDateTime(history.updatedAt)}</span>
      </footer>
    </section>
  )
}
