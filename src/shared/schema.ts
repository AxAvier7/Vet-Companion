export type FieldType = 'text' | 'textarea' | 'date' | 'select'

export interface FieldDef {
  key: string
  label: string
  type: FieldType
  aliases?: string[]
  options?: string[]
  fullWidth?: boolean
  placeholder?: string
}

export interface SectionDef {
  id: string
  title: string
  description?: string
  fields: FieldDef[]
}

export const SPECIES_OPTIONS = ['Canino', 'Felino', 'Otro', 'Sin especificar']
export const SEX_OPTIONS = ['Macho', 'Hembra', 'Mixto', 'Sin especificar']
export const PROGNOSIS_OPTIONS = ['Favorable', 'Reservado', 'Grave']

export const SECTIONS: SectionDef[] = [
  {
    id: 'general',
    title: '1. Datos Generales',
    description: 'Identificación del paciente y del tutor.',
    fields: [
      { key: 'historyNumber', label: 'Número de historia clínica', type: 'text', aliases: ['numero de historia clinica', 'no de historia clinica', 'historia clinica'] },
      { key: 'recordDate', label: 'Fecha', type: 'date', aliases: ['fecha de registro'] },
      { key: 'tutorName', label: 'Nombre del tutor', type: 'text', aliases: ['nombre tutor', 'tutor'] },
      { key: 'address', label: 'Dirección', type: 'text', aliases: ['direccion'] },
      { key: 'phone', label: 'Teléfono', type: 'text', aliases: ['telefono', 'celular'] },
      { key: 'patientName', label: 'Nombre del animal', type: 'text', aliases: ['nombre del paciente', 'nombre paciente', 'paciente'] },
      { key: 'species', label: 'Especie', type: 'select', options: SPECIES_OPTIONS, aliases: ['especie animal'] },
      { key: 'breed', label: 'Raza', type: 'text', aliases: ['raza animal'] },
      { key: 'sex', label: 'Sexo', type: 'select', options: SEX_OPTIONS, aliases: ['sexo animal'] },
      { key: 'age', label: 'Edad', type: 'text', aliases: ['edad animal'] },
      { key: 'weight', label: 'Peso', type: 'text', aliases: ['peso animal'] },
      { key: 'bodyCondition', label: 'Condición corporal', type: 'text', aliases: ['condicion corporal'] }
    ]
  },
  {
    id: 'anamnesis',
    title: '2. Anamnesis',
    description: 'Antecedentes y motivo de consulta.',
    fields: [
      { key: 'consultDate', label: 'Fecha de consulta', type: 'date', aliases: ['fecha consulta'] },
      { key: 'reason', label: 'Motivo de consulta', type: 'textarea', aliases: ['motivo consulta', 'motivo'] },
      { key: 'anamnesis', label: 'Anamnesis', type: 'textarea', aliases: [] },
      { key: 'reproductiveHistory', label: 'Historia reproductiva/productiva (si aplica)', type: 'textarea', aliases: ['historia reproductiva productiva si aplica', 'historia reproductiva', 'historia productiva'] },
      { key: 'medicalHistory', label: 'Antecedentes médicos y quirúrgicos', type: 'textarea', aliases: ['antecedentes medicos y quirurgicos', 'antecedentes medicos', 'antecedentes quirurgicos'] },
      { key: 'currentTreatments', label: 'Tratamientos actuales', type: 'textarea', aliases: ['tratamiento actual', 'tratamientos actuales'] },
      { key: 'vaccinations', label: 'Vacunaciones', type: 'textarea', aliases: ['vacunacion', 'vacunas'] },
      { key: 'deworming', label: 'Desparasitaciones', type: 'textarea', aliases: ['desparasitacion', 'desparasitaciones'] },
      { key: 'feeding', label: 'Alimentación', type: 'textarea', aliases: ['alimentacion'] },
      { key: 'habitat', label: 'Hábito y entorno', type: 'textarea', aliases: ['habito y entorno', 'habitat', 'entorno'] },
      { key: 'toxicExposure', label: 'Exposición a tóxicos/enfermedades', type: 'textarea', aliases: ['exposicion a toxicos enfermedades', 'exposicion a toxicos', 'exposicion a enfermedades'] },
      { key: 'tutorReportedSigns', label: 'Signos clínicos referidos por el tutor', type: 'textarea', aliases: ['signos clinicos referidos por el tutor', 'signos clinicos'] }
    ]
  },
  {
    id: 'exam',
    title: '3. Examen Clínico General',
    description: 'Hallazgos del examen físico.',
    fields: [
      { key: 'attitude', label: 'Actitud y estado de conciencia', type: 'textarea', aliases: ['actitud y estado de conciencia', 'actitud'] },
      { key: 'vitalSigns', label: 'Constantes fisiológicas', type: 'textarea', aliases: ['constantes fisiologicas', 'constantes'] },
      { key: 'temperature', label: 'Temperatura', type: 'text', aliases: ['temperatura'] },
      { key: 'heartRate', label: 'Frecuencia cardíaca', type: 'text', aliases: ['frecuencia cardiaca', 'fc'] },
      { key: 'respiratoryRate', label: 'Frecuencia respiratoria', type: 'text', aliases: ['frecuencia respiratoria', 'fr'] },
      { key: 'mucousMembranes', label: 'Mucosas', type: 'text', aliases: ['mucosas'] },
      { key: 'hydration', label: 'Hidratación', type: 'text', aliases: ['hidratacion'] },
      { key: 'lymphNodes', label: 'Ganglios linfáticos', type: 'text', aliases: ['ganglios linfaticos', 'ganglios'] },
      { key: 'skin', label: 'Piel y anexos', type: 'textarea', aliases: ['piel y anexos', 'piel'] },
      { key: 'locomotor', label: 'Aparato locomotor', type: 'textarea', aliases: ['aparato locomotor', 'locomotor'] },
      { key: 'digestive', label: 'Aparato digestivo', type: 'textarea', aliases: ['aparato digestivo', 'digestivo'] },
      { key: 'respiratory', label: 'Aparato respiratorio', type: 'textarea', aliases: ['aparato respiratorio', 'respiratorio'] },
      { key: 'cardiovascular', label: 'Aparato cardiovascular', type: 'textarea', aliases: ['aparato cardiovascular', 'cardiovascular'] },
      { key: 'urinary', label: 'Aparato urinario', type: 'textarea', aliases: ['aparato urinario', 'urinario'] },
      { key: 'nervous', label: 'Sistema nervioso', type: 'textarea', aliases: ['sistema nervioso', 'nervioso'] }
    ]
  },
  {
    id: 'complementary',
    title: '4. Exámenes Complementarios',
    description: 'Estudios solicitados y resultados.',
    fields: [
      { key: 'hemogram', label: 'Hemograma completo + Diagnóstico de hemoparasitos', type: 'textarea', aliases: ['hemograma completo diagnostico de hemoparasitos', 'hemograma completo diagnostico de hemoparasitos', 'hemograma completo'] },
      { key: 'hemoparasites', label: 'Determinación de hemoparásitos', type: 'textarea', aliases: ['determinacion de hemoparasitos', 'hemoparasitos'] },
      { key: 'biochemistry', label: 'Bioquímica sanguínea', type: 'textarea', aliases: ['bioquimica sanguinea', 'bioquimica'] },
      { key: 'coprology', label: 'Coprológicos/parasitológicos', type: 'textarea', aliases: ['coprologicos parasitologicos', 'coprologicos', 'parasitologicos'] },
      { key: 'urinalysis', label: 'Examen de orina', type: 'textarea', aliases: ['examen de orina', 'orina'] },
      { key: 'skinScrapingSuperficial', label: 'Raspado de piel superficial', type: 'textarea', aliases: ['raspado de piel superficial'] },
      { key: 'skinScrapingDeep', label: 'Raspado de piel profundo', type: 'textarea', aliases: ['raspado de piel profundo'] },
      { key: 'imaging', label: 'Imagenología (radiografía, ecografía, etc.)', type: 'textarea', aliases: ['imagenologia radiografia ecografia etc', 'imageonologia radiografia ecografia etc', 'imagenologia', 'radiografia', 'ecografia', 'ultrasonido'] },
      { key: 'otherStudies', label: 'Otros estudios específicos', type: 'textarea', aliases: ['otros estudios especificos', 'otros estudios'] }
    ]
  },
  {
    id: 'diagnosis',
    title: '5. Diagnóstico',
    description: 'Impresión diagnóstica y confirmación.',
    fields: [
      { key: 'presumptiveDiagnosis', label: 'Diagnóstico presuntivo', type: 'textarea', aliases: ['diagnostico presuntivo'] },
      { key: 'differentialDiagnosis', label: 'Diagnóstico diferencial', type: 'textarea', aliases: ['diagnostico diferencial'] },
      { key: 'definitiveDiagnosis', label: 'Diagnóstico definitivo (si aplica)', type: 'textarea', aliases: ['diagnostico definitivo si aplica', 'diagnostico definitivo'] }
    ]
  },
  {
    id: 'treatment',
    title: '6. Plan Terapéutico',
    description: 'Tratamiento, recomendaciones y prevención.',
    fields: [
      { key: 'medicalTreatment', label: 'Tratamiento médico/quirúrgico', type: 'textarea', aliases: ['tratamiento medico quirurgico', 'tratamiento medico', 'tratamiento quirurgico'] },
      { key: 'therapeuticProtocol', label: 'Protocolo terapéutico (dosis, vía, duración)', type: 'textarea', aliases: ['protocolo terapeutico dosis via duracion', 'protocolo terapeutico', 'protocolo'] },
      { key: 'managementRecommendations', label: 'Recomendaciones de manejo y alimentación', type: 'textarea', aliases: ['recomendaciones de manejo y alimentacion', 'recomendaciones de manejo', 'recomendaciones'] },
      { key: 'preventiveMeasures', label: 'Medidas preventivas', type: 'textarea', aliases: ['medidas preventivas', 'prevencion'] }
    ]
  },
  {
    id: 'prognosis',
    title: '7. Pronóstico',
    description: 'Valoración pronóstica.',
    fields: [
      { key: 'prognosis', label: 'Pronóstico', type: 'select', options: PROGNOSIS_OPTIONS, aliases: ['pronostico'] }
    ]
  }
]

export const FOLLOWUP_FIELDS: FieldDef[] = [
  { key: 'date', label: 'Fecha', type: 'date', aliases: ['fecha'] },
  { key: 'evolution', label: 'Evolución clínica', type: 'textarea', aliases: ['evolucion clinica', 'evolucion'] },
  { key: 'results', label: 'Resultados posteriores', type: 'textarea', aliases: ['resultados posteriores', 'resultado posteriores', 'resultados', 'resultado de hemograma', 'resultado hemograma', 'hemograma', 'resultados de laboratorio'] },
  { key: 'treatmentAdjustments', label: 'Ajustes de tratamiento', type: 'textarea', aliases: ['ajustes de tratamiento', 'ajuste de tratamiento', 'ajuste de tratamientos', 'ajuste tratamiento', 'tratamientos'] },
  { key: 'tutorObservations', label: 'Observaciones del tutor', type: 'textarea', aliases: ['observaciones del tutor', 'observaciones tutor'] },
  { key: 'nextReviewDate', label: 'Fecha de próxima revisión', type: 'date', aliases: ['fecha de proxima revision', 'proxima revision'] }
]

export const ALL_FIELDS: FieldDef[] = SECTIONS.flatMap((section) => section.fields)
export const ALL_FOLLOWUP_FIELDS: FieldDef[] = FOLLOWUP_FIELDS

export const FIELD_BY_KEY = new Map(ALL_FIELDS.map((field) => [field.key, field]))
export const FOLLOWUP_FIELD_BY_KEY = new Map(FOLLOWUP_FIELDS.map((field) => [field.key, field]))

export const SECTION_BY_ID = new Map(SECTIONS.map((section) => [section.id, section]))

export const SECTION_HEADINGS: Array<{ id: string; aliases: string[] }> = [
  { id: 'general', aliases: ['datos generales'] },
  { id: 'anamnesis', aliases: ['anamnesis'] },
  { id: 'exam', aliases: ['examen clinico general', 'examen clinico'] },
  { id: 'complementary', aliases: ['examenes complementarios', 'examenes complementario'] },
  { id: 'diagnosis', aliases: ['diagnostico'] },
  { id: 'treatment', aliases: ['plan terapeutico', 'plan terapeutica'] },
  { id: 'prognosis', aliases: ['pronostico'] },
  { id: 'followup', aliases: ['seguimiento'] }
]

export const FOLLOWUP_HEADINGS = ['seguimiento', 're consulta', 'reconsulta', 'informe']

export const PROGNOSIS_WORDS = ['favorable', 'reservado', 'grave']
