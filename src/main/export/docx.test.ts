import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import { SECTIONS } from '../../shared/schema'
import type { HistoryDetail } from '../../shared/types'
import { buildExportFileName, buildHistoryDocx, sanitizeFileName } from './docx'

function makeHistory(overrides: Partial<HistoryDetail> = {}): HistoryDetail {
  return {
    id: 'history-export',
    historyNumber: 'ABC-CAN-01-26',
    recordDate: '2026-03-04',
    consultDate: '2026-03-04',
    patientName: 'Paciente Demo',
    tutorName: 'Tutora Demo',
    species: 'Canino',
    sex: 'Hembra',
    reason: 'Revisión general',
    status: 'active',
    sourceFile: 'documento.docx',
    issueCount: 0,
    followUpCount: 0,
    archivedAt: '',
    archiveReason: '',
    patient: {
      id: 'patient-export',
      tutorId: 'tutor-export',
      name: 'Paciente Demo',
      species: 'Canino',
      speciesRaw: 'canino',
      breed: 'Mestiza',
      sex: 'Hembra',
      sexRaw: 'hembra',
      age: '3 a',
      weight: '12 kg',
      bodyCondition: '3/5'
    },
    tutor: {
      id: 'tutor-export',
      name: 'Tutora Demo',
      address: 'Calle de prueba 1',
      phone: '555 000 000'
    },
    data: {
      historyNumber: 'ABC-CAN-01-26',
      recordDate: '2026-03-04',
      consultDate: '2026-03-04',
      tutorName: 'Tutora Demo',
      address: 'Calle de prueba 1',
      phone: '555 000 000',
      patientName: 'Paciente Demo',
      species: 'Canino',
      speciesRaw: 'canino',
      breed: 'Mestiza',
      sex: 'Hembra',
      sexRaw: 'hembra',
      age: '3 a',
      weight: '12 kg',
      bodyCondition: '3/5',
      reason: 'Revisión general',
      anamnesis: 'Sin antecedentes relevantes',
      prognosis: 'Favorable'
    },
    followUps: [],
    extraContent: '',
    rawText: 'TEXTO ORIGINAL QUE NO DEBE EXPORTARSE',
    issues: [],
    createdAt: '2026-03-04T10:00:00.000Z',
    updatedAt: '2026-03-04T10:00:00.000Z',
    ...overrides
  }
}

async function documentXml(history: HistoryDetail): Promise<string> {
  const zip = await JSZip.loadAsync(await buildHistoryDocx(history))
  const document = zip.file('word/document.xml')
  if (!document) throw new Error('El DOCX no contiene word/document.xml')
  return document.async('string')
}

describe('buildHistoryDocx', () => {
  it('genera un paquete DOCX con estructura, secciones y valores clínicos', async () => {
    const history = makeHistory({
      data: {
        ...makeHistory().data,
        reason: 'Dolor & fiebre <agudo>',
        anamnesis: 'Primera línea\nSegunda línea'
      },
      followUps: [
        {
          id: 'followup-export',
          kind: 'reconsulta',
          label: 'Reconsulta',
          date: '2026-03-11',
          dateRaw: '11/03/2026',
          evolution: 'Mejora clínica',
          results: 'Analítica normal',
          treatmentAdjustments: 'Retirar tratamiento',
          tutorObservations: 'Come bien',
          nextReviewDate: '2026-04-01',
          nextReviewDateRaw: '01/04/2026',
          extraText: 'Observación adicional',
          sortOrder: 0
        }
      ],
      extraContent: 'Texto conservado de la importación.'
    })

    const zip = await JSZip.loadAsync(await buildHistoryDocx(history))
    expect(zip.file('[Content_Types].xml')).not.toBeNull()
    expect(zip.file('word/document.xml')).not.toBeNull()
    expect(zip.file('word/styles.xml')).not.toBeNull()
    expect(zip.file('word/numbering.xml')).not.toBeNull()

    const xml = await documentXml(history)
    expect(xml).toContain('Historia Clínica Veterinaria')
    for (const section of SECTIONS) {
      expect(xml).toContain(section.title)
      for (const field of section.fields) {
        expect(xml).toContain(field.label)
      }
    }
    expect(xml).toContain('Dolor &amp; fiebre &lt;agudo&gt;')
    expect(xml).toContain('<w:br/>')
    expect(xml).toContain('Reconsulta')
    expect(xml).toContain('Mejora clínica')
    expect(xml).toContain('01/04/2026')
    expect(xml).toContain('Observación adicional')
    expect(xml).toContain('Texto conservado de la importación.')
    expect(xml).not.toContain('TEXTO ORIGINAL QUE NO DEBE EXPORTARSE')
  })

  it('mantiene las etiquetas vacías y el bloque de seguimiento de la plantilla', async () => {
    const xml = await documentXml(makeHistory())

    expect(xml).toContain('Raza:')
    expect(xml).toContain('8. Seguimiento')
    expect(xml).toContain('Fecha de próxima revisión:')
    expect(xml).toContain('Favorable')
  })
})

describe('nombres de archivo de exportación', () => {
  it('limpia caracteres no válidos de Windows', () => {
    expect(sanitizeFileName('ABC/01: "Paciente"*?')).toBe('ABC 01 Paciente')
  })

  it('usa número de historia y paciente en el nombre', () => {
    expect(buildExportFileName(makeHistory())).toBe('ABC-CAN-01-26 - Paciente Demo.docx')
  })
})
