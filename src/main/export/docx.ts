import fs from 'node:fs'
import path from 'node:path'
import JSZip from 'jszip'
import { FOLLOWUP_FIELDS, SECTIONS, type FieldDef } from '../../shared/schema'
import { displayDate } from '../../shared/normalize'
import type {
  ClinicalData,
  ExportResult,
  FollowUp,
  HistoryDetail,
  HistoryFilters
} from '../../shared/types'
import type { AppDatabase } from '../database'
import { getHistory, listHistories } from '../repositories/histories'

const FONT = 'Arial'
const FONT_SIZE = '24'

function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/\t/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function textNodes(value: string): string {
  const lines = String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
  return lines
    .map((line, index) => {
      const breakNode = index > 0 ? '<w:br/>' : ''
      return `${breakNode}<w:t xml:space="preserve">${escapeXml(line)}</w:t>`
    })
    .join('')
}

function run(value: string, bold = false): string {
  return (
    '<w:r><w:rPr>' +
    `<w:rFonts w:ascii="${FONT}" w:eastAsia="Times New Roman" w:hAnsi="${FONT}" w:cs="${FONT}"/>` +
    (bold ? '<w:b/><w:bCs/>' : '') +
    `<w:sz w:val="${FONT_SIZE}"/><w:szCs w:val="${FONT_SIZE}"/>` +
    '</w:rPr>' +
    textNodes(value) +
    '</w:r>'
  )
}

interface ParagraphOptions {
  center?: boolean
  bullet?: boolean
  before?: number
  after?: number
  keepNext?: boolean
}

function paragraph(content: string, options: ParagraphOptions = {}): string {
  const properties: string[] = []
  if (options.keepNext) properties.push('<w:keepNext/>')
  if (options.bullet) {
    properties.push('<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>')
  }
  properties.push(
    `<w:spacing w:before="${options.before ?? 100}" w:after="${options.after ?? 100}" ` +
      'w:line="240" w:lineRule="auto"/>'
  )
  if (options.center) properties.push('<w:jc w:val="center"/>')
  return `<w:p><w:pPr>${properties.join('')}</w:pPr>${content}</w:p>`
}

function labelText(label: string): string {
  return label.endsWith(':') ? label : `${label}:`
}

function fieldParagraph(label: string, value: string): string {
  const content = run(labelText(label), true) + (value ? run(` ${value}`) : '')
  return paragraph(content, { bullet: true })
}

function dateValue(value: string): string {
  return value ? displayDate(value) : ''
}

function resolveFieldValue(history: HistoryDetail, field: FieldDef): string {
  const data: ClinicalData = history.data ?? {}
  let value = data[field.key] ?? ''

  if (field.key === 'historyNumber') value = data.historyNumber || history.historyNumber
  else if (field.key === 'recordDate') value = data.recordDate || history.recordDate
  else if (field.key === 'consultDate') value = data.consultDate || history.consultDate
  else if (field.key === 'tutorName') value = data.tutorName || history.tutorName
  else if (field.key === 'address') value = data.address || history.tutor.address
  else if (field.key === 'phone') value = data.phone || history.tutor.phone
  else if (field.key === 'patientName') value = data.patientName || history.patientName
  else if (field.key === 'species') {
    value = data.speciesRaw || data.species || history.species
  } else if (field.key === 'breed') value = data.breed || history.patient.breed
  else if (field.key === 'sex') value = data.sexRaw || data.sex || history.sex
  else if (field.key === 'age') value = data.age || history.patient.age
  else if (field.key === 'weight') value = data.weight || history.patient.weight
  else if (field.key === 'bodyCondition') {
    value = data.bodyCondition || history.patient.bodyCondition
  }

  return field.type === 'date' ? dateValue(value) : value
}

function followUpValue(followUp: FollowUp, key: string): string {
  if (key === 'date') return dateValue(followUp.date || followUp.dateRaw)
  if (key === 'nextReviewDate') {
    return dateValue(followUp.nextReviewDate || followUp.nextReviewDateRaw)
  }
  const value = (followUp as unknown as Record<string, unknown>)[key]
  return typeof value === 'string' ? value : ''
}

function renderFollowUp(followUp: FollowUp, index: number): string {
  const label = followUp.label || 'Seguimiento'
  const parts = [paragraph(run(`${index + 1}. ${label}`, true), { before: 160, after: 60, keepNext: true })]
  for (const field of FOLLOWUP_FIELDS) {
    parts.push(fieldParagraph(field.label, followUpValue(followUp, field.key)))
  }
  if (followUp.extraText.trim()) {
    parts.push(fieldParagraph('Texto adicional', followUp.extraText))
  }
  return parts.join('')
}

function buildDocumentXml(history: HistoryDetail): string {
  const body: string[] = []
  body.push(
    paragraph(run('Historia Clínica Veterinaria', true), {
      center: true,
      before: 0,
      after: 240
    })
  )

  for (const section of SECTIONS) {
    body.push(
      paragraph(run(section.title, true), { before: 200, after: 100, keepNext: true })
    )
    for (const field of section.fields) {
      body.push(fieldParagraph(field.label, resolveFieldValue(history, field)))
    }
  }

  body.push(paragraph(run('8. Seguimiento', true), { before: 200, after: 100, keepNext: true }))
  if (history.followUps.length === 0) {
    for (const field of FOLLOWUP_FIELDS) {
      body.push(fieldParagraph(field.label, ''))
    }
  } else {
    history.followUps.forEach((followUp, index) => {
      body.push(renderFollowUp(followUp, index))
    })
  }

  if (history.extraContent.trim()) {
    body.push(
      paragraph(run('Contenido adicional', true), { before: 200, after: 100, keepNext: true })
    )
    body.push(paragraph(run(history.extraContent), { before: 0, after: 100 }))
  }

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<w:body>${body.join('')}` +
    '<w:sectPr>' +
    '<w:pgSz w:w="12240" w:h="15840"/>' +
    '<w:pgMar w:top="1417" w:right="1701" w:bottom="1417" w:left="1701" ' +
    'w:header="708" w:footer="708" w:gutter="0"/>' +
    '<w:cols w:space="708"/>' +
    '<w:docGrid w:linePitch="360"/>' +
    '</w:sectPr>' +
    '</w:body></w:document>'
  )
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
</Types>`

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`

const DOCUMENT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
</Relationships>`

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults>
<w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONT}" w:eastAsia="Times New Roman" w:hAnsi="${FONT}" w:cs="${FONT}"/><w:sz w:val="${FONT_SIZE}"/><w:szCs w:val="${FONT_SIZE}"/><w:lang w:val="es-ES"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault>
</w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
</w:styles>`

const NUMBERING = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:abstractNum w:abstractNumId="0">
<w:multiLevelType w:val="singleLevel"/>
<w:lvl w:ilvl="0">
<w:start w:val="1"/>
<w:numFmt w:val="bullet"/>
<w:lvlText w:val="-"/>
<w:lvlJc w:val="left"/>
<w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr>
<w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}"/><w:sz w:val="${FONT_SIZE}"/></w:rPr>
</w:lvl>
</w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
</w:numbering>`

export async function buildHistoryDocx(history: HistoryDetail): Promise<Buffer> {
  const zip = new JSZip()
  zip.file('[Content_Types].xml', CONTENT_TYPES)
  zip.file('_rels/.rels', ROOT_RELS)
  zip.file('word/document.xml', buildDocumentXml(history))
  zip.file('word/_rels/document.xml.rels', DOCUMENT_RELS)
  zip.file('word/styles.xml', STYLES)
  zip.file('word/numbering.xml', NUMBERING)
  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  })
}

export function sanitizeFileName(value: string): string {
  return String(value ?? '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[ .]+|[ .]+$/g, '')
    .slice(0, 140)
    .trim()
}

export function buildExportFileName(history: HistoryDetail): string {
  const number = sanitizeFileName(history.historyNumber) || 'Historia sin número'
  const patient = sanitizeFileName(history.patientName) || 'Sin identificar'
  const base = sanitizeFileName(`${number} - ${patient}`) || 'historia-clinica'
  return `${base}.docx`
}

function nextAvailableFile(directory: string, fileName: string): string {
  const extension = path.extname(fileName)
  const base = fileName.slice(0, fileName.length - extension.length)
  let candidate = path.join(directory, fileName)
  let index = 2
  while (fs.existsSync(candidate)) {
    candidate = path.join(directory, `${base} (${index})${extension}`)
    index += 1
  }
  return candidate
}

function timestampForFolder(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  )
}

function nextAvailableFolder(exportsDir: string, baseName: string): string {
  let candidate = path.join(exportsDir, baseName)
  let index = 2
  while (fs.existsSync(candidate)) {
    candidate = path.join(exportsDir, `${baseName}-${index}`)
    index += 1
  }
  return candidate
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export async function exportHistoryDocx(
  db: AppDatabase,
  historyId: string,
  exportsDir: string
): Promise<ExportResult> {
  const history = getHistory(db, historyId, { includeArchived: true })
  if (!history) throw new Error('La historia no existe.')

  fs.mkdirSync(exportsDir, { recursive: true })
  const target = nextAvailableFile(exportsDir, buildExportFileName(history))
  fs.writeFileSync(target, await buildHistoryDocx(history))
  return { folder: exportsDir, files: [target], errors: [] }
}

export async function exportHistoriesDocx(
  db: AppDatabase,
  filters: HistoryFilters,
  exportsDir: string
): Promise<ExportResult> {
  const histories = listHistories(db, filters)
  if (histories.length === 0) {
    throw new Error('No hay historias que exportar con los filtros actuales.')
  }

  fs.mkdirSync(exportsDir, { recursive: true })
  const folder = nextAvailableFolder(exportsDir, `lote-${timestampForFolder(new Date())}`)
  fs.mkdirSync(folder, { recursive: true })

  const files: string[] = []
  const errors: string[] = []
  for (const item of histories) {
    try {
      const history = getHistory(db, item.id, { includeArchived: true })
      if (!history) throw new Error('No se encontró la historia.')
      const target = nextAvailableFile(folder, buildExportFileName(history))
      fs.writeFileSync(target, await buildHistoryDocx(history))
      files.push(target)
    } catch (error) {
      errors.push(`${item.historyNumber || item.patientName}: ${errorMessage(error)}`)
    }
  }

  if (files.length === 0) {
    throw new Error(`No se pudo exportar ninguna historia. ${errors.join(' ')}`.trim())
  }

  return { folder, files, errors }
}
