/**
 * Jardín: un juego tranquilo que crece con lo que haces de verdad.
 *
 * - Cada minuto estudiado (vuelos cerrados de Estudio) es 1 gota de agua.
 * - Cada tarea completada, 10 gotas.
 * - Con 60 gotas la planta florece y se coloca en la estantería.
 * - Cada estantería tiene 6 huecos; al llenarla se estrena otra con una
 *   especie nueva. Así se avanza poco a poco y con orden.
 * - Un examen con un 9 o más (sobre 10) da una flor dorada para la vitrina.
 *
 * No se guarda nada: todo se calcula a partir de los datos (vuelos, tareas y
 * notas), que ya se sincronizan. El jardín es el mismo en el iPhone y en el
 * iPad, y nunca se pierde. Sin castigos: las plantas no se marchitan.
 */

import type { Exam, FocusSession, GradeEntry, ID, Task } from './types.ts'

/** Gotas que necesita una planta para florecer. */
export const PLANT_DROPS = 60
/** Gotas por tarea completada. */
export const TASK_DROPS = 10
/** Huecos de cada estantería. */
export const SHELF_SIZE = 6
/** Nota (sobre 10) que da una flor dorada. */
export const GOLD_GRADE = 9

/**
 * Desde cuándo cuenta el jardín. Empieza de cero el 1 de diciembre de 2026
 * (hora local), para ir poco a poco y no con decenas de plantas heredadas.
 */
export const GARDEN_START = new Date(2026, 11, 1).getTime()

export type SpeciesId =
  | 'margarita'
  | 'tulipan'
  | 'lavanda'
  | 'cactus'
  | 'girasol'
  | 'monstera'
  | 'bonsai'
  | 'cerezo'

export interface Species {
  id: SpeciesId
  name: string
}

/** En el orden en que se descubren: las dos primeras de entrada, luego una por estantería. */
export const SPECIES: readonly Species[] = [
  { id: 'margarita', name: 'Margarita' },
  { id: 'tulipan', name: 'Tulipán' },
  { id: 'lavanda', name: 'Lavanda' },
  { id: 'cactus', name: 'Cactus' },
  { id: 'girasol', name: 'Girasol' },
  { id: 'monstera', name: 'Monstera' },
  { id: 'bonsai', name: 'Bonsái' },
  { id: 'cerezo', name: 'Cerezo' },
]

export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s])) as Record<SpeciesId, Species>

/** Nombre de cada estantería, de la primera a la última con especie nueva. */
const SHELF_NAMES = ['Alféizar', 'Balcón', 'Terraza', 'Patio', 'Huerto', 'Invernadero', 'Jardín botánico']

export function shelfName(index: number): string {
  return SHELF_NAMES[index] ?? `Estantería ${index + 1}`
}

/** Especies disponibles con `shelves` estanterías llenas. */
export function unlockedFor(shelves: number): SpeciesId[] {
  return SPECIES.slice(0, Math.min(SPECIES.length, 2 + shelves)).map((s) => s.id)
}

/** La especie del hueco `slot` de la estantería `shelf`. */
export function speciesFor(shelf: number, slot: number): SpeciesId {
  const unlocked = unlockedFor(shelf)
  // La estantería se estrena con la especie nueva y luego alterna.
  if (shelf > 0 && shelf + 1 < SPECIES.length && slot === 0) return unlocked[unlocked.length - 1]
  return unlocked[(slot + shelf) % unlocked.length]
}

export interface Stage {
  /** Gotas desde las que la planta está en esta etapa. */
  from: number
  name: string
}

export const STAGES: readonly Stage[] = [
  { from: 0, name: 'Semilla' },
  { from: 6, name: 'Brote' },
  { from: 20, name: 'Plántula' },
  { from: 40, name: 'Casi en flor' },
  { from: PLANT_DROPS, name: 'En flor' },
]

export function stageOf(drops: number): { index: number; stage: Stage } {
  let index = 0
  for (let i = 0; i < STAGES.length; i++) if (drops >= STAGES[i].from) index = i
  return { index, stage: STAGES[index] }
}

export interface Plant {
  /** 0 = la primera planta. */
  index: number
  shelf: number
  slot: number
  species: SpeciesId
  /** Gotas recibidas (como mucho `PLANT_DROPS`). */
  drops: number
  /** Gotas por asignatura; la clave vacía es lo que no tiene asignatura. */
  bySubject: Record<string, number>
  /** La asignatura que más la ha regado: da el color de la flor. */
  subjectId?: ID
  /** Cuándo floreció. Solo en las que están en flor. */
  completedAt?: string
}

/** De dónde vino el agua. */
export interface Watering {
  kind: 'estudio' | 'tarea'
  drops: number
  at: string
  subjectId?: ID
  /** Título de la tarea. */
  title?: string
  /** El vuelo o la tarea. */
  sourceId: ID
}

export interface GoldFlower {
  gradeId: ID
  subjectId: ID
  /** Nota sobre 10. */
  score: number
  name: string
  at: string
}

export interface Garden {
  /** Plantas ya en flor, de la primera a la última. */
  plants: Plant[]
  /** La que está creciendo ahora. */
  current: Plant
  /** Especies que ya se pueden plantar. */
  unlocked: SpeciesId[]
  totalDrops: number
  /** Riegos, del más reciente al más antiguo. */
  waterings: Watering[]
  golds: GoldFlower[]
}

/** Minutos que se estudian ahora mismo (el vuelo en el aire). */
export interface LiveMinutes {
  minutes: number
  subjectId?: ID
  at: string
  sourceId?: ID
}

export interface GardenInput {
  sessions: FocusSession[]
  tasks?: Task[]
  grades?: GradeEntry[]
  exams?: Exam[]
  live?: LiveMinutes
  /** Desde cuándo cuenta (ms). Por defecto, `GARDEN_START`. */
  since?: number
}

function counts(at: string | undefined, since: number): at is string {
  if (!at) return false
  const t = Date.parse(at)
  return Number.isFinite(t) && t >= since
}

function dominant(bySubject: Record<string, number>): ID | undefined {
  let best = ''
  let max = -1
  for (const [id, m] of Object.entries(bySubject)) {
    if (m > max) {
      best = id
      max = m
    }
  }
  return best || undefined
}

function newPlant(index: number): Plant {
  const shelf = Math.floor(index / SHELF_SIZE)
  const slot = index % SHELF_SIZE
  return { index, shelf, slot, species: speciesFor(shelf, slot), drops: 0, bySubject: {} }
}

/** Riegos de estos datos, en orden. */
export function waterings({ sessions, tasks = [], live, since = GARDEN_START }: GardenInput): Watering[] {
  const out: Watering[] = []
  for (const s of sessions) {
    if (s.status === 'en_vuelo' || !counts(s.endedAt, since)) continue
    const minutes = Math.floor(s.focusedMinutes ?? 0)
    if (minutes > 0) out.push({ kind: 'estudio', drops: minutes, at: s.endedAt, subjectId: s.subjectId, sourceId: s.id })
  }
  for (const t of tasks) {
    if (t.status !== 'completada' || !counts(t.completedAt, since)) continue
    out.push({ kind: 'tarea', drops: TASK_DROPS, at: t.completedAt, subjectId: t.subjectId, title: t.title, sourceId: t.id })
  }
  out.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
  if (live && live.minutes > 0 && counts(live.at, since)) {
    out.push({ kind: 'estudio', drops: Math.floor(live.minutes), at: live.at, subjectId: live.subjectId, sourceId: live.sourceId ?? 'vivo' })
  }
  return out
}

/** Flores doradas: exámenes con 9 o más, registrados desde el inicio del jardín. */
export function goldFlowers({ grades = [], exams = [], since = GARDEN_START }: GardenInput): GoldFlower[] {
  const examGrades = new Set(exams.map((e) => e.gradeEntryId).filter(Boolean))
  const out: GoldFlower[] = []
  for (const g of grades) {
    if (g.demo || !(g.kind === 'examen' || examGrades.has(g.id))) continue
    if (!counts(g.createdAt, since) || !(g.maxScore > 0)) continue
    const score = (g.score / g.maxScore) * 10
    if (score + 1e-9 >= GOLD_GRADE) {
      out.push({ gradeId: g.id, subjectId: g.subjectId, score, name: g.name, at: g.createdAt })
    }
  }
  return out.sort((a, b) => (a.at < b.at ? -1 : 1))
}

export function growGarden(input: GardenInput): Garden {
  const list = waterings(input)
  const plants: Plant[] = []
  let current = newPlant(0)
  let totalDrops = 0
  for (const w of list) {
    let left = w.drops
    const key = w.subjectId ?? ''
    while (left > 0) {
      const take = Math.min(left, PLANT_DROPS - current.drops)
      current.drops += take
      current.bySubject[key] = (current.bySubject[key] ?? 0) + take
      totalDrops += take
      left -= take
      if (current.drops >= PLANT_DROPS) {
        current.subjectId = dominant(current.bySubject)
        current.completedAt = w.at
        plants.push(current)
        current = newPlant(plants.length)
      }
    }
  }
  current.subjectId = dominant(current.bySubject)
  return {
    plants,
    current,
    unlocked: unlockedFor(current.shelf),
    totalDrops,
    waterings: list.reverse(),
    golds: goldFlowers(input),
  }
}

/** Las plantas de una estantería (en flor) y cuántos huecos le quedan. */
export function shelfOf(garden: Garden, shelf: number): { plants: Plant[]; current?: Plant } {
  return {
    plants: garden.plants.filter((p) => p.shelf === shelf),
    current: garden.current.shelf === shelf ? garden.current : undefined,
  }
}

/** Lo que cambió con un vuelo: para la tarjeta del aterrizaje. */
export interface GardenGrowth {
  plant: Plant
  before: number
  added: number
  bloomed: Plant[]
  /** Se llenó una estantería y llegó una especie nueva. */
  newSpecies: SpeciesId[]
}

export function gardenGrowth(input: GardenInput, sessionId: ID): GardenGrowth | null {
  const session = input.sessions.find((s) => s.id === sessionId)
  if (!session || !(session.focusedMinutes && session.focusedMinutes > 0)) return null
  if (!counts(session.endedAt, input.since ?? GARDEN_START)) return null
  const before = growGarden({ ...input, sessions: input.sessions.filter((s) => s.id !== sessionId) })
  const after = growGarden(input)
  const first = before.current.index
  return {
    plant: after.plants.find((p) => p.index === first) ?? after.current,
    before: before.current.drops,
    added: Math.floor(session.focusedMinutes),
    bloomed: after.plants.filter((p) => p.index >= first),
    newSpecies: after.unlocked.filter((id) => !before.unlocked.includes(id)),
  }
}
