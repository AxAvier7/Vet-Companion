import { describe, expect, it } from 'vitest'
import type { FollowUp, HistoryDetail, ImportIssue } from './types'
import { diffHistorySnapshots } from './revisionDiff'

function makeHistory(overrides: Partial<HistoryDetail> = {}): HistoryDetail {
  return {
    id: 'history-demo',
    historyNumber: 'TEST-CAN-01-26',
    recordDate: '2026-01-01',
    consultDate: '2026-01-01',
    patientName: 'Paciente Demo',
    tutorName: 'Tutora Demo',
    species: 'Canino',
    sex: 'Macho',
    reason: '',
    status: 'active',
    sourceFile: '',
    issueCount: 0,
    followUpCount: 0,
    archivedAt: '',
    archiveReason: '',
    patient: {
      id: 'patient-demo',
      tutorId: 'tutor-demo',
      name: 'Paciente Demo',
      species: 'Canino',
      speciesRaw: 'Canino',
      breed: '',
      sex: 'Macho',
      sexRaw: 'Macho',
      age: '',
      weight: '',
      bodyCondition: ''
    },
    tutor: {
      id: 'tutor-demo',
      name: 'Tutora Demo',
      address: '',
      phone: ''
    },
    data: {
      historyNumber: 'TEST-CAN-01-26',
      reason: 'Control general'
    },
    followUps: [],
    extraContent: '',
    rawText: '',
    issues: [],
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides
  }
}

function makeFollowUp(overrides: Partial<FollowUp> = {}): FollowUp {
  return {
    id: 'followup-demo',
    kind: 'seguimiento',
    label: 'Seguimiento',
    date: '2026-01-02',
    dateRaw: '2026-01-02',
    evolution: 'Evoluciona bien',
    results: '',
    treatmentAdjustments: '',
    tutorObservations: '',
    nextReviewDate: '',
    nextReviewDateRaw: '',
    extraText: '',
    sortOrder: 0,
    ...overrides
  }
}

function makeIssue(overrides: Partial<ImportIssue> = {}): ImportIssue {
  return {
    id: 'issue-demo',
    historyId: 'history-demo',
    historyNumber: 'TEST-CAN-01-26',
    patientName: 'Paciente Demo',
    severity: 'warning',
    field: 'sex',
    message: 'No se encontró el sexo.',
    resolved: false,
    createdAt: '2026-01-01T10:00:00.000Z',
    ...overrides
  }
}

describe('diffHistorySnapshots', () => {
  it('detecta cambios en datos, contenido adicional e incidencias', () => {
    const before = makeHistory({ issues: [makeIssue()] })
    const after = makeHistory({
      data: { ...before.data, reason: 'Nuevo motivo', prognosis: 'Favorable' },
      extraContent: 'Nota añadida',
      issues: [makeIssue({ resolved: true })]
    })

    const changes = diffHistorySnapshots(before, after)

    expect(changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          scope: 'history',
          field: 'reason',
          before: 'Control general',
          after: 'Nuevo motivo'
        }),
        expect.objectContaining({
          scope: 'history',
          field: 'prognosis',
          before: '',
          after: 'Favorable'
        }),
        expect.objectContaining({
          scope: 'history',
          field: 'extraContent',
          before: '',
          after: 'Nota añadida'
        }),
        expect.objectContaining({
          scope: 'issues',
          field: 'openIssues',
          before: '1',
          after: '0'
        })
      ])
    )
  })

  it('detecta seguimientos añadidos, modificados y eliminados', () => {
    const existing = makeFollowUp()
    const removed = makeFollowUp({ id: 'followup-removed', label: 'Reconsulta' })
    const before = makeHistory({ followUps: [existing, removed] })
    const after = makeHistory({
      followUps: [
        { ...existing, evolution: 'Evoluciona mejor' },
        makeFollowUp({ id: 'followup-added', label: 'Informe' })
      ]
    })

    const changes = diffHistorySnapshots(before, after)

    expect(
      changes.some(
        (change) =>
          change.scope === 'followUp' &&
          change.label.includes('Evolución clínica') &&
          change.before === 'Evoluciona bien' &&
          change.after === 'Evoluciona mejor'
      )
    ).toBe(true)
    expect(changes.some((change) => change.label === 'Seguimiento añadido')).toBe(true)
    expect(changes.some((change) => change.label === 'Seguimiento eliminado')).toBe(true)
  })

  it('no devuelve cambios cuando el estado es idéntico', () => {
    const history = makeHistory({ followUps: [makeFollowUp()] })
    expect(diffHistorySnapshots(history, history)).toEqual([])
  })
})
