/**
 * Periodos del curso: trimestres, cuatrimestres, semestres o curso entero.
 *
 * Lo que tiene que garantizarse:
 * - Un curso guardado antes de existir el ajuste se lee como «trimestres» y
 *   calcula exactamente lo mismo que antes.
 * - Cambiar de esquema no cambia ni esconde ninguna nota guardada.
 * - El ajuste viaja entre dispositivos como cualquier otro, campo a campo.
 */

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { DEFAULT_SETTINGS, createEmptyData } from '../src/data/defaults.ts'
import { scopeLabel, scopesFor, suggestTitle } from '../src/domain/goals.ts'
import { DEFAULT_SCALE, subjectResult } from '../src/domain/grades.ts'
import {
  periodOf,
  periodsInUse,
  schemeInfo,
  termName,
  termWithArticle,
  type AppData,
  type GradeEntry,
  type Subject,
} from '../src/domain/types.ts'
import { sanitizeSettings } from '../src/storage/validate.ts'
import { acknowledge, buildPush, createMeta, mergeRemote, stampLocalChanges, type RemoteRow, type SyncMeta } from '../src/sync/merge.ts'

const subject: Subject = {
  id: 'mat',
  name: 'Cálculo',
  color: 'indigo',
  weight: 6,
  schedule: [],
  categories: [],
  createdAt: '2026-09-01T08:00:00.000Z',
}

let n = 0
function grade(score: number, weight: number, term: GradeEntry['term']): GradeEntry {
  return {
    id: `g${++n}`,
    subjectId: subject.id,
    categoryId: null,
    term,
    name: 'Parcial',
    kind: 'examen',
    score,
    maxScore: 10,
    weight,
    date: '2026-10-01',
    createdAt: '2026-10-01T08:00:00.000Z',
  }
}

const ids = (scheme: Parameters<typeof schemeInfo>[0]) => schemeInfo(scheme).periods.map((p) => p.id)

describe('esquemas de periodos', () => {
  it('cada esquema ofrece sus periodos con su nombre', () => {
    assert.deepEqual(ids('trimestres'), ['T1', 'T2', 'T3'])
    assert.deepEqual(ids('cuatrimestres'), ['T1', 'T2'])
    assert.deepEqual(ids('semestres'), ['T1', 'T2'])
    assert.deepEqual(ids('anual'), ['T1'])
    assert.equal(termName('T1'), '1.ª evaluación')
    assert.equal(termName('T2', 'cuatrimestres'), '2.º cuatrimestre')
    assert.equal(termName('T1', 'semestres'), '1.er semestre')
    assert.equal(termName('todas', 'cuatrimestres'), 'el curso completo')
  })

  it('un periodo con datos que el esquema no tiene sigue visible con un nombre neutro', () => {
    assert.deepEqual(periodsInUse('cuatrimestres', ['T3']).map((p) => p.id), ['T1', 'T2', 'T3'])
    assert.equal(periodOf('T3', 'cuatrimestres').name, '3.º periodo')
    assert.deepEqual(periodsInUse('anual', ['T1']).map((p) => p.id), ['T1'])
  })

  it('el artículo concuerda con el periodo', () => {
    assert.equal(termWithArticle('T1'), 'la 1.ª evaluación')
    assert.equal(termWithArticle('T2', 'cuatrimestres'), 'el 2.º cuatrimestre')
    assert.equal(termWithArticle('T3', 'cuatrimestres'), 'el 3.º periodo')
  })
})

describe('notas por periodo', () => {
  const grades = [grade(8, 100, 'T1')]

  it('con trimestres, un periodo cerrado es un tercio del curso (como siempre)', () => {
    const course = subjectResult(subject, grades, DEFAULT_SCALE, 'todas')
    assert.equal(course.average, 8)
    assert.equal(course.evaluatedPercent, 33.33)
    // Pasar los periodos explícitos da lo mismo que no pasarlos.
    assert.deepEqual(subjectResult(subject, grades, DEFAULT_SCALE, 'todas', ids('trimestres')), course)
  })

  it('con cuatrimestres, un periodo cerrado es la mitad del curso', () => {
    const course = subjectResult(subject, grades, DEFAULT_SCALE, 'todas', ids('cuatrimestres'))
    assert.equal(course.average, 8)
    assert.equal(course.evaluatedPercent, 50)
  })

  it('con el curso entero, un periodo cerrado es todo el curso', () => {
    const course = subjectResult(subject, grades, DEFAULT_SCALE, 'todas', ids('anual'))
    assert.equal(course.evaluatedPercent, 100)
  })

  it('las notas de la 3.ª evaluación cuentan aunque se pase a cuatrimestres', () => {
    const mixed = [grade(8, 100, 'T1'), grade(6, 100, 'T3')]
    const course = subjectResult(subject, mixed, DEFAULT_SCALE, 'todas', ids('cuatrimestres'))
    assert.equal(course.average, 7)
    assert.equal(course.entryCount, 2)
  })
})

describe('ajuste guardado', () => {
  it('un curso guardado antes del ajuste se lee como trimestres y conserva todo lo demás', () => {
    const old: Record<string, unknown> = { ...DEFAULT_SETTINGS, userName: 'Álvaro', activeTerm: 'T3' }
    delete old.periodScheme
    const read = sanitizeSettings(old, DEFAULT_SETTINGS)
    assert.equal(read.periodScheme, 'trimestres')
    assert.equal(read.activeTerm, 'T3')
    assert.equal(read.userName, 'Álvaro')
  })

  it('un valor desconocido vuelve a trimestres', () => {
    assert.equal(sanitizeSettings({ periodScheme: 'bimestres' }, DEFAULT_SETTINGS).periodScheme, 'trimestres')
  })

  it('el periodo actual se ajusta al esquema', () => {
    const read = sanitizeSettings({ periodScheme: 'cuatrimestres', activeTerm: 'T3' }, DEFAULT_SETTINGS)
    assert.equal(read.activeTerm, 'T2')
    assert.equal(sanitizeSettings({ periodScheme: 'anual', activeTerm: 'T2' }, DEFAULT_SETTINGS).activeTerm, 'T1')
    assert.equal(sanitizeSettings({ periodScheme: 'cuatrimestres', activeTerm: 'T2' }, DEFAULT_SETTINGS).activeTerm, 'T2')
  })
})

describe('objetivos', () => {
  it('«este periodo» habla como el curso', () => {
    assert.equal(scopeLabel('trimestral'), 'Esta evaluación')
    assert.equal(scopeLabel('trimestral', 'cuatrimestres'), 'Este cuatrimestre')
    assert.equal(scopeLabel('semanal', 'cuatrimestres'), 'Esta semana')
    assert.match(suggestTitle('tareas', 'trimestral', 5, undefined, 'semestres'), /este semestre$/)
  })

  it('con el curso entero no se ofrece «este periodo», que sería lo mismo que «este curso»', () => {
    assert.deepEqual(scopesFor('media', 'anual'), ['anual'])
    assert.deepEqual(scopesFor('media', 'cuatrimestres'), ['trimestral', 'anual'])
  })
})

describe('sincronización del ajuste', () => {
  function device(node: string): { data: AppData; meta: SyncMeta } {
    const data = createEmptyData()
    return { data: { ...data, settings: { ...data.settings, onboarded: true } }, meta: createMeta('u', node) }
  }

  it('elegir cuatrimestres en un dispositivo llega al otro sin pisar lo que este cambió', () => {
    const T0 = Date.UTC(2026, 10, 28, 10)
    const phone = device('phone')
    const ipad = device('ipad')
    let seq = 0
    const toRow = (rec: ReturnType<typeof buildPush>[number]): RemoteRow => ({ ...rec, seq: ++seq })

    // iPhone: pasa a cuatrimestres.
    const phoneNext = { ...phone.data, settings: { ...phone.data.settings, periodScheme: 'cuatrimestres' as const } }
    phone.meta = stampLocalChanges(phone.meta, phone.data, phoneNext, T0)
    phone.data = phoneNext
    const phonePush = buildPush(phone.data, phone.meta, phone.meta.dirty)
    phone.meta = acknowledge(phone.meta, phonePush)

    // iPad, a la vez y sin conexión: cambia su nombre.
    const ipadNext = { ...ipad.data, settings: { ...ipad.data.settings, userName: 'Álvaro' } }
    ipad.meta = stampLocalChanges(ipad.meta, ipad.data, ipadNext, T0 + 1000)
    ipad.data = ipadNext

    const merged = mergeRemote(ipad.data, ipad.meta, phonePush.map(toRow), T0 + 2000)
    assert.equal(merged.data.settings.periodScheme, 'cuatrimestres')
    assert.equal(merged.data.settings.userName, 'Álvaro')
    // Lo que el iPad sube después ya no lleva un «trimestres» que lo deshaga.
    const ipadPush = buildPush(merged.data, merged.meta, merged.meta.dirty)
    const settingsPush = ipadPush.find((r) => r.collection === 'settings')
    assert.ok(settingsPush)
    assert.equal(settingsPush.data.periodScheme, 'cuatrimestres')
    assert.ok(settingsPush.clocks.periodScheme <= phonePush[0].clocks.periodScheme)
  })
})
