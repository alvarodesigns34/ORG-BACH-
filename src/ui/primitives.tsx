import { useEffect, useLayoutEffect, useRef, useTransition, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { animate, m as motion, useReducedMotion } from 'motion/react'

import { haptic, spring } from './motion'
import { createLiquidIndicator, type LiquidIndicator } from './liquid'

import { colorVar, quietVar } from '@/domain/palette'
import type { Priority, Subject } from '@/domain/types'

/** Une clases ignorando falsos, para no llenar el JSX de ternarios sueltos. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}

// ---------------------------------------------------------------------------
// Botones
// ---------------------------------------------------------------------------

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerFill'
type ButtonSize = 'sm' | 'md' | 'lg'

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'glass-tinted text-accent-ink hover:brightness-[1.07]',
  // Botón de cristal: el control secundario de iOS 26.
  secondary: 'glass-btn text-ink',
  ghost: 'liquid-press bg-transparent text-accent hover:bg-fill',
  danger: 'liquid-press bg-transparent text-danger hover:bg-danger-quiet',
  dangerFill: 'glass-danger text-white hover:brightness-[1.07]',
}

const SIZES: Record<ButtonSize, string> = {
  // Cápsulas, como los botones de iOS 26. 36 px de alto mínimo: el dedo acierta.
  sm: 'h-9 px-3.5 text-[0.8125rem] gap-1.5 rounded-full',
  md: 'h-11 px-5 text-[0.9375rem] gap-2 rounded-full',
  lg: 'h-[3.25rem] px-6 text-[1rem] gap-2 rounded-full',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Ocupa todo el ancho disponible. Útil en móvil. */
  block?: boolean
}

export function Button({
  variant = 'secondary',
  size = 'md',
  block,
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'pressable inline-flex items-center justify-center font-semibold whitespace-nowrap select-none',
        'disabled:pointer-events-none disabled:opacity-40',
        VARIANTS[variant],
        SIZES[size],
        // `.hit` necesita un elemento posicionado; si ya viene `absolute`, no
        // se pisa con `relative` (en el CSS generado gana `relative` y el
        // botón se salía de su sitio, p. ej. el ↵ de «Apunta una tarea»).
        size === 'sm' && cx('hit', !/\b(absolute|fixed|sticky)\b/.test(className ?? '') && 'relative'),
        block && 'w-full',
        className,
      )}
      {...props}
    />
  )
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Obligatorio: un botón que solo muestra un icono necesita nombre accesible. */
  label: string
  variant?: ButtonVariant
  size?: 'sm' | 'md'
}

export function IconButton({
  label,
  variant = 'ghost',
  size = 'md',
  className,
  type = 'button',
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cx(
        'pressable inline-flex items-center justify-center rounded-full shrink-0',
        'disabled:pointer-events-none disabled:opacity-40',
        variant === 'ghost'
          ? 'liquid-press bg-transparent text-ink-2 hover:bg-fill hover:text-ink'
          : VARIANTS[variant],
        size === 'sm' ? cx('hit size-9', !/\b(absolute|fixed|sticky)\b/.test(className ?? '') && 'relative') : 'size-11',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Superficies
// ---------------------------------------------------------------------------

interface CardProps {
  children: ReactNode
  className?: string
  /** Sin relleno interior, para tarjetas que gestionan su propio espaciado. */
  flush?: boolean
  /** Ancla para enlazar a la tarjeta (`#/ajustes?seccion=cuenta`). */
  id?: string
}

export function Card({ children, className, flush, id }: CardProps) {
  return (
    <section id={id} className={cx('card scroll-mt-20', !flush && 'p-5 sm:p-6', className)}>
      {children}
    </section>
  )
}

interface SectionHeaderProps {
  title: string
  hint?: string
  action?: ReactNode
  className?: string
}

export function SectionHeader({ title, hint, action, className }: SectionHeaderProps) {
  return (
    <header className={cx('flex items-baseline justify-between gap-4', className)}>
      <div className="min-w-0">
        <h2 className="text-[1.0625rem] font-semibold tracking-[-0.012em]">{title}</h2>
        {hint && <p className="text-[0.8125rem] text-ink-3 mt-0.5">{hint}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  )
}

/**
 * Título de un grupo de filas, FUERA de la tarjeta, como en las listas
 * agrupadas de iOS («Hoy» … «Ver todas»).
 */
export function GroupTitle({
  title,
  hint,
  action,
  className,
}: {
  title: string
  hint?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cx('flex items-end justify-between gap-4 px-1 mb-2.5', className)}>
      <div className="min-w-0">
        <h2 className="text-[1.375rem] font-bold tracking-[-0.014em] leading-tight">{title}</h2>
        {hint && <p className="text-[0.8125rem] text-ink-3 mt-0.5">{hint}</p>}
      </div>
      {action && <div className="shrink-0 pb-0.5">{action}</div>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Etiquetas
// ---------------------------------------------------------------------------

export function SubjectTag({ subject, className }: { subject?: Subject; className?: string }) {
  if (!subject) {
    return (
      <span
        className={cx(
          'inline-flex items-center rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold',
          'bg-fill text-ink-3',
          className,
        )}
      >
        Sin asignatura
      </span>
    )
  }
  return (
    <span
      className={cx(
        'tag-glass inline-flex items-center rounded-full px-2 py-0.5',
        'text-[0.6875rem] font-semibold whitespace-nowrap',
        className,
      )}
      style={{ background: quietVar(subject.color), color: colorVar(subject.color) }}
    >
      {subject.shortName || subject.name}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Prioridad
// ---------------------------------------------------------------------------

const PRIORITY_LEVEL: Record<Priority, number> = { baja: 1, media: 2, alta: 3, urgente: 4 }
export const PRIORITY_COLOR: Record<Priority, string> = {
  baja: 'var(--c-ink-3)',
  media: 'var(--c-accent)',
  alta: 'var(--c-warn)',
  urgente: 'var(--c-danger)',
}
export const PRIORITY_LABEL: Record<Priority, string> = {
  baja: 'Baja',
  media: 'Media',
  alta: 'Alta',
  urgente: 'Urgente',
}

/**
 * Prioridad como barras crecientes.
 *
 * La altura de las barras codifica el nivel, así que la información sobrevive
 * al daltonismo y a una captura en blanco y negro; el color solo refuerza.
 */
export function PriorityMark({ priority, className }: { priority: Priority; className?: string }) {
  const level = PRIORITY_LEVEL[priority]
  const color = PRIORITY_COLOR[priority]
  return (
    <span
      className={cx('inline-flex items-end gap-[2px] h-3', className)}
      role="img"
      aria-label={`Prioridad ${PRIORITY_LABEL[priority].toLowerCase()}`}
      title={`Prioridad ${PRIORITY_LABEL[priority].toLowerCase()}`}
    >
      {[1, 2, 3].map((bar) => (
        <span
          key={bar}
          className="w-[3px] rounded-[1px] transition-colors duration-150"
          style={{
            height: `${4 + bar * 3}px`,
            background: level - 1 >= bar ? color : 'var(--c-hairline-strong)',
          }}
        />
      ))}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Progreso
// ---------------------------------------------------------------------------

interface ProgressProps {
  /** 0-100. */
  value: number
  className?: string
  tone?: 'accent' | 'ok' | 'warn' | 'danger'
  /** Color propio (el de una asignatura); manda sobre `tone`. */
  color?: string
  label?: string
}

const PROGRESS_TONE = {
  accent: 'var(--c-accent)',
  ok: 'var(--c-ok)',
  warn: 'var(--c-warn)',
  danger: 'var(--c-danger)',
}

export function Progress({ value, className, tone = 'accent', color, label }: ProgressProps) {
  const pct = Math.max(0, Math.min(100, value))
  const fill = color ?? PROGRESS_TONE[tone]
  return (
    <div
      className={cx(
        'h-1.5 rounded-full bg-fill overflow-hidden shadow-[inset_0_0.5px_1px_rgb(0_0_0/0.08)]',
        className,
      )}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      {/* Crece desde cero al aparecer, y con muelle si cambia después. */}
      <motion.div
        className="h-full rounded-full"
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ ...spring.smooth, visualDuration: 0.65, bounce: 0 }}
        style={{
          background: `linear-gradient(180deg, color-mix(in srgb, ${fill} 82%, white), ${fill})`,
          boxShadow: pct > 0 ? 'inset 0 0.5px 0 rgb(255 255 255 / 0.45)' : undefined,
        }}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Selector segmentado
// ---------------------------------------------------------------------------

interface SegmentedProps<T extends string> {
  options: {
    value: T
    label: string
    count?: number
    /** Icono delante del texto; con `iconOnly`, solo el icono (el texto queda como nombre accesible). */
    icon?: ReactNode
    iconOnly?: boolean
  }[]
  value: T
  onChange: (value: T) => void
  label: string
  className?: string
  size?: 'sm' | 'md'
}

/**
 * Selector segmentado de iOS 26: una lente de cristal que viaja entre las
 * opciones con un muelle (ui/liquid.ts) y se estira con la velocidad.
 *
 * Se DESLIZA como la barra inferior: se apoya el dedo en cualquier opción (no
 * solo en la elegida), la lente salta ahí, sigue al dedo 1:1 con un toque
 * háptico al pasar por cada opción y al soltar se queda en la más cercana.
 *
 * Fluidez: la lente se mueve primero y el cambio de pantalla se pide como
 * transición de React (`startTransition`), así que una vista pesada (el
 * calendario pasando de mes a semana) no congela la animación.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  size = 'md',
}: SegmentedProps<T>) {
  const track = useRef<HTMLDivElement>(null)
  const lensRef = useRef<HTMLSpanElement>(null)
  const lens = useRef<LiquidIndicator | null>(null)
  const drag = useRef<{
    id: number
    startX: number
    /** Borde izquierdo de la opción donde se apoyó el dedo. */
    fromX: number
    fromW: number
    moved: boolean
    over: HTMLElement
  } | null>(null)
  const suppressClick = useRef(false)
  const [, startTransition] = useTransition()

  const boxOf = (button: HTMLElement | null | undefined) =>
    button ? { x: button.offsetLeft, w: button.offsetWidth } : null

  const activeButton = () =>
    track.current?.querySelector<HTMLElement>('[aria-checked="true"]') ?? null

  const buttons = () => Array.from(track.current?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])

  const nearest = (center: number) => {
    let best: HTMLElement | null = null
    let bestDist = Infinity
    for (const b of buttons()) {
      const dist = Math.abs(b.offsetLeft + b.offsetWidth / 2 - center)
      if (dist < bestDist) {
        bestDist = dist
        best = b
      }
    }
    return best
  }

  /** Elige: la lente ya va de camino; la pantalla cambia sin frenarla. */
  const commit = (next: T) => {
    if (next === value) return
    haptic()
    startTransition(() => onChange(next))
  }

  useLayoutEffect(() => {
    if (!lensRef.current) return
    lens.current = createLiquidIndicator(lensRef.current)
    return () => lens.current?.destroy()
  }, [])

  useLayoutEffect(() => {
    if (drag.current) return
    const box = boxOf(activeButton())
    if (box) lens.current?.to(box)
    activeButton()?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [value, options.length])

  // Si cambia el ancho (fuente, contador, giro), la lente se recoloca sin
  // animar. También se mira si las opciones caben: si no caben, el dedo
  // desplaza la fila en horizontal y solo se arrastra desde la elegida.
  useEffect(() => {
    const el = track.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      el.toggleAttribute('data-overflow', el.scrollWidth > el.clientWidth + 1)
      const box = boxOf(activeButton())
      if (box && !drag.current) lens.current?.to(box, true)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const reset = () => {
    drag.current = null
    lens.current?.press(false)
    const box = boxOf(activeButton())
    if (box) lens.current?.to(box)
  }

  return (
    <div
      ref={track}
      role="radiogroup"
      aria-label={label}
      data-size={size}
      className={cx(
        // Sin relleno vertical: cada opción ocupa todo el alto de la píldora y la
        // zona táctil llega a 44 px; la lente sigue 3 px por dentro.
        'segmented relative inline-flex items-center px-[3px] rounded-full select-none',
        'overflow-x-auto no-scrollbar max-w-full',
        className,
      )}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        const target = (event.target as Element).closest<HTMLElement>('[role="radio"]')
        if (!target || target.hasAttribute('disabled')) return
        const overflow = track.current?.hasAttribute('data-overflow')
        const isActive = target.getAttribute('aria-checked') === 'true'
        lens.current?.press(true)
        // Si la fila no cabe, el dedo la desplaza: solo se arrastra la lente
        // desde la opción elegida.
        if (overflow && !isActive) return
        drag.current = {
          id: event.pointerId,
          startX: event.clientX,
          fromX: target.offsetLeft,
          fromW: target.offsetWidth,
          moved: false,
          over: target,
        }
        // La lente salta bajo el dedo, como en iOS 26.
        if (!isActive) {
          lens.current?.to({ x: target.offsetLeft, w: target.offsetWidth })
          haptic()
        }
        track.current?.setPointerCapture?.(event.pointerId)
      }}
      onPointerMove={(event) => {
        const d = drag.current
        if (!d || d.id !== event.pointerId) return
        const dx = event.clientX - d.startX
        if (!d.moved && Math.abs(dx) < 4) return
        d.moved = true
        const list = buttons()
        const first = list[0]
        const lastBtn = list[list.length - 1]
        if (!first || !lastBtn) return
        const over = nearest(d.fromX + dx + d.fromW / 2) ?? d.over
        if (over !== d.over) {
          d.over = over
          haptic()
          // La lente toma el ancho de la opción por la que pasa.
          lens.current?.to({ w: over.offsetWidth })
        }
        const w = over.offsetWidth
        const min = first.offsetLeft
        const max = lastBtn.offsetLeft + lastBtn.offsetWidth - w
        const raw = d.fromX + dx + (d.fromW - w) / 2
        // Más allá de los extremos, resistencia elástica.
        const beyond = raw < min ? raw - min : raw > max ? raw - max : 0
        const x =
          Math.min(max, Math.max(min, raw)) +
          (beyond ? Math.sign(beyond) * 14 * (1 - 1 / (Math.abs(beyond) / 14 + 1)) : 0)
        lens.current?.drag(x)
      }}
      onPointerUp={(event) => {
        const d = drag.current
        if (!d || d.id !== event.pointerId) {
          lens.current?.press(false)
          return
        }
        drag.current = null
        lens.current?.press(false)
        suppressClick.current = true
        const chosen = d.moved ? d.over : nearest(d.fromX + d.fromW / 2)
        const box = boxOf(chosen)
        if (box) lens.current?.to(box)
        const next = options.find((o) => o.value === chosen?.dataset.value)
        if (next) commit(next.value)
      }}
      onPointerCancel={reset}
      onLostPointerCapture={() => drag.current && reset()}
      onClickCapture={(event) => {
        if (suppressClick.current) {
          suppressClick.current = false
          event.stopPropagation()
          event.preventDefault()
        }
      }}
    >
      <span ref={lensRef} aria-hidden className="lens liquid-lens absolute left-0 top-[3px] bottom-[3px] rounded-full pointer-events-none" />
      {options.map((option, index) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            role="radio"
            type="button"
            aria-checked={active}
            aria-label={option.iconOnly ? option.label : undefined}
            title={option.iconOnly ? option.label : undefined}
            tabIndex={active ? 0 : -1}
            data-value={option.value}
            data-liquid="off"
            onClick={() => {
              // Teclado o lector de pantalla (el dedo ya lo resolvió arriba).
              const box = boxOf(track.current?.querySelector<HTMLElement>(`[data-value="${CSS.escape(option.value)}"]`))
              if (box) lens.current?.to(box)
              commit(option.value)
            }}
            onKeyDown={(e) => {
              let nextIndex: number | null = null
              if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                nextIndex = (index + 1) % options.length
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                nextIndex = (index - 1 + options.length) % options.length
              } else if (e.key === 'Home') {
                nextIndex = 0
              } else if (e.key === 'End') {
                nextIndex = options.length - 1
              }
              if (nextIndex === null) return
              e.preventDefault()
              const next = options[nextIndex]
              if (next) commit(next.value)
              buttons()[nextIndex]?.focus()
            }}
            className={cx(
              'segmented-option relative shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full whitespace-nowrap',
              'transition-colors duration-200 cursor-pointer',
              size === 'sm'
                ? cx('h-[34px] text-[0.75rem]', option.iconOnly ? 'w-[38px]' : 'px-3')
                : cx('h-11 text-[0.875rem]', option.iconOnly ? 'w-12' : 'px-4'),
              active ? 'text-ink font-semibold' : 'text-ink-2 font-medium hover:text-ink',
            )}
          >
            {option.icon && <span className="relative grid place-items-center">{option.icon}</span>}
            {!option.iconOnly && <span className="relative">{option.label}</span>}
            {option.count !== undefined && (
              <span className="relative tabular-nums text-[0.6875rem] font-semibold text-ink-3">
                {option.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Estados vacíos
// ---------------------------------------------------------------------------

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
  className?: string
  /** Versión reducida, para huecos dentro de una tarjeta. */
  compact?: boolean
}

/**
 * Un hueco sin datos tiene que explicar qué falta y ofrecer el primer paso.
 * Una pantalla en blanco es un callejón sin salida.
 *
 * - Normal: centrado, para una pantalla entera vacía.
 * - `compact`: una fila (icono, dos líneas y la acción a la derecha) para un
 *   hueco dentro de una pantalla que ya tiene otras cosas. Ocupa lo que una
 *   fila de lista, no media pantalla.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact,
}: EmptyStateProps) {
  if (compact) {
    return (
      <div
        className={cx(
          'flex flex-wrap items-center gap-x-4 gap-y-3 px-4 sm:px-5 py-4',
          className,
        )}
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1 basis-[16rem]">
          {icon && (
            <div className="grid place-items-center size-10 rounded-[12px] shrink-0 bg-accent-quiet text-accent">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[0.9375rem] font-semibold text-ink leading-snug">{title}</p>
            <p className="text-[0.8125rem] text-ink-3 mt-0.5 leading-snug text-pretty">{description}</p>
          </div>
        </div>
        {action && <div className="shrink-0 flex flex-wrap gap-2">{action}</div>}
      </div>
    )
  }
  return (
    // «Sin contenido» de iOS (ContentUnavailableView): un símbolo grande en
    // gris, sin fondo, un título en negrita y la acción en cápsula.
    <div className={cx('flex flex-col items-center text-center py-14 px-6', className)}>
      {icon && (
        <div className="animate-pop mb-4 text-ink-3 [&_svg]:!size-12 [&_svg]:[stroke-width:1.6]">
          {icon}
        </div>
      )}
      <p className="display text-ink text-[1.375rem] leading-tight">{title}</p>
      <p className="text-ink-3 mt-2 text-balance text-[0.9375rem] max-w-[46ch]">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Cifras
// ---------------------------------------------------------------------------

/**
 * Una cifra académica: redondeada (SF Pro Rounded en Apple), tabular y con la
 * unidad en tamaño menor.
 * `tabular-nums` evita que el número se mueva al actualizarse.
 */
export function Numeral({
  value,
  suffix,
  size = 'md',
  tone,
  className,
}: {
  value: string
  suffix?: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  tone?: 'ok' | 'warn' | 'danger' | 'accent'
  className?: string
}) {
  const sizes = {
    sm: 'text-[1.375rem]',
    md: 'text-[1.875rem]',
    lg: 'text-[2.625rem]',
    xl: 'text-[3.5rem]',
  }
  const tones = {
    ok: 'text-ok',
    warn: 'text-warn',
    danger: 'text-danger',
    accent: 'text-accent',
  }
  return (
    <span
      className={cx(
        'numeral inline-flex items-baseline gap-1',
        sizes[size],
        tone && tones[tone],
        className,
      )}
    >
      {value}
      {suffix && <span className="text-[0.5em] font-semibold text-ink-3">{suffix}</span>}
    </span>
  )
}

/**
 * Número que rueda hasta su nuevo valor cuando cambia.
 *
 * No anima al montarse: una cifra que cuenta desde cero cada vez que se abre
 * la sección cansa a la tercera. Solo se mueve cuando el dato cambia de
 * verdad (entra una nota, se completa una tarea), que es cuando el movimiento
 * informa.
 */
export function CountUp({
  value,
  format,
}: {
  value: number | null
  format: (value: number | null) => string
}) {
  const node = useRef<HTMLSpanElement>(null)
  const previous = useRef(value)
  const reduce = useReducedMotion()

  useEffect(() => {
    const from = previous.current
    previous.current = value
    if (reduce || from === null || value === null || from === value || !node.current) return
    const el = node.current
    const controls = animate(from, value, {
      duration: 0.5,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        el.textContent = format(latest)
      },
      onComplete: () => {
        el.textContent = format(value)
      },
    })
    return () => controls.stop()
    // `format` suele ser una función en línea; no debe relanzar la animación.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduce])

  return <span ref={node}>{format(value)}</span>
}
