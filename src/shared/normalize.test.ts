import { describe, expect, it } from 'vitest'
import {
  buildHistoryNumber,
  displayDate,
  initialsFromName,
  normalizeDate,
  normalizeSex,
  normalizeSpecies,
  normalizeText,
  speciesCode
} from './normalize'

describe('normalizeDate', () => {
  it('interpreta fechas con barras y guiones como día/mes/año', () => {
    expect(normalizeDate('03/10/2026')).toBe('2026-10-03')
    expect(normalizeDate('8-10-26')).toBe('2026-10-08')
    expect(normalizeDate('6/10/26')).toBe('2026-10-06')
  })

  it('acepta fechas ISO y rechaza fechas imposibles', () => {
    expect(normalizeDate('2026-10-08')).toBe('2026-10-08')
    expect(normalizeDate('31/02/2026')).toBeNull()
    expect(normalizeDate('')).toBeNull()
    expect(normalizeDate('sin fecha')).toBeNull()
  })
})

describe('normalización de especie y sexo', () => {
  it('reconoce las variantes usadas en los documentos', () => {
    expect(normalizeSpecies('Can')).toBe('Canino')
    expect(normalizeSpecies('canino')).toBe('Canino')
    expect(normalizeSpecies('Fel')).toBe('Felino')
    expect(normalizeSpecies('')).toBe('Sin especificar')
    expect(normalizeSex('M')).toBe('Macho')
    expect(normalizeSex('H')).toBe('Hembra')
    expect(normalizeSex('macho y hembra')).toBe('Mixto')
  })
})

describe('convención de número de historia', () => {
  it('usa iniciales del tutor, especie, secuencia y año', () => {
    expect(initialsFromName('Maria Hernandez Rivera')).toBe('MHR')
    expect(initialsFromName('Maria de los Angeles Rivera')).toBe('MDLAR')
    expect(speciesCode('Canino')).toBe('CAN')
    expect(buildHistoryNumber('Tutora Demo', 'Felino', 3, '26')).toBe('TD-FEL-03-26')
  })
})

describe('utilidades de texto y presentación', () => {
  it('normaliza acentos y mayúsculas para la búsqueda', () => {
    expect(normalizeText('Hemoparásitos  y   MOQUILLO')).toBe('hemoparasitos y moquillo')
  })

  it('muestra las fechas ISO en formato local', () => {
    expect(displayDate('2026-10-08')).toBe('08/10/2026')
    expect(displayDate('')).toBe('')
  })
})
