import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type React from 'react'
import { AnimatePresence, m as motion, useAnimate, useReducedMotion } from 'motion/react'
import { Droplets, Heart, Sparkles, X } from 'lucide-react'

import {
  PLANT_MINUTES,
  SPECIES,
  SPECIES_BY_ID,
  growGarden,
  nextUnlock,
  stageOf,
  type Garden,
  type GardenGrowth,
  type Plant,
  type SpeciesId,
} from '@/domain/garden'
import { formatFlightTime, focusedMinutes } from '@/domain/flights'
import { colorVar } from '@/domain/palette'
import type { FocusSession, Subject } from '@/domain/types'
import { haptic, spring } from '@/ui/motion'
import { IconButton, cx } from '@/ui/primitives'
import { PlantArt } from './PlantArt'
import './garden.css'

// ---------------------------------------------------------------------------
// Datos
// ---------------------------------------------------------------------------

/**
 * Lo único que se guarda del jardín, y solo en este dispositivo: qué especies
 * ya se han visto, para marcar las nuevas. Si se borra, no se pierde nada.
 */
const SEEN_KEY = 'org-bach:jardin'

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

interface GardenLocal {
  seen: SpeciesId[] | null
  pot: PotStyle
}

function readLocal(): GardenLocal {
  try {
    const raw = window.localStorage.getItem(SEEN_KEY)
    if (!raw) return { seen: null, pot: 'arena' }
    const parsed = JSON.parse(raw) as { seen?: unknown; pot?: unknown }
    const seen = Array.isArray(parsed.seen)
      ? (parsed.seen.filter((id) => typeof id === 'string' && id in SPECIES_BY_ID) as SpeciesId[])
      : null
    const pot = POTS.some((p) => p.id === parsed.pot) ? (parsed.pot as PotStyle) : 'arena'
    return { seen, pot }
  } catch {
    return { seen: null, pot: 'arena' }
  }
}

function writeLocal(patch: Partial<GardenLocal>): void {
  try {
    const next = { ...readLocal(), ...patch }
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(next))
  } catch {
    // Sin almacenamiento: dura lo que la sesión.
  }
  potListeners.forEach((fn) => fn())
}

const potListeners = new Set<() => void>()

/** La maceta elegida (de este dispositivo). */
export function usePot(): [PotStyle, (pot: PotStyle) => void] {
  const pot = useSyncExternalStore(
    (fn) => {
      potListeners.add(fn)
      return () => potListeners.delete(fn)
    },
    () => readLocal().pot,
    () => 'arena' as PotStyle,
  )
  return [pot, (next) => writeLocal({ pot: next })]
}

/** El jardín de estos vuelos; con un vuelo en el aire, crece en directo. */
export function useGarden(sessions: FocusSession[], active?: FocusSession, now?: number): Garden {
  const closed = useMemo(() => growGarden(sessions), [sessions])
  const liveMinutes = active && now ? focusedMinutes(active, now) : 0
  const liveSubject = active?.subjectId
  return useMemo(
    () =>
      liveMinutes > 0
        ? growGarden(sessions, { minutes: liveMinutes, subjectId: liveSubject, at: new Date(now ?? 0).toISOString() })
        : closed,
    // `now` cambia cada segundo; la planta, solo cuando cambia el minuto.
    [closed, sessions, liveMinutes, liveSubject],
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

function minutesLeft(plant: Plant): string {
  const left = PLANT_MINUTES - plant.minutes
  return left <= 0 ? 'En flor' : `faltan ${formatFlightTime(left)}`
}

function hours(minutes: number): { value: string; unit: string } {
  if (minutes < 60) return { value: String(minutes), unit: 'min' }
  const h = minutes / 60
  return { value: h < 10 ? h.toFixed(1).replace('.', ',').replace(',0', '') : String(Math.round(h)), unit: 'h' }
}

// ---------------------------------------------------------------------------
// Entrada de Estudio: la planta que crece ahora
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
  const { stage } = stageOf(plant.minutes)
  const [pot] = usePot()
  return (
    <button
      style={potVars(pot)}
      type="button"
      onClick={() => {
        haptic()
        onOpen()
      }}
      aria-label={`Jardín: tu ${speciesName(plant.species, true)}, ${stage.name.toLowerCase()}, ${minutesLeft(plant)} para florecer`}
      className="liquid pressable rounded-[24px] h-[4.25rem] flex items-center gap-3 pl-2.5 pr-4 text-left"
    >
      <span className="relative z-[2] grid place-items-end size-12 rounded-[16px] bg-[var(--glass-tint)] overflow-hidden">
        <PlantArt species={plant.species} minutes={plant.minutes} color={plantColor(plant, subjects)} size={40} />
      </span>
      <span className="relative z-[2] min-w-0 flex-1">
        <span className="block text-[0.9375rem] font-semibold truncate">Tu {speciesName(plant.species, true)}</span>
        <span className="block text-[0.75rem] font-medium text-ink-3 truncate mt-0.5">
          {stage.name} · {minutesLeft(plant)}
        </span>
      </span>
      <span className="relative z-[2] w-14 h-1.5 rounded-full bg-[var(--glass-tint)] overflow-hidden shrink-0">
        <span className="garden-meter block h-full rounded-full" style={{ width: `${(plant.minutes / PLANT_MINUTES) * 100}%` }} />
      </span>
    </button>
  )
}

// ---------------------------------------------------------------------------
// En vuelo: la maceta que crece minuto a minuto
// ---------------------------------------------------------------------------

export function FlightPlant({ garden, subjects }: { garden: Garden; subjects: Map<string, Subject> }) {
  const plant = garden.current
  const pct = Math.round((plant.minutes / PLANT_MINUTES) * 100)
  const [pot] = usePot()
  return (
    <div
      style={potVars(pot)}
      className="flex items-end gap-2"
      role="img"
      aria-label={`Tu ${speciesName(plant.species, true)} va al ${pct} %`}
    >
      <PlantArt species={plant.species} minutes={plant.minutes} color={plantColor(plant, subjects)} size={44} sway />
      <span className="text-[0.6875rem] font-semibold text-ink-3 tabular-nums pb-0.5">{pct} %</span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Al aterrizar: cuánto ha crecido
// ---------------------------------------------------------------------------

export function LandedGrowth({ growth, subjects }: { growth: GardenGrowth; subjects: Map<string, Subject> }) {
  const { plant, before, bloomed, newSpecies } = growth
  // La planta empieza como estaba y crece delante: un instante después de
  // aparecer la tarjeta, para que se vea el cambio.
  const [shown, setShown] = useState(before)
  useEffect(() => {
    const t = window.setTimeout(() => setShown(plant.minutes), 1300)
    return () => window.clearTimeout(t)
  }, [plant.minutes])

  const added = plant.minutes - before
  const bloom = bloomed.length > 0
  const name = speciesName(plant.species, true)
  const stage = stageOf(plant.minutes).stage
  const unlocked = newSpecies.map((id) => SPECIES_BY_ID[id].name)

  const [pot] = usePot()
  return (
    <div style={potVars(pot)} className="mt-4 rounded-[20px] bg-[var(--glass-tint)] pl-2 pr-4 py-2 flex items-center gap-3">
      <span className="shrink-0 -mt-2">
        <PlantArt species={plant.species} minutes={shown} color={plantColor(plant, subjects)} size={52} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem] font-semibold">
          {bloom ? `¡Tu ${name} ha florecido!` : `Tu ${name} ha crecido`}
        </span>
        <span className="block text-[0.8125rem] text-ink-3 mt-0.5">
          {bloom
            ? `Pasa a tu invernadero${bloomed.length > 1 ? ` con ${bloomed.length - 1} más` : ''}.`
            : `+${formatFlightTime(added)} · ${stage.name.toLowerCase()}, ${minutesLeft(plant)}`}
        </span>
        {unlocked.length > 0 && (
          <motion.span
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ ...spring.bouncy, delay: 1.6 }}
            className="mt-1.5 inline-flex items-center gap-1 h-6 px-2.5 rounded-full text-[0.75rem] font-semibold text-white"
            style={{ background: 'linear-gradient(180deg, #34c759, #248a3d)' }}
          >
            <Sparkles className="size-3.5" strokeWidth={2.4} />
            Nueva especie: {unlocked.join(', ')}
          </motion.span>
        )}
      </span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// El jardín
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// La planta con la que se juega: tocarla, regarla, cambiarle la maceta.
// Solo es juego: no cambia lo que crece ni pide nada a cambio.
// ---------------------------------------------------------------------------

type Bit = { id: number; kind: 'hoja' | 'gota' | 'corazon' | 'brillo'; x: number; y: number; dx: number; delay: number }

let bitId = 0

function PlayPlant({
  plant,
  color,
  title,
  pot,
  onPot,
}: {
  plant: Plant
  color?: string
  title: string
  pot: PotStyle
  onPot: (pot: PotStyle) => void
}) {
  const reduce = useReducedMotion()
  const [scope, animate] = useAnimate<HTMLButtonElement>()
  const [bits, setBits] = useState<Bit[]>([])
  const [watering, setWatering] = useState(false)
  const [touched, setTouched] = useState(false)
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
    burst(plant.minutes >= 60 ? 'brillo' : 'hoja', 4)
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
    <div className="garden-stage relative flex-1 min-h-[230px] rounded-[28px] mt-4 grid place-items-center">
      <button
        ref={scope}
        type="button"
        onClick={poke}
        aria-label={`${title}. Tócala`}
        className="relative outline-none"
        style={{ transformOrigin: '50% 90%' }}
      >
        <PlantArt species={plant.species} minutes={plant.minutes} color={color} size={220} sway />
      </button>

      {/* Regadera. */}
      <AnimatePresence>
        {watering && !reduce && (
          <motion.div
            key="regadera"
            aria-hidden
            initial={{ opacity: 0, x: 60, y: -10, rotate: 0 }}
            animate={{ opacity: 1, x: 0, y: 0, rotate: -32, transition: { type: 'spring', visualDuration: 0.45, bounce: 0.2 } }}
            exit={{ opacity: 0, x: 40, rotate: 0, transition: { duration: 0.3 } }}
            className="absolute pointer-events-none"
            style={{ left: '55%', top: '17%', transformOrigin: '30% 70%' }}
          >
            <WateringCan />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hojas, gotas y corazones que salen de la planta. */}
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
                      y: -90 - Math.random() * 30,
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

      <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={water}
          disabled={watering}
          className="glass-btn pressable h-10 pl-3 pr-4 rounded-full flex items-center gap-1.5 text-[0.875rem] font-semibold text-[#0a84ff] disabled:opacity-60"
        >
          <Droplets className="size-[18px]" strokeWidth={2.2} />
          Regar
        </button>
        <div role="radiogroup" aria-label="Maceta" className="glass-btn h-10 rounded-full flex items-center gap-1 px-1.5">
          {POTS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={pot === p.id}
              aria-label={`Maceta ${p.name}`}
              onClick={() => {
                haptic()
                onPot(p.id)
                wiggle()
              }}
              className="grid place-items-center size-8 rounded-full"
            >
              <span
                className={cx(
                  'block size-[22px] rounded-full transition-[box-shadow] duration-200',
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

function Figure({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <div className="rounded-[18px] bg-[var(--glass-tint)] px-3.5 py-3 min-w-0">
      <p className="numeral text-[1.375rem] truncate">
        {value}
        {unit && <span className="text-[0.8125rem] font-semibold text-ink-3 ml-0.5">{unit}</span>}
      </p>
      <p className="text-[0.75rem] font-medium text-ink-3 mt-1">{label}</p>
    </div>
  )
}

const MONTH = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' })
const DAY = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' })

export function GardenSheet({
  garden,
  subjects,
  onClose,
}: {
  garden: Garden
  subjects: Map<string, Subject>
  onClose: () => void
}) {
  const plant = garden.current
  const { stage } = stageOf(plant.minutes)
  const next = nextUnlock(garden)
  const studied = hours(garden.totalMinutes)
  const [picked, setPicked] = useState<number | null>(null)

  // Especies nuevas desde la última visita. La primera vez, ninguna: todo
  // lo que ya hay se da por visto.
  const [fresh] = useState<Set<SpeciesId>>(() => {
    const { seen } = readLocal()
    return new Set(seen ? garden.unlocked.filter((id) => !seen.includes(id)) : [])
  })
  useEffect(() => writeLocal({ seen: garden.unlocked }), [garden.unlocked])
  const [pot, setPot] = usePot()

  const months = useMemo(() => {
    const out: { key: string; label: string; plants: Plant[] }[] = []
    for (const p of [...garden.plants].reverse()) {
      const date = new Date(p.completedAt!)
      const key = `${date.getFullYear()}-${date.getMonth()}`
      const label = MONTH.format(date)
      const last = out[out.length - 1]
      if (last?.key === key) last.plants.push(p)
      else out.push({ key, label: label[0].toUpperCase() + label.slice(1), plants: [p] })
    }
    return out
  }, [garden.plants])

  const pickedPlant = picked !== null ? garden.plants.find((p) => p.index === picked) : undefined

  return (
    <motion.div
      initial={{ opacity: 0, y: 24, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 16, transition: { duration: 0.18 } }}
      transition={spring.smooth}
      role="dialog"
      aria-label="Jardín"
      className={cx(
        'absolute z-30 left-1/2 -translate-x-1/2 w-[min(1060px,calc(100vw-2rem))]',
        'top-[max(1rem,var(--app-top))] bottom-[max(1rem,env(safe-area-inset-bottom))]',
      )}
    >
      <div className="liquid liquid-thick h-full rounded-[32px] overflow-hidden" style={potVars(pot)}>
        <div className="relative z-[2] h-full grid min-[820px]:grid-cols-[minmax(0,400px)_minmax(0,1fr)] max-[819px]:overflow-y-auto">
          {/* La planta de ahora. */}
          <section className="flex flex-col min-h-0 px-6 pt-6 pb-6 min-[820px]:border-r border-[var(--glass-edge)]">
            <p className="eyebrow">Jardín · creciendo ahora</p>
            <h2 className="display text-[2rem] leading-[1.05] mt-0.5 tracking-[-0.018em]">Tu {speciesName(plant.species, true)}</h2>
            <p className="text-[0.9375rem] text-ink-3 mt-1">
              {stage.name}
              {plant.subjectId && subjects.get(plant.subjectId) ? ` · ${subjects.get(plant.subjectId)!.name}` : ''}
            </p>

            <PlayPlant
              plant={plant}
              color={plantColor(plant, subjects)}
              title={`${SPECIES_BY_ID[plant.species].name}, ${stage.name.toLowerCase()}`}
              pot={pot}
              onPot={setPot}
            />

            <div className="mt-4">
              <div className="flex items-baseline justify-between text-[0.875rem]">
                <span className="font-semibold">{formatFlightTime(plant.minutes)} de {formatFlightTime(PLANT_MINUTES)}</span>
                <span className="text-ink-3">{minutesLeft(plant)} para florecer</span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-[var(--glass-tint)] overflow-hidden">
                <div className="garden-meter h-full rounded-full" style={{ width: `${(plant.minutes / PLANT_MINUTES) * 100}%` }} />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 mt-4">
              <Figure value={String(garden.plants.length)} label="En flor" />
              <Figure value={`${garden.unlocked.length}`} unit={`/${SPECIES.length}`} label="Especies" />
              <Figure value={studied.value} unit={studied.unit} label="Estudiado" />
            </div>
          </section>

          {/* Colección e invernadero. */}
          <section className="min-h-0 min-[820px]:overflow-y-auto no-scrollbar px-6 pt-5 pb-6">
            <div className="flex items-center justify-between">
              <p className="eyebrow">Colección</p>
              <IconButton label="Cerrar jardín" size="sm" onClick={onClose}>
                <X className="size-5" strokeWidth={2.4} />
              </IconButton>
            </div>

            {next && (
              <p className="text-[0.875rem] text-ink-2 mt-1">
                Próxima especie: <span className="font-semibold text-ink">{next.species.name}</span> · {next.remaining}
              </p>
            )}

            <ul className="grid grid-cols-4 gap-2 mt-3">
              {SPECIES.map((sp) => {
                const has = garden.unlocked.includes(sp.id)
                return (
                  <li
                    key={sp.id}
                    className="relative rounded-[20px] bg-[var(--glass-tint)] pt-2 pb-2.5 px-2 flex flex-col items-center text-center"
                  >
                    {fresh.has(sp.id) && (
                      <span className="absolute top-2 right-2 h-5 px-2 rounded-full bg-[#34c759] text-white text-[0.625rem] font-bold uppercase tracking-wide grid place-items-center">
                        Nueva
                      </span>
                    )}
                    <PlantArt species={sp.id} minutes={PLANT_MINUTES} size={58} silhouette={!has} />
                    <span className={cx('text-[0.8125rem] font-semibold mt-1', !has && 'text-ink-3')}>{sp.name}</span>
                    <span className="text-[0.6875rem] text-ink-3 leading-tight mt-0.5 min-h-[1.75em]">
                      {has ? 'Desbloqueada' : sp.hint}
                    </span>
                  </li>
                )
              })}
            </ul>

            <div className="flex items-baseline justify-between mt-6">
              <p className="eyebrow">Invernadero</p>
              <p className="text-[0.75rem] text-ink-3">Una planta cada {formatFlightTime(PLANT_MINUTES)} de estudio</p>
            </div>

            {months.length === 0 ? (
              <div className="mt-3 rounded-[20px] bg-[var(--glass-tint)] px-5 py-6 text-center">
                <p className="text-[0.9375rem] font-semibold">Aún no ha florecido ninguna</p>
                <p className="text-[0.8125rem] text-ink-3 mt-1">
                  Cuando tu {speciesName(plant.species, true)} llegue a {formatFlightTime(PLANT_MINUTES)}, vivirá aquí.
                </p>
              </div>
            ) : (
              months.map((month) => (
                <div key={month.key} className="mt-3">
                  <p className="text-[0.8125rem] font-semibold text-ink-2 mb-1">
                    {month.label} <span className="text-ink-3 font-medium">· {month.plants.length}</span>
                  </p>
                  <ul className="garden-shelf flex flex-wrap gap-x-1 gap-y-2 pb-1">
                    {month.plants.map((p) => {
                      const subject = p.subjectId ? subjects.get(p.subjectId) : undefined
                      const label = `${SPECIES_BY_ID[p.species].name}${subject ? `, ${subject.name}` : ''}, ${DAY.format(new Date(p.completedAt!))}`
                      return (
                        <li key={p.index}>
                          <button
                            type="button"
                            aria-label={label}
                            aria-pressed={picked === p.index}
                            onClick={() => setPicked(picked === p.index ? null : p.index)}
                            className={cx(
                              'pressable rounded-[14px] px-1 pt-1 transition-colors',
                              picked === p.index && 'bg-[var(--glass-tint)]',
                            )}
                          >
                            <PlantArt species={p.species} minutes={p.minutes} color={plantColor(p, subjects)} size={52} />
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  <AnimatePresence initial={false}>
                    {pickedPlant && month.plants.includes(pickedPlant) && (
                      <motion.p
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={spring.snappy}
                        className="text-[0.8125rem] text-ink-2 overflow-hidden"
                      >
                        <span className="block pt-1.5">
                          <span className="font-semibold text-ink">{SPECIES_BY_ID[pickedPlant.species].name}</span>
                          {' · '}
                          {pickedPlant.subjectId && subjects.get(pickedPlant.subjectId)
                            ? subjects.get(pickedPlant.subjectId)!.name
                            : 'Estudio libre'}
                          {' · floreció el '}
                          {DAY.format(new Date(pickedPlant.completedAt!))}
                        </span>
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>
              ))
            )}
          </section>
        </div>
      </div>
    </motion.div>
  )
}
