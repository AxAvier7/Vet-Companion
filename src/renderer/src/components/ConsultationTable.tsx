import type { JSX } from 'react'
import { AlertTriangle, ChevronRight, History } from 'lucide-react'
import type { HistoryListItem } from '../../../shared/types'
import { displayDate } from '../utils/format'
import { Badge } from './Badge'

interface ConsultationTableProps {
  histories: HistoryListItem[]
  showPatient?: boolean
  onOpen: (id: string) => void
}

export function ConsultationTable({
  histories,
  showPatient = false,
  onOpen
}: ConsultationTableProps): JSX.Element {
  if (histories.length === 0) {
    return <div className="empty-inline">No hay consultas registradas.</div>
  }

  return (
    <div className="table-card">
      <table className="history-table">
        <thead>
          <tr>
            <th>Fecha</th>
            {showPatient && <th>Paciente</th>}
            <th>N.º historia</th>
            <th>Motivo</th>
            <th>Seguimientos</th>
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
              {showPatient && (
                <td>
                  <strong>{history.patientName}</strong>
                </td>
              )}
              <td>
                <code className="history-number">{history.historyNumber}</code>
              </td>
              <td>
                <span className="reason-cell">{history.reason || '—'}</span>
              </td>
              <td>
                {history.followUpCount > 0 ? (
                  <Badge tone="blue">
                    <History size={12} />
                    {history.followUpCount}
                  </Badge>
                ) : (
                  <span className="muted-dash">—</span>
                )}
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
                <ChevronRight size={17} className="row-chevron" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
