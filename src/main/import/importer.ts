import fs from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import type { AppDatabase } from '../database'
import type {
  ClinicalData,
  ImportIssue,
  ImportReport,
  IssueSeverity
} from '../../shared/types'
import { nowIso, normalizeText, normalizeSex, normalizeSpecies } from '../../shared/normalize'
import { extractParagraphs } from './docx'
import { parseParagraphs, type ParsedFollowUp, type ParsedRecord, type ParsedWarning } from './parser'

interface Candidate {
  historyNumber: string
  patientName: string
  tutorName: string
  species: string
  speciesRaw: string
  sex: string
  sexRaw: string
  data: ClinicalData
  followUps: ParsedFollowUp[]
  extraContent: string
  rawText: string
  warnings: ParsedWarning[]
  sourceFile: string
  sourceHash: string
  importKey: string
  note?: string
}

interface HistoryRow {
  id: string
  history_number: string
  patient_name: string
}

function sha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex')
}

function listDocxFiles(sourceDir: string): string[] {
  return fs
    .readdirSync(sourceDir)
    .filter((name) => name.toLowerCase().endsWith('.docx') && !name.startsWith('~$'))
    .sort((a, b) => {
      const aNumber = Number.parseInt(a.match(/^(\d+)/)?.[1] ?? '9999', 10)
      const bNumber = Number.parseInt(b.match(/^(\d+)/)?.[1] ?? '9999', 10)
      if (aNumber !== bNumber) return aNumber - bNumber
      return a.localeCompare(b)
    })
}

function buildSearchText(candidate: Candidate): string {
  const values: string[] = [
    candidate.historyNumber,
    candidate.patientName,
    candidate.tutorName,
    candidate.species,
    candidate.speciesRaw,
    candidate.sex,
    candidate.sexRaw,
    candidate.extraContent,
    candidate.rawText,
    ...Object.values(candidate.data)
  ]

  for (const followUp of candidate.followUps) {
    values.push(
      followUp.label,
      followUp.dateRaw,
      followUp.evolution,
      followUp.results,
      followUp.treatmentAdjustments,
      followUp.tutorObservations,
      followUp.nextReviewDateRaw,
      followUp.extraText
    )
  }

  return normalizeText(values.join(' '))
}

interface SplitAnimalConfig {
  suffix: string
  patientName: string
  species?: string
  speciesRaw?: string
  sex: string
  sexRaw?: string
  age?: string
  breed?: string
}

interface SplitRule {
  sourceFile: string
  historyNumberBase?: string
  animals: SplitAnimalConfig[]
}

interface ImportOverrides {
  splits?: SplitRule[]
}

// Los datos concretos de una división (nombres, sexo, raza, etc.) son datos
// clínicos y no se guardan en el código. Se leen de un archivo local dentro de
// la carpeta de documentos, que nunca se versiona ni se empaqueta en el repo.
function loadSplitRules(sourceDir: string): SplitRule[] {
  const file = path.join(sourceDir, 'import-overrides.json')
  if (!fs.existsSync(file)) return []

  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as ImportOverrides
    return Array.isArray(parsed.splits) ? parsed.splits : []
  } catch (error) {
    console.warn(
      `[import] No se pudo leer ${file}: ${
        error instanceof Error ? error.message : String(error)
      }`
    )
    return []
  }
}

function findSplitRule(fileName: string, rules: SplitRule[]): SplitRule | null {
  const target = normalizeText(fileName)
  return rules.find((rule) => normalizeText(rule.sourceFile) === target) ?? null
}

function splitTwoAnimalDocument(
  fileName: string,
  sourceHash: string,
  parsed: ParsedRecord,
  rule: SplitRule
): Candidate[] {
  const baseNumber = rule.historyNumberBase || parsed.historyNumber || 'SIN-NUMERO'
  const baseData = { ...parsed.data }
  const animalNames = rule.animals.map((animal) => animal.patientName)
  const note =
    `Nota de importación: el documento original registraba ${animalNames.length} animales ` +
    `(${animalNames.join(', ')}). Se separó en historias clínicas independientes con el mismo tutor.`

  return rule.animals.map((animal) => {
    const historyNumber = `${baseNumber}-${animal.suffix}`
    const species = animal.species || parsed.species || 'Sin especificar'
    const speciesRaw = animal.speciesRaw || parsed.speciesRaw || ''
    const sexRaw = animal.sexRaw || animal.sex
    const data: ClinicalData = {
      ...baseData,
      historyNumber,
      patientName: animal.patientName,
      species,
      speciesRaw,
      sex: animal.sex,
      sexRaw,
      age: animal.age ?? '',
      breed: animal.breed ?? ''
    }

    const warnings = parsed.warnings.filter(
      (warning) => warning.field !== 'sex' || !warning.message.includes('más de un sexo')
    )

    return {
      historyNumber,
      patientName: animal.patientName,
      tutorName: parsed.tutorName,
      species,
      speciesRaw,
      sex: animal.sex,
      sexRaw,
      data,
      followUps: parsed.followUps.map((followUp) => ({ ...followUp })),
      extraContent: [parsed.extraContent, note].filter(Boolean).join('\n\n'),
      rawText: parsed.rawText,
      warnings,
      sourceFile: fileName,
      sourceHash,
      importKey: `${fileName}::${animal.suffix}`,
      note
    }
  })
}

function candidateFromParsed(fileName: string, sourceHash: string, parsed: ParsedRecord): Candidate {
  return {
    historyNumber: parsed.historyNumber,
    patientName: parsed.patientName,
    tutorName: parsed.tutorName,
    species: parsed.species,
    speciesRaw: parsed.speciesRaw,
    sex: parsed.sex,
    sexRaw: parsed.sexRaw,
    data: parsed.data,
    followUps: parsed.followUps,
    extraContent: parsed.extraContent,
    rawText: parsed.rawText,
    warnings: parsed.warnings,
    sourceFile: fileName,
    sourceHash,
    importKey: fileName
  }
}

function findOrCreateTutor(db: AppDatabase, candidate: Candidate, timestamp: string): string {
  const normalized = normalizeText(candidate.tutorName) || 'sin identificar'
  const existing = db.get<{ id: string; address: string; phone: string }>(
    'SELECT id, address, phone FROM tutors WHERE normalized_name = ?',
    [normalized]
  )

  if (existing) {
    const address = candidate.data.address?.trim() || existing.address || ''
    const phone = candidate.data.phone?.trim() || existing.phone || ''
    if (address !== existing.address || phone !== existing.phone) {
      db.execute('UPDATE tutors SET address = ?, phone = ?, updated_at = ? WHERE id = ?', [
        address,
        phone,
        timestamp,
        existing.id
      ])
    }
    return existing.id
  }

  const id = randomUUID()
  db.execute(
    `INSERT INTO tutors (id, name, normalized_name, address, phone, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      candidate.tutorName || 'Sin identificar',
      normalized,
      candidate.data.address ?? '',
      candidate.data.phone ?? '',
      timestamp,
      timestamp
    ]
  )
  return id
}

function findOrCreatePatient(
  db: AppDatabase,
  tutorId: string,
  candidate: Candidate,
  timestamp: string
): string {
  const normalized = normalizeText(candidate.patientName) || 'sin identificar'
  const species = candidate.species || 'Sin especificar'
  const existing = db.get<{ id: string }>(
    'SELECT id FROM patients WHERE tutor_id = ? AND normalized_name = ? AND species = ?',
    [tutorId, normalized, species]
  )

  if (existing) {
    db.execute(
      `UPDATE patients SET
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
        candidate.speciesRaw,
        candidate.speciesRaw,
        candidate.data.breed ?? '',
        candidate.data.breed ?? '',
        candidate.sex,
        candidate.sex,
        candidate.sexRaw,
        candidate.sexRaw,
        candidate.data.age ?? '',
        candidate.data.age ?? '',
        candidate.data.weight ?? '',
        candidate.data.weight ?? '',
        candidate.data.bodyCondition ?? '',
        candidate.data.bodyCondition ?? '',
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
      candidate.patientName || 'Sin identificar',
      normalized,
      species,
      candidate.speciesRaw,
      candidate.data.breed ?? '',
      candidate.sex,
      candidate.sexRaw,
      candidate.data.age ?? '',
      candidate.data.weight ?? '',
      candidate.data.bodyCondition ?? '',
      timestamp,
      timestamp
    ]
  )
  return id
}

function insertIssues(
  db: AppDatabase,
  historyId: string,
  warnings: ParsedWarning[],
  timestamp: string,
  note?: string
): void {
  for (const warning of warnings) {
    db.execute(
      `INSERT INTO import_issues (id, history_id, severity, field, message, resolved, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`,
      [randomUUID(), historyId, warning.severity, warning.field, warning.message, timestamp]
    )
  }

  if (note) {
    db.execute(
      `INSERT INTO import_issues (id, history_id, severity, field, message, resolved, created_at)
       VALUES (?, ?, 'info', 'import', ?, 1, ?)`,
      [randomUUID(), historyId, note, timestamp]
    )
  }
}

function insertCandidate(
  db: AppDatabase,
  candidate: Candidate,
  timestamp: string
): { id: string; warnings: number } {
  const tutorId = findOrCreateTutor(db, candidate, timestamp)
  const patientId = findOrCreatePatient(db, tutorId, candidate, timestamp)
  const historyId = randomUUID()

  db.execute(
    `INSERT INTO histories (
       id, patient_id, history_number, history_number_normalized, record_date, consult_date,
       reason, presumptive_diagnosis, differential_diagnosis, definitive_diagnosis, prognosis,
       data_json, extra_content, raw_text, search_text, source_file, source_hash, import_key,
       status, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'imported', ?, ?)`,
    [
      historyId,
      patientId,
      candidate.historyNumber,
      normalizeText(candidate.historyNumber),
      candidate.data.recordDate ?? '',
      candidate.data.consultDate ?? '',
      candidate.data.reason ?? '',
      candidate.data.presumptiveDiagnosis ?? '',
      candidate.data.differentialDiagnosis ?? '',
      candidate.data.definitiveDiagnosis ?? '',
      candidate.data.prognosis ?? '',
      JSON.stringify(candidate.data),
      candidate.extraContent,
      candidate.rawText,
      buildSearchText(candidate),
      candidate.sourceFile,
      candidate.sourceHash,
      candidate.importKey,
      timestamp,
      timestamp
    ]
  )

  candidate.followUps.forEach((followUp, index) => {
    db.execute(
      `INSERT INTO followups (
         id, history_id, kind, label, date, date_raw, evolution, results,
         treatment_adjustments, tutor_observations, next_review_date, next_review_date_raw,
         extra_text, sort_order, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        randomUUID(),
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
        index,
        timestamp,
        timestamp
      ]
    )
  })

  insertIssues(db, historyId, candidate.warnings, timestamp, candidate.note)

  return { id: historyId, warnings: candidate.warnings.length }
}

function addDuplicateNumberIssues(db: AppDatabase): void {
  const duplicates = db.all<{ history_number_normalized: string; total: number }>(
    `SELECT history_number_normalized, COUNT(*) AS total
     FROM histories
     WHERE deleted_at IS NULL
     GROUP BY history_number_normalized
     HAVING COUNT(*) > 1`
  )

  for (const duplicate of duplicates) {
    const histories = db.all<HistoryRow>(
      `SELECT h.id, h.history_number, p.name AS patient_name
       FROM histories h
       JOIN patients p ON p.id = h.patient_id
       WHERE h.history_number_normalized = ? AND h.deleted_at IS NULL`,
      [duplicate.history_number_normalized]
    )

    for (const history of histories) {
      const existing = db.get<{ id: string }>(
        `SELECT id FROM import_issues
         WHERE history_id = ? AND field = 'historyNumber' AND message LIKE 'Número de historia duplicado%'`,
        [history.id]
      )
      if (existing) continue
      db.execute(
        `INSERT INTO import_issues (id, history_id, severity, field, message, resolved, created_at)
         VALUES (?, ?, 'warning', 'historyNumber', ?, 0, ?)`,
        [
          randomUUID(),
          history.id,
          `Número de historia duplicado: "${history.history_number}". Revisar si son pacientes distintos.`,
          nowIso()
        ]
      )
    }
  }
}

function getLastImportReport(db: AppDatabase): ImportReport | null {
  const row = db.get<{ report_json: string }>(
    'SELECT report_json FROM import_runs ORDER BY finished_at DESC LIMIT 1'
  )
  if (!row) return null
  try {
    return JSON.parse(row.report_json) as ImportReport
  } catch {
    return null
  }
}

export function getIssues(db: AppDatabase): ImportIssue[] {
  return db.all<{
    id: string
    history_id: string
    history_number: string
    patient_name: string
    severity: IssueSeverity
    field: string
    message: string
    resolved: number
    created_at: string
  }>(
    `SELECT i.id, i.history_id, h.history_number, p.name AS patient_name,
            i.severity, i.field, i.message, i.resolved, i.created_at
     FROM import_issues i
     JOIN histories h ON h.id = i.history_id
     JOIN patients p ON p.id = h.patient_id
     WHERE h.deleted_at IS NULL
     ORDER BY i.resolved ASC,
              CASE i.severity WHEN 'error' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END,
              i.created_at DESC`
  ).map((row) => ({
    id: row.id,
    historyId: row.history_id,
    historyNumber: row.history_number,
    patientName: row.patient_name,
    severity: row.severity,
    field: row.field,
    message: row.message,
    resolved: row.resolved === 1,
    createdAt: row.created_at
  }))
}

export function getLastImport(db: AppDatabase): ImportReport | null {
  return getLastImportReport(db)
}

export async function importDocuments(
  db: AppDatabase,
  sourceDir: string,
  dataDir: string
): Promise<ImportReport> {
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`No existe la carpeta de documentos: ${sourceDir}`)
  }

  const files = listDocxFiles(sourceDir)
  if (files.length === 0) {
    throw new Error(`No se encontraron archivos .docx en ${sourceDir}`)
  }

  const startedAt = nowIso()
  const runId = randomUUID()
  const reportHistories: ImportReport['histories'] = []
  const parseErrors: ImportIssue[] = []
  const candidates: Candidate[] = []
  const splitRules = loadSplitRules(sourceDir)
  let skipped = 0

  const originalsDir = path.join(dataDir, 'originals')
  fs.mkdirSync(originalsDir, { recursive: true })

  // Se conserva una copia de los DOCX originales aunque la base sea la fuente de verdad.
  for (const file of files) {
    const sourcePath = path.join(sourceDir, file)
    const targetPath = path.join(originalsDir, file)
    if (!fs.existsSync(targetPath)) fs.copyFileSync(sourcePath, targetPath)
  }

  // La lectura de DOCX es asíncrona; se hace antes de abrir la transacción de sql.js.
  for (const file of files) {
    try {
      const sourcePath = path.join(sourceDir, file)
      const buffer = fs.readFileSync(sourcePath)
      const hash = sha256(buffer)
      const paragraphs = await extractParagraphs(buffer)
      const parsed = parseParagraphs(paragraphs, file)
      const splitRule = findSplitRule(file, splitRules)
      const fileCandidates = splitRule
        ? splitTwoAnimalDocument(file, hash, parsed, splitRule)
        : [candidateFromParsed(file, hash, parsed)]
      candidates.push(...fileCandidates)
    } catch (error) {
      parseErrors.push({
        id: randomUUID(),
        historyId: '',
        historyNumber: file,
        patientName: '',
        severity: 'error',
        field: 'file',
        message: `No se pudo leer el archivo: ${error instanceof Error ? error.message : String(error)}`,
        resolved: false,
        createdAt: nowIso()
      })
    }
  }

  let imported = 0

  db.transaction(() => {
    for (const candidate of candidates) {
      const existing = db.get<{ id: string }>('SELECT id FROM histories WHERE import_key = ?', [
        candidate.importKey
      ])
      if (existing) {
        skipped += 1
        continue
      }

      const timestamp = nowIso()
      const inserted = insertCandidate(db, candidate, timestamp)
      imported += 1
      reportHistories.push({
        id: inserted.id,
        historyNumber: candidate.historyNumber,
        patientName: candidate.patientName,
        warnings: inserted.warnings
      })
    }

    addDuplicateNumberIssues(db)
  })

  const finishedAt = nowIso()
  const allIssues = [...getIssues(db), ...parseErrors]
  const report: ImportReport = {
    runId,
    startedAt,
    finishedAt,
    sourceDir,
    totalFiles: files.length,
    imported,
    skipped,
    warnings: allIssues.filter((issue) => !issue.resolved && issue.severity === 'warning').length,
    errors: allIssues.filter((issue) => !issue.resolved && issue.severity === 'error').length,
    issues: allIssues,
    histories: reportHistories
  }

  db.execute(
    `INSERT INTO import_runs (
       id, started_at, finished_at, source_dir, total_files, imported, skipped,
       warnings, errors, report_json
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      runId,
      startedAt,
      finishedAt,
      sourceDir,
      files.length,
      imported,
      skipped,
      report.warnings,
      report.errors,
      JSON.stringify(report)
    ]
  )
  db.save()

  return report
}
