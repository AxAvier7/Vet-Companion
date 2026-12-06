import { describe, expect, it } from 'vitest'
import { parseParagraphs } from './parser'

const paragraphs = [
  'Historia Clínica Veterinaria',
  '1. Datos Generales',
  'Número de historia clínica: TEST-CAN-01-26',
  'Fecha: 8-10-26',
  'Nombre del tutor: Tutora Demo',
  'Nombre del animal: Mascota Demo',
  'Especie: canino',
  'Raza: Mestizo',
  'Sexo: macho',
  'Edad: 2A',
  '2. Anamnesis',
  'Motivo de consulta: Control general',
  '3. Examen Clínico General',
  'Temperatura: 38,5',
  '4. Exámenes Complementarios',
  'Hemograma completo + Diagnóstico de hemoparasitos: se indica',
  '5. Diagnóstico',
  'Diagnóstico presuntivo: Sano',
  '6. Plan Terapéutico',
  'Protocolo terapéutico (dosis, vía, duración):',
  'Vitamina B 0,2 ml (SC) c/ 24 horas',
  '7. Pronóstico',
  'Favorable / Reservado / Grave',
  '8. Seguimiento',
  'Fecha: 9-10-26',
  'Evolución clínica: Mejor',
  'Resultados posteriores:',
  '• Resultado de hemograma',
  'Hto 40',
  'Ajustes de tratamiento:',
  'Nuevo medicamento 1 ml',
  'Fecha de próxima revisión: 10-10-26'
]

describe('parseParagraphs', () => {
  it('extrae los campos principales y los seguimientos', () => {
    const parsed = parseParagraphs(paragraphs, '1- TEST-CAN-01-26.docx')

    expect(parsed.historyNumber).toBe('TEST-CAN-01-26')
    expect(parsed.patientName).toBe('Mascota Demo')
    expect(parsed.tutorName).toBe('Tutora Demo')
    expect(parsed.species).toBe('Canino')
    expect(parsed.sex).toBe('Macho')
    expect(parsed.recordDate).toBe('2026-10-08')
    expect(parsed.consultDate).toBe('')
    expect(parsed.data.reason).toBe('Control general')
    expect(parsed.data.temperature).toBe('38,5')
    expect(parsed.data.hemogram).toBe('se indica')
    expect(parsed.data.presumptiveDiagnosis).toBe('Sano')
    expect(parsed.data.therapeuticProtocol).toBe('Vitamina B 0,2 ml (SC) c/ 24 horas')
    expect(parsed.data.prognosis).toBe('')
    expect(parsed.extraContent).toBe('')
    expect(parsed.followUps).toHaveLength(1)

    const followUp = parsed.followUps[0]
    expect(followUp.label).toBe('Seguimiento')
    expect(followUp.date).toBe('2026-10-09')
    expect(followUp.evolution).toBe('Mejor')
    expect(followUp.results).toContain('Hto 40')
    expect(followUp.treatmentAdjustments).toContain('Nuevo medicamento')
    expect(followUp.nextReviewDate).toBe('2026-10-10')
  })

  it('no mezcla dosis con dos puntos con etiquetas nuevas', () => {
    const parsed = parseParagraphs(
      [
        '1. Datos Generales',
        'Número de historia clínica: TEST-CAN-40-26',
        'Fecha: 8-10-26',
        'Nombre del tutor: Tutora Demo Dos',
        'Nombre del animal: Mascota Demo',
        'Especie: Can',
        'Sexo: H',
        '6. Plan Terapéutico',
        'Protocolo terapéutico (dosis, vía, duración):',
        'Intertram L:A 0,09 ml (IM) c/ 48 horas x 3-5 dias',
        'Ringer 50 ml + 60 ml NACI (IP)'
      ],
      '40- TEST-CAN-40-26.docx'
    )

    expect(parsed.data.therapeuticProtocol).toContain('Intertram L:A 0,09 ml')
    expect(parsed.data.therapeuticProtocol).toContain('Ringer 50 ml')
    expect(parsed.extraContent).toBe('')
  })
})
