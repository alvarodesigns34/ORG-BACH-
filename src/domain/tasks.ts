/**
 * Derivaciones sobre tareas: agrupación, orden, filtrado y progreso.
 * Nada de esto se guarda: se calcula a partir de las tareas y de la fecha.
 */

import { daysUntil, parseDay, today as todayISO } from './dates.ts'
import type { DateISO, Priority, Task, TaskStatus } from './types.ts'
import { PRIORITIES } from './types.ts'

export type TaskBucket = 'atrasada' | 'hoy' | 'manana' | 'proxima' | 'sin_fecha' | 'completada'

const PRIORITY_RANK: Record<Priority, number> = Object.fromEntries(
  PRIORITIES.map((p) => [p.id, p.rank]),
) as Record<Priority, number>

// ---------------------------------------------------------------------------
// Estado de una tarea
// ---------------------------------------------------------------------------

export function isDone(task: Task): boolean {
  return task.status === 'completada'
}

/**
 * Atrasada = tiene fecha, ya pasó y sigue sin completarse.
 *
 * Un día ya pasado es atrasado sin más. El día de hoy depende de la hora
 * límite: una tarea para hoy a las 10:00 está atrasada a partir de las
 * 10:00, no a partir de mañana. `now` es la hora exacta, no el día — se
 * recibe aparte de `today` para poder fijarla en las pruebas.
 */
export function isOverdue(task: Task, today: DateISO = todayISO(), now: number = Date.now()): boolean {
  if (isDone(task) || !task.dueDate) return false
  if (task.dueDate < today) return true
  if (task.dueDate > today) return false
  const due = dueMoment(task)
  return due !== null && due.getTime() < now
}

/**
 * Instante exacto en que vence una tarea.
 *
 * Sin hora, vence al acabar el día: una tarea «para el viernes» sigue a tiempo
 * a las once de la noche del viernes. Con hora, vence a esa hora, y entregarla
 * después cuenta como tarde aunque sea el mismo día.
 */
export function dueMoment(task: Task): Date | null {
  if (!task.dueDate) return null
  const date = parseDay(task.dueDate)
  if (task.dueTime) {
    const [hours, minutes] = task.dueTime.split(':').map(Number)
    if (Number.isFinite(hours) && Number.isFinite(minutes)) {
      date.setHours(hours, minutes, 0, 0)
      return date
    }
  }
  date.setHours(23, 59, 59, 999)
  return date
}

/** ¿Se completó dentro de plazo? null si no se puede juzgar. */
export function wasOnTime(task: Task): boolean | null {
  if (!isDone(task) || !task.completedAt || !task.dueDate) return null
  const due = dueMoment(task)
  if (!due) return null
  return new Date(task.completedAt).getTime() <= due.getTime()
}

export function bucketOf(
  task: Task,
  today: DateISO = todayISO(),
  now: number = Date.now(),
): TaskBucket {
  if (isDone(task)) return 'completada'
  if (!task.dueDate) return 'sin_fecha'
  const diff = daysUntil(task.dueDate, today)
  if (diff < 0) return 'atrasada'
  // Un plazo de hoy con hora ya pasada es tan atrasado como uno de ayer: si
  // no, la ficha dice "Hoy" y la pestaña "Atrasadas" no la lista, y las dos
  // pantallas se contradicen sobre la misma tarea.
  if (diff === 0) return isOverdue(task, today, now) ? 'atrasada' : 'hoy'
  if (diff === 1) return 'manana'
  return 'proxima'
}

// ---------------------------------------------------------------------------
// Subtareas
// ---------------------------------------------------------------------------

export interface SubtaskProgress {
  done: number
  total: number
  /** 0-100. Vale 0 cuando no hay subtareas. */
  percent: number
}

export function subtaskProgress(task: Task): SubtaskProgress {
  const total = task.subtasks.length
  if (total === 0) return { done: 0, total: 0, percent: 0 }
  const done = task.subtasks.filter((s) => s.done).length
  return { done, total, percent: Math.round((done / total) * 100) }
}

// ---------------------------------------------------------------------------
// Orden
// ---------------------------------------------------------------------------

export type TaskSort = 'manual' | 'fecha' | 'prioridad' | 'asignatura' | 'creacion' | 'alfabetico'

/**
 * Orden por defecto: primero lo que tiene fecha más cercana, y a igualdad de
 * fecha, lo más prioritario. Las tareas sin fecha van al final: no compiten
 * con lo que sí tiene plazo.
 */
function compareByDate(a: Task, b: Task): number {
  if (a.dueDate && b.dueDate) {
    if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1
    if (a.dueTime !== b.dueTime) return (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99')
    return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
  }
  if (a.dueDate) return -1
  if (b.dueDate) return 1
  return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
}

/**
 * «Mi orden»: primero las tareas que el alumno ha colocado a mano, en su
 * orden; detrás, las que aún no ha tocado (las nuevas), por fecha. Mientras
 * no se haya arrastrado nada, coincide con el orden por fecha.
 */
function compareManual(a: Task, b: Task): number {
  const ao = a.order ?? Number.POSITIVE_INFINITY
  const bo = b.order ?? Number.POSITIVE_INFINITY
  if (ao !== bo) return ao < bo ? -1 : 1
  return compareByDate(a, b)
}

/**
 * Coloca `ids` (en el orden dado) en los huecos que esas tareas ocupan dentro
 * de «Mi orden» y devuelve el orden completo resultante.
 *
 * Así se puede reordenar una lista filtrada —solo «Hoy», solo Física— sin
 * mover las tareas que no se ven: cada una conserva su sitio respecto a las
 * ocultas y solo se intercambian entre sí las visibles.
 */
export function applyManualOrder(tasks: Task[], ids: string[]): Task[] {
  const ordered = sortTasks(tasks, 'manual')
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const moving = [...new Set(ids)].filter((id) => byId.has(id))
  const movingSet = new Set(moving)
  const slots: number[] = []
  ordered.forEach((task, index) => {
    if (movingSet.has(task.id)) slots.push(index)
  })
  slots.forEach((slot, k) => {
    ordered[slot] = byId.get(moving[k])!
  })
  return ordered
}

export function sortTasks(
  tasks: Task[],
  sort: TaskSort = 'fecha',
  subjectNames?: Map<string, string>,
): Task[] {
  const copy = [...tasks]
  switch (sort) {
    case 'manual':
      return copy.sort(compareManual)
    case 'prioridad':
      return copy.sort(
        (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || compareByDate(a, b),
      )
    case 'asignatura':
      return copy.sort((a, b) => {
        const nameA = a.subjectId ? (subjectNames?.get(a.subjectId) ?? a.subjectId) : '\uffff'
        const nameB = b.subjectId ? (subjectNames?.get(b.subjectId) ?? b.subjectId) : '\uffff'
        return nameA.localeCompare(nameB, 'es') || compareByDate(a, b)
      })
    case 'creacion':
      return copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
    case 'alfabetico':
      return copy.sort((a, b) => a.title.localeCompare(b.title, 'es'))
    case 'fecha':
    default:
      return copy.sort(compareByDate)
  }
}

// ---------------------------------------------------------------------------
// Filtros
// ---------------------------------------------------------------------------

export type TaskView = 'todas' | 'hoy' | 'proximas' | 'atrasadas' | 'completadas'

export interface TaskFilters {
  view: TaskView
  query: string
  subjectId: string | null
  priority: Priority | null
  status: TaskStatus | null
}

export const EMPTY_FILTERS: TaskFilters = {
  view: 'todas',
  query: '',
  subjectId: null,
  priority: null,
  status: null,
}

/** Normaliza para buscar sin tildes ni mayúsculas: 'Matemáticas' ≈ 'matematicas'. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/**
 * Todas las palabras de la búsqueda aparecen en el texto, en cualquier orden:
 * «mates límites» encuentra «Límites» de Matemáticas. Los dos, normalizados.
 */
export function matchesWords(haystack: string, needle: string): boolean {
  return needle.split(/\s+/).every((word) => haystack.includes(word))
}

function matchesQuery(task: Task, query: string): boolean {
  if (!query.trim()) return true
  const needle = normalize(query)
  const haystack = [task.title, task.description ?? '', ...task.tags, ...task.subtasks.map((s) => s.title)]
    .map(normalize)
    .join(' ')
  return matchesWords(haystack, needle.trim())
}

function matchesView(task: Task, view: TaskView, today: DateISO, now: number): boolean {
  const bucket = bucketOf(task, today, now)
  switch (view) {
    case 'hoy':
      // "Hoy" incluye lo atrasado: si no, lo que se te pasó desaparece del radar.
      return bucket === 'hoy' || bucket === 'atrasada'
    case 'proximas':
      return bucket === 'manana' || bucket === 'proxima'
    case 'atrasadas':
      return bucket === 'atrasada'
    case 'completadas':
      return bucket === 'completada'
    case 'todas':
    default:
      return bucket !== 'completada'
  }
}

export function filterTasks(
  tasks: Task[],
  filters: TaskFilters,
  today: DateISO = todayISO(),
  now: number = Date.now(),
): Task[] {
  return tasks.filter((task) => {
    if (!matchesView(task, filters.view, today, now)) return false
    if (filters.subjectId && task.subjectId !== filters.subjectId) return false
    if (filters.priority && task.priority !== filters.priority) return false
    if (filters.status && task.status !== filters.status) return false
    if (!matchesQuery(task, filters.query)) return false
    return true
  })
}

export function countByView(
  tasks: Task[],
  today: DateISO = todayISO(),
  now: number = Date.now(),
): Record<TaskView, number> {
  const counts: Record<TaskView, number> = {
    todas: 0,
    hoy: 0,
    proximas: 0,
    atrasadas: 0,
    completadas: 0,
  }
  for (const task of tasks) {
    const bucket = bucketOf(task, today, now)
    if (bucket === 'completada') {
      counts.completadas++
      continue
    }
    counts.todas++
    if (bucket === 'atrasada') {
      counts.atrasadas++
      counts.hoy++
    } else if (bucket === 'hoy') {
      counts.hoy++
    } else if (bucket === 'manana' || bucket === 'proxima') {
      counts.proximas++
    }
  }
  return counts
}

