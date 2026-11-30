import {
  BookOpen,
  CalendarDays,
  ChartNoAxesColumn,
  CircleCheckBig,
  ClipboardCheck,
  GraduationCap,
  House,
  Plane,
  Settings,
  Sprout,
  Target,
  type LucideIcon,
} from 'lucide-react'

import type { RouteId } from '@/router'
import { TINT } from '@/ui/tints'

export interface NavItem {
  id: RouteId
  label: string
  icon: LucideIcon
  /** Cabecera de sección en el menú lateral. */
  group: 'dia' | 'academico' | 'sistema'
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'inicio', label: 'Inicio', icon: House, group: 'dia' },
  { id: 'tareas', label: 'Tareas', icon: CircleCheckBig, group: 'dia' },
  { id: 'calendario', label: 'Calendario', icon: CalendarDays, group: 'dia' },
  { id: 'estudio', label: 'Estudio', icon: Plane, group: 'dia' },
  { id: 'jardin', label: 'Jardín', icon: Sprout, group: 'dia' },
  { id: 'asignaturas', label: 'Asignaturas', icon: BookOpen, group: 'academico' },
  { id: 'notas', label: 'Notas', icon: GraduationCap, group: 'academico' },
  { id: 'examenes', label: 'Exámenes', icon: ClipboardCheck, group: 'academico' },
  { id: 'estadisticas', label: 'Estadísticas', icon: ChartNoAxesColumn, group: 'academico' },
  { id: 'objetivos', label: 'Objetivos', icon: Target, group: 'sistema' },
  { id: 'ajustes', label: 'Ajustes', icon: Settings, group: 'sistema' },
]

export const NAV_GROUPS: { id: NavItem['group']; label: string }[] = [
  { id: 'dia', label: 'Día a día' },
  { id: 'academico', label: 'Académico' },
  { id: 'sistema', label: 'Seguimiento' },
]

/**
 * Las secciones de la barra inferior en el iPhone; el resto va en «Más».
 * El Jardín ocupa el centro (donde antes iba el «+», que ahora vive arriba a
 * la izquierda): Inicio y Tareas a un lado, Agenda y Más al otro. Estudio
 * (Focus Flight) se usa en el iPad y en el iPhone queda el primero de «Más».
 */
export const MOBILE_PRIMARY: RouteId[] = ['inicio', 'tareas', 'jardin', 'calendario']

/**
 * Color de cada sección en las listas con icono (hoja «Más», menú lateral),
 * al estilo de Ajustes de iOS. Es decorativo: el nombre siempre va escrito.
 */
export const NAV_TINTS: Record<RouteId, string> = {
  inicio: 'var(--c-accent-fill)',
  tareas: TINT.orange,
  calendario: TINT.red,
  estudio: TINT.indigo,
  jardin: TINT.green,
  asignaturas: TINT.amber,
  notas: TINT.violet,
  examenes: TINT.pink,
  estadisticas: TINT.cyan,
  objetivos: TINT.red,
  ajustes: TINT.gray,
}

/**
 * Relleno de la ficha de un icono: el color de sistema con luz arriba, como
 * los iconos de Ajustes de iOS. Se combina con la clase `.tile` (canto y sombra).
 */
export function tintFill(color: string): string {
  return `linear-gradient(180deg, color-mix(in srgb, ${color} 72%, white) 0%, ${color} 100%)`
}
