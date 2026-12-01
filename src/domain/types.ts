/**
 * Modelo de datos de la aplicacion.
 *
 * Reglas que sostienen todo lo demas:
 * - Las fechas se guardan como 'YYYY-MM-DD' (dia natural, sin zona horaria) y
 *   las marcas de tiempo como ISO completo. Mezclarlas causa errores de un dia.
 * - Cada entidad creada por los datos de ejemplo lleva `demo: true`, para poder
 *   borrarlos con precision sin tocar nada real.
 * - Ninguna entidad guarda valores calculados (medias, progreso): se derivan.
 */

export type ID = string

/** Dia natural en formato 'YYYY-MM-DD'. */
export type DateISO = string

/** Marca de tiempo completa en formato ISO. */
export type TimestampISO = string

/** Hora local en formato 'HH:MM'. */
export type TimeHM = string

// ---------------------------------------------------------------------------
// Evaluaciones
// ---------------------------------------------------------------------------

export type TermId = 'T1' | 'T2' | 'T3'

/**
 * Cómo se divide el curso. Solo cambia cuántos periodos se ofrecen y cómo se
 * llaman: las notas y los exámenes siguen guardando `T1`, `T2` o `T3`, así que
 * cambiar de esquema nunca toca datos guardados ni sincronizados.
 *
 * - trimestres: tres evaluaciones (ESO, Bachillerato, FP).
 * - cuatrimestres / semestres: dos periodos (universidad); solo cambia el nombre.
 * - anual: un único periodo, el curso entero.
 */
export type PeriodScheme = 'trimestres' | 'cuatrimestres' | 'semestres' | 'anual'

export interface Period {
  id: TermId
  name: string
  short: string
}

export const PERIOD_SCHEMES: {
  id: PeriodScheme
  label: string
  /** Cómo se llama un periodo suelto, para frases como «este cuatrimestre». */
  noun: string
  /** Género gramatical del sustantivo, para «esta evaluación» / «este cuatrimestre». */
  feminine: boolean
  periods: Period[]
}[] = [
  {
    id: 'trimestres',
    label: 'Trimestres',
    noun: 'evaluación',
    feminine: true,
    periods: [
      { id: 'T1', name: '1.ª evaluación', short: '1.ª ev.' },
      { id: 'T2', name: '2.ª evaluación', short: '2.ª ev.' },
      { id: 'T3', name: '3.ª evaluación', short: '3.ª ev.' },
    ],
  },
  {
    id: 'cuatrimestres',
    label: 'Cuatrimestres',
    noun: 'cuatrimestre',
    feminine: false,
    periods: [
      { id: 'T1', name: '1.er cuatrimestre', short: '1.er cuatr.' },
      { id: 'T2', name: '2.º cuatrimestre', short: '2.º cuatr.' },
    ],
  },
  {
    id: 'semestres',
    label: 'Semestres',
    noun: 'semestre',
    feminine: false,
    periods: [
      { id: 'T1', name: '1.er semestre', short: '1.er sem.' },
      { id: 'T2', name: '2.º semestre', short: '2.º sem.' },
    ],
  },
  {
    id: 'anual',
    label: 'Curso entero',
    noun: 'curso',
    feminine: false,
    periods: [{ id: 'T1', name: 'Curso completo', short: 'Curso' }],
  },
]

export const DEFAULT_PERIOD_SCHEME: PeriodScheme = 'trimestres'

export const ALL_TERM_IDS: TermId[] = ['T1', 'T2', 'T3']

/** Las tres evaluaciones de siempre. Se mantiene por compatibilidad. */
export const TERMS: Period[] = PERIOD_SCHEMES[0].periods

export function schemeInfo(scheme: PeriodScheme | undefined) {
  return PERIOD_SCHEMES.find((s) => s.id === scheme) ?? PERIOD_SCHEMES[0]
}

/**
 * Periodo `id` con el nombre que le toca en el esquema. Un id que el esquema
 * no tiene (una nota de la 3.ª evaluación tras pasar a cuatrimestres) recibe
 * un nombre neutro en lugar de desaparecer.
 */
export function periodOf(id: TermId, scheme?: PeriodScheme): Period {
  const found = schemeInfo(scheme).periods.find((p) => p.id === id)
  if (found) return found
  const n = id.slice(1)
  return { id, name: `${n}.º periodo`, short: `${n}.º per.` }
}

/**
 * Periodos que se enseñan: los del esquema más cualquier otro que ya tenga
 * notas o exámenes, para que cambiar de esquema nunca esconda nada guardado.
 */
export function periodsInUse(
  scheme: PeriodScheme | undefined,
  used: Iterable<TermId> = [],
): Period[] {
  const ids = new Set<TermId>(schemeInfo(scheme).periods.map((p) => p.id))
  for (const id of used) ids.add(id)
  return ALL_TERM_IDS.filter((id) => ids.has(id)).map((id) => periodOf(id, scheme))
}

/** Nombre de un periodo, o del curso, sin reventar si el id no existe. */
export function termName(id: TermId | 'todas', scheme?: PeriodScheme): string {
  if (id === 'todas') return 'el curso completo'
  return periodOf(id, scheme).name
}

/** Con artículo: «la 1.ª evaluación», «el 2.º cuatrimestre», «el curso completo». */
export function termWithArticle(id: TermId | 'todas', scheme?: PeriodScheme): string {
  if (id === 'todas') return 'el curso completo'
  const known = schemeInfo(scheme).periods.some((p) => p.id === id)
  const feminine = known && schemeInfo(scheme).feminine
  return `${feminine ? 'la' : 'el'} ${termName(id, scheme).toLowerCase()}`
}

/** «Cuatrimestres (2)», para los selectores del esquema. */
export function schemeOptionLabel(scheme: PeriodScheme): string {
  const info = schemeInfo(scheme)
  return info.periods.length > 1 ? `${info.label} (${info.periods.length})` : info.label
}

/** Etiqueta de un campo de periodo: «Evaluación», «Cuatrimestre». */
export function periodLabel(scheme?: PeriodScheme): string {
  const noun = schemeInfo(scheme).noun
  return noun.charAt(0).toUpperCase() + noun.slice(1)
}

/** «esta evaluación», «este cuatrimestre»… */
export function thisPeriod(scheme?: PeriodScheme): string {
  const info = schemeInfo(scheme)
  return `${info.feminine ? 'esta' : 'este'} ${info.noun}`
}

// ---------------------------------------------------------------------------
// Asignaturas
// ---------------------------------------------------------------------------

export type SubjectColor =
  | 'sky'
  | 'sage'
  | 'amber'
  | 'terracotta'
  | 'plum'
  | 'teal'
  | 'indigo'
  | 'moss'
  | 'clay'
  | 'slate'

/** Una franja del horario semanal. `day` sigue a Date#getDay(): 1 = lunes. */
export interface ScheduleSlot {
  id: ID
  day: 1 | 2 | 3 | 4 | 5 | 6 | 0
  start: TimeHM
  end: TimeHM
  room?: string
}

/**
 * Categoria de evaluacion dentro de una asignatura (Examenes 70 %,
 * Trabajos 20 %...). Cada asignatura define las suyas: no se asume que
 * todas evaluen igual.
 */
export interface GradeCategory {
  id: ID
  name: string
  /** Peso de la categoria dentro de la asignatura, en tanto por ciento. */
  weight: number
}

/**
 * Lo que dice el boletín de un periodo. Las dos cifras son opcionales e
 * independientes, en la escala de la aplicación:
 *
 * - `final`: la nota entera del boletín (7).
 * - `average`: la media exacta del periodo, sin redondear (6,83).
 *
 * Mandan sobre la media calculada con las notas sueltas: son la cifra oficial.
 */
export interface TermReport {
  final?: number
  average?: number
}

export const TERM_REPORT_KEYS = {
  T1: 'reportT1',
  T2: 'reportT2',
  T3: 'reportT3',
} as const satisfies Record<TermId, keyof Subject>

/** Boletín de una asignatura en un periodo, o undefined si no hay nada apuntado. */
export function termReportOf(subject: Subject, term: TermId): TermReport | undefined {
  const report = subject[TERM_REPORT_KEYS[term]]
  if (!report || (report.final === undefined && report.average === undefined)) return undefined
  return report
}

/** Periodos con algo apuntado en el boletín. */
export function reportedTerms(subject: Subject): TermId[] {
  return ALL_TERM_IDS.filter((t) => termReportOf(subject, t) !== undefined)
}

export interface Subject {
  id: ID
  name: string
  /** Abreviatura para espacios estrechos. Si falta se deriva del nombre. */
  shortName?: string
  color: SubjectColor
  teacher?: string
  room?: string
  /** Peso de la asignatura en la media global ponderada (horas/creditos). */
  weight: number
  /** Nota a la que aspira el alumno en esta asignatura. */
  targetGrade?: number
  schedule: ScheduleSlot[]
  /** Vacio = la asignatura pondera las notas directamente, sin categorias. */
  categories: GradeCategory[]
  /**
   * Notas oficiales de cada periodo (boletín y media exacta). Un campo por
   * periodo, no un objeto con los tres: la sincronización fusiona campo a
   * campo, y así apuntar la 1.ª en el iPad y la 2.ª en el iPhone sin conexión
   * no hace que una pise a la otra.
   */
  reportT1?: TermReport
  reportT2?: TermReport
  reportT3?: TermReport
  createdAt: TimestampISO
  archived?: boolean
  demo?: boolean
}

// ---------------------------------------------------------------------------
// Notas
// ---------------------------------------------------------------------------

export type GradeKind = 'examen' | 'trabajo' | 'practica' | 'oral' | 'participacion' | 'otro'

export const GRADE_KINDS: { id: GradeKind; label: string }[] = [
  { id: 'examen', label: 'Examen' },
  { id: 'trabajo', label: 'Trabajo' },
  { id: 'practica', label: 'Práctica' },
  { id: 'oral', label: 'Oral' },
  { id: 'participacion', label: 'Participación' },
  { id: 'otro', label: 'Otro' },
]

export interface GradeEntry {
  id: ID
  subjectId: ID
  /** null = la nota pondera directamente sobre la asignatura. */
  categoryId: ID | null
  term: TermId
  name: string
  kind: GradeKind
  score: number
  /** Escala sobre la que se puntuo esta nota concreta (10, 100, 5...). */
  maxScore: number
  /** Peso dentro de su categoria (o de la asignatura), en tanto por ciento. */
  weight: number
  date: DateISO
  comment?: string
  createdAt: TimestampISO
  demo?: boolean
}

// ---------------------------------------------------------------------------
// Tareas
// ---------------------------------------------------------------------------

export type Priority = 'baja' | 'media' | 'alta' | 'urgente'
export type TaskStatus = 'pendiente' | 'en_progreso' | 'completada'

export const PRIORITIES: { id: Priority; label: string; rank: number }[] = [
  { id: 'urgente', label: 'Urgente', rank: 0 },
  { id: 'alta', label: 'Alta', rank: 1 },
  { id: 'media', label: 'Media', rank: 2 },
  { id: 'baja', label: 'Baja', rank: 3 },
]

export const TASK_STATUSES: { id: TaskStatus; label: string }[] = [
  { id: 'pendiente', label: 'Pendiente' },
  { id: 'en_progreso', label: 'En progreso' },
  { id: 'completada', label: 'Completada' },
]

export interface Subtask {
  id: ID
  title: string
  done: boolean
}

export interface Task {
  id: ID
  title: string
  description?: string
  subjectId?: ID
  dueDate?: DateISO
  dueTime?: TimeHM
  priority: Priority
  status: TaskStatus
  estimatedMinutes?: number
  tags: string[]
  subtasks: Subtask[]
  createdAt: TimestampISO
  completedAt?: TimestampISO
  /**
   * Posición en «Mi orden», el orden en que el alumno piensa hacerlas. Lo
   * fija al arrastrar; sin él, la tarea va detrás de las ya colocadas.
   */
  order?: number
  demo?: boolean
}

// ---------------------------------------------------------------------------
// Examenes y eventos
// ---------------------------------------------------------------------------

export interface Exam {
  id: ID
  subjectId: ID
  title: string
  date: DateISO
  time?: TimeHM
  /** Temario que entra. */
  topics?: string
  /** Peso del examen dentro de la evaluacion, en tanto por ciento. */
  weight?: number
  term: TermId
  /** Se rellena cuando la nota de este examen ya esta registrada. */
  gradeEntryId?: ID
  createdAt: TimestampISO
  demo?: boolean
}

export type EventKind = 'entrega' | 'personal' | 'clase' | 'otro'

export const EVENT_KINDS: { id: EventKind; label: string }[] = [
  { id: 'entrega', label: 'Entrega' },
  { id: 'personal', label: 'Personal' },
  { id: 'clase', label: 'Clase' },
  { id: 'otro', label: 'Otro' },
]

export interface CalendarEvent {
  id: ID
  title: string
  date: DateISO
  startTime?: TimeHM
  endTime?: TimeHM
  subjectId?: ID
  kind: EventKind
  notes?: string
  createdAt: TimestampISO
  demo?: boolean
}

// ---------------------------------------------------------------------------
// Objetivos
// ---------------------------------------------------------------------------

export type GoalKind = 'media' | 'tareas' | 'estudio' | 'manual'
export type GoalScope = 'diario' | 'semanal' | 'trimestral' | 'anual'

export interface Goal {
  id: ID
  title: string
  kind: GoalKind
  scope: GoalScope
  target: number
  /** Solo para objetivos manuales; el resto se calculan a partir de los datos. */
  manualProgress?: number
  subjectId?: ID
  term?: TermId
  createdAt: TimestampISO
  archived?: boolean
  demo?: boolean
}

// ---------------------------------------------------------------------------
// Actividad
// ---------------------------------------------------------------------------

export type ActivityKind =
  | 'tarea_creada'
  | 'tarea_completada'
  | 'nota_anadida'
  | 'examen_creado'
  | 'asignatura_creada'
  | 'objetivo_creado'
  | 'vuelo_aterrizado'

export interface ActivityEntry {
  id: ID
  kind: ActivityKind
  at: TimestampISO
  text: string
  subjectId?: ID
}

// ---------------------------------------------------------------------------
// Ajustes y raiz de datos
// ---------------------------------------------------------------------------

/** Escala de calificacion. `max` 10 y `pass` 5 en el sistema espanol. */
export interface GradeScale {
  max: number
  pass: number
  decimals: number
}

/** Tarjetas que se pueden colocar en Inicio. */
export const HOME_WIDGETS = [
  'ahora',
  'hoy',
  'examenes',
  'media',
  'semana',
  'objetivos',
  'avisos',
  'actividad',
] as const
export type HomeWidgetId = (typeof HOME_WIDGETS)[number]

export interface HomeLayout {
  /** Todas las tarjetas, en el orden en que se pintan. */
  order: HomeWidgetId[]
  /** Las que el alumno ha quitado de Inicio. */
  hidden: HomeWidgetId[]
}

export type ThemePreference = 'light' | 'dark' | 'system'

/** Como se combina la nota de cada asignatura en la media global. */
export type AverageMode = 'aritmetica' | 'ponderada'

export interface Settings {
  userName: string
  course: string
  academicYear: string
  theme: ThemePreference
  /** 1 = la semana empieza en lunes, 0 = en domingo. */
  weekStartsOn: 0 | 1
  gradeScale: GradeScale
  averageMode: AverageMode
  /**
   * Cómo se divide el curso. Los cursos guardados antes de existir este
   * ajuste no lo traen: el validador los lee como «trimestres».
   */
  periodScheme: PeriodScheme
  activeTerm: TermId
  alertsEnabled: boolean
  /** Dias de antelacion con los que avisar de un examen. */
  examAlertDays: number
  /** Tarjetas de Inicio: en qué orden van y cuáles están ocultas. */
  home: HomeLayout
  onboarded: boolean
}

// ---------------------------------------------------------------------------
// Modo estudio: sesiones como vuelos
// ---------------------------------------------------------------------------

export type FocusSessionStatus = 'en_vuelo' | 'aterrizado' | 'cancelado'

/**
 * Una sesión de estudio, contada como un vuelo de `from` a `to`.
 *
 * El tiempo no se guarda segundo a segundo: se deduce de `startedAt`, de las
 * pausas acumuladas y de la hora actual. Así cerrar la app, bloquear el iPad o
 * abrirla en el ordenador no para ni descuadra el vuelo.
 */
export interface FocusSession {
  id: ID
  /** Marca de esquema: distingue los vuelos de las sesiones del antiguo temporizador. */
  kind: 'vuelo'
  /** Códigos IATA de origen y destino. */
  from: string
  to: string
  distanceKm: number
  plannedMinutes: number
  /** «03C». */
  seat: string
  subjectId?: ID
  taskId?: ID
  examId?: ID
  status: FocusSessionStatus
  startedAt: TimestampISO
  /** Milisegundos pasados en pausa (las pausas ya cerradas). */
  pausedMs: number
  /** En pausa desde este instante. */
  pausedAt?: TimestampISO
  endedAt?: TimestampISO
  /** Minutos de estudio efectivos, fijados al aterrizar o abandonar. */
  focusedMinutes?: number
  /** Escala: descanso de estos minutos (a mitad de vuelo o cada `layoverEvery`). */
  layoverMinutes?: number
  /**
   * Escalas automáticas tipo Pomodoro: una cada estos minutos de vuelo
   * (50 → descanso tras cada 50 minutos estudiados). Sin él, la escala es una
   * sola, a mitad de vuelo.
   */
  layoverEvery?: number
  /** Escalas programadas ya hechas o empezadas. */
  layoversDone?: number
  /** Cuándo empezó la última escala. Mientras `pausedAt` sea este instante, se está en ella. */
  layoverAt?: TimestampISO
  /** Cuándo termina sola la escala abierta. */
  layoverEndsAt?: TimestampISO
  createdAt: TimestampISO
}

export interface AppData {
  /** Version del esquema. La usa el migrador al cargar. */
  version: number
  settings: Settings
  subjects: Subject[]
  tasks: Task[]
  grades: GradeEntry[]
  exams: Exam[]
  events: CalendarEvent[]
  goals: Goal[]
  activity: ActivityEntry[]
  sessions: FocusSession[]
}
