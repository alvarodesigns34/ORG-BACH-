/**
 * Jardín de estudio: plantas que crecen con los minutos de los vuelos.
 */

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { PLANT_MINUTES, gardenGrowth, growGarden, nextUnlock, stageOf } from '../src/domain/garden.ts'
import type { FocusSession } from '../src/domain/types.ts'

let n = 0
function flight(day: string, minutes: number, extra: Partial<FocusSession> = {}): FocusSession {
  const [y, m, d] = day.split('-').map(Number)
  const end = new Date(y, m - 1, d, 18, n % 60)
  n++
  return {
    id: `v${n}`,
    kind: 'vuelo',
    from: 'MAD',
    to: 'BCN',
    distanceKm: minutes * 10,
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

describe('jardín', () => {
  it('sin vuelos: una semilla de margarita', () => {
    const g = growGarden([])
    assert.equal(g.plants.length, 0)
    assert.equal(g.current.species, 'margarita')
    assert.equal(g.current.minutes, 0)
    assert.deepEqual(g.unlocked, ['margarita'])
  })

  it('un vuelo largo termina una planta y empieza la siguiente con la especie nueva', () => {
    const g = growGarden([flight('2026-11-01', 120, { subjectId: 'mates' })])
    assert.equal(g.plants.length, 1)
    assert.equal(g.plants[0].species, 'margarita')
    assert.equal(g.plants[0].subjectId, 'mates')
    assert.equal(g.current.species, 'tulipan')
    assert.equal(g.current.minutes, 120 - PLANT_MINUTES)
    assert.equal(g.totalMinutes, 120)
  })

  it('no cuentan los vuelos en el aire ni los de 0 minutos; los cancelados (abandonados) sí', () => {
    const g = growGarden([
      flight('2026-11-01', 30, { status: 'en_vuelo', endedAt: undefined, focusedMinutes: undefined }),
      flight('2026-11-01', 0),
      flight('2026-11-01', 20, { status: 'cancelado' }),
    ])
    assert.equal(g.totalMinutes, 20)
  })

  it('el color sale de la asignatura que más la regó', () => {
    const g = growGarden([flight('2026-11-01', 30, { subjectId: 'a' }), flight('2026-11-02', 60, { subjectId: 'b' })])
    assert.equal(g.plants[0].subjectId, 'b')
  })

  it('los minutos en directo hacen crecer la planta sin cerrarla', () => {
    const g = growGarden([flight('2026-11-01', 30)], { minutes: 15, at: new Date(2026, 10, 2).toISOString() })
    assert.equal(g.current.minutes, 45)
  })

  it('el bonsái llega con 7 días seguidos y el cerezo con 50 h', () => {
    const week = Array.from({ length: 7 }, (_, i) => flight(`2026-11-${String(i + 1).padStart(2, '0')}`, 10))
    assert.ok(growGarden(week).unlocked.includes('bonsai'))
    assert.ok(!growGarden(week.slice(0, 6)).unlocked.includes('bonsai'))
    const long = Array.from({ length: 10 }, (_, i) => flight(`2026-10-${String(i * 2 + 1).padStart(2, '0')}`, 300))
    assert.ok(growGarden(long).unlocked.includes('cerezo'))
  })

  it('cada especie desbloqueada se planta al menos una vez', () => {
    const many = Array.from({ length: 13 }, (_, i) => flight(`2026-09-${String(i * 2 + 1).padStart(2, '0')}`, 90))
    const g = growGarden(many)
    const species = new Set([...g.plants.map((p) => p.species), g.current.species])
    for (const id of g.unlocked) if (id !== 'cerezo') assert.ok(species.has(id), id)
  })

  it('el crecimiento de un vuelo: antes, después y lo que floreció', () => {
    const a = flight('2026-11-01', 60)
    const b = flight('2026-11-02', 45)
    const growth = gardenGrowth([a, b], b.id)!
    assert.equal(growth.before, 60)
    assert.equal(growth.plant.minutes, PLANT_MINUTES)
    assert.equal(growth.bloomed.length, 1)
    assert.deepEqual(growth.newSpecies, ['tulipan'])
  })

  it('etapas y siguiente desbloqueo', () => {
    assert.equal(stageOf(0).stage.name, 'Semilla')
    assert.equal(stageOf(45).stage.name, 'Plántula')
    assert.equal(stageOf(PLANT_MINUTES).stage.name, 'En flor')
    assert.equal(nextUnlock(growGarden([]))?.species.id, 'tulipan')
  })
})
