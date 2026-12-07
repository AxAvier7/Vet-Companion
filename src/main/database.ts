import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import initSqlJs, { type Database as SqlJsDatabase, type SqlValue } from 'sql.js'
import { nowIso } from '../shared/normalize'

const localRequire = createRequire(
  typeof __filename !== 'undefined' ? __filename : path.join(process.cwd(), 'package.json')
)

function resolveWasmPath(): string {
  const candidates = [
    path.join(process.resourcesPath ?? '', 'sql-wasm.wasm'),
    path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm')
  ]

  try {
    candidates.unshift(localRequire.resolve('sql.js/dist/sql-wasm.wasm'))
  } catch {
    // Si sql.js está empaquetado, se usan las rutas de respaldo.
  }

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate
  }

  throw new Error('No se encontró sql-wasm.wasm. Reinstala las dependencias del proyecto.')
}

const SCHEMA = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS tutors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tutors_name ON tutors(normalized_name);

CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY,
  tutor_id TEXT NOT NULL,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  species TEXT NOT NULL,
  species_raw TEXT NOT NULL DEFAULT '',
  breed TEXT NOT NULL DEFAULT '',
  sex TEXT NOT NULL,
  sex_raw TEXT NOT NULL DEFAULT '',
  age TEXT NOT NULL DEFAULT '',
  weight TEXT NOT NULL DEFAULT '',
  body_condition TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(tutor_id) REFERENCES tutors(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_patients_identity ON patients(tutor_id, normalized_name, species);

CREATE TABLE IF NOT EXISTS histories (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL,
  history_number TEXT NOT NULL,
  history_number_normalized TEXT NOT NULL,
  record_date TEXT NOT NULL DEFAULT '',
  consult_date TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  presumptive_diagnosis TEXT NOT NULL DEFAULT '',
  differential_diagnosis TEXT NOT NULL DEFAULT '',
  definitive_diagnosis TEXT NOT NULL DEFAULT '',
  prognosis TEXT NOT NULL DEFAULT '',
  data_json TEXT NOT NULL DEFAULT '{}',
  extra_content TEXT NOT NULL DEFAULT '',
  raw_text TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT '',
  source_file TEXT NOT NULL DEFAULT '',
  source_hash TEXT NOT NULL DEFAULT '',
  import_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'imported',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  archive_reason TEXT NOT NULL DEFAULT '',
  FOREIGN KEY(patient_id) REFERENCES patients(id)
);
CREATE INDEX IF NOT EXISTS idx_histories_date ON histories(record_date);
CREATE INDEX IF NOT EXISTS idx_histories_number ON histories(history_number_normalized);
CREATE INDEX IF NOT EXISTS idx_histories_patient ON histories(patient_id);

CREATE TABLE IF NOT EXISTS followups (
  id TEXT PRIMARY KEY,
  history_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL DEFAULT '',
  date_raw TEXT NOT NULL DEFAULT '',
  evolution TEXT NOT NULL DEFAULT '',
  results TEXT NOT NULL DEFAULT '',
  treatment_adjustments TEXT NOT NULL DEFAULT '',
  tutor_observations TEXT NOT NULL DEFAULT '',
  next_review_date TEXT NOT NULL DEFAULT '',
  next_review_date_raw TEXT NOT NULL DEFAULT '',
  extra_text TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(history_id) REFERENCES histories(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_followups_history ON followups(history_id, sort_order);

CREATE TABLE IF NOT EXISTS import_issues (
  id TEXT PRIMARY KEY,
  history_id TEXT NOT NULL,
  severity TEXT NOT NULL,
  field TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY(history_id) REFERENCES histories(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_issues_history ON import_issues(history_id);
CREATE INDEX IF NOT EXISTS idx_issues_resolved ON import_issues(resolved);

CREATE TABLE IF NOT EXISTS import_runs (
  id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  source_dir TEXT NOT NULL,
  total_files INTEGER NOT NULL,
  imported INTEGER NOT NULL,
  skipped INTEGER NOT NULL,
  warnings INTEGER NOT NULL,
  errors INTEGER NOT NULL,
  report_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS revisions (
  id TEXT PRIMARY KEY,
  history_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'edit',
  note TEXT NOT NULL DEFAULT '',
  snapshot_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(history_id) REFERENCES histories(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_revisions_history ON revisions(history_id, created_at);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`

function tableColumns(db: SqlJsDatabase, table: string): Set<string> {
  const statement = db.prepare(`PRAGMA table_info(${table})`)
  const columns = new Set<string>()
  try {
    while (statement.step()) {
      const row = statement.getAsObject() as { name?: string }
      if (row.name) columns.add(String(row.name))
    }
  } finally {
    statement.free()
  }
  return columns
}

function ensureColumn(
  db: SqlJsDatabase,
  table: string,
  column: string,
  definition: string
): void {
  if (tableColumns(db, table).has(column)) return
  db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
}

// Las bases creadas con versiones anteriores no reciben las columnas nuevas
// mediante CREATE TABLE IF NOT EXISTS, así que se añaden aquí de forma segura.
function applyMigrations(db: SqlJsDatabase): void {
  ensureColumn(db, 'histories', 'deleted_at', 'TEXT')
  ensureColumn(db, 'histories', 'archive_reason', "TEXT NOT NULL DEFAULT ''")
  ensureColumn(db, 'revisions', 'kind', "TEXT NOT NULL DEFAULT 'edit'")
  ensureColumn(db, 'revisions', 'note', "TEXT NOT NULL DEFAULT ''")
}

export class AppDatabase {
  readonly dbPath: string
  private readonly db: SqlJsDatabase
  private closed = false

  private constructor(db: SqlJsDatabase, dbPath: string) {
    this.db = db
    this.dbPath = dbPath
  }

  static async open(dbPath: string): Promise<AppDatabase> {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true })
    const wasmBuffer = fs.readFileSync(resolveWasmPath())
    const wasmBinary = wasmBuffer.buffer.slice(
      wasmBuffer.byteOffset,
      wasmBuffer.byteOffset + wasmBuffer.byteLength
    ) as ArrayBuffer
    const SQL = await initSqlJs({ wasmBinary })
    const existing = fs.existsSync(dbPath) ? new Uint8Array(fs.readFileSync(dbPath)) : null
    const db = existing ? new SQL.Database(existing) : new SQL.Database()
    db.run(SCHEMA)
    applyMigrations(db)
    const instance = new AppDatabase(db, dbPath)
    instance.save()
    return instance
  }

  all<T = Record<string, SqlValue>>(sql: string, params: SqlValue[] = []): T[] {
    const statement = this.db.prepare(sql)
    try {
      statement.bind(params)
      const rows: T[] = []
      while (statement.step()) rows.push(statement.getAsObject() as unknown as T)
      return rows
    } finally {
      statement.free()
    }
  }

  get<T = Record<string, SqlValue>>(sql: string, params: SqlValue[] = []): T | null {
    return this.all<T>(sql, params)[0] ?? null
  }

  execute(sql: string, params: SqlValue[] = []): void {
    this.db.run(sql, params)
  }

  transaction<T>(callback: () => T): T {
    this.db.run('BEGIN')
    let result: T
    try {
      result = callback()
      this.db.run('COMMIT')
    } catch (error) {
      this.db.run('ROLLBACK')
      throw error
    }
    this.save()
    return result
  }

  save(): void {
    if (this.closed) return
    const data = Buffer.from(this.db.export())
    const tempPath = `${this.dbPath}.tmp`
    fs.writeFileSync(tempPath, data)
    fs.copyFileSync(tempPath, this.dbPath)
    fs.unlinkSync(tempPath)
  }

  backup(backupsDir: string): string {
    fs.mkdirSync(backupsDir, { recursive: true })
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const target = path.join(backupsDir, `vetcompanion-${stamp}.sqlite`)
    if (fs.existsSync(this.dbPath)) {
      fs.copyFileSync(this.dbPath, target)
    } else {
      this.save()
      fs.copyFileSync(this.dbPath, target)
    }
    return target
  }

  close(): void {
    if (this.closed) return
    this.save()
    this.db.close()
    this.closed = true
  }

  setSetting(key: string, value: string): void {
    this.execute(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value]
    )
    this.save()
  }

  getSetting(key: string): string | null {
    const row = this.get<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key])
    return row?.value ?? null
  }

  touch(): string {
    return nowIso()
  }
}
