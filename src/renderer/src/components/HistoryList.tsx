import type { JSX } from 'react'
import {
  AlertTriangle,
  ArchiveRestore,
  ChevronRight,
  Download,
  FileText,
  FilterX,
  FolderUp,
  Loader2,
  PawPrint,
  Plus,
  Search,
  SlidersHorizontal
} from 'lucide-react'
import type {
  AppStatus,
  HistoryFilters,
  HistoryListItem,
  Prognosis,
  Sex,
  Species
} from '../../../shared/types'
import { displayDate, sexLabel, speciesClass } from '../utils/format'
import { Badge } from './Badge'

interface HistoryListProps {
  histories: HistoryListItem[]
  filters: HistoryFilters
  status: AppStatus | null
  busy: boolean
  onFiltersChange: (filters: HistoryFilters) => void
  onOpen: (id: string) => void
  onNew: () => void
  onImport: () => void
  onOpenImport: () => void
  onUnarchive: (id: string) => void
  onExport: () => void
}

const speciesOptions: Species[] = ['Canino', 'Felino', 'Otro', 'Sin especificar']
const sexOptions: Sex[] = ['Macho', 'Hembra', 'Mixto', 'Sin especificar']
const prognosisOptions: Array<Exclude<Prognosis, ''>> = ['Favorable', 'Reservado', 'Grave']

export function HistoryList({
  histories,
  filters,
  status,
  busy,
  onFiltersChange,
  onOpen,
  onNew,
  onImport,
  onOpenImport,
  onUnarchive,
  onExport
}: HistoryListProps): JSX.Element {
  const hasFilters = Boolean(
    filters.query ||
      filters.species?.length ||
      filters.sex?.length ||
      filters.prognosis?.length ||
      filters.dateFrom ||
      filters.dateTo ||
      filters.onlyIssues ||
      filters.hasFollowUp !== undefined ||
      filters.archived ||
      filters.patientId ||
      filters.tutorId
  )

  const update = (patch: Partial<HistoryFilters>): void => {
    onFiltersChange({ ...filters, ...patch })
  }

  return (
    <section className="stack">
      <div className="page-intro">
        <div>
          <p className="eyebrow">Archivo clínico</p>
          <h2>Encuentra cualquier historia en segundos</h2>
          <p>
            Busca por paciente, tutor, número de historia, diagnóstico o contenido clínico.
            Combina los filtros para acotar los resultados.
          </p>
        </div>
        <div className="intro-actions">
          <button className="button button-secondary" onClick={onOpenImport} disabled={busy}>
            <AlertTriangle size={16} />
            Ver importación
            {status && status.issueCount > 0 && (
              <span className="button-badge">{status.issueCount}</span>
            )}
          </button>
          <button className="button button-secondary" onClick={onImport} disabled={busy}>
            {busy ? <Loader2 className="spin" size={16} /> : <FolderUp size={16} />}
            Importar DOCX
          </button>
          <button className="button button-primary" onClick={onNew} disabled={busy}>
            <Plus size={16} />
            Nueva historia
          </button>
        </div>
      </div>

      <div className="search-panel">
        <div className="search-row">
          <div className="search-input-wrap">
            <Search size={18} />
            <input
              value={filters.query ?? ''}
              onChange={(event) => update({ query: event.target.value })}
              placeholder="Buscar por paciente, tutor, número, diagnóstico…"
              aria-label="Buscar historias"
            />
            {filters.query && (
              <button
                className="search-clear"
                onClick={() => update({ query: '' })}
                aria-label="Limpiar búsqueda"
              >
                ×
              </button>
            )}
          </div>
          <div className="search-hint">
            <SlidersHorizontal size={15} />
            Filtros combinables
          </div>
        </div>

        <div className="filters-row">
          <label className="filter-field">
            <span>Estado</span>
            <select
              value={filters.archived ? 'archived' : 'active'}
              onChange={(event) =>
                update({
                  archived: event.target.value === 'archived' ? true : undefined
                })
              }
            >
              <option value="active">Activas</option>
              <option value="archived">Archivadas</option>
            </select>
          </label>

          <label className="filter-field">
            <span>Especie</span>
            <select
              value={filters.species?.[0] ?? ''}
              onChange={(event) =>
                update({
                  species: event.target.value ? [event.target.value as Species] : []
                })
              }
            >
              <option value="">Todas</option>
              {speciesOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          <label className="filter-field">
            <span>Sexo</span>
            <select
              value={filters.sex?.[0] ?? ''}
              onChange={(event) =>
                update({ sex: event.target.value ? [event.target.value as Sex] : [] })
              }
            >
              <option value="">Todos</option>
              {sexOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          <label className="filter-field">
            <span>Pronóstico</span>
            <select
              value={filters.prognosis?.[0] ?? ''}
              onChange={(event) =>
                update({
                  prognosis: event.target.value
                    ? [event.target.value as Exclude<Prognosis, ''>]
                    : []
                })
              }
            >
              <option value="">Todos</option>
              {prognosisOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          <label className="filter-field">
            <span>Seguimiento</span>
            <select
              value={
                filters.hasFollowUp === undefined ? '' : filters.hasFollowUp ? 'yes' : 'no'
              }
              onChange={(event) =>
                update({
                  hasFollowUp:
                    event.target.value === ''
                      ? undefined
                      : event.target.value === 'yes'
                })
              }
            >
              <option value="">Todos</option>
              <option value="yes">Con seguimiento</option>
              <option value="no">Sin seguimiento</option>
            </select>
          </label>

          <label className="filter-field">
            <span>Desde</span>
            <input
              type="date"
              value={filters.dateFrom ?? ''}
              onChange={(event) => update({ dateFrom: event.target.value })}
            />
          </label>

          <label className="filter-field">
            <span>Hasta</span>
            <input
              type="date"
              value={filters.dateTo ?? ''}
              onChange={(event) => update({ dateTo: event.target.value })}
            />
          </label>

          <label className="filter-check">
            <input
              type="checkbox"
              checked={Boolean(filters.onlyIssues)}
              onChange={(event) => update({ onlyIssues: event.target.checked })}
            />
            <span>Solo con incidencias</span>
          </label>

          {filters.patientId && (
            <span className="filter-chip">
              Consultas del paciente
              <button
                type="button"
                onClick={() => update({ patientId: undefined })}
                aria-label="Quitar filtro de paciente"
              >
                ×
              </button>
            </span>
          )}

          {filters.tutorId && (
            <span className="filter-chip">
              Consultas del tutor
              <button
                type="button"
                onClick={() => update({ tutorId: undefined })}
                aria-label="Quitar filtro de tutor"
              >
                ×
              </button>
            </span>
          )}

          {hasFilters && (
            <button className="button button-ghost clear-filters" onClick={() => onFiltersChange({})}>
              <FilterX size={15} />
              Limpiar
            </button>
          )}
        </div>
      </div>

      <div className="results-bar">
        <div>
          <strong>{histories.length}</strong>{' '}
          {filters.archived
            ? histories.length === 1
              ? 'historia archivada'
              : 'historias archivadas'
            : histories.length === 1
              ? 'historia encontrada'
              : 'historias encontradas'}
        </div>
        <div className="results-actions">
          <span>
            {filters.archived
              ? 'Las historias archivadas no aparecen en las fichas ni en los recuentos'
              : 'Ordenadas por fecha de registro, de más reciente a más antigua'}
          </span>
          <button
            type="button"
            className="button button-secondary button-small"
            onClick={onExport}
            disabled={busy || histories.length === 0}
            title="Exportar a DOCX las historias que cumplen los filtros actuales"
          >
            {busy ? <Loader2 className="spin" size={15} /> : <Download size={15} />}
            Exportar filtradas ({histories.length})
          </button>
        </div>
      </div>

      {histories.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            {status?.totalHistories === 0 && !filters.archived ? (
              <FolderUp size={30} />
            ) : (
              <PawPrint size={30} />
            )}
          </div>
          <h3>
            {filters.archived
              ? 'No hay historias archivadas'
              : status?.totalHistories === 0
                ? 'Todavía no hay historias clínicas'
                : 'No encontramos historias con esos filtros'}
          </h3>
          <p>
            {filters.archived
              ? 'Cuando archives una historia podrás recuperarla desde aquí.'
              : status?.totalHistories === 0
                ? 'Importa los documentos DOCX existentes para comenzar a consultarlos.'
                : 'Prueba con otro nombre, cambia las fechas o limpia los filtros.'}
          </p>
          {status?.totalHistories === 0 ? (
            <div className="empty-actions">
              <button className="button button-primary" onClick={onImport} disabled={busy}>
                {busy ? <Loader2 className="spin" size={16} /> : <FolderUp size={16} />}
                Importar documentos
              </button>
              <button className="button button-secondary" onClick={onNew} disabled={busy}>
                <Plus size={16} />
                Crear historia manualmente
              </button>
            </div>
          ) : (
            <button className="button button-secondary" onClick={() => onFiltersChange({})}>
              <FilterX size={16} />
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        <div className="table-card">
          <table className="history-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Paciente</th>
                <th>Tutor</th>
                <th>Especie / Sexo</th>
                <th>Motivo</th>
                <th>N.º historia</th>
                <th aria-label="Incidencias" />
                <th aria-label="Abrir" />
              </tr>
            </thead>
            <tbody>
              {histories.map((history) => (
                <tr
                  key={history.id}
                  className="clickable-row"
                  tabIndex={0}
                  onClick={() => onOpen(history.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      onOpen(history.id)
                    }
                  }}
                >
                  <td className="nowrap">
                    <span className="date-main">
                      {history.recordDate || history.consultDate
                        ? displayDate(history.recordDate || history.consultDate)
                        : 'Sin fecha'}
                    </span>
                  </td>
                  <td>
                    <div className="patient-cell">
                      <span className="patient-avatar">
                        <PawPrint size={15} />
                      </span>
                      <div>
                        <strong>{history.patientName}</strong>
                        <span className="cell-sub">
                          {history.archivedAt
                            ? 'Archivada'
                            : history.status === 'imported'
                              ? 'Importada'
                              : history.status}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="tutor-name">{history.tutorName}</span>
                  </td>
                  <td>
                    <div className="badges-cell">
                      <Badge tone="slate" className={speciesClass(history.species)}>
                        {history.species}
                      </Badge>
                      <Badge tone="slate">{sexLabel(history.sex)}</Badge>
                    </div>
                  </td>
                  <td>
                    <span className="reason-cell">{history.reason || '—'}</span>
                  </td>
                  <td>
                    <code className="history-number">{history.historyNumber}</code>
                  </td>
                  <td>
                    {history.issueCount > 0 ? (
                      <Badge tone="amber">
                        <AlertTriangle size={12} />
                        {history.issueCount}
                      </Badge>
                    ) : (
                      <span className="muted-dash">—</span>
                    )}
                  </td>
                  <td>
                    {history.archivedAt ? (
                      <button
                        type="button"
                        className="icon-button"
                        title="Restaurar del archivo"
                        aria-label="Restaurar historia del archivo"
                        disabled={busy}
                        onClick={(event) => {
                          event.stopPropagation()
                          onUnarchive(history.id)
                        }}
                        onKeyDown={(event) => event.stopPropagation()}
                      >
                        <ArchiveRestore size={17} />
                      </button>
                    ) : (
                      <ChevronRight size={17} className="row-chevron" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="list-footnote">
        <FileText size={14} />
        Las historias importadas se leen de la base local. Los DOCX originales quedan archivados
        en la carpeta de datos.
      </div>
    </section>
  )
}
