import { useEffect, useState, type JSX } from 'react'
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  History as HistoryIcon,
  Loader2,
  RotateCcw
} from 'lucide-react'
import type {
  HistoryRevision,
  RevisionChange,
  RevisionKind
} from '../../../shared/types'
import { displayDate, formatDateTime } from '../utils/format'
import { Badge } from './Badge'

interface HistoryRevisionsProps {
  historyId: string
  updatedAt: string
  archived: boolean
  busy: boolean
  onRestore: (revisionId: string) => void
}

const kindLabels: Record<RevisionKind, string> = {
  edit: 'Edición',
  restore: 'Restauración',
  archive: 'Archivado',
  unarchive: 'Desarchivado'
}

const kindTones: Record<RevisionKind, 'amber' | 'blue' | 'red' | 'green'> = {
  edit: 'amber',
  restore: 'blue',
  archive: 'red',
  unarchive: 'green'
}

function displayValue(value: string, fieldType?: RevisionChange['fieldType']): string {
  if (!value) return '—'
  if (fieldType === 'date') return displayDate(value)
  return value
}

function RevisionChanges({ changes }: { changes: RevisionChange[] }): JSX.Element {
  const groups: Array<{ scope: RevisionChange['scope']; title: string }> = [
    { scope: 'history', title: 'Datos de la historia' },
    { scope: 'followUp', title: 'Seguimientos' },
    { scope: 'issues', title: 'Incidencias' }
  ]

  return (
    <div className="revision-changes">
      {groups.map((group) => {
        const items = changes.filter((change) => change.scope === group.scope)
        if (items.length === 0) return null
        return (
          <div className="revision-change-group" key={group.scope}>
            <span className="revision-change-title">{group.title}</span>
            {items.map((change) => (
              <div className="revision-change" key={`${change.scope}:${change.field}`}>
                <span className="revision-change-label">{change.label}</span>
                <div className="revision-change-values">
                  <span className="revision-change-before">
                    {displayValue(change.before, change.fieldType)}
                  </span>
                  <ArrowRight size={13} />
                  <span className="revision-change-after">
                    {displayValue(change.after, change.fieldType)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

export function HistoryRevisions({
  historyId,
  updatedAt,
  archived,
  busy,
  onRestore
}: HistoryRevisionsProps): JSX.Element {
  const [revisions, setRevisions] = useState<HistoryRevision[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [confirming, setConfirming] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    window.vet
      .getHistoryRevisions(historyId)
      .then((items) => {
        if (cancelled) return
        setRevisions(items)
        setLoadError(null)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setLoadError(error instanceof Error ? error.message : String(error))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [historyId, updatedAt])

  const toggle = (id: string): void => {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <article className="record-card revisions-card">
      <header className="record-card-header">
        <div>
          <h3>Trazabilidad y versiones</h3>
          <p>
            Cada guardado conserva el estado anterior. Puedes revisar qué cambió y recuperar
            una versión concreta.
          </p>
        </div>
        <Badge tone="slate">
          <HistoryIcon size={12} />
          {revisions.length} revisión(es)
        </Badge>
      </header>

      {loading ? (
        <div className="inline-loading">
          <Loader2 className="spin" size={17} />
          Cargando revisiones…
        </div>
      ) : loadError ? (
        <div className="empty-inline">{loadError}</div>
      ) : revisions.length === 0 ? (
        <div className="empty-inline">
          Esta historia no tiene revisiones. La versión actual es la importada o la creada
          originalmente.
        </div>
      ) : (
        <div className="revision-timeline">
          {revisions.map((revision) => {
            const isOpen = expanded.has(revision.id)
            const isConfirming = confirming === revision.id
            const canRestore =
              !archived && revision.kind !== 'archive' && revision.kind !== 'unarchive'
            return (
              <div className="revision-item" key={revision.id}>
                <div className="revision-head">
                  <div className="revision-title">
                    <Badge tone={kindTones[revision.kind]}>{kindLabels[revision.kind]}</Badge>
                    <strong>{formatDateTime(revision.createdAt)}</strong>
                    <span>
                      {revision.changeCount === 1
                        ? '1 cambio'
                        : `${revision.changeCount} cambios`}
                    </span>
                  </div>
                  {revision.changeCount > 0 && (
                    <button
                      type="button"
                      className="button button-ghost button-small"
                      onClick={() => toggle(revision.id)}
                    >
                      {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                      {isOpen ? 'Ocultar cambios' : 'Ver cambios'}
                    </button>
                  )}
                </div>

                {revision.note && <p className="revision-note">{revision.note}</p>}

                {isOpen && <RevisionChanges changes={revision.changes} />}

                {canRestore && (
                  <div className="revision-actions">
                    {isConfirming ? (
                      <>
                        <span>Se recuperará el estado que había antes de este cambio.</span>
                        <button
                          type="button"
                          className="button button-secondary button-small"
                          onClick={() => setConfirming(null)}
                          disabled={busy}
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          className="button button-primary button-small"
                          onClick={() => {
                            setConfirming(null)
                            onRestore(revision.id)
                          }}
                          disabled={busy}
                        >
                          {busy ? (
                            <Loader2 className="spin" size={15} />
                          ) : (
                            <RotateCcw size={15} />
                          )}
                          Confirmar restauración
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="button button-ghost button-small"
                        onClick={() => setConfirming(revision.id)}
                        disabled={busy}
                      >
                        <RotateCcw size={15} />
                        Recuperar estado anterior
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </article>
  )
}
