# Vet Companion

Aplicación de escritorio para consultar, revisar y crear historias clínicas veterinarias. Funciona sin conexión, guarda los datos en el propio equipo y toma como fuente de verdad una base local SQLite.

## Estado actual

Fases 1, 2, 3, 4 y 5 implementadas:

- Base técnica Electron + React + TypeScript + Vite.
- Importación de los 43 documentos DOCX de `data/`.
- Base de datos local SQLite (mediante `sql.js`, sin módulos nativos).
- Listado y buscador con filtros por texto, especie, sexo, pronóstico, fechas, seguimiento e incidencias.
- Detalle completo de cada historia: datos generales, anamnesis, examen, exámenes complementarios, diagnóstico, tratamiento, pronóstico y seguimientos/reconsultas.
- Ficha de paciente con sus datos, tutor, todas sus consultas, seguimientos, próxima revisión, incidencias y otros pacientes del mismo tutor.
- Ficha de tutor con sus datos de contacto, todos sus pacientes y todas sus consultas.
- Navegación entre historia, paciente y tutor conservando el recorrido de vuelta.
- Edición completa de historias existentes con revisión del estado anterior.
- Historial de revisiones por historia: qué cambió en cada guardado, comparación campo a campo y restauración de una versión anterior.
- Trazabilidad de creación, edición, resolución de incidencias, archivado y desarchivado.
- Archivado y restauración de historias, con filtro independiente para las archivadas.
- Protección contra duplicados al editar: no se puede renombrar un tutor o paciente hacia una identidad que ya exista.
- Creación de historias nuevas con número automático `INICIALES-ESPECIE-SECUENCIA-AÑO`, editable, y creación de una consulta nueva desde la ficha del paciente.
- Control de incidencias de importación y pantalla de revisión.
- Exportación a DOCX de una historia o de todas las historias filtradas, con el formato de la plantilla clínica y apertura de la carpeta de exportaciones.
- Copias de seguridad y apertura de la carpeta de datos.

### Casos especiales ya resueltos en la importación

- Un documento que contiene dos animales se divide en dos historias independientes con el mismo tutor, conservando los datos propios de cada uno. La configuración concreta de esa división vive en `data/import-overrides.json`, un archivo local que no se versiona.
- Los documentos sin datos de paciente o tutor se importan con placeholders `Sin identificar` y quedan marcados para revisión.
- Los seguimientos, reconsultas, informes y bloques adicionales se conservan en la historia o en el texto original.
- Los DOCX originales se copian a la carpeta de datos antes de importar; la aplicación no los modifica.

## Requisitos

- Node.js 20 o superior.
- Windows 10/11 para el empaquetado de escritorio.
- No se necesitan Visual Studio Build Tools ni compiladores nativos.

## Instalación

```bash
npm install
```

Si la descarga del binario de Electron falla por red, se puede reintentar:

```bash
node node_modules/electron/install.js
```

## Desarrollo

```bash
npm run dev
```

La primera vez que se abre la aplicación, si la base está vacía, importa automáticamente los DOCX de `data/`. Después se puede volver a lanzar la importación desde la interfaz.

## Verificaciones

```bash
npm run typecheck     # TypeScript de main, preload, renderer y scripts
npm test              # Pruebas de normalización, parser, revisiones y generación de DOCX
npm run import:check  # Importa los 43 DOCX en una base temporal y valida el resultado
npm run build         # Compila main, preload y renderer
```

`npm run import:check` comprueba, entre otras cosas:

- 43 archivos DOCX procesados.
- 44 historias importadas (la número 5 se divide en dos).
- División correcta del documento con dos animales y el mismo tutor.
- Segunda importación idempotente (0 nuevas).
- Creación manual con número automático y seguimientos.
- Edición de una historia con incidencias: se resuelven, se crea una revisión y la búsqueda se actualiza.
- Filtros por paciente, tutor, pronóstico y presencia de seguimientos.
- Fichas de paciente y tutor con el recuento de consultas, seguimientos y pacientes.
- Revisiones con detalle de cambios y restauración del estado anterior.
- Archivado, exclusión del listado activo, restauración y bloqueo de edición mientras está archivada.
- Bloqueo de tutores y pacientes duplicados al editar.
- Exportación individual y por lote filtrado a DOCX con la plantilla clínica.

La importación está pensada para incorporar documentos nuevos. Si un archivo ya fue importado se omite, de modo que volver a importar nunca sobrescribe historias editadas en la aplicación.

## Empaquetado

```bash
npm run dist:win
```

El instalador y la versión portable se generan en `release/` (o en el directorio configurado por `electron-builder`). El archivo `sql-wasm.wasm` y la carpeta `data/` se incluyen como recursos.

## Dónde se guardan los datos

Por defecto:

```
Documentos/VetCompanion/
  vetcompanion.sqlite   # base de datos local
  backups/              # copias de seguridad
  originals/            # copia de los DOCX originales
  exports/              # DOCX generados (individuales y lotes filtrados)
```

Se puede cambiar la carpeta con la variable de entorno `VET_DATA_DIR` y la carpeta de documentos de origen con `VET_SOURCE_DIR`.

## Privacidad de los datos

- `data/` contiene documentos clínicos reales y está excluida de Git mediante `.gitignore`.
- La base de datos, los respaldos y los DOCX originales se guardan fuera del repositorio, en la carpeta de datos del usuario.
- Las reglas especiales de importación que incluyen nombres o datos de animales se guardan en `data/import-overrides.json`, también fuera de Git.
- El código no incluye nombres de tutores, pacientes ni números de historia reales.

Formato de `data/import-overrides.json` para dividir un documento con varios animales:

```json
{
  "splits": [
    {
      "sourceFile": "documento.docx",
      "historyNumberBase": "ABC-CAN-01-26",
      "animals": [
        {
          "suffix": "A",
          "patientName": "Paciente A",
          "sex": "Macho",
          "species": "Canino",
          "age": "2 a",
          "breed": "Mestizo"
        }
      ]
    }
  ]
}
```

## Estructura del proyecto

```
src/
  main/
    index.ts                 # arranque de Electron, ventana e IPC
    database.ts              # SQLite con sql.js y esquema
    paths.ts                 # rutas de datos y documentos
    import/
      docx.ts                # extracción de párrafos de DOCX
      parser.ts              # interpretación de la plantilla clínica
      importer.ts            # importación, división de documentos e incidencias
    export/
      docx.ts                # generación y guardado de DOCX clínicos
    repositories/
      histories.ts           # consultas, edición, creación, revisiones y archivo
  preload/
    index.ts                 # API tipada expuesta al renderer
  renderer/
    src/
      App.tsx                # navegación y estado principal
      components/            # listado, detalle, fichas, revisiones, editor, importación, ajustes
      styles.css             # estilos de la interfaz
  shared/
    types.ts                 # tipos compartidos
    schema.ts                # secciones, campos y alias de la plantilla
    normalize.ts             # normalización de fechas, especies, sexo, etc.
    revisionDiff.ts          # comparación de dos versiones de una historia
scripts/
  import-check.ts            # verificación automática de la importación
```

## Notas de diseño

- La identidad de un paciente es `tutor + nombre + especie`, porque puede haber mascotas con el mismo nombre en tutores distintos.
- El número de historia visible puede repetirse; el identificador interno es un UUID.
- Las fechas se guardan en ISO (`YYYY-MM-DD`) y se muestran en formato `dd/mm/aaaa`.
- Las incidencias de importación se marcan como resueltas al guardar la historia y ese cambio queda reflejado en la revisión.
- Cada edición, restauración, archivado o desarchivado guarda una revisión en la tabla `revisions` con el estado anterior completo.
- Archivar es un borrado lógico: la historia deja de aparecer en listados y fichas, pero se conserva y puede restaurarse.
- Al editar, el tutor y el paciente se actualizan como entidades compartidas. Si el nombre nuevo coincide con otra entidad existente se bloquea el guardado para evitar fusiones silenciosas.
- La restauración de una revisión también restaura el estado de las incidencias de importación guardado en ese momento.
- La exportación a DOCX reproduce la plantilla clínica (Arial 12, viñetas, etiquetas en negrita) e incluye los campos vacíos para conservar la estructura. No incluye datos internos de auditoría, incidencias ni el texto original sin procesar.
- Los DOCX se guardan en la carpeta local `exports/`. Las exportaciones individuales usan `NÚMERO - PACIENTE.docx`; las filtradas se agrupan en una subcarpeta `lote-AAAAMMDD-HHMMSS`.

## Pendiente para fases posteriores

- Unión explícita de tutores o pacientes duplicados cuando el usuario lo confirme.
- Búsqueda avanzada por diagnósticos y tratamientos con índices dedicados.
- Copias de seguridad programadas y restauración desde la interfaz.
