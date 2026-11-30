/**
 * Paleta de iconos y secciones.
 *
 * Diez tonos con la misma «presencia»: calculados en OKLCH con luminosidad y
 * croma parecidos, para que ninguno grite más que otro (antes convivían el
 * azul y el rojo de sistema con un verde azulado apagado y un azul petróleo,
 * y el conjunto se veía desparejado). Sirven para las fichas de icono con el
 * glifo en blanco (`tintFill`) y para pequeños acentos; nunca para texto
 * largo. El acento de la app (botones, enlaces) va aparte: lo elige el
 * usuario en Ajustes y vive en las variables `--c-accent-*`.
 */
export const TINT = {
  blue: '#217bf4',
  indigo: '#655adb',
  violet: '#a155da',
  pink: '#e53973',
  red: '#ea3d38',
  orange: '#f67a0b',
  amber: '#f2a618',
  green: '#39b457',
  cyan: '#11a7d7',
  gray: '#83868e',
} as const

export type TintName = keyof typeof TINT
