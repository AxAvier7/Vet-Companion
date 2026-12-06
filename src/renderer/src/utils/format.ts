import { displayDate } from '../../../shared/normalize'

export { displayDate }

export function formatDateTime(value: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('es', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date)
}

export function formatDateLong(value: string): string {
  if (!value) return 'Sin fecha'
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return value
  const date = new Date(year, month - 1, day)
  return new Intl.DateTimeFormat('es', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(date)
}

export function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? `${count} ${singular}` : `${count} ${pluralForm}`
}

export function severityLabel(severity: string): string {
  if (severity === 'error') return 'Error'
  if (severity === 'warning') return 'Advertencia'
  return 'Información'
}

export function speciesClass(species: string): string {
  if (species === 'Canino') return 'species-canino'
  if (species === 'Felino') return 'species-felino'
  return 'species-otro'
}

export function sexLabel(sex: string): string {
  if (sex === 'Macho') return 'Macho'
  if (sex === 'Hembra') return 'Hembra'
  if (sex === 'Mixto') return 'Mixto'
  return 'Sin especificar'
}

export function initials(value: string): string {
  const words = value
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return '?'
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
}
