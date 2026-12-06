import type { Sex, Species } from './types'

export function stripDiacritics(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

export function normalizeText(value: string): string {
  return stripDiacritics(String(value ?? ''))
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

export function normalizeLabel(value: string): string {
  return normalizeText(value)
    .replace(/^\d+\s+/, '')
    .replace(/\s+$/, '')
}

export function cleanValue(value: string): string {
  return String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function normalizeDate(raw: string): string | null {
  const value = String(raw ?? '').trim()
  if (!value) return null

  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (iso) {
    const year = Number.parseInt(iso[1], 10)
    const month = Number.parseInt(iso[2], 10)
    const day = Number.parseInt(iso[3], 10)
    const date = new Date(Date.UTC(year, month - 1, day))
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return null
    }
    return `${iso[1]}-${iso[2]}-${iso[3]}`
  }

  const match = value.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/)
  if (!match) return null

  const day = Number.parseInt(match[1], 10)
  const month = Number.parseInt(match[2], 10)
  let year = Number.parseInt(match[3], 10)

  if (year < 100) year += year <= 69 ? 2000 : 1900
  if (month < 1 || month > 12 || day < 1 || day > 31) return null

  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function normalizeSpecies(raw: string): Species {
  const value = normalizeText(raw)
  if (!value) return 'Sin especificar'
  if (value.includes('can')) return 'Canino'
  if (value.includes('fel')) return 'Felino'
  return 'Otro'
}

export function normalizeSex(raw: string): Sex {
  const value = normalizeText(raw)
  if (!value) return 'Sin especificar'
  const hasMale = /\bmacho\b/.test(value) || /^m$/.test(value)
  const hasFemale = /\bhembra\b/.test(value) || /^h$/.test(value)
  if (hasMale && hasFemale) return 'Mixto'
  if (hasMale) return 'Macho'
  if (hasFemale) return 'Hembra'
  return 'Sin especificar'
}

export function initialsFromName(name: string): string {
  const words = stripDiacritics(name)
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return 'VET'
  return words
    .slice(0, 5)
    .map((word) => word[0])
    .join('')
}

export function speciesCode(species: Species): string {
  if (species === 'Canino') return 'CAN'
  if (species === 'Felino') return 'FEL'
  return 'OTR'
}

export function buildHistoryNumber(
  tutorName: string,
  species: Species,
  sequence: number,
  year: string
): string {
  return `${initialsFromName(tutorName)}-${speciesCode(species)}-${String(sequence).padStart(2, '0')}-${year}`
}

export function displayDate(value: string): string {
  if (!value) return ''
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return value
  return `${match[3]}/${match[2]}/${match[1]}`
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function unique<T>(values: T[]): T[] {
  return Array.from(new Set(values))
}
