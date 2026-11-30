import { useSyncExternalStore } from 'react'

/**
 * Personalización de la apariencia: color principal, fondo y tamaño del
 * texto. Son de este dispositivo (se guardan en local, no viajan con la
 * cuenta), igual que el estado de la barra lateral. Se aplican como atributos
 * de <html> (`data-accent`, `data-ambient`, `data-text`) y el CSS hace el
 * resto: los botones, enlaces, el «+», la luz de fondo y los segmentados
 * leen las variables `--c-accent-*`.
 */

export const ACCENTS = [
  { id: 'azul', label: 'Azul', swatch: '#1371ea' },
  { id: 'indigo', label: 'Índigo', swatch: '#6d64e5' },
  { id: 'violeta', label: 'Violeta', swatch: '#9e52d6' },
  { id: 'rosa', label: 'Rosa', swatch: '#d6356f' },
  { id: 'naranja', label: 'Naranja', swatch: '#d65a0a' },
  { id: 'verde', label: 'Verde', swatch: '#1f9147' },
  { id: 'grafito', label: 'Grafito', swatch: '#5b5e66' },
] as const

export type AccentId = (typeof ACCENTS)[number]['id']

/**
 * Fondo de la app. `color`: luz suave del color principal. `asignatura`:
 * toma el color de la clase en curso en Inicio y de la ficha abierta.
 * `liso`: sin luz de color, el gris (o negro) de siempre.
 */
export type AmbientMode = 'color' | 'asignatura' | 'liso'
export type TextSize = 'normal' | 'grande'

export interface LookPrefs {
  accent: AccentId
  ambient: AmbientMode
  text: TextSize
}

const KEY = 'orbita:look'
const DEFAULTS: LookPrefs = { accent: 'azul', ambient: 'color', text: 'normal' }
const listeners = new Set<() => void>()

function read(): LookPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<LookPrefs> | null
    return {
      accent: ACCENTS.some((a) => a.id === raw?.accent) ? (raw!.accent as AccentId) : DEFAULTS.accent,
      ambient:
        raw?.ambient === 'asignatura' || raw?.ambient === 'liso' || raw?.ambient === 'color'
          ? raw.ambient
          : DEFAULTS.ambient,
      text: raw?.text === 'grande' ? 'grande' : 'normal',
    }
  } catch {
    return { ...DEFAULTS }
  }
}

let state = read()

function apply(prefs: LookPrefs) {
  const root = document.documentElement
  root.dataset.accent = prefs.accent
  root.dataset.ambient = prefs.ambient
  root.dataset.text = prefs.text
}

apply(state)

export function setLook(patch: Partial<LookPrefs>) {
  state = { ...state, ...patch }
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // Sin almacenamiento (modo privado): vale para esta sesión.
  }
  apply(state)
  listeners.forEach((listener) => listener())
}

export function getLook(): LookPrefs {
  return state
}

export function useLook(): LookPrefs {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state,
  )
}
