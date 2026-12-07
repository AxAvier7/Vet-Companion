import { ALL_FIELDS, FIELD_BY_KEY, FOLLOWUP_FIELDS } from './schema'
import type { FollowUp, HistoryDetail, RevisionChange } from './types'

function followUpDescription(followUp: FollowUp): string {
  const date = followUp.date || followUp.dateRaw || 'sin fecha'
  return `${followUp.label || 'Seguimiento'} · ${date}`
}

export function diffHistorySnapshots(
  before: HistoryDetail,
  after: HistoryDetail
): RevisionChange[] {
  const changes: RevisionChange[] = []
  const beforeData = before.data ?? {}
  const afterData = after.data ?? {}
  const keys = Array.from(
    new Set([
      ...ALL_FIELDS.map((field) => field.key),
      ...Object.keys(beforeData),
      ...Object.keys(afterData)
    ])
  )

  for (const key of keys) {
    const valueBefore = beforeData[key] ?? ''
    const valueAfter = afterData[key] ?? ''
    if (valueBefore === valueAfter) continue
    const field = FIELD_BY_KEY.get(key)
    changes.push({
      scope: 'history',
      field: key,
      label: field?.label ?? key,
      before: valueBefore,
      after: valueAfter,
      fieldType: field?.type
    })
  }

  if ((before.extraContent ?? '') !== (after.extraContent ?? '')) {
    changes.push({
      scope: 'history',
      field: 'extraContent',
      label: 'Contenido adicional',
      before: before.extraContent ?? '',
      after: after.extraContent ?? '',
      fieldType: 'textarea'
    })
  }

  const beforeFollowUps = [...(before.followUps ?? [])]
  const afterFollowUps = [...(after.followUps ?? [])]
  const beforeMap = new Map(beforeFollowUps.map((followUp) => [followUp.id, followUp]))
  const afterMap = new Map(afterFollowUps.map((followUp) => [followUp.id, followUp]))

  for (const followUp of afterFollowUps) {
    const previous = beforeMap.get(followUp.id)
    if (!previous) {
      changes.push({
        scope: 'followUp',
        field: `added:${followUp.id}`,
        label: 'Seguimiento añadido',
        before: '',
        after: followUpDescription(followUp)
      })
      continue
    }

    const fields = [
      { key: 'kind', label: 'Tipo de registro', type: 'select' as const },
      { key: 'label', label: 'Etiqueta', type: 'text' as const },
      ...FOLLOWUP_FIELDS.map((field) => ({
        key: field.key,
        label: field.label,
        type: field.type
      }))
    ]

    for (const field of fields) {
      const valueBefore = String(
        (previous as unknown as Record<string, unknown>)[field.key] ?? ''
      )
      const valueAfter = String(
        (followUp as unknown as Record<string, unknown>)[field.key] ?? ''
      )
      if (valueBefore === valueAfter) continue
      changes.push({
        scope: 'followUp',
        field: `${followUp.id}:${field.key}`,
        label: `${followUpDescription(followUp)} · ${field.label}`,
        before: valueBefore,
        after: valueAfter,
        fieldType: field.type
      })
    }
  }

  for (const followUp of beforeFollowUps) {
    if (afterMap.has(followUp.id)) continue
    changes.push({
      scope: 'followUp',
      field: `removed:${followUp.id}`,
      label: 'Seguimiento eliminado',
      before: followUpDescription(followUp),
      after: ''
    })
  }

  const beforeOpenIssues = (before.issues ?? []).filter((issue) => !issue.resolved).length
  const afterOpenIssues = (after.issues ?? []).filter((issue) => !issue.resolved).length
  if (beforeOpenIssues !== afterOpenIssues) {
    changes.push({
      scope: 'issues',
      field: 'openIssues',
      label: 'Incidencias pendientes',
      before: String(beforeOpenIssues),
      after: String(afterOpenIssues)
    })
  }

  return changes
}
