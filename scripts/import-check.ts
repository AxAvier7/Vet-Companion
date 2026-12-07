import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import JSZip from 'jszip'
import { AppDatabase } from '../src/main/database'
import { exportHistoriesDocx, exportHistoryDocx } from '../src/main/export/docx'
import { importDocuments } from '../src/main/import/importer'
import {
  archiveHistory,
  createHistory,
  getHistory,
  getHistoryRevisions,
  getNextHistoryNumber,
  getPatientProfile,
  getTutorProfile,
  listHistories,
  restoreHistoryRevision,
  unarchiveHistory,
  updateHistory
} from '../src/main/repositories/histories'
import { todayIso } from '../src/shared/normalize'

interface CountRow {
  total: number
}

async function main(): Promise<void> {
  const root = path.resolve(__dirname, '..')
  const sourceDir = path.join(root, 'data')
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vetcompanion-check-'))
  const dbPath = path.join(dataDir, 'vetcompanion.sqlite')

  console.log(`Origen: ${sourceDir}`)
  console.log(`Base temporal: ${dbPath}`)

  const db = await AppDatabase.open(dbPath)
  try {
    const report = await importDocuments(db, sourceDir, dataDir)
    console.log('\n=== Primera importación ===')
    console.log(`Archivos DOCX: ${report.totalFiles}`)
    console.log(`Historias importadas: ${report.imported}`)
    console.log(`Omitidas: ${report.skipped}`)
    console.log(`Advertencias: ${report.warnings}`)
    console.log(`Errores: ${report.errors}`)

    const totals = db.get<CountRow>('SELECT COUNT(*) AS total FROM histories')
    const followUps = db.get<CountRow>('SELECT COUNT(*) AS total FROM followups')
    const patients = db.get<CountRow>('SELECT COUNT(*) AS total FROM patients')
    const tutors = db.get<CountRow>('SELECT COUNT(*) AS total FROM tutors')
    console.log(`\nEn base: ${totals?.total ?? 0} historias, ${followUps?.total ?? 0} seguimientos, ${patients?.total ?? 0} pacientes, ${tutors?.total ?? 0} tutores`)

    const split = db.all<{
      history_number: string
      patient_name: string
      tutor_name: string
      sex: string
      breed: string
      age: string
    }>(
      `SELECT h.history_number, p.name AS patient_name, t.name AS tutor_name,
              p.sex, p.breed, p.age
       FROM histories h
       JOIN patients p ON p.id = h.patient_id
       JOIN tutors t ON t.id = p.tutor_id
       WHERE h.deleted_at IS NULL
         AND h.source_file = (
           SELECT source_file FROM histories
           WHERE deleted_at IS NULL
           GROUP BY source_file
           HAVING COUNT(*) = 2
           ORDER BY source_file
           LIMIT 1
         )
       ORDER BY h.history_number`
    )
    console.log('\n=== División del documento con dos animales ===')
    for (const row of split) {
      console.log(
        `${row.history_number} | ${row.patient_name} | tutor: ${row.tutor_name} | ${row.sex} | ${row.breed} | ${row.age}`
      )
    }

    const warnings = db.all<{ history_number: string; field: string; message: string }>(
      `SELECT h.history_number, i.field, i.message
       FROM import_issues i
       JOIN histories h ON h.id = i.history_id
       WHERE i.resolved = 0 AND i.severity IN ('warning', 'error')
       ORDER BY h.history_number, i.field`
    )
    console.log(`\n=== Incidencias abiertas (${warnings.length}) ===`)
    for (const warning of warnings) {
      console.log(`${warning.history_number} [${warning.field}] ${warning.message}`)
    }

    const emptyHistories = db.all<{ history_number: string; patient_name: string }>(
      `SELECT h.history_number, p.name AS patient_name
       FROM histories h JOIN patients p ON p.id = h.patient_id
       WHERE h.raw_text = '' OR h.record_date = ''`
    )
    console.log(`\nHistorias sin texto o sin fecha (${emptyHistories.length}):`)
    for (const history of emptyHistories) {
      console.log(`${history.history_number} | ${history.patient_name}`)
    }

    const second = await importDocuments(db, sourceDir, dataDir)
    console.log('\n=== Segunda importación (idempotencia) ===')
    console.log(`Importadas: ${second.imported} | Omitidas: ${second.skipped}`)

    const date = todayIso()
    const suggested = getNextHistoryNumber(db, 'Tutora Prueba', 'Canino', date)
    console.log('\n=== Creación manual ===')
    console.log(`Número sugerido para Tutora Prueba / Canino: ${suggested}`)

    const created = createHistory(db, {
      data: {
        tutorName: 'Tutora Prueba',
        patientName: 'Paciente Prueba',
        species: 'Canino',
        speciesRaw: 'Canino',
        sex: 'Macho',
        sexRaw: 'Macho',
        recordDate: date,
        consultDate: date,
        reason: 'Revisión general',
        prognosis: 'Favorable'
      },
      followUps: [
        {
          kind: 'seguimiento',
          label: 'Seguimiento',
          date,
          dateRaw: date,
          evolution: 'Evoluciona favorablemente.',
          results: '',
          treatmentAdjustments: '',
          tutorObservations: '',
          nextReviewDate: '',
          nextReviewDateRaw: '',
          extraText: ''
        }
      ],
      extraContent: ''
    })
    console.log(
      `Creada: ${created.history.historyNumber} | ${created.history.patientName} | ${created.history.tutorName} | ${created.history.followUps.length} seguimiento(s)`
    )

    const secondCreated = createHistory(db, {
      data: {
        tutorName: 'Tutora Prueba',
        patientName: 'Paciente Segundo',
        species: 'Felino',
        speciesRaw: 'Felino',
        sex: 'Hembra',
        sexRaw: 'Hembra',
        recordDate: date,
        consultDate: date,
        reason: 'Control'
      },
      followUps: [],
      extraContent: ''
    })
    console.log(
      `Creada: ${secondCreated.history.historyNumber} | ${secondCreated.history.patientName} | ${secondCreated.history.tutorName}`
    )

    console.log('\n=== Edición de una historia con incidencias ===')
    const pending = db.get<{ id: string }>(
      `SELECT h.id FROM histories h
       JOIN import_issues i ON i.history_id = h.id AND i.resolved = 0
       WHERE i.severity IN ('warning', 'error')
       ORDER BY h.history_number
       LIMIT 1`
    )
    let edited = null as ReturnType<typeof getHistory>
    let revisions = 0
    if (pending) {
      const before = getHistory(db, pending.id)
      if (!before) throw new Error('No se encontró la historia con incidencias.')
      const result = updateHistory(db, {
        id: before.id,
        data: {
          ...before.data,
          patientName: 'Paciente recuperado',
          tutorName: 'Tutor recuperado',
          species: 'Canino',
          speciesRaw: 'Canino',
          sex: 'Macho',
          sexRaw: 'Macho'
        },
        followUps: before.followUps,
        extraContent: before.extraContent
      })
      edited = result.history
      revisions = Number(
        db.get<CountRow>('SELECT COUNT(*) AS total FROM revisions WHERE history_id = ?', [before.id])
          ?.total ?? 0
      )
      console.log(
        `Editada: ${edited.historyNumber} | ${edited.patientName} | ${edited.tutorName} | incidencias abiertas: ${edited.issueCount} | revisiones: ${revisions}`
      )

      const found = listHistories(db, { query: 'paciente recuperado' })
      console.log(`Búsqueda por el nombre nuevo: ${found.length} resultado(s)`)
      const byPatient = listHistories(db, { patientId: edited.patient.id })
      const byTutor = listHistories(db, { tutorId: edited.tutor.id })
      console.log(
        `Consultas del paciente: ${byPatient.length} | del tutor: ${byTutor.length}`
      )
    } else {
      console.log('No se encontró ninguna historia con incidencias abiertas.')
    }

    console.log('\n=== Fichas de lectura (fase 3) ===')
    const patientProfile = getPatientProfile(db, created.history.patient.id)
    const tutorProfile = getTutorProfile(db, created.history.tutor.id)
    if (patientProfile) {
      console.log(
        `Paciente: ${patientProfile.patient.name} | ${patientProfile.histories.length} consulta(s) | ` +
          `${patientProfile.stats.totalFollowUps} seguimiento(s) | otros pacientes: ${patientProfile.otherPatients.length}`
      )
    } else {
      console.log('Paciente: no encontrado')
    }
    if (tutorProfile) {
      console.log(
        `Tutor: ${tutorProfile.tutor.name} | ${tutorProfile.patients.length} paciente(s) | ` +
          `${tutorProfile.stats.totalHistories} consulta(s)`
      )
    } else {
      console.log('Tutor: no encontrado')
    }

    const withFollowUp = listHistories(db, { hasFollowUp: true })
    const withoutFollowUp = listHistories(db, { hasFollowUp: false })
    const favorable = listHistories(db, { prognosis: ['Favorable'] })
    console.log(
      `Filtros: con seguimiento ${withFollowUp.length} | sin seguimiento ${withoutFollowUp.length} | pronóstico favorable ${favorable.length}`
    )

    console.log('\n=== Revisiones, restauración y archivo (fase 4) ===')
    const originalReason = created.history.data.reason
    const editedCreated = updateHistory(db, {
      id: created.history.id,
      data: { ...created.history.data, reason: 'Motivo actualizado para auditoría' },
      followUps: created.history.followUps,
      extraContent: created.history.extraContent
    })
    const createdRevisions = getHistoryRevisions(db, editedCreated.history.id)
    const firstRevision = createdRevisions[0]
    let restoredReason = ''
    if (firstRevision) {
      const restored = restoreHistoryRevision(db, editedCreated.history.id, firstRevision.id)
      restoredReason = restored.history.data.reason ?? ''
    }
    const revisionsAfterRestore = getHistoryRevisions(db, created.history.id)
    console.log(
      `Revisiones: ${createdRevisions.length} | cambios en la última: ${firstRevision?.changeCount ?? 0} | ` +
        `motivo restaurado: "${restoredReason}" | tras restaurar: ${revisionsAfterRestore.length}`
    )

    const archived = archiveHistory(db, secondCreated.history.id, 'Prueba de archivo')
    const activeIds = listHistories(db).map((history) => history.id)
    const archivedList = listHistories(db, { archived: true })
    let archiveBlockedEdit = false
    try {
      updateHistory(db, {
        id: secondCreated.history.id,
        data: secondCreated.history.data,
        followUps: secondCreated.history.followUps,
        extraContent: secondCreated.history.extraContent
      })
    } catch {
      archiveBlockedEdit = true
    }
    const unarchived = unarchiveHistory(db, secondCreated.history.id)
    console.log(
      `Archivo: archivada=${Boolean(archived.archivedAt)} | en activas=${activeIds.includes(archived.id)} | ` +
        `en archivadas=${archivedList.some((history) => history.id === archived.id)} | ` +
        `edición bloqueada=${archiveBlockedEdit} | restaurada=${!unarchived.archivedAt}`
    )

    let tutorDuplicateBlocked = false
    const otherHistory = listHistories(db).find(
      (history) => history.tutorName !== 'Tutora Prueba'
    )
    if (otherHistory) {
      const detail = getHistory(db, otherHistory.id)
      if (detail) {
        try {
          updateHistory(db, {
            id: detail.id,
            data: { ...detail.data, tutorName: 'Tutora Prueba' },
            followUps: detail.followUps,
            extraContent: detail.extraContent
          })
        } catch (error) {
          tutorDuplicateBlocked =
            error instanceof Error && error.message.includes('Ya existe un tutor')
        }
      }
    }

    const third = createHistory(db, {
      data: {
        tutorName: 'Tutora Prueba',
        patientName: 'Paciente Tercero',
        species: 'Canino',
        speciesRaw: 'Canino',
        sex: 'Macho',
        sexRaw: 'Macho',
        recordDate: date,
        consultDate: date,
        reason: 'Prueba de duplicados'
      },
      followUps: [],
      extraContent: ''
    })
    let patientDuplicateBlocked = false
    try {
      updateHistory(db, {
        id: third.history.id,
        data: { ...third.history.data, patientName: 'Paciente Prueba' },
        followUps: [],
        extraContent: ''
      })
    } catch (error) {
      patientDuplicateBlocked =
        error instanceof Error && error.message.includes('Ya existe un paciente')
    }
    console.log(
      `Duplicados: tutor bloqueado=${tutorDuplicateBlocked} | paciente bloqueado=${patientDuplicateBlocked}`
    )

    console.log('\n=== Exportación a DOCX (fase 5) ===')
    const exportDir = path.join(dataDir, 'exports')
    const singleExport = await exportHistoryDocx(db, created.history.id, exportDir)
    const singleFile = singleExport.files[0] ?? ''
    let exportedXml = ''
    if (singleFile) {
      const zip = await JSZip.loadAsync(fs.readFileSync(singleFile))
      exportedXml = (await zip.file('word/document.xml')?.async('string')) ?? ''
    }
    const batchExport = await exportHistoriesDocx(db, { query: 'Tutora Prueba' }, exportDir)
    const batchFiles = batchExport.files.map((file) => path.basename(file))
    console.log(
      `Individual: ${path.basename(singleFile)} | XML=${exportedXml.length} caracteres | ` +
        `errores=${singleExport.errors.length}`
    )
    console.log(
      `Lote filtrado: ${batchExport.files.length} archivo(s) en ${path.basename(batchExport.folder)} | ` +
        `errores=${batchExport.errors.length}`
    )

    const failures: string[] = []
    if (report.totalFiles !== 43) failures.push(`Se esperaban 43 DOCX y se encontraron ${report.totalFiles}.`)
    if (report.imported !== 44) failures.push(`Se esperaban 44 historias (43 DOCX + división de un documento) y se importaron ${report.imported}.`)
    if (report.errors > 0) failures.push(`La importación registró ${report.errors} error(es).`)
    if (split.length !== 2) failures.push(`El documento con dos animales no se dividió en dos historias (${split.length}).`)
    if (new Set(split.map((row) => row.tutor_name)).size > 1) failures.push('Las dos historias del documento dividido no comparten tutor.')
    if (second.imported !== 0) failures.push('La segunda importación volvió a insertar historias.')
    if (!created.history.historyNumber.startsWith('TP-CAN-')) {
      failures.push(`El número automático no usa la convención esperada: ${created.history.historyNumber}`)
    }
    if (created.history.followUps.length !== 1) failures.push('No se guardó el seguimiento de la historia creada.')
    if (secondCreated.history.historyNumber === created.history.historyNumber) {
      failures.push('La secuencia automática no avanzó para el segundo paciente.')
    }
    if (!edited) {
      failures.push('No se pudo editar la historia con incidencias.')
    } else {
      if (edited.issueCount !== 0) failures.push('Al guardar no se resolvieron las incidencias abiertas.')
      if (edited.patientName !== 'Paciente recuperado') failures.push('El nombre del paciente no se actualizó.')
      if (revisions < 1) failures.push('La edición no creó una revisión con el estado anterior.')
      if (listHistories(db, { query: 'paciente recuperado' }).length === 0) {
        failures.push('La búsqueda no encuentra el nombre editado.')
      }
    }

    if (!patientProfile) {
      failures.push('No se pudo obtener la ficha del paciente creado.')
    } else {
      if (patientProfile.histories.length < 1) {
        failures.push('La ficha del paciente no incluye sus consultas.')
      }
      if (patientProfile.tutor.id !== created.history.tutor.id) {
        failures.push('La ficha del paciente no está vinculada con su tutor.')
      }
      if (patientProfile.stats.totalFollowUps < 1) {
        failures.push('La ficha del paciente no cuenta los seguimientos.')
      }
      if (!patientProfile.stats.firstVisit) {
        failures.push('La ficha del paciente no calcula la primera consulta.')
      }
    }

    if (!tutorProfile) {
      failures.push('No se pudo obtener la ficha del tutor creado.')
    } else {
      if (tutorProfile.patients.length < 2) {
        failures.push('La ficha del tutor no incluye todos sus pacientes.')
      }
      if (tutorProfile.stats.totalHistories < 2) {
        failures.push('La ficha del tutor no incluye todas sus consultas.')
      }
    }

    if (!withFollowUp.some((history) => history.id === created.history.id)) {
      failures.push('El filtro "con seguimiento" no incluye la historia con seguimientos.')
    }
    if (withoutFollowUp.some((history) => history.id === created.history.id)) {
      failures.push('El filtro "sin seguimiento" incluye una historia con seguimientos.')
    }
    if (!favorable.some((history) => history.id === created.history.id)) {
      failures.push('El filtro por pronóstico no encuentra la historia favorable.')
    }

    if (!firstRevision || firstRevision.changeCount === 0) {
      failures.push('La edición no dejó un detalle de cambios en la revisión.')
    }
    if (restoredReason !== originalReason) {
      failures.push('La restauración no recuperó el estado anterior de la historia.')
    }
    if (revisionsAfterRestore.length < 2 || revisionsAfterRestore[0]?.kind !== 'restore') {
      failures.push('La restauración no registró una nueva revisión.')
    }
    if (!archived.archivedAt) {
      failures.push('La historia no quedó archivada.')
    }
    if (activeIds.includes(archived.id)) {
      failures.push('La historia archivada sigue apareciendo en el listado activo.')
    }
    if (!archivedList.some((history) => history.id === archived.id)) {
      failures.push('La historia archivada no aparece en el filtro de archivadas.')
    }
    if (!archiveBlockedEdit) {
      failures.push('Se pudo editar una historia archivada sin restaurarla.')
    }
    if (unarchived.archivedAt) {
      failures.push('La historia no se restauró correctamente del archivo.')
    }
    if (!tutorDuplicateBlocked) {
      failures.push('No se bloqueó un tutor duplicado al editar.')
    }
    if (!patientDuplicateBlocked) {
      failures.push('No se bloqueó un paciente duplicado al editar.')
    }
    if (singleExport.files.length !== 1 || !fs.existsSync(singleFile)) {
      failures.push('La exportación individual no generó un archivo DOCX.')
    }
    if (!singleFile.toLowerCase().endsWith('.docx')) {
      failures.push('La exportación individual no usa la extensión .docx.')
    }
    if (!path.basename(singleFile).startsWith('TP-CAN-01-26 - Paciente Prueba')) {
      failures.push('El nombre del DOCX no incluye número de historia y paciente.')
    }
    if (!exportedXml.includes('Historia Clínica Veterinaria')) {
      failures.push('El DOCX exportado no contiene el título de la plantilla.')
    }
    if (!exportedXml.includes('Paciente Prueba') || !exportedXml.includes('Tutora Prueba')) {
      failures.push('El DOCX exportado no contiene los datos del paciente y del tutor.')
    }
    if (!exportedXml.includes('Revisión general')) {
      failures.push('El DOCX exportado no contiene el motivo de consulta.')
    }
    if (!exportedXml.includes('8. Seguimiento') || !exportedXml.includes('Seguimiento')) {
      failures.push('El DOCX exportado no contiene la sección de seguimiento.')
    }
    if (batchExport.files.length < 2 || batchExport.errors.length > 0) {
      failures.push('La exportación filtrada no generó todos los DOCX esperados.')
    }
    if (!batchFiles.some((file) => file.toLowerCase().endsWith('.docx'))) {
      failures.push('La exportación filtrada no generó archivos .docx.')
    }

    if (failures.length > 0) {
      console.error('\n=== FALLOS ===')
      for (const failure of failures) console.error(`- ${failure}`)
      process.exitCode = 1
    } else {
      console.log('\nOK: la importación cumple las comprobaciones básicas.')
    }
  } finally {
    db.close()
    fs.rmSync(dataDir, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
