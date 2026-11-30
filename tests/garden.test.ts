/**
 * Jardín: gotas por estudio y tareas, estanterías y flores doradas.
 */

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  PLANT_DROPS,
  SHELF_SIZE,
  TASK_DROPS,
  gardenGrowth,
  growGarden,
  speciesFor,
  stageOf,
  unlockedFor,
} from '../src/domain/garden.ts'
import type { FocusSession, GradeEntry, Task } from '../src/domain/types.ts'

const SINCE = new Date(2026, 0, 1).getTime()
let n = 0
function flight(day: number, minutes: number, extra: Partial<FocusSession> = {}): FocusSession {
  const end = new Date(2026, 1, day, 18, n++ % 60)
  return {
    id: `v${n}`,
    kind: 'vuelo',
    from: 'MAD',
    to: 'BCN',
    distanceKm: 1,
    plannedMinutes: minutes,
    seat: '01A',
    status: 'aterrizado',
    startedAt: new Date(end.getTime() - minutes * 60_000).toISOString(),
    pausedMs: 0,
    endedAt: end.toISOString(),
    focusedMinutes: minutes,
    createdAt: end.toISOString(),
    ...extra,
  }
}
function task(day: number, extra: Partial<Task> = {}): Task {
  return {
    id: `t${n++}`,
    title: 'Ejercicios',
    status: 'completada',
    completedAt: new Date(2026, 1, day, 12).toISOString(),
    createdAt: new Date(2026, 0, 2).toISOString(),
    ...extra,
  } as Task
}
function grade(score: number, max = 10, extra: Partial<GradeEntry> = {}): GradeEntry {
  return {
    id: `g${n++}`,
    subjectId: 'mat',
    categoryId: null,
    term: 'T1',
    name: 'Examen',
    kind: 'examen',
    score,
    maxScore: max,
    weight: 100,
    date: '2026-02-03',
    createdAt: new Date(2026, 1, 3).toISOString(),
    ...extra,
  } as GradeEntry
}

describe('jardín', () => {
  it('sin nada: una semilla de margarita en el primer hueco', () => {
    const g = growGarden({ sessions: [], since: SINCE })
    assert.equal(g.plants.length, 0)
    assert.equal(g.current.species, 'margarita')
    assert.equal(g.current.drops, 0)
    assert.deepEqual(g.unlocked, ['margarita', 'tulipan'])
  })

  it('1 minuto = 1 gota; un vuelo largo hace florecer y empieza otra', () => {
    const g = growGarden({ sessions: [flight(1, 75, { subjectId: 'mat' })], since: SINCE })
    assert.equal(g.plants.length, 1)
    assert.equal(g.plants[0].subjectId, 'mat')
    assert.equal(g.current.drops, 75 - PLANT_DROPS)
    assert.equal(g.current.species, 'tulipan')
  })

  it('cada tarea completada da 10 gotas; las pendientes, ninguna', () => {
    const g = growGarden({ sessions: [], tasks: [task(1), task(2), task(3, { status: 'pendiente' })], since: SINCE })
    assert.equal(g.totalDrops, 2 * TASK_DROPS)
  })

  it('no cuenta nada anterior al inicio del jardín', () => {
    const g = growGarden({ sessions: [flight(1, 50)], since: new Date(2026, 1, 2).getTime() })
    assert.equal(g.totalDrops, 0)
  })

  it('los vuelos en el aire no cuentan, salvo como minutos en directo', () => {
    const live = flight(1, 30, { status: 'en_vuelo', endedAt: undefined, focusedMinutes: undefined })
    assert.equal(growGarden({ sessions: [live], since: SINCE }).totalDrops, 0)
    const g = growGarden({ sessions: [], live: { minutes: 12, at: new Date(2026, 1, 1).toISOString() }, since: SINCE })
    assert.equal(g.current.drops, 12)
  })

  it('estanterías de 6 y una especie nueva al llenar cada una', () => {
    const sessions = Array.from({ length: SHELF_SIZE }, (_, i) => flight(i + 1, PLANT_DROPS))
    const g = growGarden({ sessions, since: SINCE })
    assert.equal(g.plants.length, SHELF_SIZE)
    assert.equal(g.current.shelf, 1)
    assert.equal(g.current.slot, 0)
    assert.equal(g.current.species, 'lavanda')
    assert.deepEqual(unlockedFor(1), ['margarita', 'tulipan', 'lavanda'])
    assert.equal(speciesFor(0, 0), 'margarita')
    assert.equal(speciesFor(0, 1), 'tulipan')
  })

  it('flor dorada con un 9 o más, también en otra escala; no con 8,9', () => {
    const g = growGarden({ sessions: [], grades: [grade(9), grade(8.9), grade(95, 100), grade(10, 10, { kind: 'trabajo' })], since: SINCE })
    assert.equal(g.golds.length, 2)
  })

  it('crecimiento de un vuelo para el aterrizaje', () => {
    const a = flight(1, 40)
    const b = flight(2, 30)
    const growth = gardenGrowth({ sessions: [a, b], since: SINCE }, b.id)!
    assert.equal(growth.before, 40)
    assert.equal(growth.added, 30)
    assert.equal(growth.bloomed.length, 1)
  })

  it('etapas', () => {
    assert.equal(stageOf(0).stage.name, 'Semilla')
    assert.equal(stageOf(PLANT_DROPS).stage.name, 'En flor')
  })
})
