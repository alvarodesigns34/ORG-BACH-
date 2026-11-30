/**
 * Paleta de asignaturas.
 *
 * Los colores viven en CSS (`--sub-*`), no aquí: así cambian solos con el tema
 * y este módulo solo guarda las claves. El color de una asignatura identifica,
 * no decora, y siempre va acompañado del nombre o la abreviatura.
 */

import type { SubjectColor } from './types.ts'

export const SUBJECT_COLORS: { id: SubjectColor; label: string }[] = [
  { id: 'indigo', label: 'Índigo' },
  { id: 'sky', label: 'Azul' },
  { id: 'teal', label: 'Verde azulado' },
  { id: 'sage', label: 'Salvia' },
  { id: 'moss', label: 'Musgo' },
  { id: 'amber', label: 'Ámbar' },
  { id: 'clay', label: 'Arcilla' },
  { id: 'terracotta', label: 'Terracota' },
  { id: 'plum', label: 'Ciruela' },
  { id: 'slate', label: 'Pizarra' },
]

const ORDER: SubjectColor[] = SUBJECT_COLORS.map((c) => c.id)

/** Color de trazo/texto de la asignatura. */
export function colorVar(color: SubjectColor): string {
  return `var(--sub-${color})`
}

/** Fondo suave a juego, para etiquetas y superficies tintadas. */
export function quietVar(color: SubjectColor): string {
  return `var(--sub-${color}-quiet)`
}

/** Siguiente color libre al crear una asignatura, para no repetir de entrada. */
export function nextColor(used: SubjectColor[]): SubjectColor {
  const free = ORDER.find((c) => !used.includes(c))
  return free ?? ORDER[used.length % ORDER.length]
}

/**
 * Abreviatura de una asignatura cuando no se ha definido una a mano.
 * 'Matemáticas' → 'MAT', 'Matemáticas II' → 'MAT II', 'Historia de España'
 * → 'HIS', 'Historia del Mundo Contemporáneo' → 'HMC'.
 *
 * Con dos palabras, las iniciales («HE», «MI») se leían como letras sueltas:
 * se usa el principio de la primera. El número de curso (II, 2) se conserva.
 */
export function deriveShortName(name: string): string {
  const all = name.trim().split(/\s+/).filter(Boolean)
  const last = all[all.length - 1] ?? ''
  const level = all.length > 1 && /^([IVX]{1,4}|\d{1,2})$/.test(last) ? last : ''
  const words = (level ? all.slice(0, -1) : all)
    .filter((w) => w.length > 2 || /^[A-ZÁÉÍÓÚÑ]/.test(w))
    .filter((w) => !['de', 'del', 'la', 'el', 'los', 'las', 'y', 'e'].includes(w.toLowerCase()))

  const suffix = level ? ` ${level}` : ''
  if (words.length === 0) return name.slice(0, 3).toUpperCase()
  // «Física y Química» sí se entiende por iniciales (FQ): son dos materias.
  const pair = words.length === 2 && /\s(y|e)\s/i.test(name)
  if (words.length <= 2 && !pair) return words[0].slice(0, 3).toUpperCase() + suffix
  return (
    words
      .slice(0, 3)
      .map((w) => w[0])
      .join('')
      .toUpperCase() + suffix
  )
}
