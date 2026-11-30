/**
 * Jardín de estudio: cada minuto estudiado riega una planta.
 *
 * No se guarda nada: el jardín se calcula a partir de los vuelos cerrados
 * (aterrizados o abandonados, que también son tiempo estudiado), igual que la
 * racha y las estadísticas. Así es el mismo en todos los dispositivos donde
 * estén los vuelos, y nunca se puede «perder» una planta.
 *
 * Los minutos se vierten en orden: la planta en curso recibe minutos hasta
 * llegar a `PLANT_MINUTES`, florece, pasa al invernadero y empieza otra. Un
 * vuelo largo puede terminar una planta y empezar la siguiente. Sin castigos:
 * las plantas no se marchitan.
 */

import { toDay } from './dates.ts'
import type { FocusSession, ID } from './types.ts'

/** Minutos que necesita una planta para florecer. */
export const PLANT_MINUTES = 90

export type SpeciesId =
  | 'margarita'
  | 'tulipan'
  | 'cactus'
  | 'lavanda'
  | 'girasol'
  | 'monstera'
  | 'bonsai'
  | 'cerezo'

export type Unlock =
  | { kind: 'plantas'; count: number }
  | { kind: 'racha'; days: number }
  | { kind: 'horas'; hours: number }

export interface Species {
  id: SpeciesId
  name: string
  unlock: Unlock
  /** Lo que hace falta, para la silueta de la colección. */
  hint: string
}

/** En el orden en que se suelen descubrir. */
export const SPECIES: readonly Species[] = [
  { id: 'margarita', name: 'Margarita', unlock: { kind: 'plantas', count: 0 }, hint: 'Tu primera planta' },
  { id: 'tulipan', name: 'Tulipán', unlock: { kind: 'plantas', count: 1 }, hint: 'Florece 1 planta' },
  { id: 'cactus', name: 'Cactus', unlock: { kind: 'plantas', count: 2 }, hint: 'Florecen 2 plantas' },
  { id: 'lavanda', name: 'Lavanda', unlock: { kind: 'plantas', count: 4 }, hint: 'Florecen 4 plantas' },
  { id: 'girasol', name: 'Girasol', unlock: { kind: 'plantas', count: 7 }, hint: 'Florecen 7 plantas' },
  { id: 'monstera', name: 'Monstera', unlock: { kind: 'plantas', count: 11 }, hint: 'Florecen 11 plantas' },
  { id: 'bonsai', name: 'Bonsái', unlock: { kind: 'racha', days: 7 }, hint: '7 días seguidos estudiando' },
  { id: 'cerezo', name: 'Cerezo', unlock: { kind: 'horas', hours: 50 }, hint: '50 horas estudiadas' },
]

export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s])) as Record<SpeciesId, Species>

export interface Stage {
  /** Minutos desde los que la planta está en esta etapa. */
  from: number
  name: string
}

export const STAGES: readonly Stage[] = [
  { from: 0, name: 'Semilla' },
  { from: 10, name: 'Brote' },
  { from: 30, name: 'Plántula' },
  { from: 60, name: 'Joven' },
  { from: PLANT_MINUTES, name: 'En flor' },
]

export function stageOf(minutes: number): { index: number; stage: Stage } {
  let index = 0
  for (let i = 0; i < STAGES.length; i++) if (minutes >= STAGES[i].from) index = i
  return { index, stage: STAGES[index] }
}

export interface Plant {
  /** 0 = la primera planta. */
  index: number
  species: SpeciesId
  /** Minutos recibidos (como mucho `PLANT_MINUTES`). */
  minutes: number
  /** Minutos por asignatura; la clave vacía es estudio libre. */
  bySubject: Record<string, number>
  /** La asignatura que más la ha regado (sin ella, estudio libre). */
  subjectId?: ID
  /** Cuándo floreció. Solo en las del invernadero. */
  completedAt?: string
}

export interface Garden {
  /** Plantas ya en flor, de la primera a la última. */
  plants: Plant[]
  /** La que está creciendo ahora. */
  current: Plant
  /** Especies desbloqueadas, en el orden en que se desbloquearon. */
  unlocked: SpeciesId[]
  totalMinutes: number
  /** Racha más larga de días seguidos con estudio. */
  bestStreak: number
}

/** Minutos que se estudian ahora mismo, sin cerrar aún (el vuelo en el aire). */
export interface LiveMinutes {
  minutes: number
  subjectId?: ID
  /** Instante (ISO) en que se cuentan. */
  at: string
}

function shiftDay(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return toDay(new Date(y, m - 1, d + delta))
}

function isUnlocked(unlock: Unlock, done: number, streak: number, minutes: number): boolean {
  switch (unlock.kind) {
    case 'plantas':
      return done >= unlock.count
    case 'racha':
      return streak >= unlock.days
    case 'horas':
      return minutes >= unlock.hours * 60
  }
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

/**
 * El jardín tal como está con estos vuelos (y, si se pasa, con los minutos
 * del vuelo que sigue en el aire).
 */
export function growGarden(sessions: FocusSession[], live?: LiveMinutes): Garden {
  const pours: { minutes: number; subjectId?: ID; at: string }[] = []
  for (const s of sessions) {
    if (s.status === 'en_vuelo' || !s.endedAt) continue
    const minutes = Math.floor(s.focusedMinutes ?? 0)
    if (!(minutes > 0)) continue
    pours.push({ minutes, subjectId: s.subjectId, at: s.endedAt })
  }
  pours.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
  if (live && live.minutes > 0) pours.push({ minutes: Math.floor(live.minutes), subjectId: live.subjectId, at: live.at })

  const plants: Plant[] = []
  const unlocked: SpeciesId[] = []
  const planted = new Set<SpeciesId>()
  const days = new Set<string>()
  let totalMinutes = 0
  let bestStreak = 0

  const unlock = () => {
    for (const sp of SPECIES) {
      if (!unlocked.includes(sp.id) && isUnlocked(sp.unlock, plants.length, bestStreak, totalMinutes)) {
        unlocked.push(sp.id)
      }
    }
  }

  /** La planta nueva estrena la última especie desbloqueada que aún no se ha plantado; si no, rota. */
  const seed = (index: number): Plant => {
    unlock()
    const fresh = unlocked.filter((id) => !planted.has(id))
    const species = fresh.length ? fresh[fresh.length - 1] : unlocked[index % unlocked.length]
    planted.add(species)
    return { index, species, minutes: 0, bySubject: {} }
  }

  let current = seed(0)
  for (const pour of pours) {
    const day = toDay(new Date(pour.at))
    if (!days.has(day)) {
      days.add(day)
      let run = 1
      while (days.has(shiftDay(day, -run))) run++
      bestStreak = Math.max(bestStreak, run)
    }
    let left = pour.minutes
    const key = pour.subjectId ?? ''
    while (left > 0) {
      const take = Math.min(left, PLANT_MINUTES - current.minutes)
      current.minutes += take
      current.bySubject[key] = (current.bySubject[key] ?? 0) + take
      totalMinutes += take
      left -= take
      if (current.minutes >= PLANT_MINUTES) {
        current.subjectId = dominant(current.bySubject)
        current.completedAt = pour.at
        plants.push(current)
        current = seed(plants.length)
      }
    }
    unlock()
  }
  current.subjectId = dominant(current.bySubject)
  unlock()

  return { plants, current, unlocked, totalMinutes, bestStreak }
}

/** Lo que cambió en el jardín con un vuelo: para la tarjeta del aterrizaje. */
export interface GardenGrowth {
  /** La planta que recibió el primer minuto del vuelo, tal como quedó. */
  plant: Plant
  /** Minutos que tenía antes del vuelo. */
  before: number
  /** Plantas que florecieron con este vuelo. */
  bloomed: Plant[]
  /** Especies que se desbloquearon con este vuelo. */
  newSpecies: SpeciesId[]
  after: Garden
}

export function gardenGrowth(sessions: FocusSession[], sessionId: ID): GardenGrowth | null {
  const session = sessions.find((s) => s.id === sessionId)
  if (!session || !(session.focusedMinutes && session.focusedMinutes > 0)) return null
  const before = growGarden(sessions.filter((s) => s.id !== sessionId))
  const after = growGarden(sessions)
  const first = before.current.index
  const plant = after.plants.find((p) => p.index === first) ?? after.current
  return {
    plant,
    before: before.current.minutes,
    bloomed: after.plants.filter((p) => p.index >= first),
    newSpecies: after.unlocked.filter((id) => !before.unlocked.includes(id)),
    after,
  }
}

/** Lo siguiente que se puede desbloquear y cuánto falta, en palabras. */
export function nextUnlock(garden: Garden): { species: Species; remaining: string } | null {
  const locked = SPECIES.filter((s) => !garden.unlocked.includes(s.id))
  if (!locked.length) return null
  const progress = (s: Species): number => {
    const u = s.unlock
    if (u.kind === 'plantas') return garden.plants.length / Math.max(1, u.count)
    if (u.kind === 'racha') return garden.bestStreak / u.days
    return garden.totalMinutes / (u.hours * 60)
  }
  const species = [...locked].sort((a, b) => progress(b) - progress(a))[0]
  const u = species.unlock
  let remaining: string
  if (u.kind === 'plantas') {
    const n = u.count - garden.plants.length
    remaining = `${n === 1 ? 'Falta 1 planta' : `Faltan ${n} plantas`} en flor`
  } else if (u.kind === 'racha') {
    remaining = `Racha de ${u.days} días (tu mejor: ${garden.bestStreak})`
  } else {
    const h = Math.ceil((u.hours * 60 - garden.totalMinutes) / 60)
    remaining = h === 1 ? 'Falta 1 hora de estudio' : `Faltan ${h} horas de estudio`
  }
  return { species, remaining }
}
