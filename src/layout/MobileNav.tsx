import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, m as motion } from 'motion/react'
import { ChevronRight, LayoutGrid, Plus } from 'lucide-react'

import { hrefFor, type RouteId } from '@/router'
import { exitFast, haptic, scrollBehavior, spring, useMediaQuery } from '@/ui/motion'
import { cx } from '@/ui/primitives'
import { Modal } from '@/ui/Modal'
import { AssistantIcon, CREATE_ITEMS, useChrome } from './chrome'
import { primeKeyboard } from '@/ui/keyboardPrimer'
import { MOBILE_PRIMARY, NAV_ITEMS, NAV_TINTS, tintFill, type NavItem } from './navigation'

interface MobileNavProps {
  current: RouteId
  badges: Partial<Record<RouteId, number>>
}

interface Tab {
  id: RouteId | 'mas'
  label: string
  icon: NavItem['icon']
}

/** Un hueco de la barra: una pestaña o el «+», que va en el centro. */
type Slot = { kind: 'tab'; tab: Tab; index: number } | { kind: 'create' }

/** Secciones de la hoja «Más». Ajustes no está: se abre desde el avatar. */
const MORE_ITEMS = NAV_ITEMS.filter((i) => !MOBILE_PRIMARY.includes(i.id) && i.id !== 'ajustes')
/** En el iPad en vertical caben todas: no hace falta «Más». */
const ALL_ITEMS = NAV_ITEMS.filter((i) => i.id !== 'ajustes')

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Barra de pestañas: UNA cápsula de cristal que ocupa todo el ancho, con el
 * «+» integrado en el centro (Inicio · Tareas · + · Agenda · Más). El «+»
 * queda bajo el pulgar en las dos manos y la barra se lee como una pieza.
 *
 * La pestaña activa la marca una lente (Liquid Glass):
 * - En reposo es una cápsula tenue detrás de la pestaña activa.
 * - Al tocar, se eleva donde está, viaja a la pestaña tocada estirada en la
 *   dirección del movimiento y amplía lo que tiene debajo con un borde
 *   irisado (una copia de la barra, ampliada y con dispersión de color).
 * - Se arrastra 1:1 con el dedo, se estira con la velocidad, da un toque
 *   háptico al pasar por cada pestaña y, al soltar, se posa con un muelle.
 *
 * Fluidez: durante el gesto React NO se vuelve a pintar. La lente se mueve
 * con variables CSS (--lx, --sx) escritas una vez por fotograma, y solo se
 * animan `translate` y `scale`, que compone la GPU. La lente no desenfoca lo
 * de debajo (eso la volvía turbia): es una ventana con una copia nítida.
 *
 * Accesibilidad: son enlaces reales con `aria-current`; con teclado se navega
 * con Tab e Intro. La lente y su copia son decorativas (`aria-hidden`). Con
 * «reducir movimiento» la lente salta sin animarse; con «reducir
 * transparencia», el cristal es opaco.
 */
export function MobileNav({ current, badges }: MobileNavProps) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const wide = useMediaQuery('(min-width: 700px)')

  const tabs: Tab[] = wide
    ? ALL_ITEMS.map((item) => ({ id: item.id, label: item.label, icon: item.icon }))
    : [
        ...MOBILE_PRIMARY.map((id) => {
          const item = NAV_ITEMS.find((i) => i.id === id)!
          return { id: item.id, label: item.label, icon: item.icon }
        }),
        { id: 'mas', label: 'Más', icon: LayoutGrid },
      ]
  // El «+» en el centro: con 4 pestañas, dos a cada lado.
  const half = Math.ceil(tabs.length / 2)
  const slots: Slot[] = [
    ...tabs.slice(0, half).map((tab, index): Slot => ({ kind: 'tab', tab, index })),
    { kind: 'create' },
    ...tabs.slice(half).map((tab, i): Slot => ({ kind: 'tab', tab, index: half + i })),
  ]

  // Una sección que no está en la barra se marca en «Más» (salvo Ajustes,
  // que tiene su propio acceso y no marca ninguna pestaña).
  const ownIndex = tabs.findIndex((t) => t.id === current)
  const restIndex = ownIndex >= 0 ? ownIndex : current === 'ajustes' || wide ? -1 : tabs.length - 1

  const bar = useRef<HTMLElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const gesture = useRef<{
    id: number
    startX: number
    moved: boolean
    x: number
    v: number
    t: number
    over: number
    down: number
  } | null>(null)
  /** El último gesto ya navegó: el `click` que lo sigue no debe repetir. */
  const swallowClick = useRef(false)
  const frame = useRef(0)
  const timers = useRef<number[]>([])
  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms))
  }
  const clearTimers = () => {
    timers.current.forEach(clearTimeout)
    timers.current = []
  }

  const tabEls = () =>
    Array.from(bar.current?.querySelectorAll<HTMLElement>(':scope > [data-tab]') ?? [])
  const place = (x: number, stretch = 0, width?: number) => {
    const el = bar.current
    if (!el) return
    el.style.setProperty('--lx', `${x}px`)
    el.style.setProperty('--sx', String(1 + stretch))
    if (width) el.style.setProperty('--lw', `${width}px`)
  }
  const restOn = (i: number) => {
    const t = tabEls()[i]
    if (t) place(t.offsetLeft, 0, t.offsetWidth)
  }
  const lensWidth = () => tabEls()[0]?.offsetWidth ?? 64

  // Medidas (la copia ampliada de la lente las necesita) y posición de
  // reposo. Solo cambian al girar o redimensionar, nunca durante un gesto.
  useLayoutEffect(() => {
    const el = bar.current
    if (!el) return
    const measure = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }))
      tabEls().forEach((t) => t.style.setProperty('--tl', `${t.offsetLeft}px`))
      if (!gesture.current) restOn(Math.max(0, restIndex))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restIndex, wide])

  // Las transiciones se activan tras el primer fotograma: al abrir la app la
  // lente aparece ya en su sitio, sin venir volando desde la izquierda.
  useEffect(() => {
    const id = requestAnimationFrame(() => bar.current?.setAttribute('data-ready', ''))
    return () => {
      cancelAnimationFrame(id)
      clearTimers()
    }
  }, [])

  const tabAt = (center: number) => {
    let best = 0
    let dist = Infinity
    tabEls().forEach((t, i) => {
      const d = Math.abs(t.offsetLeft + t.offsetWidth / 2 - center)
      if (d < dist) {
        dist = d
        best = i
      }
    })
    return best
  }
  const highlight = (i: number) => tabEls().forEach((t, n) => t.classList.toggle('is-over', n === i))
  const setPressing = (on: boolean) => bar.current?.classList.toggle('is-pressing', on)

  const follow = (clientX: number, t: number) => {
    const g = gesture.current
    const el = bar.current
    if (!g || !el) return
    const w = lensWidth()
    const min = 4
    const max = el.clientWidth - w - 4
    const raw = clientX - el.getBoundingClientRect().left - w / 2
    // En los extremos, resistencia elástica (no un tope seco); al soltar vuelve.
    const x =
      raw < min ? min - Math.sqrt(min - raw) * 2.5 : raw > max ? max + Math.sqrt(raw - max) * 2.5 : raw
    g.v = (x - g.x) / Math.max(8, t - g.t)
    g.x = x
    g.t = t
    const over = tabAt(Math.min(max, Math.max(min, x)) + w / 2)
    if (over !== g.over) {
      g.over = over
      highlight(over)
      haptic()
    }
    cancelAnimationFrame(frame.current)
    // Se estira con la velocidad: hasta un 12 % (≈1,2 px/ms da un 6 %).
    frame.current = requestAnimationFrame(() => place(x, Math.min(0.12, (Math.abs(g.v) / 1.2) * 0.06)))
  }

  /**
   * Viaje de la lente a una pestaña, como en iOS 26: se eleva donde está,
   * viaja estirada en la dirección del movimiento y recupera su forma al
   * llegar. Cuanto más lejos, un poco más larga y más estirada.
   */
  const travelTo = (i: number) => {
    const el = bar.current
    const t = tabEls()[i]
    if (!el || !t) return
    const from = parseFloat(el.style.getPropertyValue('--lx')) || t.offsetLeft
    const hops = Math.abs(t.offsetLeft - from) / t.offsetWidth
    el.style.setProperty('--travel', `${Math.round(340 + 40 * Math.min(hops, 4))}ms`)
    place(t.offsetLeft, Math.min(0.22, 0.07 * hops), t.offsetWidth)
    later(170 + 25 * Math.min(hops, 4), () => {
      if (!gesture.current?.moved) place(t.offsetLeft, 0, t.offsetWidth)
    })
  }

  const select = (index: number) => {
    const tab = tabs[index]
    if (!tab) return
    if (tab.id === 'mas') setSheetOpen(true)
    else if (tab.id !== current) window.location.hash = hrefFor(tab.id).slice(1)
    // Tocar la pestaña en la que ya estás sube al principio, como en iOS.
    else window.scrollTo({ top: 0, behavior: scrollBehavior() })
  }

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    // El «+» lleva su propio gesto (tocar = apuntar, mantener = menú).
    if ((e.target as HTMLElement).closest('[data-create]')) return
    const el = bar.current!
    const w = lensWidth()
    const x = Math.min(
      el.clientWidth - w - 4,
      Math.max(4, e.clientX - el.getBoundingClientRect().left - w / 2),
    )
    clearTimers()
    const over = tabAt(x + w / 2)
    gesture.current = { id: e.pointerId, startX: e.clientX, moved: false, x, v: 0, t: e.timeStamp, over, down: performance.now() }
    el.setPointerCapture(e.pointerId)
    setPressing(true) // primero se eleva donde está…
    highlight(over)
    if (over !== restIndex) haptic()
    later(40, () => {
      if (gesture.current && !gesture.current.moved) travelTo(over) // …y luego viaja
    })
  }

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const g = gesture.current
    if (!g || e.pointerId !== g.id) return
    if (!g.moved && Math.abs(e.clientX - g.startX) > 4) {
      g.moved = true
      clearTimers()
      bar.current?.classList.add('is-dragging')
    }
    if (g.moved) follow(e.clientX, e.timeStamp)
  }

  const finish = (go: boolean) => {
    const g = gesture.current
    gesture.current = null
    cancelAnimationFrame(frame.current)
    bar.current?.classList.remove('is-dragging')
    highlight(-1)
    if (!g) {
      setPressing(false)
      return
    }
    swallowClick.current = true
    window.setTimeout(() => (swallowClick.current = false), 400)
    const target = go ? g.over : restIndex
    const goesToSheet = tabs[target]?.id === 'mas'
    // «Más» abre una hoja: la lente vuelve a su sitio, no se queda en «Más».
    const settleOn = goesToSheet ? restIndex : target
    if (g.moved || !go || goesToSheet) {
      if (settleOn >= 0) restOn(settleOn)
    } else if (target !== restIndex && performance.now() - g.down < 40) {
      clearTimers()
      travelTo(target) // toque muy corto: no le dio tiempo a salir
    }
    // La lente sigue elevada mientras viaja y se posa unos 400 ms después
    // del toque; tras arrastrar, se posa al momento.
    const elapsed = performance.now() - g.down
    if (go && !g.moved && target !== restIndex && !goesToSheet && !reduceMotion())
      later(Math.max(120, 420 - elapsed), () => setPressing(false))
    else setPressing(false)
    if (!go) return
    if (target !== restIndex && !goesToSheet) haptic()
    // El contenido cambia cuando la lente casi ha llegado (~140 ms tras el
    // toque): así el cambio de pantalla no frena la animación.
    later(goesToSheet ? 0 : Math.max(0, 140 - elapsed), () => select(target))
  }

  const faces = tabs.map((tab) => (
    <TabFace tab={tab} count={tab.id !== 'mas' ? badges[tab.id] : undefined} />
  ))

  return (
    <>
      {/* El contenido se disuelve al acercarse a la barra. */}
      <div aria-hidden className="edge-bottom lg:hidden" />

      <div
        className={cx(
          'app-tabbar lg:hidden fixed inset-x-0 z-30 flex justify-center pointer-events-none',
          'bottom-[max(0.75rem,calc(env(safe-area-inset-bottom)-0.5rem))]',
          'pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]',
        )}
      >
        <nav
          ref={bar}
          aria-label="Secciones"
          className="tabbar pointer-events-auto w-full max-w-[460px] md:max-w-[760px]"
          style={{ gridTemplateColumns: `repeat(${slots.length}, minmax(0, 1fr))` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => finish(true)}
          onPointerCancel={() => finish(false)}
          onLostPointerCapture={() => gesture.current && finish(false)}
        >
          {/* La lente: una ventana con una copia de la barra, ampliada. Crece
              más que su contenido: dentro, la barra se ve ampliada solo un
              poco, como a través de una gota de cristal. */}
          <span
            aria-hidden
            className={cx('tabbar-lens', restIndex < 0 && 'is-hidden')}
          >
            {(['center', 'edge', 'edge red', 'edge blue'] as const).map((layer) => (
              <span key={layer} className={`tabbar-lens-mag ${layer}`}>
                {size && (
                  <span
                    className="tabbar-lens-row"
                    style={{
                      width: size.w,
                      height: size.h,
                      gridTemplateColumns: `repeat(${slots.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {slots.map((slot) =>
                      slot.kind === 'create' ? (
                        // El «+» flota por encima de la lente: la copia deja su hueco.
                        <span key="create" />
                      ) : (
                        <span key={slot.tab.id} className="tabbar-tab">
                          {faces[slot.index]}
                        </span>
                      ),
                    )}
                  </span>
                )}
              </span>
            ))}
          </span>

          {slots.map((slot) => {
            if (slot.kind === 'create') return <CreateButton key="create" />
            const { tab, index } = slot
            const isCurrent = index === restIndex
            const face = <Fragment>{faces[index]}</Fragment>
            return tab.id === 'mas' ? (
              <button
                key={tab.id}
                data-tab=""
                type="button"
                aria-haspopup="dialog"
                aria-expanded={sheetOpen}
                aria-current={isCurrent ? 'page' : undefined}
                className="tabbar-tab"
                onClick={(e) => {
                  if (swallowClick.current) {
                    e.preventDefault()
                    return
                  }
                  setSheetOpen(true)
                }}
              >
                {face}
              </button>
            ) : (
              <a
                key={tab.id}
                data-tab=""
                href={hrefFor(tab.id)}
                aria-label={tab.id === 'calendario' ? 'Calendario' : undefined}
                aria-current={isCurrent ? 'page' : undefined}
                draggable={false}
                className="tabbar-tab"
                onClick={(e) => {
                  // El gesto ya se ocupó (tocar o arrastrar); el clic de
                  // teclado sí navega.
                  if (swallowClick.current) e.preventDefault()
                  else if (isCurrent) {
                    e.preventDefault()
                    window.scrollTo({ top: 0, behavior: scrollBehavior() })
                  }
                }}
              >
                {face}
              </a>
            )
          })}
        </nav>
      </div>

      <MoreSheet open={sheetOpen} onClose={() => setSheetOpen(false)} current={current} />
    </>
  )
}

/**
 * Botón de crear: un disco de cristal teñido en el centro de la barra. Tocar
 * abre «Apuntar»; mantener (o flecha arriba) gira el «+» a «×» y despliega
 * hacia arriba el menú completo. Todo con el mismo muelle, para que se lea
 * como una sola pieza.
 */
function CreateButton() {
  const { openCreate, openAssistant, openQuickCapture, hasSubjects } = useChrome()
  const [open, setOpen] = useState(false)
  // Tocar = apuntar en una línea (lo de cada día); mantener = el menú
  // completo (examen, evento, asistente), como los menús de iOS.
  const holdTimer = useRef<number | undefined>(undefined)
  const held = useRef(false)

  const fab = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLUListElement>(null)

  // Menú completo con teclado: al abrirse, el foco va a su primera opción;
  // las flechas lo recorren, Escape lo cierra y devuelve el foco al «+».
  useEffect(() => {
    if (!open) return
    const items = () =>
      Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])
    const frame = requestAnimationFrame(() => items()[0]?.focus({ preventScroll: true }))
    const onKey = (event: KeyboardEvent) => {
      const list = items()
      const index = list.indexOf(document.activeElement as HTMLButtonElement)
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        fab.current?.focus({ preventScroll: true })
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const step = event.key === 'ArrowDown' ? 1 : -1
        list[(index + step + list.length) % list.length]?.focus({ preventScroll: true })
      } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault()
        list[event.key === 'Home' ? 0 : list.length - 1]?.focus({ preventScroll: true })
      } else if (event.key === 'Tab') {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div data-create="" className="relative z-[4] grid place-items-center min-w-0">
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="velo"
              className="fixed inset-0 -z-[1] pointer-events-auto"
              style={{ background: 'var(--scrim)' }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.55 }}
              exit={{ opacity: 0, pointerEvents: 'none' }}
              transition={{ duration: 0.22 }}
              onClick={() => setOpen(false)}
              aria-hidden
            />
            <motion.ul
              ref={menu}
              key="menu"
              role="menu"
              aria-label="Crear"
              className="liquid absolute left-1/2 -ml-[6.75rem] bottom-[calc(100%+1rem)] w-[13.5rem] rounded-[28px] p-1.5 origin-bottom"
              initial={{ opacity: 0, scale: 0.4, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.6, y: 16, transition: exitFast }}
              transition={spring.bouncy}
            >
              {CREATE_ITEMS.map((item, index) => {
                const disabled = item.needsSubject && !hasSubjects
                return (
                  <motion.li
                    key={item.kind}
                    role="none"
                    className="relative z-[2]"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...spring.snappy, delay: 0.03 * (CREATE_ITEMS.length - index) }}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      disabled={disabled}
                      onClick={() => {
                        setOpen(false)
                        openCreate(item.kind)
                      }}
                      className="pressable w-full flex items-center gap-3 h-[3.25rem] pl-2 pr-4 rounded-[22px] text-left active:bg-fill disabled:opacity-40"
                    >
                      <span
                        className="tile grid place-items-center size-9 rounded-full text-white shrink-0"
                        style={{ background: tintFill(item.tint) }}
                      >
                        <item.icon className="size-[18px]" strokeWidth={2.2} />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[1.0625rem] font-medium text-ink leading-tight">
                          {item.label}
                        </span>
                        {disabled && (
                          <span className="block text-[0.6875rem] text-ink-3">
                            Crea antes una asignatura
                          </span>
                        )}
                      </span>
                    </button>
                  </motion.li>
                )
              })}
              {/* El asistente, lo último: lo más cerca del pulgar. */}
              <motion.li
                role="none"
                className="relative z-[2] mt-1 pt-1 border-t border-hairline"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={spring.snappy}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false)
                    openAssistant()
                  }}
                  className="pressable w-full flex items-center gap-3 h-[3.25rem] pl-2 pr-4 rounded-[22px] text-left active:bg-fill"
                >
                  <span className="grid place-items-center size-9 rounded-full bg-accent-quiet text-accent shrink-0">
                    <AssistantIcon className="size-[19px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[1.0625rem] font-medium text-ink leading-tight">
                      Asistente
                    </span>
                    <span className="block text-[0.6875rem] text-ink-3">Escribe o habla</span>
                  </span>
                </button>
              </motion.li>
            </motion.ul>
          </>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        ref={fab}
        aria-label={open ? 'Cerrar el menú de crear' : 'Apuntar'}
        aria-description="Mantén pulsado, o pulsa flecha arriba, para el menú completo"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-keyshortcuts="ArrowUp"
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
            e.preventDefault()
            haptic()
            setOpen(true)
          }
        }}
        onPointerDown={() => {
          held.current = false
          window.clearTimeout(holdTimer.current)
          holdTimer.current = window.setTimeout(() => {
            held.current = true
            haptic()
            setOpen(true)
          }, 420)
        }}
        onPointerUp={() => window.clearTimeout(holdTimer.current)}
        onPointerLeave={() => window.clearTimeout(holdTimer.current)}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          window.clearTimeout(holdTimer.current)
          if (held.current) {
            held.current = false
            return
          }
          haptic()
          if (open) {
            setOpen(false)
            return
          }
          // Safari de iPhone solo sube el teclado si el foco llega dentro del
          // propio toque: se enfoca ya un campo invisible y la hoja pasa el
          // foco a su campo al abrirse, con el teclado ya arriba.
          primeKeyboard()
          openQuickCapture()
        }}
        transition={spring.snappy}
        className="tabbar-plus glass-tinted relative grid place-items-center size-12 rounded-full text-white touch-manipulation"
      >
        <motion.span
          className="relative z-[2] grid place-items-center"
          animate={{ rotate: open ? 135 : 0 }}
          transition={spring.bouncy}
        >
          <Plus className="size-[24px]" strokeWidth={2.5} />
        </motion.span>
      </motion.button>
    </div>
  )
}

function TabFace({ tab, count }: { tab: Tab; count?: number }) {
  const Icon = tab.icon
  return (
    <span className="tabbar-face">
      <span className="tabbar-icon">
        <Icon className="size-[23px]" strokeWidth={2} />
        {count !== undefined && count > 0 && (
          <span className="tabbar-badge">{count > 99 ? '99+' : count}</span>
        )}
      </span>
      <span className="tabbar-label">
        {tab.id === 'calendario' ? (
          <>
            <span className="sm:hidden">Agenda</span>
            <span className="hidden sm:inline">Calendario</span>
          </>
        ) : (
          tab.label
        )}
      </span>
    </span>
  )
}

/** Hoja «Más»: el resto de secciones, como una lista agrupada de iOS. */
function MoreSheet({
  open,
  onClose,
  current,
}: {
  open: boolean
  onClose: () => void
  current: RouteId
}) {
  return (
    <Modal open={open} onClose={onClose} title="Más">
      <ul className="rounded-[18px] bg-canvas dark:bg-raised/60 overflow-hidden">
        {MORE_ITEMS.map((item, index) => {
          const active = item.id === current
          return (
            <li key={item.id}>
              <a
                href={hrefFor(item.id)}
                onClick={onClose}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'flex items-center gap-3.5 pl-3.5 pr-3 h-[3.25rem] transition-colors duration-150',
                  'active:bg-fill',
                )}
              >
                <span
                  className="tile grid place-items-center size-[30px] rounded-[8px] text-white shrink-0"
                  style={{ background: tintFill(NAV_TINTS[item.id]) }}
                >
                  <item.icon className="size-[18px]" strokeWidth={2.2} />
                </span>
                <span
                  className={cx(
                    'flex-1 min-w-0 h-full flex items-center gap-3 text-[1.0625rem]',
                    index > 0 && 'border-t border-hairline',
                    active ? 'font-semibold text-accent' : 'text-ink',
                  )}
                >
                  <span className="flex-1 truncate">{item.label}</span>
                  <ChevronRight className="size-4 text-ink-3 shrink-0" strokeWidth={2.4} />
                </span>
              </a>
            </li>
          )
        })}
      </ul>
    </Modal>
  )
}

