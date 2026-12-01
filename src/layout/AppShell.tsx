import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { m as motion, useScroll, useTransform } from 'motion/react'
import { TriangleAlert, X } from 'lucide-react'

import { useStore } from '@/state/StoreProvider'
import { type RouteId } from '@/router'
import { IconButton, cx } from '@/ui/primitives'
import { TopBar, useScrolledPast, type BackLink } from './chrome'
import { MobileNav } from './MobileNav'
import { Sidebar } from './Sidebar'
import { NAV_ITEMS } from './navigation'
import { useEdgeSwipeBack } from './edgeSwipe'

interface AppShellProps {
  current: RouteId
  /** Cambia al entrar en otra pantalla (también en una ficha dentro de la sección). */
  screenKey: string
  /**
   * Vuelve a donde estaba al regresar a esta pantalla. Falso cuando se llega
   * por un enlace con destino (una alerta, «Ver todas»): ahí toca empezar arriba.
   */
  restoreScroll?: boolean
  badges: Partial<Record<RouteId, number>>
  /** En una ficha: adónde lleva el gesto de volver desde el borde. */
  backHref?: string
  children: ReactNode
}

/**
 * Aviso del almacenamiento, en su propia franja.
 *
 * Vive fuera de `AppShell` porque el caso que más importa —los datos guardados
 * no se pueden leer— deja la aplicación en estado vacío, y con el estado vacío
 * se pinta el alta en lugar del shell. Si el aviso viviera solo aquí dentro,
 * el único momento en que hay algo grave que contar sería justo el momento en
 * que nadie lo vería.
 */
export function StorageBanner({ floating = false }: { floating?: boolean }) {
  const { storageNotice, dismissStorageNotice } = useStore()
  if (!storageNotice) return null

  const isError = storageNotice.level === 'error'

  return (
    <div
      // 'alert' interrumpe al lector de pantalla; 'status' espera a que termine
      // lo que estaba leyendo. Un fallo de guardado merece lo primero; unos
      // registros descartados al abrir, no.
      role={isError ? 'alert' : 'status'}
      className={cx(
        'flex items-start gap-3',
        floating
          ? // Dentro de la app flota abajo, sobre la barra: arriba quedaba
            // debajo de los botones de la cabecera y empujaba la pantalla.
            'storage-float fixed z-[65] bottom-[calc(6.25rem+env(safe-area-inset-bottom))] lg:bottom-6 rounded-[20px] border pl-4 pr-2 py-2.5 shadow-[0_12px_32px_-8px_rgb(0_0_0/0.25)]'
          : 'px-4 sm:px-6 py-3 border-b',
        isError ? 'border-danger/25' : 'border-warn/25',
        !floating && (isError ? 'bg-danger-quiet' : 'bg-warn-quiet'),
      )}
      style={
        floating
          ? { background: `color-mix(in srgb, var(${isError ? '--c-danger' : '--c-warn'}) 12%, var(--c-surface))` }
          : undefined
      }
    >
      <TriangleAlert
        className={cx('size-4 shrink-0', floating ? 'mt-2' : 'mt-0.5', isError ? 'text-danger' : 'text-warn')}
      />
      <p className={cx('text-[0.8125rem] text-ink-2 flex-1 min-w-0', floating && 'py-1.5')}>{storageNotice.text}</p>
      <IconButton label="Descartar aviso" size="sm" onClick={dismissStorageNotice}>
        <X className="size-4" />
      </IconButton>
    </div>
  )
}

/**
 * Memoria de desplazamiento por pantalla, como las pestañas de iOS: al volver
 * a Tareas sigues donde lo dejaste. Una pantalla nueva (o con destino
 * concreto) empieza arriba: heredar el desplazamiento de la anterior haría
 * parecer que se ha cargado a medias.
 *
 * Quien se desplaza es la ventana, no `#contenido`.
 */
function useScrollMemory(key: string, restore: boolean) {
  const positions = useRef(new Map<string, number>())
  const current = useRef(key)

  useEffect(() => {
    const onScroll = () => positions.current.set(current.current, window.scrollY)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Antes de pintar: sin parpadeo de la pantalla nueva en la posición vieja.
  useLayoutEffect(() => {
    current.current = key
    const target = (restore ? positions.current.get(key) : undefined) ?? 0
    window.scrollTo({ top: target })
    if (target === 0) return

    // Parte del contenido termina de medirse en los fotogramas siguientes
    // (listas animadas): si aún no había sitio para llegar, se reintenta
    // unos pocos fotogramas, salvo que el dedo o la rueda tomen el control.
    let frames = 0
    let frame = 0
    const giveUp = () => cancelAnimationFrame(frame)
    const retry = () => {
      if (Math.abs(window.scrollY - target) <= 1 || ++frames > 20) return
      window.scrollTo({ top: target })
      frame = requestAnimationFrame(retry)
    }
    frame = requestAnimationFrame(retry)
    window.addEventListener('wheel', giveUp, { once: true, passive: true })
    window.addEventListener('touchstart', giveUp, { once: true, passive: true })
    return () => {
      giveUp()
      window.removeEventListener('wheel', giveUp)
      window.removeEventListener('touchstart', giveUp)
    }
  }, [key, restore])
}

export function AppShell({
  current,
  screenKey,
  restoreScroll = true,
  badges,
  backHref,
  children,
}: AppShellProps) {
  useScrollMemory(screenKey, restoreScroll)
  const main = useRef<HTMLElement>(null)
  const screen = useRef<HTMLDivElement>(null)
  useEdgeSwipeBack(screen, backHref, screenKey)
  const immersive = current === 'estudio'
  useEffect(() => {
    const title = NAV_ITEMS.find(({ id }) => id === current)?.label
    document.title = current === 'inicio' || !title ? 'Órbita' : `${title} · Órbita`
  }, [current])
  useLayoutEffect(() => {
    if (immersive || document.activeElement === document.body) main.current?.focus({ preventScroll: true })
  }, [screenKey, immersive])
  return (
    <div className="relative isolate min-h-dvh">
      <a
        href="#contenido"
        className="skip-link"
        onClick={(event) => {
          event.preventDefault()
          main.current?.focus()
        }}
      >
        Saltar al contenido
      </a>
      {/* Luz ambiente con el color del contexto: lo que refracta el cristal. */}
      <div aria-hidden className="ambient" />
      <div inert={immersive}><Sidebar current={current} badges={badges} /></div>

      <div className="app-content min-w-0 flex flex-col min-h-dvh">
        <div inert={immersive}><StorageBanner floating /></div>

        <main
          id="contenido"
          ref={main}
          tabIndex={-1}
          className={cx(
            'flex-1 min-w-0 outline-none',
            'pt-[var(--app-top)] lg:pt-[var(--top-clear)]',
            // Hueco inferior para que la barra flotante no tape nada.
            'pb-[calc(5.75rem+env(safe-area-inset-bottom))] lg:pb-16',
          )}
        >
          {/* La clave remonta la pantalla y con ello su entrada en cascada
              (ver `.page-enter`). */}
          <div key={screenKey} ref={screen}>{children}</div>
        </main>
      </div>

      <div inert={immersive}><MobileNav current={current} badges={badges} /></div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Cabecera de página
// ---------------------------------------------------------------------------

interface PageProps {
  children: ReactNode
  className?: string
}

/** Contenedor de ancho controlado. El texto no debe cruzar toda una pantalla ancha. */
export function Page({ children, className }: PageProps) {
  return (
    <div
      className={cx(
        // Las vistas que fijan su ancho (Ajustes, Estadísticas…) lo pasan en
        // `className`; con las dos clases a la vez ganaba siempre 1180 px y el
        // contenido se estiraba de borde a borde en el iPad.
        'page-enter mx-auto w-full',
        !className?.includes('max-w-') && 'max-w-[1180px]',
        // En móvil, el hueco de arriba es el de la barra superior flotante.
        'pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-8 pt-[3.75rem] lg:pt-[4.75rem] pb-6',
        className,
      )}
    >
      {children}
    </div>
  )
}

interface PageHeaderProps {
  title: string
  /** Línea pequeña sobre el título (fecha, contexto). */
  eyebrow?: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  /** Fila de filtros o pestañas bajo el título. */
  toolbar?: ReactNode
  /** Vuelta atrás en la barra superior («‹ Asignaturas»). */
  back?: BackLink
  /** Título de la barra compacta, si no es el mismo (p. ej. «Inicio»). */
  compactTitle?: string
  /** Título aún mayor, para la portada (Inicio). */
  large?: boolean
}

/**
 * Título grande al estilo de iOS. Al desplazarse, se resume en la barra
 * superior (ver `TopBar`), que también lleva «+» y el acceso a Ajustes.
 */
export function PageHeader({
  title,
  eyebrow,
  subtitle,
  actions,
  toolbar,
  back,
  compactTitle,
  large,
}: PageHeaderProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  const { past, scrolled } = useScrolledPast(heading)
  // Al tirar hacia abajo en lo alto (el rebote elástico de iOS), el título
  // grande crece un poco, como en las apps del sistema.
  const { scrollY } = useScroll()
  const stretch = useTransform(scrollY, [-140, 0], [1.14, 1], { clamp: true })
  return (
    <header className="mb-6 sm:mb-8">
      <TopBar
        title={compactTitle ?? title}
        collapsed={past}
        scrolled={scrolled}
        back={back}
        actions={actions}
      />
      {eyebrow && (
        <div className="flex items-center justify-between gap-3 mb-1">
          <p className="text-[0.8125rem] font-semibold uppercase tracking-[0.04em] text-ink-3">
            {eyebrow}
          </p>
          {/* En el iPhone, las acciones de la portada suben a la fila de la
              fecha: en su propia línea empujaban lo urgente hacia abajo. */}
          {large && actions && (
            <div className="hit-kids sm:hidden flex items-center gap-2 shrink-0 -my-1 [&_button]:h-8 [&_button]:px-3.5 [&_button]:text-[0.8125rem]">
              {actions}
            </div>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <motion.h1
            ref={heading}
            style={{ scale: stretch, transformOrigin: 'left bottom' }}
            className={cx(
              'display leading-[1.06]',
              large
                ? 'text-[clamp(1.75rem,7.6vw,2.25rem)] sm:text-[3rem] tracking-[-0.012em]'
                : 'text-[2.125rem] sm:text-[2.5rem] tracking-[-0.018em]',
            )}
          >
            {title}
          </motion.h1>
          {subtitle && <div className="text-[0.9375rem] text-ink-3 mt-1">{subtitle}</div>}
        </div>
        {/* En el iPad en horizontal las acciones suben a la barra de
            herramientas flotante, junto al «+». */}
        {actions && (
          <div className={cx('lg:hidden flex items-center gap-2 shrink-0', large && !!eyebrow && 'max-sm:hidden')}>
            {actions}
          </div>
        )}
      </div>
      {toolbar && <div className="mt-5">{toolbar}</div>}
    </header>
  )
}
