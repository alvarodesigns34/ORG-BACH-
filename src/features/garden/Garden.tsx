import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type React from 'react'
import { AnimatePresence, m as motion, useAnimate, useReducedMotion } from 'motion/react'
import { CircleCheck, Droplet, Droplets, Heart, Plane, Sparkles } from 'lucide-react'

import {
  PLANT_DROPS,
  SHELF_SIZE,
  SPECIES,
  SPECIES_BY_ID,
  TASK_DROPS,
  gardenGrowth,
  growGarden,
  shelfName,
  speciesFor,
  stageOf,
  type Garden,
  type GardenGrowth,
  type Plant,
  type SpeciesId,
} from '@/domain/garden'
import { focusedMinutes } from '@/domain/flights'
import { colorVar } from '@/domain/palette'
import type { FocusSession, Subject } from '@/domain/types'
import { useStore } from '@/state/StoreProvider'
import { haptic, spring } from '@/ui/motion'
import { cx } from '@/ui/primitives'
import { GoldFlowerArt, PlantArt } from './PlantArt'
import './garden.css'

// ---------------------------------------------------------------------------
// Lo que se guarda (solo en este dispositivo): la maceta elegida.
// ---------------------------------------------------------------------------

const LOCAL_KEY = 'org-bach:jardin'

export type PotStyle = 'arena' | 'blanco' | 'terracota' | 'grafito' | 'salvia'

export const POTS: { id: PotStyle; name: string; a: string; b: string; c: string; rim: string }[] = [
  { id: 'arena', name: 'Arena', a: '#f4ece2', b: '#e7d9c8', c: '#d3c0aa', rim: '#efe4d6' },
  { id: 'blanco', name: 'Porcelana', a: '#ffffff', b: '#f1f1f3', c: '#d9d9de', rim: '#f7f7f9' },
  { id: 'terracota', name: 'Terracota', a: '#e9a27c', b: '#d9845a', c: '#b8653f', rim: '#e59b74' },
  { id: 'grafito', name: 'Grafito', a: '#5c6068', b: '#45484f', c: '#303238', rim: '#62666e' },
  { id: 'salvia', name: 'Salvia', a: '#c9dcc6', b: '#a9c4a5', c: '#88a884', rim: '#c2d6bf' },
]

export function potVars(id: PotStyle): React.CSSProperties {
  const pot = POTS.find((p) => p.id === id) ?? POTS[0]
  return {
    '--plant-pot-a': pot.a,
    '--plant-pot-b': pot.b,
    '--plant-pot-c': pot.c,
    '--plant-rim': pot.rim,
  } as React.CSSProperties
}

function readPot(): PotStyle {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(LOCAL_KEY) ?? '{}') as { pot?: unknown }
    return POTS.some((p) => p.id === parsed.pot) ? (parsed.pot as PotStyle) : 'arena'
  } catch {
    return 'arena'
  }
}

const potListeners = new Set<() => void>()

function writePot(pot: PotStyle): void {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(LOCAL_KEY) ?? '{}') as Record<string, unknown>
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify({ ...parsed, pot }))
  } catch {
    // Sin almacenamiento: dura lo que la sesión.
  }
  potListeners.forEach((fn) => fn())
}

export function usePot(): [PotStyle, (pot: PotStyle) => void] {
  const pot = useSyncExternalStore(
    (fn) => {
      potListeners.add(fn)
      return () => potListeners.delete(fn)
    },
    readPot,
    () => 'arena' as PotStyle,
  )
  return [pot, writePot]
}

// ---------------------------------------------------------------------------
// Datos
// ---------------------------------------------------------------------------

/** El jardín de la app; con un vuelo en el aire, crece en directo. */
export function useGarden(active?: FocusSession, now?: number): Garden {
  const { data } = useStore()
  const liveMinutes = active && now ? focusedMinutes(active, now) : 0
  const liveSubject = active?.subjectId
  const liveId = active?.id
  return useMemo(
    () =>
      growGarden({
        sessions: data.sessions,
        tasks: data.tasks,
        grades: data.grades,
        exams: data.exams,
        live:
          liveMinutes > 0
            ? { minutes: liveMinutes, subjectId: liveSubject, at: new Date().toISOString(), sourceId: liveId }
            : undefined,
      }),
    [data.sessions, data.tasks, data.grades, data.exams, liveMinutes, liveSubject, liveId],
  )
}

export function useGardenGrowth(sessionId: string | null): GardenGrowth | null {
  const { data } = useStore()
  return useMemo(
    () =>
      sessionId
        ? gardenGrowth({ sessions: data.sessions, tasks: data.tasks, grades: data.grades, exams: data.exams }, sessionId)
        : null,
    [sessionId, data.sessions, data.tasks, data.grades, data.exams],
  )
}

export function plantColor(plant: Plant, subjects: Map<string, Subject>): string | undefined {
  const subject = plant.subjectId ? subjects.get(plant.subjectId) : undefined
  return subject ? colorVar(subject.color) : undefined
}

function speciesName(id: SpeciesId, lower = false): string {
  const name = SPECIES_BY_ID[id].name
  return lower ? name.toLowerCase() : name
}

function dropsWord(n: number): string {
  return n === 1 ? '1 gota' : `${n.toLocaleString('es')} gotas`
}

function dropsLeft(plant: Plant): string {
  const left = PLANT_DROPS - plant.drops
  return left <= 0 ? 'En flor' : `faltan ${dropsWord(left)}`
}

// ---------------------------------------------------------------------------
// Entrada desde Estudio
// ---------------------------------------------------------------------------

export function GardenChip({
  garden,
  subjects,
  onOpen,
}: {
  garden: Garden
  subjects: Map<string, Subject>
  onOpen: () => void
}) {
  const plant = garden.current
  const { stage } = stageOf(plant.drops)
  const [pot] = usePot()
  return (
    <button
      type="button"
      style={potVars(pot)}
      onClick={() => {
        haptic()
        onOpen()
      }}
      aria-label={`Jardín: tu ${speciesName(plant.species, true)}, ${stage.name.toLowerCase()}, ${dropsLeft(plant)}`}
      className="liquid pressable rounded-[24px] h-[4.25rem] flex items-center gap-3 pl-2.5 pr-4 text-left"
    >
      <span className="relative z-[2] grid place-items-end size-12 rounded-[16px] bg-[var(--glass-tint)] overflow-hidden">
        <PlantArt species={plant.species} drops={plant.drops} color={plantColor(plant, subjects)} size={40} />
      </span>
      <span className="relative z-[2] min-w-0 flex-1">
        <span className="block text-[0.9375rem] font-semibold truncate">Tu {speciesName(plant.species, true)}</span>
        <span className="block text-[0.75rem] font-medium text-ink-3 truncate mt-0.5">
          {stage.name} · {dropsLeft(plant)}
        </span>
      </span>
      {/* Pista verde clara (la gris se perdía sobre el cristal) y un mínimo
          visible aunque aún no haya gotas. */}
      <span className="relative z-[2] w-14 h-2 rounded-full bg-[rgb(52_168_83/0.18)] overflow-hidden shrink-0">
        <span
          className="garden-meter block h-full rounded-full"
          style={{ width: `${Math.max(8, (plant.drops / PLANT_DROPS) * 100)}%` }}
        />
      </span>
    </button>
  )
}

/** En vuelo: la maceta que crece minuto a minuto. */
export function FlightPlant({ garden, subjects }: { garden: Garden; subjects: Map<string, Subject> }) {
  const plant = garden.current
  const [pot] = usePot()
  return (
    <div
      style={potVars(pot)}
      className="flex items-end gap-2"
      role="img"
      aria-label={`Tu ${speciesName(plant.species, true)}: ${dropsWord(plant.drops)} de ${PLANT_DROPS}`}
    >
      <PlantArt species={plant.species} drops={plant.drops} color={plantColor(plant, subjects)} size={44} sway />
      <span className="text-[0.6875rem] font-semibold text-ink-3 tabular-nums pb-0.5 whitespace-nowrap">
        {plant.drops}/{PLANT_DROPS}
        <Droplet className="inline size-3 ml-0.5 -mt-0.5 text-[#0a84ff]" fill="currentColor" strokeWidth={0} />
      </span>
    </div>
  )
}

/** Al aterrizar: cuánto ha crecido. */
export function LandedGrowth({ growth, subjects }: { growth: GardenGrowth; subjects: Map<string, Subject> }) {
  const { plant, before, added, bloomed, newSpecies } = growth
  const [shown, setShown] = useState(before)
  useEffect(() => {
    const t = window.setTimeout(() => setShown(plant.drops), 1300)
    return () => window.clearTimeout(t)
  }, [plant.drops])
  const [pot] = usePot()
  const bloom = bloomed.length > 0
  const name = speciesName(plant.species, true)

  return (
    <div style={potVars(pot)} className="mt-4 rounded-[20px] bg-[var(--glass-tint)] pl-2 pr-4 py-2 flex items-center gap-3">
      <span className="shrink-0 -mt-2">
        <PlantArt species={plant.species} drops={shown} color={plantColor(plant, subjects)} size={52} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem] font-semibold">
          {bloom ? `¡Tu ${name} ha florecido!` : `+${dropsWord(added)} para tu ${name}`}
        </span>
        <span className="block text-[0.8125rem] text-ink-3 mt-0.5">
          {bloom ? 'Ya está en su estantería.' : `${stageOf(plant.drops).stage.name} · ${dropsLeft(plant)}`}
        </span>
        {newSpecies.length > 0 && (
          <motion.span
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ ...spring.bouncy, delay: 1.6 }}
            className="mt-1.5 inline-flex items-center gap-1 h-6 px-2.5 rounded-full text-[0.75rem] font-semibold text-white"
            style={{ background: 'linear-gradient(180deg, #34c759, #248a3d)' }}
          >
            <Sparkles className="size-3.5" strokeWidth={2.4} />
            Nueva especie: {newSpecies.map((id) => SPECIES_BY_ID[id].name).join(', ')}
          </motion.span>
        )}
      </span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// La planta con la que se juega: tocarla, regarla, cambiarle la maceta.
// Es solo juego: el agua de verdad sale de estudiar y de completar tareas.
// ---------------------------------------------------------------------------

type Bit = { id: number; kind: 'hoja' | 'gota' | 'corazon' | 'brillo'; x: number; y: number; dx: number; rise: number; delay: number }

let bitId = 0

function PlayPlant({
  plant,
  color,
  title,
  size,
}: {
  plant: Plant
  color?: string
  title: string
  size: number
}) {
  const reduce = useReducedMotion()
  const [scope, animate] = useAnimate<HTMLButtonElement>()
  const [bits, setBits] = useState<Bit[]>([])
  const [watering, setWatering] = useState(false)
  const [touched, setTouched] = useState(false)
  const [pot, setPot] = usePot()
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms))
  }

  const burst = (kind: Bit['kind'], n: number, spread = 70, y = 40) => {
    if (reduce) return
    const fresh: Bit[] = Array.from({ length: n }, (_, i) => ({
      id: ++bitId,
      kind,
      x: 50 + (Math.random() - 0.5) * 18,
      y: y + (Math.random() - 0.5) * 10,
      dx: (Math.random() - 0.5) * spread,
      rise: 90 + Math.random() * 30,
      delay: i * 0.05,
    }))
    setBits((b) => [...b, ...fresh])
    later(() => setBits((b) => b.filter((x) => !fresh.includes(x))), 1600)
  }

  const wiggle = (strong = false) => {
    if (!scope.current) return
    animate(
      scope.current,
      strong
        ? { scale: [1, 1.08, 0.96, 1.03, 1], rotate: [0, -3, 3, -1, 0] }
        : { scale: [1, 0.95, 1.04, 1], rotate: [0, -6, 5, -2, 0] },
      { duration: strong ? 0.9 : 0.7, ease: 'easeOut' },
    )
  }

  const poke = () => {
    haptic()
    setTouched(true)
    wiggle()
    burst(plant.drops >= 40 ? 'brillo' : 'hoja', 4)
  }

  const water = () => {
    if (watering) return
    haptic()
    setTouched(true)
    setWatering(true)
    later(() => burst('gota', 7, 20, 30), 550)
    later(() => {
      haptic('success')
      wiggle(true)
      burst('corazon', 3, 60, 36)
    }, 1400)
    later(() => setWatering(false), 2000)
  }

  return (
    <div className="garden-stage relative rounded-[28px] min-h-[300px] grid place-items-center pt-6 pb-16 overflow-hidden" style={potVars(pot)}>
      <button
        ref={scope}
        type="button"
        onClick={poke}
        aria-label={`${title}. Tócala`}
        className="relative outline-none"
        style={{ transformOrigin: '50% 90%' }}
      >
        <PlantArt species={plant.species} drops={plant.drops} color={color} size={size} sway />
      </button>

      <AnimatePresence>
        {watering && !reduce && (
          <motion.div
            key="regadera"
            aria-hidden
            initial={{ opacity: 0, x: 60, y: -10, rotate: 0 }}
            animate={{ opacity: 1, x: 0, y: 0, rotate: -32, transition: { type: 'spring', visualDuration: 0.45, bounce: 0.2 } }}
            exit={{ opacity: 0, x: 40, rotate: 0, transition: { duration: 0.3 } }}
            className="absolute pointer-events-none"
            style={{ left: '55%', top: '12%', transformOrigin: '30% 70%' }}
          >
            <WateringCan />
          </motion.div>
        )}
      </AnimatePresence>

      <div aria-hidden className="absolute inset-0 pointer-events-none overflow-hidden rounded-[28px]">
        <AnimatePresence>
          {bits.map((b) => (
            <motion.span
              key={b.id}
              className="absolute"
              style={{ left: `${b.x}%`, top: `${b.y}%` }}
              initial={b.kind === 'gota' ? { opacity: 0, y: -10, x: b.dx * 0.2 } : { opacity: 0, y: 0, x: 0, scale: 0.4 }}
              animate={
                b.kind === 'gota'
                  ? { opacity: [0, 1, 1, 0], y: 100, x: b.dx * 0.3 - 8, transition: { duration: 0.75, delay: b.delay, ease: 'easeIn' } }
                  : {
                      opacity: [0, 1, 1, 0],
                      y: -b.rise,
                      x: b.dx,
                      scale: 1,
                      rotate: b.kind === 'hoja' ? b.dx * 3 : 0,
                      transition: { duration: 1.3, delay: b.delay, ease: 'easeOut' },
                    }
              }
              exit={{ opacity: 0 }}
            >
              {b.kind === 'gota' && <span className="block w-[6px] h-[10px] rounded-full bg-[#5ac8fa]" />}
              {b.kind === 'hoja' && (
                <svg width="14" height="14" viewBox="0 0 14 14">
                  <path d="M1 13 C2 5 6 1 13 1 C12 8 8 12 1 13Z" fill="#4cc35a" />
                </svg>
              )}
              {b.kind === 'brillo' && <Sparkles className="size-4 text-[#ffcc00]" fill="currentColor" strokeWidth={1.5} />}
              {b.kind === 'corazon' && <Heart className="size-4 text-[#ff375f]" fill="currentColor" strokeWidth={0} />}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>

      {!touched && (
        <p className="absolute top-3 inset-x-0 text-center text-[0.75rem] font-medium text-ink-3 pointer-events-none">
          Toca la planta
        </p>
      )}

      <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 max-[359px]:gap-1">
        <button
          type="button"
          onClick={water}
          disabled={watering}
          className="glass-btn pressable h-10 pl-3 pr-4 rounded-full flex items-center gap-1.5 max-[359px]:pl-2 max-[359px]:pr-2.5 text-[0.875rem] font-semibold text-accent disabled:opacity-60"
        >
          <Droplets className="size-[18px]" strokeWidth={2.2} />
          Mimar
        </button>
        <div role="radiogroup" aria-label="Maceta" className="hit-kids glass-btn h-10 rounded-full flex items-center gap-0.5 max-[359px]:gap-0 px-1">
          {POTS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={pot === p.id}
              aria-label={`Maceta ${p.name}`}
              onClick={() => {
                haptic()
                setPot(p.id)
                wiggle()
              }}
              className="grid place-items-center size-8 max-[359px]:w-7 rounded-full"
            >
              <span
                className={cx(
                  'block size-[20px] rounded-full transition-[box-shadow] duration-200',
                  pot === p.id ? 'shadow-[0_0_0_2px_var(--c-surface),0_0_0_4px_var(--c-accent)]' : 'shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)]',
                )}
                style={{ background: `linear-gradient(135deg, ${p.a}, ${p.c})` }}
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function WateringCan() {
  return (
    <svg width="92" height="70" viewBox="0 0 92 70" style={{ transform: 'scaleX(-1)' }}>
      <defs>
        <linearGradient id="regadera" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8fd3ff" />
          <stop offset="1" stopColor="#3a9be0" />
        </linearGradient>
      </defs>
      <path d="M52 30 L84 14 L88 20 L58 40Z" fill="#3a9be0" />
      <ellipse cx="86" cy="16" rx="5" ry="3.4" transform="rotate(-27 86 16)" fill="#2b86c9" />
      <rect x="14" y="24" width="44" height="38" rx="9" fill="url(#regadera)" />
      <path d="M22 24 C22 8 50 8 50 24" stroke="#2b86c9" strokeWidth="5" fill="none" strokeLinecap="round" />
      <rect x="18" y="29" width="5" height="26" rx="2.5" fill="#fff" opacity=".35" />
    </svg>
  )
}

// ---------------------------------------------------------------------------
// La pantalla del jardín (iPhone e iPad)
// ---------------------------------------------------------------------------

const DAY = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' })

function relative(at: string): string {
  const d = new Date(at)
  const today = new Date()
  const days = Math.round(
    (new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() -
      new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
      86_400_000,
  )
  if (days === 0) return 'Hoy'
  if (days === 1) return 'Ayer'
  return DAY.format(d)
}

/** Una estantería: 6 huecos con lo que hay, la que crece y los vacíos. */
function Shelf({
  garden,
  shelf,
  subjects,
  compact = false,
  onPick,
  picked,
}: {
  garden: Garden
  shelf: number
  subjects: Map<string, Subject>
  compact?: boolean
  onPick?: (p: Plant) => void
  picked?: number | null
}) {
  const wide = typeof window !== 'undefined' && window.innerWidth >= 820
  const size = compact ? (wide ? 48 : 40) : wide ? 72 : 54
  const slots = Array.from({ length: SHELF_SIZE }, (_, slot) => {
    const index = shelf * SHELF_SIZE + slot
    return garden.plants[index] ?? (garden.current.index === index ? garden.current : undefined)
  })
  return (
    <div className="garden-plank relative">
      <ul className="grid grid-cols-6 items-end">
        {slots.map((p, slot) => {
          const growing = p && !p.completedAt
          const subject = p?.subjectId ? subjects.get(p.subjectId) : undefined
          return (
            <li key={slot} className="grid place-items-end justify-center">
              {p ? (
                <button
                  type="button"
                  disabled={!onPick || growing}
                  onClick={() => onPick?.(p)}
                  aria-label={
                    growing
                      ? `Creciendo: ${SPECIES_BY_ID[p.species].name}, ${dropsWord(p.drops)} de ${PLANT_DROPS}`
                      : `${SPECIES_BY_ID[p.species].name}${subject ? `, ${subject.name}` : ''}, ${DAY.format(new Date(p.completedAt!))}`
                  }
                  className={cx(
                    'relative rounded-[14px] px-0.5 pt-1 transition-colors',
                    onPick && !growing && 'pressable',
                    picked === p.index && 'bg-[var(--glass-tint)]',
                  )}
                >
                  <PlantArt species={p.species} drops={p.drops} color={plantColor(p, subjects)} size={size} />
                  {growing && (
                    <span className="absolute -top-1 left-1/2 -translate-x-1/2 h-4 px-1.5 rounded-full bg-[#34a853] text-white text-[0.5625rem] font-bold grid place-items-center tabular-nums">
                      {Math.round((p.drops / PLANT_DROPS) * 100)}%
                    </span>
                  )}
                </button>
              ) : (
                // Hueco libre: una maceta de terracota vacía, no un fantasma blanco.
                <span aria-hidden className="garden-empty-pot block">
                  <PlantArt species={speciesFor(shelf, slot)} drops={0} size={size} empty />
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function GardenScreen({ subjects }: { subjects: Map<string, Subject> }) {
  const garden = useGarden()
  const plant = garden.current
  const { stage } = stageOf(plant.drops)
  const shelf = plant.shelf
  const placed = garden.plants.filter((p) => p.shelf === shelf).length
  const nextSpecies = SPECIES.find((s) => !garden.unlocked.includes(s.id))
  const [picked, setPicked] = useState<number | null>(null)
  const pickedPlant = picked !== null ? garden.plants.find((p) => p.index === picked) : undefined
  const [pot] = usePot()
  const fullShelves = Array.from({ length: shelf }, (_, i) => shelf - 1 - i)
  const recent = garden.waterings.slice(0, 6)
  // Lo regado hoy: el pequeño premio del día, sin rachas ni deudas.
  const todayKey = new Date().toDateString()
  const today = garden.waterings.reduce((sum, w) => (new Date(w.at).toDateString() === todayKey ? sum + w.drops : sum), 0)
  const coarseWide = typeof window !== 'undefined' && window.innerWidth >= 820

  return (
    <div className="grid gap-4 min-[820px]:grid-cols-[minmax(0,380px)_minmax(0,1fr)] items-start" style={potVars(pot)}>
      {/* La planta de ahora. */}
      <section className="card p-4 sm:p-5 min-[820px]:sticky min-[820px]:top-[5rem]">
        <div className="px-1">
          <p className="eyebrow">{shelfName(shelf)} · creciendo ahora</p>
          <h2 className="display text-[1.75rem] leading-[1.08] mt-0.5 tracking-[-0.018em]">Tu {speciesName(plant.species, true)}</h2>
          <p className="text-[0.875rem] text-ink-3 mt-0.5">
            {stage.name}
            {plant.subjectId && subjects.get(plant.subjectId) ? ` · ${subjects.get(plant.subjectId)!.name}` : ''}
          </p>
        </div>

        <div className="mt-3">
          <PlayPlant
            plant={plant}
            color={plantColor(plant, subjects)}
            title={`${SPECIES_BY_ID[plant.species].name}, ${stage.name.toLowerCase()}`}
            size={coarseWide ? 200 : 170}
          />
        </div>

        <div className="mt-4 px-1">
          <div className="flex items-baseline justify-between text-[0.875rem]">
            <span className="font-semibold tabular-nums flex items-center gap-1">
              <Droplet className="size-3.5 text-[#0a84ff]" fill="currentColor" strokeWidth={0} />
              {plant.drops} de {PLANT_DROPS} gotas
            </span>
            <span className="text-ink-3">
              {today > 0 && (
                <span className="font-semibold text-accent tabular-nums">Hoy +{today}</span>
              )}
              {today > 0 && ' · '}
              {dropsLeft(plant)}
            </span>
          </div>
          <div className="mt-2 h-2 rounded-full bg-fill overflow-hidden">
            <div className="garden-meter h-full rounded-full" style={{ width: `${(plant.drops / PLANT_DROPS) * 100}%` }} />
          </div>
          <ul className="mt-3 grid grid-cols-3 gap-2 text-center">
            <li className="rounded-[16px] bg-fill px-2 py-2.5">
              <Plane className="size-4 mx-auto text-ink-2" strokeWidth={2.2} />
              <p className="text-[0.6875rem] text-ink-3 mt-1 leading-tight">1 min de estudio<br /><b className="text-ink-2">1 gota</b></p>
            </li>
            <li className="rounded-[16px] bg-fill px-2 py-2.5">
              <CircleCheck className="size-4 mx-auto text-ink-2" strokeWidth={2.2} />
              <p className="text-[0.6875rem] text-ink-3 mt-1 leading-tight">Tarea hecha<br /><b className="text-ink-2">{TASK_DROPS} gotas</b></p>
            </li>
            <li className="rounded-[16px] bg-fill px-2 py-2.5">
              <Sparkles className="size-4 mx-auto text-[#e0a100]" strokeWidth={2.2} />
              <p className="text-[0.6875rem] text-ink-3 mt-1 leading-tight">Examen de 9+<br /><b className="text-ink-2">flor dorada</b></p>
            </li>
          </ul>
        </div>
      </section>

      <div className="flex flex-col gap-4 min-w-0">
        {/* La estantería de ahora. */}
        <section className="card p-4 sm:p-5">
          <div className="flex items-baseline justify-between gap-3 px-1">
            <h3 className="text-[1.0625rem] font-semibold tracking-[-0.012em]">{shelfName(shelf)}</h3>
            <span className="text-[0.8125rem] text-ink-3 tabular-nums">
              {placed} de {SHELF_SIZE}
            </span>
          </div>
          <div className="mt-3">
            <Shelf garden={garden} shelf={shelf} subjects={subjects} onPick={(p) => setPicked(picked === p.index ? null : p.index)} picked={picked} />
          </div>
          <AnimatePresence initial={false}>
            {pickedPlant && pickedPlant.shelf === shelf && <PickedLine plant={pickedPlant} subjects={subjects} />}
          </AnimatePresence>
          {nextSpecies && (
            <div className="mt-3 flex items-center gap-3 rounded-[18px] bg-fill px-3 py-2.5">
              <PlantArt species={nextSpecies.id} drops={PLANT_DROPS} size={30} silhouette />
              <p className="text-[0.8125rem] text-ink-2 leading-snug">
                Cuando llenes esta estantería, llegará una especie nueva:{' '}
                <b className="text-ink">{nextSpecies.name.toLowerCase()}</b>.
              </p>
            </div>
          )}
        </section>

        {/* Vitrina de flores doradas. */}
        <section className="card p-4 sm:p-5">
          <div className="flex items-baseline justify-between gap-3 px-1">
            <h3 className="text-[1.0625rem] font-semibold tracking-[-0.012em]">Vitrina</h3>
            <span className="text-[0.8125rem] text-ink-3 tabular-nums">{garden.golds.length}</span>
          </div>
          {garden.golds.length === 0 ? (
            <div className="mt-2 flex items-center gap-3 px-1">
              <span className="opacity-60 shrink-0">
                <GoldFlowerArt size={44} />
              </span>
              <p className="text-[0.8125rem] text-ink-3 leading-snug">
                Saca un 9 o más en un examen y aquí aparecerá una rosa dorada.
              </p>
            </div>
          ) : (
            <ul className="mt-2 flex gap-3 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
              {[...garden.golds].reverse().map((g) => {
                const subject = subjects.get(g.subjectId)
                return (
                  <li key={g.gradeId} className="shrink-0 w-[92px] text-center">
                    <GoldFlowerArt size={72} title={`Rosa dorada: ${g.score.toLocaleString('es', { maximumFractionDigits: 1 })} en ${subject?.name ?? g.name}`} />
                    <p className="text-[0.8125rem] font-semibold mt-1 tabular-nums">{g.score.toLocaleString('es', { maximumFractionDigits: 1 })}</p>
                    <p className="text-[0.6875rem] text-ink-3 truncate">{subject?.shortName || subject?.name || g.name}</p>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* De dónde vino el agua. */}
        <section className="card p-4 sm:p-5">
          <h3 className="text-[1.0625rem] font-semibold tracking-[-0.012em] px-1">Últimas gotas</h3>
          {recent.length === 0 ? (
            <p className="text-[0.8125rem] text-ink-3 mt-1.5 px-1">
              Estudia en Estudio o completa una tarea y verás aquí el agua que recibe tu planta.
            </p>
          ) : (
            <ul className="mt-2 flex flex-col">
              {recent.map((w) => {
                const subject = w.subjectId ? subjects.get(w.subjectId) : undefined
                return (
                  <li key={`${w.kind}-${w.sourceId}`} className="flex items-center gap-3 py-2 px-1 border-b border-line last:border-0">
                    <span
                      className="grid place-items-center size-8 rounded-full shrink-0"
                      style={{ background: subject ? `color-mix(in srgb, ${colorVar(subject.color)} 16%, transparent)` : 'var(--c-fill)' }}
                    >
                      {w.kind === 'estudio' ? (
                        <Plane className="size-4" style={{ color: subject ? colorVar(subject.color) : undefined }} strokeWidth={2.2} />
                      ) : (
                        <CircleCheck className="size-4" style={{ color: subject ? colorVar(subject.color) : undefined }} strokeWidth={2.2} />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[0.875rem] font-medium truncate">
                        {w.kind === 'estudio' ? `Estudio${subject ? ` · ${subject.name}` : ''}` : w.title}
                      </span>
                      <span className="block text-[0.75rem] text-ink-3">{relative(w.at)}</span>
                    </span>
                    <span className="text-[0.875rem] font-semibold text-[#0a84ff] tabular-nums flex items-center gap-0.5 shrink-0">
                      +{w.drops}
                      <Droplet className="size-3" fill="currentColor" strokeWidth={0} />
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* Estanterías ya llenas y la colección. */}
        {fullShelves.length > 0 && (
          <section className="card p-4 sm:p-5">
            <h3 className="text-[1.0625rem] font-semibold tracking-[-0.012em] px-1">Estanterías llenas</h3>
            <div className="mt-3 flex flex-col gap-4">
              {fullShelves.map((s) => (
                <div key={s}>
                  <p className="text-[0.8125rem] font-semibold text-ink-2 px-1 mb-1">{shelfName(s)}</p>
                  <Shelf garden={garden} shelf={s} subjects={subjects} compact />
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="card p-4 sm:p-5">
          <div className="flex items-baseline justify-between gap-3 px-1">
            <h3 className="text-[1.0625rem] font-semibold tracking-[-0.012em]">Especies</h3>
            <span className="text-[0.8125rem] text-ink-3 tabular-nums">
              {garden.unlocked.length} de {SPECIES.length}
            </span>
          </div>
          <ul className="mt-3 grid grid-cols-4 gap-2">
            {SPECIES.map((sp, i) => {
              const has = garden.unlocked.includes(sp.id)
              return (
                <li key={sp.id} className="rounded-[18px] bg-fill pt-2 pb-2 px-1 flex flex-col items-center text-center">
                  <PlantArt species={sp.id} drops={PLANT_DROPS} size={44} silhouette={!has} />
                  <span className={cx('text-[0.75rem] font-semibold mt-1', !has && 'text-ink-3')}>{sp.name}</span>
                  {!has && <span className="text-[0.625rem] text-ink-3 leading-tight">{shelfName(i - 1)}</span>}
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </div>
  )
}

function PickedLine({ plant, subjects }: { plant: Plant; subjects: Map<string, Subject> }) {
  const subject = plant.subjectId ? subjects.get(plant.subjectId) : undefined
  return (
    <motion.p
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={spring.snappy}
      className="text-[0.8125rem] text-ink-2 overflow-hidden px-1"
    >
      <span className="block pt-2">
        <span className="font-semibold text-ink">{SPECIES_BY_ID[plant.species].name}</span>
        {' · '}
        {subject?.name ?? 'Sin asignatura'}
        {' · floreció el '}
        {DAY.format(new Date(plant.completedAt!))}
      </span>
    </motion.p>
  )
}
