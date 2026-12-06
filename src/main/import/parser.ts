import {
  FOLLOWUP_FIELDS,
  FOLLOWUP_HEADINGS,
  PROGNOSIS_WORDS,
  SECTIONS,
  SECTION_HEADINGS
} from '../../shared/schema'
import type { ClinicalData, FollowUpKind, IssueSeverity } from '../../shared/types'
import {
  cleanValue,
  normalizeDate,
  normalizeLabel,
  normalizeSex,
  normalizeSpecies,
  normalizeText
} from '../../shared/normalize'

export interface ParsedWarning {
  severity: IssueSeverity
  field: string
  message: string
}

export interface ParsedFollowUp {
  kind: FollowUpKind
  label: string
  date: string
  dateRaw: string
  evolution: string
  results: string
  treatmentAdjustments: string
  tutorObservations: string
  nextReviewDate: string
  nextReviewDateRaw: string
  extraText: string
}

export interface ParsedRecord {
  historyNumber: string
  patientName: string
  tutorName: string
  species: string
  speciesRaw: string
  sex: string
  sexRaw: string
  recordDate: string
  recordDateRaw: string
  consultDate: string
  consultDateRaw: string
  data: ClinicalData
  followUps: ParsedFollowUp[]
  extraContent: string
  rawText: string
  warnings: ParsedWarning[]
}

interface MainFieldMatch {
  key: string
  sectionId: string
}

interface FollowUpFieldMatch {
  key: string
}

const mainFieldMap = new Map<string, MainFieldMatch>()
for (const section of SECTIONS) {
  for (const field of section.fields) {
    const labels = [field.label, ...(field.aliases ?? [])]
    for (const label of labels) {
      const normalized = normalizeLabel(label)
      if (normalized) mainFieldMap.set(normalized, { key: field.key, sectionId: section.id })
    }
  }
}

const followUpFieldMap = new Map<string, FollowUpFieldMatch>()
for (const field of FOLLOWUP_FIELDS) {
  const labels = [field.label, ...(field.aliases ?? [])]
  for (const label of labels) {
    const normalized = normalizeLabel(label)
    if (normalized) followUpFieldMap.set(normalized, { key: field.key })
  }
}

const sectionHeadingMap = new Map<string, string>()
for (const heading of SECTION_HEADINGS) {
  for (const alias of heading.aliases) sectionHeadingMap.set(normalizeLabel(alias), heading.id)
}

function isTitle(line: string): boolean {
  return normalizeLabel(line) === 'historia clinica veterinaria'
}

function splitLabel(line: string): { label: string; value: string; hasColon: boolean } {
  const colon = line.indexOf(':')
  if (colon > 0 && colon <= 120) {
    return {
      label: line.slice(0, colon).trim(),
      value: line.slice(colon + 1).trim(),
      hasColon: true
    }
  }
  return { label: line.trim(), value: '', hasColon: false }
}

function followUpKind(line: string): FollowUpKind | null {
  const normalized = normalizeLabel(line)
  if (!normalized) return null
  if (FOLLOWUP_HEADINGS.includes(normalized)) {
    if (normalized === 'informe') return 'informe'
    if (normalized.includes('consulta')) return 'reconsulta'
    return 'seguimiento'
  }
  return null
}

function headingLabel(value: string): string {
  const cleaned = value
    .replace(/^\d+\s*[.)-]?\s*/, '')
    .replace(/:$/, '')
    .trim()
  if (!cleaned) return ''
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

function withoutBullet(value: string): string {
  return value
    .replace(/^[•·▪◦*]\s+/, '')
    .replace(/^[-–—]\s+/, '')
    .trim()
}

// Algunas líneas de contenido incluyen dos puntos sin ser una etiqueta,
// por ejemplo "Intertram L:A 0,09 ml...". Solo se tratan como encabezado
// las etiquetas cortas cuyo valor no parece una dosis o una continuación.
function looksLikeHeading(label: string, value: string): boolean {
  const normalized = normalizeLabel(label)
  if (!normalized) return false
  if (normalized.split(' ').length > 8) return false
  if (/\d/.test(normalized)) return false

  const doseLike =
    /\b\d+([.,]\d+)?\s*(ml|mg|kg|g|cc|ui|gotas?|tab|tabletas?|caps?|cápsulas?|comprimidos?)\b/i.test(
      value
    ) || /\bc\/\s*\d/i.test(value)
  return !doseLike
}

function sectionIdFor(line: string): string | null {
  return sectionHeadingMap.get(normalizeLabel(line)) ?? null
}

function isDateKey(key: string): boolean {
  return key === 'recordDate' || key === 'consultDate' || key === 'date' || key === 'nextReviewDate'
}

function appendValue(target: Record<string, string>, key: string, value: string): void {
  const clean = cleanValue(value)
  if (!clean) return
  const previous = target[key] ?? ''
  if (!previous) {
    target[key] = clean
    return
  }
  if (previous.split('\n').includes(clean)) return
  target[key] = `${previous}\n${clean}`
}

function bareDate(line: string): string | null {
  const match = line.match(/^fecha\b[\s:.-]*(.+)$/i)
  if (!match) return null
  return normalizeDate(match[1])
}

function normalizePrognosis(value: string): string {
  const normalized = normalizeText(value)
  if (!normalized) return ''
  const found = PROGNOSIS_WORDS.filter((word) => normalized.includes(word))
  if (found.length !== 1) return ''
  return found[0].charAt(0).toUpperCase() + found[0].slice(1)
}

function finalizeFollowUp(
  raw: Record<string, string>,
  kind: FollowUpKind,
  label: string
): ParsedFollowUp | null {
  const dateRaw = cleanValue(raw.date ?? '')
  const nextReviewDateRaw = cleanValue(raw.nextReviewDate ?? '')
  const result: ParsedFollowUp = {
    kind,
    label: label || (kind === 'reconsulta' ? 'Reconsulta' : kind === 'informe' ? 'Informe' : 'Seguimiento'),
    date: normalizeDate(dateRaw) ?? '',
    dateRaw,
    evolution: cleanValue(raw.evolution ?? ''),
    results: cleanValue(raw.results ?? ''),
    treatmentAdjustments: cleanValue(raw.treatmentAdjustments ?? ''),
    tutorObservations: cleanValue(raw.tutorObservations ?? ''),
    nextReviewDate: normalizeDate(nextReviewDateRaw) ?? '',
    nextReviewDateRaw,
    extraText: cleanValue(raw.extraText ?? '')
  }

  const hasContent =
    result.date ||
    result.evolution ||
    result.results ||
    result.treatmentAdjustments ||
    result.tutorObservations ||
    result.nextReviewDate ||
    result.extraText

  return hasContent ? result : null
}

export function parseParagraphs(paragraphs: string[], fileName: string): ParsedRecord {
  const data: ClinicalData = {}
  const warnings: ParsedWarning[] = []
  const extraLines: string[] = []
  const followUps: ParsedFollowUp[] = []

  let sectionId = 'general'
  let currentMainKey: string | null = null
  let currentFollowUp: Record<string, string> | null = null
  let currentFollowUpKey: string | null = null
  let currentFollowUpKind: FollowUpKind = 'seguimiento'
  let currentFollowUpLabel = ''

  const flushFollowUp = (): void => {
    if (!currentFollowUp) return
    const parsed = finalizeFollowUp(currentFollowUp, currentFollowUpKind, currentFollowUpLabel)
    if (parsed) followUps.push(parsed)
    currentFollowUp = null
    currentFollowUpKey = null
  }

  const startFollowUp = (kind: FollowUpKind, label: string): void => {
    flushFollowUp()
    sectionId = 'followup'
    currentMainKey = null
    currentFollowUp = {}
    currentFollowUpKey = null
    currentFollowUpKind = kind
    currentFollowUpLabel = label
  }

  for (const rawLine of paragraphs) {
    const originalLine = rawLine.trim()
    if (!originalLine) continue
    if (isTitle(originalLine)) continue

    // Las viñetas ("• Resultado de hemograma") no forman parte de la etiqueta.
    const line = withoutBullet(originalLine)
    if (!line) continue

    const { label, value, hasColon } = splitLabel(line)
    const normalizedLabel = normalizeLabel(label)

    // Un bloque de seguimiento o reconsulta siempre empieza una nueva entrada.
    const kind = followUpKind(line)
    if (kind) {
      startFollowUp(kind, headingLabel(label))
      continue
    }

    // Los encabezados de sección solo se reconocen cuando no son una etiqueta con dos puntos.
    if (!hasColon) {
      const heading = sectionIdFor(line)
      if (heading) {
        if (heading === 'followup') {
          startFollowUp('seguimiento', 'Seguimiento')
        } else {
          flushFollowUp()
          sectionId = heading
          currentMainKey = null
        }
        continue
      }
    }

    // Fecha sin dos puntos, por ejemplo "Fecha 8-10-26" en una reconsulta.
    const parsedBareDate = bareDate(line)
    if (parsedBareDate && !hasColon) {
      if (sectionId === 'followup' && currentFollowUp) {
        appendValue(currentFollowUp, 'date', line.replace(/^fecha\b[\s:.-]*/i, '').trim())
      } else {
        appendValue(data, 'recordDate', line.replace(/^fecha\b[\s:.-]*/i, '').trim())
      }
      continue
    }

    if (sectionId === 'followup' && currentFollowUp) {
      const followField = followUpFieldMap.get(normalizedLabel)
      if (followField) {
        if (value) appendValue(currentFollowUp, followField.key, value)
        currentMainKey = null
        currentFollowUpKey = followField.key
        continue
      }

      // Una etiqueta desconocida con dos puntos suele ser un bloque nuevo
      // ("Se Indica:", "US:", "PNDTE:"). Se conserva como texto adicional
      // en vez de mezclarlo con el campo anterior.
      if (hasColon) {
        if (looksLikeHeading(label, value)) {
          currentFollowUpKey = null
          appendValue(currentFollowUp, 'extraText', line)
        } else if (currentFollowUpKey) {
          appendValue(currentFollowUp, currentFollowUpKey, line)
        } else {
          appendValue(currentFollowUp, 'extraText', line)
        }
        continue
      }

      if (currentFollowUpKey) {
        appendValue(currentFollowUp, currentFollowUpKey, line)
      } else {
        appendValue(currentFollowUp, 'extraText', line)
      }
      continue
    }

    const mainField = mainFieldMap.get(normalizedLabel)
    if (mainField) {
      currentMainKey = mainField.key
      if (value) appendValue(data, mainField.key, value)
      continue
    }

    if (sectionId === 'prognosis') {
      const words = normalizeText(line).split(' ').filter(Boolean)
      const isPlaceholder =
        words.length > 1 && words.every((word) => PROGNOSIS_WORDS.includes(word))
      if (isPlaceholder) {
        currentMainKey = null
        continue
      }

      const prognosis = normalizePrognosis(line)
      if (prognosis) {
        data.prognosis = prognosis
        currentMainKey = null
        continue
      }
    }

    if (hasColon) {
      if (looksLikeHeading(label, value)) {
        currentMainKey = null
        extraLines.push(line)
      } else if (currentMainKey) {
        appendValue(data, currentMainKey, line)
      } else {
        extraLines.push(line)
      }
      continue
    }

    if (currentMainKey) {
      appendValue(data, currentMainKey, line)
    } else {
      extraLines.push(line)
    }
  }

  flushFollowUp()

  const fallbackHistoryNumber = fileName
    .replace(/^\d+-\s*/, '')
    .replace(/\.docx$/i, '')
    .trim()

  const historyNumber = cleanValue(data.historyNumber ?? '') || fallbackHistoryNumber
  const tutorName = cleanValue(data.tutorName ?? '') || 'Sin identificar'
  const patientName = cleanValue(data.patientName ?? '') || 'Sin identificar'
  const speciesRaw = cleanValue(data.species ?? '')
  const sexRaw = cleanValue(data.sex ?? '')
  const recordDateRaw = cleanValue(data.recordDate ?? '')
  const consultDateRaw = cleanValue(data.consultDate ?? '')

  const recordDate = normalizeDate(recordDateRaw) ?? ''
  const consultDate = normalizeDate(consultDateRaw) ?? ''
  const species = normalizeSpecies(speciesRaw)
  const sex = normalizeSex(sexRaw)

  data.historyNumber = historyNumber
  data.tutorName = tutorName
  data.patientName = patientName
  data.speciesRaw = speciesRaw
  data.species = species
  data.sexRaw = sexRaw
  data.sex = sex
  data.recordDateRaw = recordDateRaw
  data.recordDate = recordDate || consultDate
  data.consultDateRaw = consultDateRaw
  data.consultDate = consultDate
  data.prognosis = normalizePrognosis(cleanValue(data.prognosis ?? ''))

  if (tutorName === 'Sin identificar') {
    warnings.push({ severity: 'warning', field: 'tutorName', message: 'No se encontró el nombre del tutor.' })
  }
  if (patientName === 'Sin identificar') {
    warnings.push({ severity: 'warning', field: 'patientName', message: 'No se encontró el nombre del paciente.' })
  }
  if (!speciesRaw) {
    warnings.push({ severity: 'warning', field: 'species', message: 'No se encontró la especie.' })
  } else if (species === 'Otro') {
    warnings.push({ severity: 'info', field: 'species', message: `Especie no reconocida: "${speciesRaw}".` })
  }
  if (!sexRaw) {
    warnings.push({ severity: 'warning', field: 'sex', message: 'No se encontró el sexo.' })
  } else if (sex === 'Sin especificar') {
    warnings.push({ severity: 'warning', field: 'sex', message: `Sexo no reconocido: "${sexRaw}".` })
  } else if (sex === 'Mixto') {
    warnings.push({ severity: 'warning', field: 'sex', message: 'El documento indica más de un sexo; revisar si contiene varios pacientes.' })
  }
  if (!recordDate && !consultDate) {
    warnings.push({
      severity: 'warning',
      field: 'recordDate',
      message: recordDateRaw
        ? `No se pudo interpretar la fecha "${recordDateRaw}".`
        : 'No se encontró la fecha de la historia.'
    })
  }
  if (consultDateRaw && !consultDate) {
    warnings.push({
      severity: 'warning',
      field: 'consultDate',
      message: `No se pudo interpretar la fecha de consulta "${consultDateRaw}".`
    })
  }

  const extraContent = cleanValue(extraLines.join('\n'))
  if (extraContent.length > 300) {
    warnings.push({
      severity: 'info',
      field: 'extraContent',
      message: 'Hay contenido adicional que se conservó aparte de los campos reconocidos.'
    })
  }

  return {
    historyNumber,
    patientName,
    tutorName,
    species,
    speciesRaw,
    sex,
    sexRaw,
    recordDate: recordDate || consultDate,
    recordDateRaw,
    consultDate,
    consultDateRaw,
    data,
    followUps,
    extraContent,
    rawText: paragraphs.join('\n'),
    warnings
  }
}
