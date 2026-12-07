import { randomUUID } from 'node:crypto'
import type { AppDatabase } from '../database'
import type {
  AppSettings,
  AppStatus,
  ClinicalData,
  FollowUp,
  HistoryCreateInput,
  HistoryDetail,
  HistoryFilters,
  HistoryListItem,
  HistoryRevision,
  HistorySavePayload,
  HistoryUpdateInput,
  ImportIssue,
  PatientProfile,
  PatientSummary,
  RevisionKind,
  SaveResult,
  Sex,
  Species,
  TutorProfile
} from '../../shared/types'
import { diffHistorySnapshots } from '../../shared/revisionDiff'
import {
  buildHistoryNumber,
  cleanValue,
  initialsFromName,
  normalizeDate,
  normalizeSex,
  normalizeSpecies,
  normalizeText,
  nowIso,
  speciesCode,
  todayIso
} from '../../shared/normalize'
import { getIssues, getLastImport } from '../import/importer'

interface HistoryJoinRow {
  id: string
  history_number: string
  record_date: string
  consult_date: string
  reason: string
  status: string
  source_file: string
  issue_count: number
  follow_up_count: number
  patient_id: string
  patient_name: string
  species: Species
  species_raw: string
  breed: string
  sex: Sex
  sex_raw: string
  age: string
  weight: string
  body_condition: string
  tutor_id: string
  tutor_name: string
  address: string
  phone: string
  data_json: string
  extra_content: string
  raw_text: string
  created_at: string
  updated_at: string
  deleted_at: string | null
  archive_reason: string
}

interface RevisionRow {
  id: string
  history_id: string
  kind: RevisionKind
  note: string
  snapshot_json: string
  created_at: string
}

interface PatientRow {
  id: string
  tutor_id: string
  name: string
  species: Species
  species_raw: string
  breed: string
  sex: Sex
  sex_raw: string
  age: string
  weight: string
  body_condition: string
}

interface TutorRow {
  id: string
  name: string
  address: string
  phone: string
}

interface PatientSummaryRow {
  id: string
  name: string
  species: Species
  sex: Sex
  breed: string
  age: string
  history_count: number
  last_visit: string
}

interface ProfileStatsRow {
  total: number
  first_visit: string
  last_visit: string
  issue_count: number
}

function buildSearchText(
  data: ClinicalData,
  followUps: Array<Partial<FollowUp>>,
  rawText: string,
  extraContent: string
): string {
  const values: string[] = [
    rawText,
    extraContent,
    ...Object.values(data)
  ]

  for (const followUp of followUps) {
    values.push(
      followUp.label ?? '',
      followUp.dateRaw ?? '',
      followUp.evolution ?? '',
      followUp.results ?? '',
      followUp.treatmentAdjustments ?? '',
      followUp.tutorObservations ?? '',
      followUp.nextReviewDateRaw ?? '',
      followUp.extraText ?? ''
    )
  }

  return normalizeText(values.join(' '))
}

export function listHistories(db: AppDatabase, filters: HistoryFilters = {}): HistoryListItem[] {
  const where: string[] = [
    filters.archived ? 'h.deleted_at IS NOT NULL' : 'h.deleted_at IS NULL'
  ]
  const params: Array<string | number> = []

  const query = normalizeText(filters.query ?? '')
  if (query) {
    for (const token of query.split(' ').filter(Boolean)) {
      where.push('h.search_text LIKE ?')
      params.push(`%${token}%`)
    }
  }

  if (filters.species && filters.species.length > 0) {
    where.push(`p.species IN (${filters.species.map(() => '?').join(', ')})`)
    params.push(...filters.species)
  }

  if (filters.sex && filters.sex.length > 0) {
    where.push(`p.sex IN (${filters.sex.map(() => '?').join(', ')})`)
    params.push(...filters.sex)
  }

  if (filters.prognosis && filters.prognosis.length > 0) {
    where.push(`h.prognosis IN (${filters.prognosis.map(() => '?').join(', ')})`)
    params.push(...filters.prognosis)
  }

  // Si la fecha de registro está vacía se usa la fecha de consulta, que es la
  // que realmente ven los usuarios en el listado.
  const listDate = "COALESCE(NULLIF(h.record_date, ''), h.consult_date)"

  if (filters.dateFrom) {
    where.push(`${listDate} >= ?`)
    params.push(filters.dateFrom)
  }

  if (filters.dateTo) {
    where.push(`${listDate} <= ?`)
    params.push(filters.dateTo)
  }

  if (filters.patientId) {
    where.push('h.patient_id = ?')
    params.push(filters.patientId)
  }

  if (filters.tutorId) {
    where.push('p.tutor_id = ?')
    params.push(filters.tutorId)
  }

  if (filters.onlyIssues) {
    where.push(
      `(SELECT COUNT(*) FROM import_issues i WHERE i.history_id = h.id AND i.resolved = 0) > 0`
    )
  }

  if (filters.hasFollowUp !== undefined) {
    const comparison = filters.hasFollowUp ? '>' : '='
    where.push(
      `(SELECT COUNT(*) FROM followups f WHERE f.history_id = h.id) ${comparison} 0`
    )
  }

  const rows = db.all<HistoryJoinRow>(
    `SELECT h.id, h.history_number, h.record_date, h.consult_date, h.reason, h.status,
            h.source_file, h.data_json, h.extra_content, h.raw_text, h.created_at, h.updated_at,
            h.deleted_at, h.archive_reason,
            p.id AS patient_id, p.name AS patient_name, p.species, p.species_raw, p.breed,
            p.sex, p.sex_raw, p.age, p.weight, p.body_condition,
            t.id AS tutor_id, t.name AS tutor_name, t.address, t.phone,
            (SELECT COUNT(*) FROM import_issues i WHERE i.history_id = h.id AND i.resolved = 0) AS issue_count,
            (SELECT COUNT(*) FROM followups f WHERE f.history_id = h.id) AS follow_up_count
     FROM histories h
     JOIN patients p ON p.id = h.patient_id
     JOIN tutors t ON t.id = p.tutor_id
     WHERE ${where.join(' AND ')}
     ORDER BY CASE WHEN ${listDate} = '' THEN 1 ELSE 0 END,
              ${listDate} DESC,
              h.history_number ASC`,
    params
  )

  return rows.map((row) => ({
    id: row.id,
    historyNumber: row.history_number,
    recordDate: row.record_date,
    consultDate: row.consult_date,
    patientName: row.patient_name,
    tutorName: row.tutor_name,
    species: row.species,
    sex: row.sex,
    reason: row.reason,
    status: row.status,
    sourceFile: row.source_file,
    issueCount: Number(row.issue_count ?? 0),
    followUpCount: Number(row.follow_up_count ?? 0),
    archivedAt: row.deleted_at ?? '',
    archiveReason: row.archive_reason ?? ''
  }))
}

export function getHistory(
  db: AppDatabase,
  id: string,
  options: { includeArchived?: boolean } = {}
): HistoryDetail | null {
  const archivedClause = options.includeArchived ? '' : ' AND h.deleted_at IS NULL'
  const row = db.get<HistoryJoinRow>(
    `SELECT h.id, h.history_number, h.record_date, h.consult_date, h.reason, h.status,
            h.source_file, h.data_json, h.extra_content, h.raw_text, h.created_at, h.updated_at,
            h.deleted_at, h.archive_reason,
            p.id AS patient_id, p.name AS patient_name, p.species, p.species_raw, p.breed,
            p.sex, p.sex_raw, p.age, p.weight, p.body_condition,
            t.id AS tutor_id, t.name AS tutor_name, t.address, t.phone,
            (SELECT COUNT(*) FROM import_issues i WHERE i.history_id = h.id AND i.resolved = 0) AS issue_count,
            (SELECT COUNT(*) FROM followups f WHERE f.history_id = h.id) AS follow_up_count
     FROM histories h
     JOIN patients p ON p.id = h.patient_id
     JOIN tutors t ON t.id = p.tutor_id
     WHERE h.id = ?${archivedClause}`,
    [id]
  )

  if (!row) return null

  let data: ClinicalData = {}
  try {
    data = JSON.parse(row.data_json) as ClinicalData
  } catch {
    data = {}
  }

  const followUps = db
    .all<{
      id: string
      kind: FollowUp['kind']
      label: string
      date: string
      date_raw: string
      evolution: string
      results: string
      treatment_adjustments: string
      tutor_observations: string
      next_review_date: string
      next_review_date_raw: string
      extra_text: string
      sort_order: number
    }>(
      `SELECT id, kind, label, date, date_raw, evolution, results, treatment_adjustments,
              tutor_observations, next_review_date, next_review_date_raw, extra_text, sort_order
       FROM followups WHERE history_id = ? ORDER BY sort_order ASC, date ASC`,
      [id]
    )
    .map((followUp) => ({
      id: followUp.id,
      kind: followUp.kind,
      label: followUp.label,
      date: followUp.date,
      dateRaw: followUp.date_raw,
      evolution: followUp.evolution,
      results: followUp.results,
      treatmentAdjustments: followUp.treatment_adjustments,
      tutorObservations: followUp.tutor_observations,
      nextReviewDate: followUp.next_review_date,
      nextReviewDateRaw: followUp.next_review_date_raw,
      extraText: followUp.extra_text,
      sortOrder: followUp.sort_order
    }))

  const issues = getIssues(db).filter((issue) => issue.historyId === id)

  return {
    id: row.id,
    historyNumber: row.history_number,
    recordDate: row.record_date,
    consultDate: row.consult_date,
    patientName: row.patient_name,
    tutorName: row.tutor_name,
    species: row.species,
    sex: row.sex,
    reason: row.reason,
    status: row.status,
    sourceFile: row.source_file,
    issueCount: Number(row.issue_count ?? 0),
    followUpCount: followUps.length,
    archivedAt: row.deleted_at ?? '',
    archiveReason: row.archive_reason ?? '',
    patient: {
      id: row.patient_id,
      tutorId: row.tutor_id,
      name: row.patient_name,
      species: row.species,
      speciesRaw: row.species_raw,
      breed: row.breed,
      sex: row.sex,
      sexRaw: row.sex_raw,
      age: row.age,
      weight: row.weight,
      bodyCondition: row.body_condition
    },
    tutor: {
      id: row.tutor_id,
      name: row.tutor_name,
      address: row.address,
      phone: row.phone
    },
    data,
    followUps,
    extraContent: row.extra_content,
    rawText: row.raw_text,
    issues,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function patientSummaries(
  db: AppDatabase,
  tutorId: string,
  excludePatientId?: string
): PatientSummary[] {
  const params: string[] = [tutorId]
  let excludeClause = ''
  if (excludePatientId) {
    excludeClause = ' AND p.id <> ?'
    params.push(excludePatientId)
  }

  const rows = db.all<PatientSummaryRow>(
    `SELECT p.id, p.name, p.species, p.sex, p.breed, p.age,
            COUNT(h.id) AS history_count,
            COALESCE(MAX(COALESCE(NULLIF(h.record_date, ''), h.consult_date)), '') AS last_visit
     FROM patients p
     LEFT JOIN histories h ON h.patient_id = p.id AND h.deleted_at IS NULL
     WHERE p.tutor_id = ?${excludeClause}
     GROUP BY p.id
     ORDER BY CASE WHEN COALESCE(MAX(COALESCE(NULLIF(h.record_date, ''), h.consult_date)), '') = ''
                   THEN 1 ELSE 0 END,
              MAX(COALESCE(NULLIF(h.record_date, ''), h.consult_date)) DESC,
              p.name ASC`,
    params
  )

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    species: row.species,
    sex: row.sex,
    breed: row.breed,
    age: row.age,
    historyCount: Number(row.history_count ?? 0),
    lastVisit: row.last_visit
  }))
}

export function getPatientProfile(
  db: AppDatabase,
  patientId: string
): PatientProfile | null {
  const patient = db.get<PatientRow>(
    `SELECT id, tutor_id, name, species, species_raw, breed, sex, sex_raw,
            age, weight, body_condition
     FROM patients WHERE id = ?`,
    [patientId]
  )
  if (!patient) return null

  const tutor = db.get<TutorRow>(
    'SELECT id, name, address, phone FROM tutors WHERE id = ?',
    [patient.tutor_id]
  )
  if (!tutor) return null

  const histories = listHistories(db, { patientId })

  const statsRow =
    db.get<ProfileStatsRow>(
      `SELECT COUNT(*) AS total,
              COALESCE(MIN(CASE WHEN COALESCE(NULLIF(h.record_date, ''), h.consult_date) <> ''
                                THEN COALESCE(NULLIF(h.record_date, ''), h.consult_date) END), '') AS first_visit,
              COALESCE(MAX(CASE WHEN COALESCE(NULLIF(h.record_date, ''), h.consult_date) <> ''
                                THEN COALESCE(NULLIF(h.record_date, ''), h.consult_date) END), '') AS last_visit,
              COALESCE(SUM((SELECT COUNT(*) FROM import_issues i
                            WHERE i.history_id = h.id AND i.resolved = 0)), 0) AS issue_count
       FROM histories h
       WHERE h.patient_id = ? AND h.deleted_at IS NULL`,
      [patientId]
    ) ?? { total: 0, first_visit: '', last_visit: '', issue_count: 0 }

  const followUps = Number(
    db.get<{ total: number }>(
      `SELECT COUNT(*) AS total
       FROM followups f JOIN histories h ON h.id = f.history_id
       WHERE h.patient_id = ? AND h.deleted_at IS NULL`,
      [patientId]
    )?.total ?? 0
  )

  const nextReviewDate =
    db.get<{ next_review: string }>(
      `SELECT MIN(f.next_review_date) AS next_review
       FROM followups f JOIN histories h ON h.id = f.history_id
       WHERE h.patient_id = ? AND h.deleted_at IS NULL
         AND f.next_review_date <> '' AND f.next_review_date >= ?`,
      [patientId, todayIso()]
    )?.next_review ?? ''

  return {
    patient: {
      id: patient.id,
      tutorId: patient.tutor_id,
      name: patient.name,
      species: patient.species,
      speciesRaw: patient.species_raw,
      breed: patient.breed,
      sex: patient.sex,
      sexRaw: patient.sex_raw,
      age: patient.age,
      weight: patient.weight,
      bodyCondition: patient.body_condition
    },
    tutor: {
      id: tutor.id,
      name: tutor.name,
      address: tutor.address,
      phone: tutor.phone
    },
    histories,
    otherPatients: patientSummaries(db, tutor.id, patient.id),
    stats: {
      totalHistories: Number(statsRow.total ?? histories.length),
      totalFollowUps: followUps,
      firstVisit: statsRow.first_visit,
      lastVisit: statsRow.last_visit,
      nextReviewDate,
      issueCount: Number(statsRow.issue_count ?? 0)
    }
  }
}

export function getTutorProfile(db: AppDatabase, tutorId: string): TutorProfile | null {
  const tutor = db.get<TutorRow>(
    'SELECT id, name, address, phone FROM tutors WHERE id = ?',
    [tutorId]
  )
  if (!tutor) return null

  const patients = patientSummaries(db, tutorId)
  const histories = listHistories(db, { tutorId })

  const statsRow =
    db.get<ProfileStatsRow>(
      `SELECT COUNT(*) AS total,
              COALESCE(MIN(CASE WHEN COALESCE(NULLIF(h.record_date, ''), h.consult_date) <> ''
                                THEN COALESCE(NULLIF(h.record_date, ''), h.consult_date) END), '') AS first_visit,
              COALESCE(MAX(CASE WHEN COALESCE(NULLIF(h.record_date, ''), h.consult_date) <> ''
                                THEN COALESCE(NULLIF(h.record_date, ''), h.consult_date) END), '') AS last_visit,
              COALESCE(SUM((SELECT COUNT(*) FROM import_issues i
                            WHERE i.history_id = h.id AND i.resolved = 0)), 0) AS issue_count
       FROM histories h
       JOIN patients p ON p.id = h.patient_id
       WHERE p.tutor_id = ? AND h.deleted_at IS NULL`,
      [tutorId]
    ) ?? { total: 0, first_visit: '', last_visit: '', issue_count: 0 }

  return {
    tutor: {
      id: tutor.id,
      name: tutor.name,
      address: tutor.address,
      phone: tutor.phone
    },
    patients,
    histories,
    stats: {
      totalPatients: patients.length,
      totalHistories: Number(statsRow.total ?? histories.length),
      firstVisit: statsRow.first_visit,
      lastVisit: statsRow.last_visit,
      issueCount: Number(statsRow.issue_count ?? 0)
    }
  }
}

function findOrCreateTutor(
  db: AppDatabase,
  name: string,
  address: string,
  phone: string,
  timestamp: string
): string {
  const normalized = normalizeText(name) || 'sin identificar'
  const existing = db.get<{ id: string }>('SELECT id FROM tutors WHERE normalized_name = ?', [
    normalized
  ])

  if (existing) {
    // No se borran la dirección ni el teléfono si la historia editada no los incluye:
    // otra consulta del mismo tutor puede ser la que los tenga registrados.
    db.execute(
      `UPDATE tutors SET name = ?,
         address = CASE WHEN ? <> '' THEN ? ELSE address END,
         phone = CASE WHEN ? <> '' THEN ? ELSE phone END,
         updated_at = ?
       WHERE id = ?`,
      [name, address, address, phone, phone, timestamp, existing.id]
    )
    return existing.id
  }

  const id = randomUUID()
  db.execute(
    `INSERT INTO tutors (id, name, normalized_name, address, phone, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, name, normalized, address, phone, timestamp, timestamp]
  )
  return id
}

function findOrCreatePatient(
  db: AppDatabase,
  tutorId: string,
  data: ClinicalData,
  species: Species,
  sex: Sex,
  timestamp: string
): string {
  const name = cleanValue(data.patientName ?? '') || 'Sin identificar'
  const normalized = normalizeText(name) || 'sin identificar'
  const existing = db.get<{ id: string }>(
    'SELECT id FROM patients WHERE tutor_id = ? AND normalized_name = ? AND species = ?',
    [tutorId, normalized, species]
  )

  if (existing) {
    // Igual que con el tutor: una historia sin un dato no debe borrar el dato
    // que otra consulta del mismo paciente ya tenía registrado.
    const speciesRaw = data.speciesRaw ?? ''
    const breed = data.breed ?? ''
    const sexRaw = data.sexRaw ?? ''
    const age = data.age ?? ''
    const weight = data.weight ?? ''
    const bodyCondition = data.bodyCondition ?? ''
    db.execute(
      `UPDATE patients SET name = ?,
         species_raw = CASE WHEN ? <> '' THEN ? ELSE species_raw END,
         breed = CASE WHEN ? <> '' THEN ? ELSE breed END,
         sex = CASE WHEN ? <> 'Sin especificar' THEN ? ELSE sex END,
         sex_raw = CASE WHEN ? <> '' THEN ? ELSE sex_raw END,
         age = CASE WHEN ? <> '' THEN ? ELSE age END,
         weight = CASE WHEN ? <> '' THEN ? ELSE weight END,
         body_condition = CASE WHEN ? <> '' THEN ? ELSE body_condition END,
         updated_at = ?
       WHERE id = ?`,
      [
        name,
        speciesRaw,
        speciesRaw,
        breed,
        breed,
        sex,
        sex,
        sexRaw,
        sexRaw,
        age,
        age,
        weight,
        weight,
        bodyCondition,
        bodyCondition,
        timestamp,
        existing.id
      ]
    )
    return existing.id
  }

  const id = randomUUID()
  db.execute(
    `INSERT INTO patients (
       id, tutor_id, name, normalized_name, species, species_raw, breed, sex, sex_raw,
       age, weight, body_condition, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      tutorId,
      name,
      normalized,
      species,
      data.speciesRaw ?? '',
      data.breed ?? '',
      sex,
      data.sexRaw ?? '',
      data.age ?? '',
      data.weight ?? '',
      data.bodyCondition ?? '',
      timestamp,
      timestamp
    ]
  )
  return id
}

function updateTutorFromData(
  db: AppDatabase,
  tutorId: string,
  name: string,
  address: string,
  phone: string,
  timestamp: string
): void {
  const normalized = normalizeText(name) || 'sin identificar'
  const collision = db.get<{ id: string }>(
    'SELECT id FROM tutors WHERE normalized_name = ? AND id <> ?',
    [normalized, tutorId]
  )
  if (collision) {
    throw new Error(
      `Ya existe un tutor con el nombre "${name}". Revisa si es un duplicado antes de guardar.`
    )
  }

  db.execute(
    `UPDATE tutors SET name = ?, normalized_name = ?,
       address = CASE WHEN ? <> '' THEN ? ELSE address END,
       phone = CASE WHEN ? <> '' THEN ? ELSE phone END,
       updated_at = ?
     WHERE id = ?`,
    [name, normalized, address, address, phone, phone, timestamp, tutorId]
  )
}

function updatePatientFromData(
  db: AppDatabase,
  patientId: string,
  tutorId: string,
  data: ClinicalData,
  species: Species,
  sex: Sex,
  timestamp: string
): void {
  const name = cleanValue(data.patientName ?? '') || 'Sin identificar'
  const normalized = normalizeText(name) || 'sin identificar'
  const collision = db.get<{ id: string }>(
    `SELECT id FROM patients
     WHERE tutor_id = ? AND normalized_name = ? AND species = ? AND id <> ?`,
    [tutorId, normalized, species, patientId]
  )
  if (collision) {
    throw new Error(
      `Ya existe un paciente llamado "${name}" (${species}) para este tutor. ` +
        'Revisa si es un duplicado antes de guardar.'
    )
  }

  const speciesRaw = data.speciesRaw ?? ''
  const breed = data.breed ?? ''
  const sexRaw = data.sexRaw ?? ''
  const age = data.age ?? ''
  const weight = data.weight ?? ''
  const bodyCondition = data.bodyCondition ?? ''

  db.execute(
    `UPDATE patients SET tutor_id = ?, name = ?, normalized_name = ?, species = ?,
       species_raw = CASE WHEN ? <> '' THEN ? ELSE species_raw END,
       breed = CASE WHEN ? <> '' THEN ? ELSE breed END,
       sex = CASE WHEN ? <> 'Sin especificar' THEN ? ELSE sex END,
       sex_raw = CASE WHEN ? <> '' THEN ? ELSE sex_raw END,
       age = CASE WHEN ? <> '' THEN ? ELSE age END,
       weight = CASE WHEN ? <> '' THEN ? ELSE weight END,
       body_condition = CASE WHEN ? <> '' THEN ? ELSE body_condition END,
       updated_at = ?
     WHERE id = ?`,
    [
      tutorId,
      name,
      normalized,
      species,
      speciesRaw,
      speciesRaw,
      breed,
      breed,
      sex,
      sex,
      sexRaw,
      sexRaw,
      age,
      age,
      weight,
      weight,
      bodyCondition,
      bodyCondition,
      timestamp,
      patientId
    ]
  )
}

function normalizeSaveData(input: ClinicalData): ClinicalData {
  const data: ClinicalData = { ...input }
  data.historyNumber = cleanValue(data.historyNumber ?? '')
  data.tutorName = cleanValue(data.tutorName ?? '')
  data.patientName = cleanValue(data.patientName ?? '')
  data.speciesRaw = cleanValue(data.speciesRaw ?? '') || cleanValue(data.species ?? '')
  data.species = normalizeSpecies(data.speciesRaw)
  data.sexRaw = cleanValue(data.sexRaw ?? '') || cleanValue(data.sex ?? '')
  data.sex = normalizeSex(data.sexRaw)
  data.recordDate = normalizeDate(data.recordDate ?? '') ?? ''
  data.consultDate = normalizeDate(data.consultDate ?? '') ?? ''
  data.prognosis = cleanValue(data.prognosis ?? '')
  return data
}

function normalizeSaveFollowUps(followUps: HistorySavePayload['followUps']): FollowUp[] {
  return followUps.map((followUp, index) => {
    const dateRaw = cleanValue(followUp.dateRaw ?? followUp.date ?? '')
    const nextReviewDateRaw = cleanValue(
      followUp.nextReviewDateRaw ?? followUp.nextReviewDate ?? ''
    )
    return {
      id: followUp.id || randomUUID(),
      kind: followUp.kind ?? 'seguimiento',
      label: cleanValue(followUp.label ?? '') || 'Seguimiento',
      date: normalizeDate(dateRaw) ?? '',
      dateRaw,
      evolution: cleanValue(followUp.evolution ?? ''),
      results: cleanValue(followUp.results ?? ''),
      treatmentAdjustments: cleanValue(followUp.treatmentAdjustments ?? ''),
      tutorObservations: cleanValue(followUp.tutorObservations ?? ''),
      nextReviewDate: normalizeDate(nextReviewDateRaw) ?? '',
      nextReviewDateRaw,
      extraText: cleanValue(followUp.extraText ?? ''),
      sortOrder: index
    }
  })
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function getNextHistoryNumber(
  db: AppDatabase,
  tutorName: string,
  species: Species,
  date: string
): string {
  const safeTutor = cleanValue(tutorName) || 'VET'
  const safeSpecies: Species = species || 'Sin especificar'
  const isoDate = normalizeDate(date ?? '') ?? todayIso()
  const shortYear = isoDate.slice(2, 4)
  const prefix = `${initialsFromName(safeTutor)}-${speciesCode(safeSpecies)}-`
  const pattern = new RegExp(
    `^${escapeRegExp(prefix)}(\\d+)-${escapeRegExp(shortYear)}$`,
    'i'
  )

  let maxSequence = 0
  const rows = db.all<{ history_number: string }>(
    'SELECT history_number FROM histories WHERE deleted_at IS NULL'
  )
  for (const row of rows) {
    const match = row.history_number.trim().match(pattern)
    if (match) {
      maxSequence = Math.max(maxSequence, Number.parseInt(match[1], 10))
    }
  }

  return buildHistoryNumber(safeTutor, safeSpecies, maxSequence + 1, shortYear)
}

function addDuplicateNumberIssue(
  db: AppDatabase,
  historyId: string,
  historyNumber: string,
  timestamp: string
): void {
  const total = Number(
    db.get<{ total: number }>(
      'SELECT COUNT(*) AS total FROM histories WHERE history_number_normalized = ? AND deleted_at IS NULL',
      [normalizeText(historyNumber)]
    )?.total ?? 0
  )
  if (total <= 1) return

  const existing = db.get<{ id: string }>(
    `SELECT id FROM import_issues
     WHERE history_id = ? AND field = 'historyNumber'
       AND message LIKE 'Número de historia duplicado%'`,
    [historyId]
  )
  if (existing) return

  db.execute(
    `INSERT INTO import_issues (id, history_id, severity, field, message, resolved, created_at)
     VALUES (?, ?, 'warning', 'historyNumber', ?, 0, ?)`,
    [
      randomUUID(),
      historyId,
      `Número de historia duplicado: "${historyNumber}". Revisar si son pacientes distintos.`,
      timestamp
    ]
  )
}

export function updateHistory(db: AppDatabase, input: HistoryUpdateInput): SaveResult {
  const existing = getHistory(db, input.id, { includeArchived: true })
  if (!existing) throw new Error('La historia no existe.')
  if (existing.archivedAt) {
    throw new Error('La historia está archivada. Restáurala antes de editarla.')
  }

  const timestamp = nowIso()
  const data = normalizeSaveData({ ...existing.data, ...input.data })
  data.historyNumber = data.historyNumber || existing.historyNumber
  data.tutorName = data.tutorName || existing.tutorName
  data.patientName = data.patientName || existing.patientName

  const followUps = normalizeSaveFollowUps(input.followUps)
  const extraContent = cleanValue(input.extraContent ?? '')
  const searchText = buildSearchText(data, followUps, existing.rawText, extraContent)
  const unresolvedBefore = existing.issues.filter((issue) => !issue.resolved).length
  const revisionNote =
    unresolvedBefore > 0
      ? `Se resolvieron ${unresolvedBefore} incidencia(s) de importación.`
      : ''

  db.transaction(() => {
    updateTutorFromData(
      db,
      existing.tutor.id,
      data.tutorName,
      cleanValue(data.address ?? ''),
      cleanValue(data.phone ?? ''),
      timestamp
    )
    updatePatientFromData(
      db,
      existing.patient.id,
      existing.tutor.id,
      data,
      data.species as Species,
      data.sex as Sex,
      timestamp
    )

    db.execute(
      `INSERT INTO revisions (id, history_id, kind, note, snapshot_json, created_at)
       VALUES (?, ?, 'edit', ?, ?, ?)`,
      [randomUUID(), existing.id, revisionNote, JSON.stringify(existing), timestamp]
    )

    db.execute(
      `UPDATE histories SET
         history_number = ?, history_number_normalized = ?,
         record_date = ?, consult_date = ?, reason = ?, presumptive_diagnosis = ?,
         differential_diagnosis = ?, definitive_diagnosis = ?, prognosis = ?,
         data_json = ?, extra_content = ?, search_text = ?, updated_at = ?
       WHERE id = ?`,
      [
        data.historyNumber,
        normalizeText(data.historyNumber),
        data.recordDate,
        data.consultDate,
        data.reason ?? '',
        data.presumptiveDiagnosis ?? '',
        data.differentialDiagnosis ?? '',
        data.definitiveDiagnosis ?? '',
        data.prognosis,
        JSON.stringify(data),
        extraContent,
        searchText,
        timestamp,
        existing.id
      ]
    )

    db.execute('DELETE FROM followups WHERE history_id = ?', [existing.id])
    for (const followUp of followUps) {
      db.execute(
        `INSERT INTO followups (
           id, history_id, kind, label, date, date_raw, evolution, results,
           treatment_adjustments, tutor_observations, next_review_date, next_review_date_raw,
           extra_text, sort_order, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          followUp.id,
          existing.id,
          followUp.kind,
          followUp.label,
          followUp.date,
          followUp.dateRaw,
          followUp.evolution,
          followUp.results,
          followUp.treatmentAdjustments,
          followUp.tutorObservations,
          followUp.nextReviewDate,
          followUp.nextReviewDateRaw,
          followUp.extraText,
          followUp.sortOrder,
          timestamp,
          timestamp
        ]
      )
    }

    db.execute('UPDATE import_issues SET resolved = 1 WHERE history_id = ?', [existing.id])
    addDuplicateNumberIssue(db, existing.id, data.historyNumber, timestamp)
  })

  const updated = getHistory(db, existing.id)
  if (!updated) throw new Error('No se pudo recuperar la historia actualizada.')
  return { ok: true, history: updated }
}

export function createHistory(db: AppDatabase, input: HistoryCreateInput): SaveResult {
  const data = normalizeSaveData(input.data)
  if (!data.patientName || data.patientName === 'Sin identificar') {
    throw new Error('El nombre del paciente es obligatorio.')
  }
  if (!data.tutorName || data.tutorName === 'Sin identificar') {
    throw new Error('El nombre del tutor es obligatorio.')
  }

  const timestamp = nowIso()
  if (!data.historyNumber) {
    data.historyNumber = getNextHistoryNumber(
      db,
      data.tutorName,
      data.species as Species,
      data.recordDate || data.consultDate
    )
  }

  const followUps = normalizeSaveFollowUps(input.followUps)
  const extraContent = cleanValue(input.extraContent ?? '')
  const historyId = randomUUID()
  const searchText = buildSearchText(data, followUps, '', extraContent)

  db.transaction(() => {
    const tutorId = findOrCreateTutor(
      db,
      data.tutorName,
      cleanValue(data.address ?? ''),
      cleanValue(data.phone ?? ''),
      timestamp
    )
    const patientId = findOrCreatePatient(
      db,
      tutorId,
      data,
      data.species as Species,
      data.sex as Sex,
      timestamp
    )

    db.execute(
      `INSERT INTO histories (
         id, patient_id, history_number, history_number_normalized, record_date, consult_date,
         reason, presumptive_diagnosis, differential_diagnosis, definitive_diagnosis, prognosis,
         data_json, extra_content, raw_text, search_text, source_file, source_hash, import_key,
         status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, '', '', ?, 'active', ?, ?)`,
      [
        historyId,
        patientId,
        data.historyNumber,
        normalizeText(data.historyNumber),
        data.recordDate,
        data.consultDate,
        data.reason ?? '',
        data.presumptiveDiagnosis ?? '',
        data.differentialDiagnosis ?? '',
        data.definitiveDiagnosis ?? '',
        data.prognosis,
        JSON.stringify(data),
        extraContent,
        searchText,
        `manual-${historyId}`,
        timestamp,
        timestamp
      ]
    )

    for (const followUp of followUps) {
      db.execute(
        `INSERT INTO followups (
           id, history_id, kind, label, date, date_raw, evolution, results,
           treatment_adjustments, tutor_observations, next_review_date, next_review_date_raw,
           extra_text, sort_order, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          followUp.id,
          historyId,
          followUp.kind,
          followUp.label,
          followUp.date,
          followUp.dateRaw,
          followUp.evolution,
          followUp.results,
          followUp.treatmentAdjustments,
          followUp.tutorObservations,
          followUp.nextReviewDate,
          followUp.nextReviewDateRaw,
          followUp.extraText,
          followUp.sortOrder,
          timestamp,
          timestamp
        ]
      )
    }

    addDuplicateNumberIssue(db, historyId, data.historyNumber, timestamp)
  })

  const created = getHistory(db, historyId)
  if (!created) throw new Error('No se pudo recuperar la historia creada.')
  return { ok: true, history: created }
}

function parseSnapshot(json: string): HistoryDetail | null {
  try {
    const snapshot = JSON.parse(json) as HistoryDetail
    if (!snapshot || typeof snapshot !== 'object') return null
    return snapshot
  } catch {
    return null
  }
}

function displayTimestamp(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('es', {
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(date)
}

export function getHistoryRevisions(db: AppDatabase, historyId: string): HistoryRevision[] {
  const current = getHistory(db, historyId, { includeArchived: true })
  if (!current) return []

  const rows = db.all<RevisionRow>(
    `SELECT id, history_id, kind, note, snapshot_json, created_at
     FROM revisions
     WHERE history_id = ?
     ORDER BY created_at ASC, rowid ASC`,
    [historyId]
  )
  const entries = rows.map((row) => ({ row, snapshot: parseSnapshot(row.snapshot_json) }))

  const revisions = entries.map((entry, index) => {
    const next = entries[index + 1]?.snapshot ?? current
    const structural = entry.row.kind === 'archive' || entry.row.kind === 'unarchive'
    const changes =
      entry.snapshot && !structural ? diffHistorySnapshots(entry.snapshot, next) : []
    return {
      id: entry.row.id,
      historyId: entry.row.history_id,
      kind: entry.row.kind,
      note: entry.row.note,
      createdAt: entry.row.created_at,
      changes,
      changeCount: changes.length
    }
  })

  return revisions.reverse()
}

export function restoreHistoryRevision(
  db: AppDatabase,
  historyId: string,
  revisionId: string
): SaveResult {
  const existing = getHistory(db, historyId, { includeArchived: true })
  if (!existing) throw new Error('La historia no existe.')
  if (existing.archivedAt) {
    throw new Error('La historia está archivada. Restáurala antes de recuperar una versión.')
  }

  const revision = db.get<RevisionRow>(
    `SELECT id, history_id, kind, note, snapshot_json, created_at
     FROM revisions
     WHERE id = ? AND history_id = ?`,
    [revisionId, historyId]
  )
  if (!revision) throw new Error('La revisión no existe.')

  const snapshot = parseSnapshot(revision.snapshot_json)
  if (!snapshot) throw new Error('La revisión no se puede leer.')

  const timestamp = nowIso()
  const data = normalizeSaveData(snapshot.data ?? {})
  data.historyNumber = data.historyNumber || snapshot.historyNumber || existing.historyNumber
  data.tutorName = data.tutorName || snapshot.tutorName || existing.tutorName
  data.patientName = data.patientName || snapshot.patientName || existing.patientName
  if (!data.address) data.address = snapshot.tutor?.address ?? ''
  if (!data.phone) data.phone = snapshot.tutor?.phone ?? ''

  const followUps = normalizeSaveFollowUps(snapshot.followUps ?? [])
  const extraContent = cleanValue(snapshot.extraContent ?? '')
  const searchText = buildSearchText(data, followUps, existing.rawText, extraContent)
  const note = `Estado anterior a restaurar la versión guardada el ${displayTimestamp(
    revision.created_at
  )}.`

  db.transaction(() => {
    updateTutorFromData(
      db,
      existing.tutor.id,
      data.tutorName,
      cleanValue(data.address ?? ''),
      cleanValue(data.phone ?? ''),
      timestamp
    )
    updatePatientFromData(
      db,
      existing.patient.id,
      existing.tutor.id,
      data,
      data.species as Species,
      data.sex as Sex,
      timestamp
    )

    db.execute(
      `INSERT INTO revisions (id, history_id, kind, note, snapshot_json, created_at)
       VALUES (?, ?, 'restore', ?, ?, ?)`,
      [randomUUID(), historyId, note, JSON.stringify(existing), timestamp]
    )

    db.execute(
      `UPDATE histories SET
         history_number = ?, history_number_normalized = ?,
         record_date = ?, consult_date = ?, reason = ?, presumptive_diagnosis = ?,
         differential_diagnosis = ?, definitive_diagnosis = ?, prognosis = ?,
         data_json = ?, extra_content = ?, search_text = ?, updated_at = ?
       WHERE id = ?`,
      [
        data.historyNumber,
        normalizeText(data.historyNumber),
        data.recordDate,
        data.consultDate,
        data.reason ?? '',
        data.presumptiveDiagnosis ?? '',
        data.differentialDiagnosis ?? '',
        data.definitiveDiagnosis ?? '',
        data.prognosis,
        JSON.stringify(data),
        extraContent,
        searchText,
        timestamp,
        historyId
      ]
    )

    db.execute('DELETE FROM followups WHERE history_id = ?', [historyId])
    for (const followUp of followUps) {
      db.execute(
        `INSERT INTO followups (
           id, history_id, kind, label, date, date_raw, evolution, results,
           treatment_adjustments, tutor_observations, next_review_date, next_review_date_raw,
           extra_text, sort_order, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          followUp.id,
          historyId,
          followUp.kind,
          followUp.label,
          followUp.date,
          followUp.dateRaw,
          followUp.evolution,
          followUp.results,
          followUp.treatmentAdjustments,
          followUp.tutorObservations,
          followUp.nextReviewDate,
          followUp.nextReviewDateRaw,
          followUp.extraText,
          followUp.sortOrder,
          timestamp,
          timestamp
        ]
      )
    }

    for (const issue of snapshot.issues ?? []) {
      db.execute(
        'UPDATE import_issues SET resolved = ? WHERE id = ? AND history_id = ?',
        [issue.resolved ? 1 : 0, issue.id, historyId]
      )
    }
  })

  const updated = getHistory(db, historyId)
  if (!updated) throw new Error('No se pudo recuperar la historia restaurada.')
  return { ok: true, history: updated }
}

export function archiveHistory(
  db: AppDatabase,
  historyId: string,
  reason = ''
): HistoryDetail {
  const existing = getHistory(db, historyId)
  if (!existing) throw new Error('La historia no existe o ya está archivada.')

  const timestamp = nowIso()
  const reasonText = cleanValue(reason)
  const note = reasonText || 'Historia archivada.'

  db.transaction(() => {
    db.execute(
      `INSERT INTO revisions (id, history_id, kind, note, snapshot_json, created_at)
       VALUES (?, ?, 'archive', ?, ?, ?)`,
      [randomUUID(), historyId, note, JSON.stringify(existing), timestamp]
    )
    db.execute(
      `UPDATE histories SET deleted_at = ?, archive_reason = ?, updated_at = ? WHERE id = ?`,
      [timestamp, reasonText, timestamp, historyId]
    )
  })

  const archived = getHistory(db, historyId, { includeArchived: true })
  if (!archived) throw new Error('No se pudo recuperar la historia archivada.')
  return archived
}

export function unarchiveHistory(db: AppDatabase, historyId: string): HistoryDetail {
  const existing = getHistory(db, historyId, { includeArchived: true })
  if (!existing || !existing.archivedAt) {
    throw new Error('La historia no está archivada.')
  }

  const timestamp = nowIso()
  db.transaction(() => {
    db.execute(
      `INSERT INTO revisions (id, history_id, kind, note, snapshot_json, created_at)
       VALUES (?, ?, 'unarchive', 'Historia restaurada del archivo.', ?, ?)`,
      [randomUUID(), historyId, JSON.stringify(existing), timestamp]
    )
    db.execute(
      `UPDATE histories SET deleted_at = NULL, archive_reason = '', updated_at = ? WHERE id = ?`,
      [timestamp, historyId]
    )
  })

  const restored = getHistory(db, historyId)
  if (!restored) throw new Error('No se pudo recuperar la historia restaurada.')
  return restored
}

export function getStatus(
  db: AppDatabase,
  paths: { dbPath: string; dataDir: string; sourceDir: string }
): AppStatus {
  const totalHistories = Number(
    db.get<{ total: number }>('SELECT COUNT(*) AS total FROM histories WHERE deleted_at IS NULL')
      ?.total ?? 0
  )
  const totalPatients = Number(
    db.get<{ total: number }>('SELECT COUNT(*) AS total FROM patients')?.total ?? 0
  )
  const totalTutors = Number(
    db.get<{ total: number }>('SELECT COUNT(*) AS total FROM tutors')?.total ?? 0
  )
  const archivedHistories = Number(
    db.get<{ total: number }>(
      'SELECT COUNT(*) AS total FROM histories WHERE deleted_at IS NOT NULL'
    )?.total ?? 0
  )
  const issueCount = Number(
    db.get<{ total: number }>(
      'SELECT COUNT(*) AS total FROM import_issues WHERE resolved = 0'
    )?.total ?? 0
  )

  return {
    ...paths,
    totalHistories,
    totalPatients,
    totalTutors,
    archivedHistories,
    issueCount,
    lastImport: getLastImport(db),
    initialized: totalHistories > 0
  }
}

export function getSettings(
  db: AppDatabase,
  paths: { dataDir: string; sourceDir: string }
): AppSettings {
  return {
    dataDir: db.getSetting('dataDir') ?? paths.dataDir,
    sourceDir: db.getSetting('sourceDir') ?? paths.sourceDir,
    vetName: db.getSetting('vetName') ?? ''
  }
}

export function updateSettings(
  db: AppDatabase,
  settings: Partial<AppSettings>,
  paths: { dataDir: string; sourceDir: string }
): AppSettings {
  if (settings.vetName !== undefined) db.setSetting('vetName', settings.vetName)
  if (settings.dataDir !== undefined) db.setSetting('dataDir', settings.dataDir)
  if (settings.sourceDir !== undefined) db.setSetting('sourceDir', settings.sourceDir)
  return getSettings(db, paths)
}

export function getIssueList(db: AppDatabase): ImportIssue[] {
  return getIssues(db)
}
