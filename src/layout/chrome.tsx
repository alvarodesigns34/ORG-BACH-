import type { ComponentProps } from 'react'
import type { TaskEditor } from '@/features/tasks/TaskEditor'
import type { GradeEditor } from '@/features/grades/GradeEditor'
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m as motion } from 'motion/react'
import {
  CalendarPlus,
  ChevronLeft,
  GraduationCap,
  ListChecks,
  NotebookPen,
  PanelLeft,
  Plus,
  Search,
  type LucideIcon,
} from 'lucide-react'

import { hrefFor } from '@/router'
import { useSettings } from '@/state/StoreProvider'
import { useSync } from '@/sync/useSync'
import { Menu } from '@/ui/Menu'
import { exitFast, haptic, spring } from '@/ui/motion'
import { cx } from '@/ui/primitives'
import { primeKeyboard } from '@/ui/keyboardPrimer'
import { tintFill } from './navigation'
import { TINT } from '@/ui/tints'
import { useLook } from '@/ui/look'
import { toggleSidebar, useSidebarPrefs } from './sidebarState'

// ---------------------------------------------------------------------------
// Acciones globales
// ---------------------------------------------------------------------------

/** Lo que se puede crear desde cualquier pantalla con el botón «+». */
export type CreateKind = 'tarea' | 'examen' | 'nota' | 'evento'

/** Con qué valores se abre el editor de una tarea o de una nota. */
export interface CreatePrefill {
  tarea?: ComponentProps<typeof TaskEditor>['defaults']
  nota?: ComponentProps<typeof GradeEditor>['defaults']
}

interface Chrome {
  /** Abre el editor de lo que se pida; sin argumento, una tarea. */
  /** `prefill`: lo ya escrito en la captura rápida, para no empezar de cero. */
  openCreate: (kind?: CreateKind, prefill?: CreatePrefill) => void
  /** Abre el asistente; con «voice», empieza a dictar directamente. */
  openAssistant: (mode?: 'text' | 'voice') => void
  /** Abre la búsqueda global y paleta de acciones (⌘K). */
  openSearch: () => void
  /** Apuntar en una línea (tarea o nota): el «+» del iPhone. */
  openQuickCapture: () => void
  /** Hay asignaturas: exámenes y notas necesitan una. */
  hasSubjects: boolean
}

const ChromeContext = createContext<Chrome>({
  openCreate: () => {},
  openAssistant: () => {},
  openSearch: () => {},
  openQuickCapture: () => {},
  hasSubjects: false,
})

export function ChromeProvider({ value, children }: { value: Chrome; children: ReactNode }) {
  return <ChromeContext.Provider value={value}>{children}</ChromeContext.Provider>
}

export function useChrome(): Chrome {
  return useContext(ChromeContext)
}

export const CREATE_ITEMS: {
  kind: CreateKind
  label: string
  icon: LucideIcon
  tint: string
  needsSubject?: boolean
  /** Atajo de teclado (ver `shortcuts.tsx`). */
  key?: string
}[] = [
  { kind: 'tarea', label: 'Tarea', icon: ListChecks, tint: TINT.orange, key: 'C' },
  { kind: 'examen', label: 'Examen', icon: NotebookPen, tint: TINT.pink, needsSubject: true, key: 'E' },
  { kind: 'nota', label: 'Nota', icon: GraduationCap, tint: TINT.violet, needsSubject: true, key: 'G' },
  { kind: 'evento', label: 'Evento', icon: CalendarPlus, tint: TINT.red, key: 'V' },
]

/**
 * «+» de la barra de herramientas: un botón de cristal tintado (la acción
 * principal) que abre un menú que brota de él, como en las apps de iPadOS 26.
 */
export function CreateMenu({ tinted = true }: { tinted?: boolean }) {
  const { openCreate, hasSubjects } = useChrome()
  return (
    <Menu
      label="Crear"
      width={220}
      items={CREATE_ITEMS.map((item) => ({
        id: item.kind,
        label: item.label,
        hint: item.key,
        disabled: item.needsSubject && !hasSubjects,
        icon: <item.icon className="size-[18px]" strokeWidth={2.1} style={{ color: item.tint }} />,
        onSelect: () => openCreate(item.kind),
      }))}
      trigger={(props) => (
        <button
          type="button"
          {...props}
          onClick={() => {
            haptic()
            props.onClick()
          }}
          aria-label="Crear"
          aria-haspopup="menu"
          title="Crear"
          className={cx(
            'pressable grid place-items-center size-11 rounded-full',
            tinted ? 'glass-tinted text-white' : 'glass-btn text-ink',
          )}
        >
          <Plus
            className={cx(
              'size-[22px] transition-transform duration-300 ease-[var(--spring)]',
              props['aria-expanded'] && 'rotate-45',
            )}
            strokeWidth={2.4}
          />
        </button>
      )}
    />
  )
}

/**
 * «+» del iPhone, arriba a la izquierda (en espejo del avatar y el
 * asistente). Un disco de cristal tintado; se va con la página al bajar.
 * Tocar abre «Apuntar»; mantener (o flecha abajo) gira el «+» a «×» y
 * despliega hacia abajo el menú completo, que brota del propio botón.
 */
export function CreateFab() {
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
    <div data-create="" className="relative grid place-items-center">
      {/* El velo va a body: dentro de la barra (una capa con transform) un
          «fixed» solo cubriría el botón. */}
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              key="velo"
              className="fixed inset-0 z-[39] pointer-events-auto"
              style={{ background: 'var(--scrim)' }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.55 }}
              exit={{ opacity: 0, pointerEvents: 'none' }}
              transition={{ duration: 0.22 }}
              onClick={() => setOpen(false)}
              aria-hidden
            />
          )}
        </AnimatePresence>,
        document.body,
      )}
      <AnimatePresence>
        {open && (
          <>
            <motion.ul
              ref={menu}
              key="menu"
              role="menu"
              aria-label="Crear"
              className="liquid absolute left-0 top-[calc(100%+0.625rem)] w-[13.5rem] rounded-[28px] p-1.5 origin-top-left"
              initial={{ opacity: 0, scale: 0.4, y: -16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.6, y: -10, transition: exitFast }}
              transition={spring.bouncy}
            >
              {CREATE_ITEMS.map((item, index) => {
                const disabled = item.needsSubject && !hasSubjects
                return (
                  <motion.li
                    key={item.kind}
                    role="none"
                    className="relative z-[2]"
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...spring.snappy, delay: 0.03 * index }}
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
              {/* El asistente, al final del menú. */}
              <motion.li
                role="none"
                className="relative z-[2] mt-1 pt-1 border-t border-hairline"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...spring.snappy, delay: 0.03 * CREATE_ITEMS.length }}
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
        aria-description="Mantén pulsado, o pulsa flecha abajo, para el menú completo"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-keyshortcuts="ArrowDown"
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
        className="chrome-plus tabbar-plus glass-tinted relative grid place-items-center size-11 rounded-full text-white touch-manipulation"
      >
        <motion.span
          className="relative z-[2] grid place-items-center"
          animate={{ rotate: open ? 135 : 0 }}
          transition={spring.bouncy}
        >
          <Plus className="size-[22px]" strokeWidth={2.5} />
        </motion.span>
      </motion.button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Luz ambiente
// ---------------------------------------------------------------------------

/**
 * Tiñe la luz ambiente (lo que refracta el cristal) con el color del
 * contexto: la asignatura que toca ahora, la de la ficha abierta… Al salir de
 * la pantalla vuelve al acento. La transición la hace el CSS (`--amb`).
 */
export function useAmbient(color: string | null | undefined): void {
  // Solo con el fondo «Asignatura» la luz toma el color del contexto; con
  // «Color» se queda en el color principal y con «Liso» no hay luz.
  const { ambient } = useLook()
  useEffect(() => {
    if (!color || ambient !== 'asignatura') return
    const root = document.documentElement
    root.style.setProperty('--amb', color)
    return () => {
      root.style.removeProperty('--amb')
    }
  }, [color, ambient])
}

// ---------------------------------------------------------------------------
// Desplazamiento
// ---------------------------------------------------------------------------

/** Alto de la barra superior del móvil, sin contar la zona segura. */
export const TOP_BAR = 48

/**
 * ¿Ha pasado el elemento por debajo de la barra superior?
 *
 * Se mide contra la posición real de la barra (zona segura + su alto), que en
 * un iPhone con Dynamic Island no es la misma que en un iPad.
 */
export function useScrolledPast(ref: RefObject<HTMLElement | null>): {
  past: boolean
  scrolled: boolean
} {
  const [state, setState] = useState({ past: false, scrolled: false })
  useEffect(() => {
    let frame = 0
    let safeTop = 0
    const readSafeTop = () => {
      safeTop =
        parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top')) || 0
    }
    const check = () => {
      frame = 0
      const node = ref.current
      const scrolled = window.scrollY > 2
      const past = !!node && scrolled && node.getBoundingClientRect().bottom < safeTop + TOP_BAR
      setState((prev) =>
        prev.past === past && prev.scrolled === scrolled ? prev : { past, scrolled },
      )
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check)
    }
    const onResize = () => {
      readSafeTop()
      onScroll()
    }
    readSafeTop()
    check()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
    }
  }, [ref])
  return state
}

// ---------------------------------------------------------------------------
// Barra superior (iPhone y iPad en vertical)
// ---------------------------------------------------------------------------

export interface BackLink {
  href: string
  label: string
}

/**
 * Barra superior: sin franja, degradado ni desenfoque (Álvaro no la quiere).
 * Solo botones de cristal que flotan sobre el contenido; nada tapa la barra
 * de estado (un velo sólido ahí también se veía como franja sobre el fondo
 * con color).
 *
 * - A la izquierda, la vuelta atrás cuando la hay y el «+» de crear.
 * - A la derecha, buscar, el asistente y el avatar (Ajustes).
 *
 * Forman parte de la página (Álvaro, 30-11): están arriba del todo y al
 * bajar se van con el contenido; al volver arriba reaparecen. Por eso son
 * `absolute` respecto al documento y no `fixed`.
 *
 * Va en un portal a body: la entrada animada de cada sección usa
 * `transform`, y dentro de ella la posición se mediría desde la sección.
 */
export function TopBar({
  collapsed,
  back,
  actions,
}: {
  title: string
  collapsed: boolean
  scrolled: boolean
  back?: BackLink
  /** Acciones de la pantalla: en el iPad van en la barra de herramientas. */
  actions?: ReactNode
}) {
  return createPortal(
    <>
      <PadToolbar back={back} actions={actions} />
      <div className="lg:hidden absolute top-0 inset-x-0 z-40 pt-[max(0.25rem,calc(var(--app-top)-8px))] pointer-events-none">
        <div
          className="relative flex items-center justify-between gap-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]"
          style={{ height: TOP_BAR }}
        >
          <div className="chrome-controls pointer-events-auto flex items-center gap-2">
            {back && (
              <a
                href={back.href}
                aria-label={`Volver a ${back.label}`}
                className="pressable liquid relative grid place-items-center size-11 rounded-full text-ink"
              >
                <ChevronLeft className="relative z-[2] size-[22px] -ml-0.5" strokeWidth={2.4} />
              </a>
            )}
            <CreateFab />
          </div>

          <ChromeActions className="chrome-controls pointer-events-auto" compact={collapsed} grouped />
        </div>
      </div>
    </>,
    document.body,
  )
}

/**
 * Barra de herramientas del iPad en horizontal y del ordenador (iPadOS 26):
 * sin franja, degradado ni desenfoque, solo botones de cristal que flotan
 * sobre el contenido.
 *
 * - A la izquierda, mostrar la barra lateral (si está oculta), «+» y volver.
 * - A la derecha, búsqueda rápida (⌘K), el asistente y Ajustes (si la barra
 *   lateral está oculta) y las acciones de la pantalla.
 */
function PadToolbar({
  back,
  actions,
}: {
  back?: BackLink
  actions?: ReactNode
}) {
  const { hidden } = useSidebarPrefs()
  const { openAssistant, openSearch } = useChrome()
  return (
    <>
      <div className="app-toolbar hidden lg:block absolute top-0 right-0 z-40 pt-[max(0.5rem,calc(var(--app-top)-8px))] pointer-events-none">
        <div className="relative flex items-center justify-between gap-2 h-11 pl-3 pr-[max(0.75rem,env(safe-area-inset-right))]">
          <div className="chrome-controls flex items-center gap-2">
            <AnimatePresence initial={false}>
              {hidden && (
                <motion.button
                  key="sidebar"
                  type="button"
                  initial={{ opacity: 0, scale: 0.5, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, scale: 1, filter: 'blur(0px)', transition: spring.bouncy }}
                  exit={{ opacity: 0, scale: 0.6, filter: 'blur(6px)', transition: exitFast }}
                  onClick={() => {
                    haptic()
                    toggleSidebar(false)
                  }}
                  aria-label="Mostrar la barra lateral"
                  title="Mostrar la barra lateral"
                  className="glass-btn pointer-events-auto grid place-items-center size-11 rounded-full text-ink"
                >
                  <PanelLeft className="size-[20px]" strokeWidth={2} />
                </motion.button>
              )}
            </AnimatePresence>
            {/* El «+», arriba a la izquierda como en el iPhone. Si la pantalla
                ya tiene su acción principal (tintada), es de cristal claro:
                una sola acción tintada por barra. */}
            <span className="pointer-events-auto">
              <CreateMenu tinted={!actions} />
            </span>
            {back && (
              <a
                href={back.href}
                aria-label={`Volver a ${back.label}`}
                className="glass-btn pressable pointer-events-auto flex items-center h-11 pl-2.5 pr-4 rounded-full text-ink text-[0.9375rem] font-semibold"
              >
                <ChevronLeft className="size-[22px]" strokeWidth={2.4} />
                <span className="truncate max-w-[14rem]">{back.label}</span>
              </a>
            )}
          </div>


          <div className="chrome-controls pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                haptic()
                primeKeyboard()
                openSearch()
              }}
              aria-label="Buscar en Órbita (⌘K)"
              title="Buscar en Órbita (⌘K)"
              className="glass-btn pressable grid place-items-center size-11 rounded-full text-ink-2 hover:text-ink"
            >
              <Search className="size-[19px]" strokeWidth={2.1} />
            </button>
            <AnimatePresence initial={false}>
              {hidden && (
                <motion.button
                  key="assistant"
                  type="button"
                  initial={{ opacity: 0, scale: 0.5, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, scale: 1, filter: 'blur(0px)', transition: spring.bouncy }}
                  exit={{ opacity: 0, scale: 0.6, filter: 'blur(6px)', transition: exitFast }}
                  onClick={() => {
                    haptic()
                    openAssistant()
                  }}
                  aria-label="Asistente: escribe o habla"
                  title="Asistente"
                  className="glass-btn grid place-items-center size-11 rounded-full text-accent"
                >
                  <AssistantIcon className="size-[20px]" />
                </motion.button>
              )}
            </AnimatePresence>
            {hidden && <AccountAvatar size={44} />}
            {actions}
          </div>
        </div>
      </div>
    </>
  )
}

/**
 * Icono del asistente: una pequeña esfera de luz (la «órbita» de la app) con
 * el color del acento que gira despacio por dentro, como algo vivo, y un
 * brillo fijo arriba a la izquierda. Sustituye a la estrella de trazo fino.
 * El giro lo compone la GPU (`transform` de un pseudoelemento) y se detiene
 * con «reducir movimiento». Ver `.assistant-orb` en index.css.
 */
export function AssistantIcon({ className }: { className?: string }) {
  return <span aria-hidden className={cx('assistant-orb', className)} />
}

/**
 * Búsqueda, asistente y avatar, arriba a la derecha. Crear va abajo, junto al pulgar.
 *
 * El asistente es una cápsula con nombre, no un micrófono suelto: se le
 * escribe o se le habla. Cuando el título pequeño ocupa el centro de la barra,
 * la cápsula se encoge a su icono para dejarle sitio.
 */
export function ChromeActions({
  className,
  compact,
  grouped,
}: {
  className?: string
  /** Solo el icono (el título pequeño está a la vista). */
  compact?: boolean
  /**
   * iPhone: buscar y asistente comparten UNA cápsula de cristal, como los
   * grupos de botones de las barras de iOS 26, y el avatar va a su lado.
   */
  grouped?: boolean
}) {
  const { openAssistant, openSearch } = useChrome()
  if (grouped)
    return (
      <div className={cx('flex items-center gap-2', className)}>
        <div className="liquid relative flex items-center h-11 rounded-full">
          <button
            type="button"
            data-liquid=""
            onClick={() => {
              haptic()
              primeKeyboard()
          openSearch()
            }}
            aria-label="Buscar en Órbita"
            className="pressable relative z-[2] grid place-items-center w-11 h-11 rounded-full text-ink"
          >
            <Search className="size-[19px]" strokeWidth={2.2} />
          </button>
          <span aria-hidden className="relative z-[2] w-px h-5 bg-hairline" />
          <button
            type="button"
            data-liquid=""
            onClick={() => {
              haptic()
              openAssistant()
            }}
            aria-label="Asistente: escribe o habla"
            className="pressable relative z-[2] grid place-items-center w-11 h-11 rounded-full text-accent"
          >
            <AssistantIcon className="size-[20px]" />
          </button>
        </div>
        <AccountAvatar size={44} />
      </div>
    )
  return (
    <div className={cx('flex items-center gap-2', className)}>
      <button
        type="button"
        data-liquid=""
        onClick={() => {
          haptic()
          primeKeyboard()
          openSearch()
        }}
        aria-label="Buscar en Órbita"
        className="pressable liquid relative grid place-items-center size-10 rounded-full text-ink-2 hover:text-ink"
      >
        <Search className="relative z-[2] size-[18px]" strokeWidth={2.2} />
      </button>
      <button
        type="button"
        data-liquid=""
        onClick={() => {
          haptic()
          openAssistant()
        }}
        aria-label="Asistente: escribe o habla"
        className={cx(
          'pressable liquid relative flex items-center h-10 rounded-full text-accent',
          'transition-[padding] duration-300 ease-[var(--spring)]',
          compact ? 'px-0' : 'pl-0 pr-3.5',
        )}
      >
        <span className="relative z-[2] grid place-items-center size-10 shrink-0">
          <AssistantIcon className="size-[19px]" />
        </span>
        <span
          aria-hidden
          className={cx(
            'relative z-[2] overflow-hidden whitespace-nowrap text-[0.9375rem] font-semibold',
            'transition-[max-width,opacity,margin] duration-300 ease-[var(--spring)]',
            compact ? 'max-w-0 opacity-0 ml-0' : 'max-w-[6.5rem] opacity-100 -ml-1',
          )}
        >
          Asistente
        </span>
      </button>
      <AccountAvatar size={40} />
    </div>
  )
}

/**
 * Avatar con la inicial: lleva a Ajustes, como el de la App Store o Salud.
 * Un punto indica, sin texto, si la sincronización necesita atención.
 */
export function AccountAvatar({
  size = 36,
  decorative,
}: {
  size?: number
  /** Dentro de otro enlace: se pinta sin ser enlace él mismo. */
  decorative?: boolean
}) {
  const settings = useSettings()
  const sync = useSync()
  const initial = (settings.userName.trim()[0] ?? '·').toUpperCase()
  const dot =
    sync.phase === 'error' || sync.phase === 'needs-choice'
      ? 'bg-danger'
      : sync.phase === 'offline' && sync.pending > 0
        ? 'bg-warn'
        : null
  const label =
    dot === 'bg-danger'
      ? 'Ajustes y cuenta (la sincronización necesita atención)'
      : dot
        ? 'Ajustes y cuenta (cambios pendientes de subir)'
        : 'Ajustes y cuenta'

  const Tag = decorative ? 'span' : 'a'
  return (
    <Tag
      {...(decorative
        ? { 'aria-hidden': true }
        : { href: hrefFor('ajustes'), 'aria-label': label, 'data-liquid': '' })}
      className="pressable relative grid place-items-center rounded-full text-white font-semibold shrink-0 shadow-[inset_0_1px_0.75px_rgb(255_255_255/0.42),inset_0_-1px_0_rgb(0_0_0/0.14),0_2px_6px_rgb(0_0_0/0.2)]"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        // Degradado neutro con contraste >= 4,5:1 frente a la inicial blanca (WCAG AA).
        background: 'linear-gradient(180deg, #74747e 0%, #55555f 100%)',
      }}
    >
      {initial}
      {dot && (
        <span
          aria-hidden
          className={cx('absolute -top-0.5 -right-0.5 size-3 rounded-full ring-2 ring-canvas', dot)}
        />
      )}
    </Tag>
  )
}
