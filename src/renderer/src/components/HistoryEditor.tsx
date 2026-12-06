import { useEffect, useState, type ChangeEvent, type JSX } from 'react'
import { ArrowLeft, Hash, Loader2, Plus, Save, Trash2 } from 'lucide-react'
import {
  FOLLOWUP_FIELDS,
  SECTIONS,
  SPECIES_OPTIONS,
  SEX_OPTIONS
} from '../../../shared/schema'
import type {
  ClinicalData,
  FollowUp,
  FollowUpKind,
  HistoryDetail,
  HistorySavePayload,
  Species
} from '../../../shared/types'
import { Badge } from './Badge'

interface HistoryEditorProps {
  history: HistoryDetail
  busy: boolean
  isNew?: boolean
  onCancel: () => void
  onSave: (payload: HistorySavePayload) => void
}

const followUpKinds: Array<{ value: FollowUpKind; label: string }> = [
  { value: 'seguimiento', label: 'Seguimiento' },
  { value: 'reconsulta', label: 'Reconsulta' },
  { value: 'informe', label: 'Informe' },
  { value: 'otro', label: 'Otro' }
]

function newFollowUp(): FollowUp {
  return {
    id: crypto.randomUUID(),
    kind: 'seguimiento',
    label: 'Seguimiento',
    date: '',
    dateRaw: '',
    evolution: '',
    results: '',
    treatmentAdjustments: '',
    tutorObservations: '',
    nextReviewDate: '',
    nextReviewDateRaw: '',
    extraText: '',
    sortOrder: 0
  }
}

export function HistoryEditor({
  history,
  busy,
  isNew = false,
  onCancel,
  onSave
}: HistoryEditorProps): JSX.Element {
  const [data, setData] = useState<ClinicalData>({ ...history.data })
  const [followUps, setFollowUps] = useState<FollowUp[]>(
    history.followUps.map((followUp, index) => ({ ...followUp, sortOrder: index }))
  )
  const [extraContent, setExtraContent] = useState(history.extraContent)
  const [numberTouched, setNumberTouched] = useState(!isNew)

  useEffect(() => {
    if (!isNew || numberTouched) return
    const tutorName = (data.tutorName ?? '').trim()
    if (!tutorName) {
      setData((current) =>
        current.historyNumber ? { ...current, historyNumber: '' } : current
      )
      return
    }

    let cancelled = false
    const timer = window.setTimeout(() => {
      window.vet
        .nextHistoryNumber(
          tutorName,
          (data.species as Species) || 'Sin especificar',
          data.recordDate || data.consultDate || ''
        )
        .then((number) => {
          if (!cancelled) setData((current) => ({ ...current, historyNumber: number }))
        })
        .catch(() => {
          // Si falla la sugerencia, el número puede escribirse a mano.
        })
    }, 280)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [isNew, numberTouched, data.tutorName, data.species, data.recordDate, data.consultDate])

  const setField = (key: string, value: string): void => {
    if (key === 'historyNumber') setNumberTouched(true)
    setData((current) => {
      const next = { ...current, [key]: value }
      if (key === 'species') next.speciesRaw = value
      if (key === 'sex') next.sexRaw = value
      if (key === 'recordDate') next.recordDateRaw = value
      if (key === 'consultDate') next.consultDateRaw = value
      return next
    })
  }

  const updateFollowUp = (index: number, patch: Partial<FollowUp>): void => {
    setFollowUps((current) =>
      current.map((followUp, itemIndex) => {
        if (itemIndex !== index) return followUp
        const next = { ...followUp, ...patch }
        if (patch.date !== undefined) next.dateRaw = patch.date
        if (patch.nextReviewDate !== undefined) next.nextReviewDateRaw = patch.nextReviewDate
        return next
      })
    )
  }

  const removeFollowUp = (index: number): void => {
    setFollowUps((current) => current.filter((_, itemIndex) => itemIndex !== index))
  }

  const canSave = Boolean(data.patientName?.trim() && data.tutorName?.trim())

  return (
    <section className="stack editor-page">
      <button className="back-button" onClick={onCancel} disabled={busy}>
        <ArrowLeft size={17} />
        {isNew ? 'Volver al listado' : 'Volver al detalle'}
      </button>

      <div className="editor-header">
        <div>
          <p className="eyebrow">{isNew ? 'Nueva historia' : 'Edición completa'}</p>
          <h2>{isNew ? data.patientName?.trim() || 'Historia sin título' : history.patientName}</h2>
          <p>
            {isNew
              ? 'Completa los datos del paciente y del tutor. El número de historia se propone automáticamente y puedes cambiarlo.'
              : 'Modifica cualquier campo de la historia. Al guardar se crea una revisión con el estado anterior y se actualiza la búsqueda.'}
          </p>
        </div>
        <Badge tone={isNew ? 'green' : 'amber'}>
          {isNew ? 'Número automático editable' : 'Los cambios quedan auditados'}
        </Badge>
      </div>

      {isNew && (
        <div className="auto-number-note">
          <Hash size={16} />
          <span>
            {numberTouched
              ? 'Número editado manualmente. Puedes volver a generarlo automáticamente.'
              : data.historyNumber
                ? 'Número generado automáticamente según tutor, especie y año.'
                : 'El número se generará al escribir el nombre del tutor.'}
          </span>
          {numberTouched && (
            <button
              type="button"
              className="text-button"
              onClick={() => setNumberTouched(false)}
            >
              Volver a generar
            </button>
          )}
        </div>
      )}

      <form
        className="editor-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!canSave || busy) return
          onSave({ data, followUps, extraContent })
        }}
      >
        {SECTIONS.map((section) => (
          <article className="editor-card" key={section.id}>
            <header className="record-card-header">
              <div>
                <h3>{section.title}</h3>
                {section.description && <p>{section.description}</p>}
              </div>
            </header>
            <div className="form-grid">
              {section.fields.map((field) => {
                const value = data[field.key] ?? ''
                const common = {
                  id: `field-${field.key}`,
                  value,
                  onChange: (
                    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
                  ) => setField(field.key, event.target.value)
                }

                return (
                  <label
                    className={`form-field ${field.type === 'textarea' ? 'full-width' : ''}`}
                    key={field.key}
                    htmlFor={`field-${field.key}`}
                  >
                    <span>{field.label}</span>
                    {field.type === 'textarea' ? (
                      <textarea {...common} rows={3} />
                    ) : field.type === 'select' ? (
                      <select {...common}>
                        <option value="">Sin especificar</option>
                        {(field.key === 'species'
                          ? SPECIES_OPTIONS
                          : field.key === 'sex'
                            ? SEX_OPTIONS
                            : field.options ?? []
                        ).map((option) => (
                          <option value={option} key={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input {...common} type={field.type === 'date' ? 'date' : 'text'} />
                    )}
                  </label>
                )
              })}
            </div>
          </article>
        ))}

        <article className="editor-card">
          <header className="record-card-header">
            <div>
              <h3>8. Seguimiento y reconsultas</h3>
              <p>Agrega o edita las consultas posteriores.</p>
            </div>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setFollowUps((current) => [...current, newFollowUp()])}
            >
              <Plus size={16} />
              Añadir seguimiento
            </button>
          </header>

          {followUps.length === 0 ? (
            <div className="empty-inline">No hay seguimientos. Puedes añadir uno nuevo.</div>
          ) : (
            <div className="editor-followups">
              {followUps.map((followUp, index) => (
                <div className="editor-followup" key={followUp.id}>
                  <header>
                    <div className="followup-title">
                      <span className="timeline-index">{index + 1}</span>
                      <strong>Seguimiento {index + 1}</strong>
                    </div>
                    <button
                      type="button"
                      className="icon-button danger"
                      onClick={() => removeFollowUp(index)}
                      aria-label="Eliminar seguimiento"
                    >
                      <Trash2 size={16} />
                    </button>
                  </header>
                  <div className="form-grid">
                    <label className="form-field">
                      <span>Tipo</span>
                      <select
                        value={followUp.kind}
                        onChange={(event) =>
                          updateFollowUp(index, {
                            kind: event.target.value as FollowUpKind,
                            label:
                              followUpKinds.find((kind) => kind.value === event.target.value)?.label ??
                              followUp.label
                          })
                        }
                      >
                        {followUpKinds.map((kind) => (
                          <option value={kind.value} key={kind.value}>
                            {kind.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="form-field">
                      <span>Etiqueta</span>
                      <input
                        value={followUp.label}
                        onChange={(event) =>
                          updateFollowUp(index, { label: event.target.value })
                        }
                      />
                    </label>
                    {FOLLOWUP_FIELDS.map((field) => {
                      const value = followUp[field.key as keyof FollowUp] as string
                      const isTextarea = field.type === 'textarea'
                      return (
                        <label
                          className={`form-field ${isTextarea ? 'full-width' : ''}`}
                          key={field.key}
                        >
                          <span>{field.label}</span>
                          {isTextarea ? (
                            <textarea
                              value={value ?? ''}
                              rows={3}
                              onChange={(event) =>
                                updateFollowUp(index, { [field.key]: event.target.value })
                              }
                            />
                          ) : (
                            <input
                              type={field.type === 'date' ? 'date' : 'text'}
                              value={value ?? ''}
                              onChange={(event) =>
                                updateFollowUp(index, { [field.key]: event.target.value })
                              }
                            />
                          )}
                        </label>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="editor-card">
          <header className="record-card-header">
            <div>
              <h3>Contenido adicional</h3>
              <p>Texto importado que no coincidió con un campo de la plantilla.</p>
            </div>
          </header>
          <label className="form-field full-width">
            <span>Contenido adicional</span>
            <textarea
              rows={5}
              value={extraContent}
              onChange={(event) => setExtraContent(event.target.value)}
            />
          </label>
        </article>

        <div className="editor-actions">
          <button type="button" className="button button-secondary" onClick={onCancel} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="button button-primary" disabled={!canSave || busy}>
            {busy ? (
              <Loader2 className="spin" size={16} />
            ) : isNew ? (
              <Plus size={16} />
            ) : (
              <Save size={16} />
            )}
            {isNew ? 'Crear historia' : 'Guardar cambios'}
          </button>
        </div>
        {!canSave && (
          <p className="form-error">
            Para guardar, el nombre del paciente y del tutor no pueden estar vacíos.
          </p>
        )}
      </form>
    </section>
  )
}
