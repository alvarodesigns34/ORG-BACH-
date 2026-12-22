import { useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m as motion, useDragControls } from 'motion/react'
import {
  ArrowDown,
  ArrowUp,
  BellRing,
  CalendarRange,
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  GraduationCap,
  GripHorizontal,
  History,
  ListChecks,
  Minus,
  NotebookPen,
  Plus,
  Sparkles,
  Target,
  Timer,
  TriangleAlert,
  type LucideIcon,
  PlaneTakeoff,
} from 'lucide-react'

import {
  WEEKDAYS_SHORT,
  addDays,
  daysUntil,
  formatLongDate,
  greeting,
  parseDay,
  relativeDay,
  toDay,
} from '@/domain/dates'
import { formatGrade, gradeFigure, numeralTone, type SubjectResult } from '@/domain/grades'
import { colorVar, quietVar } from '@/domain/palette'
import { classesOn, dayStatus, formatMinutes } from '@/domain/schedule'
import { gradeTimeline } from '@/domain/stats'
import {
  HOME_WIDGETS,
  termName,
  type Exam,
  type HomeWidgetId,
  type Subject,
  type Task,
} from '@/domain/types'
import { hrefFor, studyHref } from '@/router'
import { useDispatch, useSettings, useStore, useToday } from '@/state/StoreProvider'
import {
  useAlerts,
  useCalendarIndex,
  useGlobalAverage,
  useGoalsProgress,
  useMinuteClock,
  useSubjectMap,
  useSubjectResults,
  useSubjects,
  useTaskSummary,
  usePendingExams,
  useUpcomingExams,
} from '@/state/selectors'
import { Page, PageHeader } from '@/layout/AppShell'
import { useAmbient } from '@/layout/chrome'
import { TaskEditor } from '@/features/tasks/TaskEditor'
import { TaskList } from '@/features/tasks/TaskRow'
import { ExamEditor } from '@/features/exams/ExamEditor'
import { ExamCard } from '@/features/exams/ExamCard'
import { ExamCarousel } from '@/features/exams/ExamCarousel'
import { Ring, Sparkline } from '@/ui/charts'
import { exitFast, haptic, spring } from '@/ui/motion'
import { Button, CountUp, cx } from '@/ui/primitives'
import { TINT } from '@/ui/tints'
import { examPlan, minutesByDay, PREP_WINDOW_DAYS } from '@/domain/study'
import { BackupNudge } from '@/features/backup/Backups'
import { FlightBanner } from '@/features/study/FlightBanner'

// ---------------------------------------------------------------------------
// Catálogo de tarjetas
// ---------------------------------------------------------------------------

const WIDGETS: Record<
  HomeWidgetId,
  { label: string; icon: LucideIcon; tint: string; size: 'sm' | 'lg' | 'xl'; href?: string }
> = {
  ahora: { label: 'Ahora', icon: Clock3, tint: 'var(--c-accent-fill)', size: 'lg' },
  hoy: { label: 'Para hoy', icon: ListChecks, tint: TINT.orange, size: 'lg', href: hrefFor('tareas') },
  examenes: {
    label: 'Exámenes',
    icon: NotebookPen,
    tint: TINT.pink,
    size: 'lg',
    href: hrefFor('examenes'),
  },
  media: {
    label: 'Media',
    icon: GraduationCap,
    tint: TINT.violet,
    size: 'sm',
    href: hrefFor('notas'),
  },
  semana: {
    label: 'Próximos 7 días',
    icon: CalendarRange,
    tint: TINT.red,
    size: 'lg',
    href: hrefFor('calendario'),
  },
  objetivos: {
    label: 'Objetivos',
    icon: Target,
    tint: TINT.red,
    size: 'sm',
    href: hrefFor('objetivos'),
  },
  // Ancho completo: los avisos son frases largas y, a media fila, dejaban
  // un hueco vacío al lado.
  avisos: { label: 'Avisos', icon: BellRing, tint: TINT.amber, size: 'xl' },
  actividad: { label: 'Actividad reciente', icon: History, tint: TINT.gray, size: 'lg' },
}

const SPAN = {
  sm: 'col-span-1',
  lg: 'col-span-2',
  xl: 'col-span-2 md:col-span-4',
} as const

/** Reloj compartido al minuto: evita duplicar temporizadores en Inicio. */
function useClock(): Date {
  const minute = useMinuteClock()
  return useMemo(() => new Date(minute * 60_000), [minute])
}

// ---------------------------------------------------------------------------
// Inicio
// ---------------------------------------------------------------------------

/**
 * Inicio: lo que hay que saber en diez segundos.
 *
 * Es un tablero de tarjetas que el alumno coloca a su gusto. «Personalizar»
 * las pone a temblar, como los iconos de iOS: se quitan con «−», se arrastran
 * por el tirador para cambiarlas de sitio y las ocultas esperan en la bandeja
 * de abajo. La disposición se guarda en los ajustes y viaja con la cuenta.
 */
export function DashboardView({ hasSubjects }: { hasSubjects: boolean }) {
  const settings = useSettings()

  const dispatch = useDispatch()
  const today = useToday()
  const summary = useTaskSummary()
  const exams = useUpcomingExams(3)
  const subjects = useSubjectMap()
  const alerts = useHomeAlerts()

  const [editing, setEditing] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [creatingTask, setCreatingTask] = useState(false)
  const [creatingExam, setCreatingExam] = useState(false)
  const [editingExam, setEditingExam] = useState<Exam | null>(null)

  const { order, hidden } = settings.home
  const visible = order.filter((id) => !hidden.includes(id))
  // Sin avisos no hay tarjeta: un bloque vacío ocupa sitio y no informa.
  // Mientras se personaliza sí se ve, para poder colocarla.
  const shown = visible.filter((id) => editing || id !== 'avisos' || alerts.length > 0)

  const saveHome = (next: { order?: HomeWidgetId[]; hidden?: HomeWidgetId[] }) =>
    dispatch({
      type: 'settings/update',
      patch: { home: { order: next.order ?? order, hidden: next.hidden ?? hidden } },
    })

  // --- Reordenar arrastrando ---
  const frames = useRef(new Map<HomeWidgetId, HTMLElement>())
  const lastMove = useRef(0)
  const dragOver = (id: HomeWidgetId, point: { x: number; y: number }) => {
    // Tras cada cambio las tarjetas se recolocan animadas; sin esta pausa, la
    // que acaba de apartarse volvería a pasar bajo el dedo y se desharía.
    if (performance.now() - lastMove.current < 320) return
    const x = point.x - window.scrollX
    const y = point.y - window.scrollY
    for (const [other, node] of frames.current) {
      if (other === id) continue
      const rect = node.getBoundingClientRect()
      const padX = rect.width * 0.18
      const padY = rect.height * 0.18
      if (
        x > rect.left + padX &&
        x < rect.right - padX &&
        y > rect.top + padY &&
        y < rect.bottom - padY
      ) {
        const next = [...order]
        const from = next.indexOf(id)
        const to = next.indexOf(other)
        next.splice(from, 1)
        next.splice(to, 0, id)
        lastMove.current = performance.now()
        haptic()
        saveHome({ order: next })
        return
      }
    }
  }

  const firstName = settings.userName.split(' ')[0]
  // El próximo examen por hacer: uno de hoy que ya pasó no cuenta.
  const nextExam = usePendingExams(1)[0]

  const renderWidget = (id: HomeWidgetId): ReactNode => {
    switch (id) {
      case 'ahora':
        return <NowWidget hasSubjects={hasSubjects} />
      case 'hoy':
        return (
          <TodayWidget
            onOpen={setEditingTask}
            onCreate={() => setCreatingTask(true)}
            subjects={subjects}
          />
        )
      case 'examenes':
        return (
          <ExamsWidget
            exams={exams}
            subjects={subjects}
            hasSubjects={hasSubjects}
            onOpen={setEditingExam}
            onCreate={() => setCreatingExam(true)}
          />
        )
      case 'media':
        return <AverageWidget />
      case 'semana':
        return <WeekWidget />
      case 'objetivos':
        return <GoalsWidget />
      case 'avisos':
        return <AlertsWidget alerts={alerts} />
      case 'actividad':
        return <ActivityWidget subjects={subjects} />
    }
  }

  return (
    <Page>
      <PageHeader
        eyebrow={formatLongDate(today)}
        title={`${greeting()}${firstName ? `, ${firstName}` : ''}`}
        compactTitle="Inicio"
        large
        actions={
          <Button
            variant={editing ? 'primary' : 'secondary'}
            onClick={() => {
              haptic()
              setEditing((v) => !v)
            }}
          >
            {editing ? 'Listo' : 'Editar'}
          </Button>
        }
      />

      {/* --- El día de un vistazo: tres cifras que se tocan --- */}
      <TodaySummary
        tasks={summary.today.length}
        exam={
          nextExam
            ? {
                days: daysUntil(nextExam.date, today),
                name: subjects.get(nextExam.subjectId)?.shortName ?? 'Examen',
                color: (() => {
                  const subject = subjects.get(nextExam.subjectId)
                  return subject ? colorVar(subject.color) : TINT.pink
                })(),
              }
            : null
        }
      />

      {/* --- Vuelo en curso del modo estudio --- */}
      <FlightBanner />

      {/* --- Tablero --- */}
      <div className="grid grid-cols-2 md:grid-cols-4 grid-flow-dense gap-x-3 gap-y-6 sm:gap-x-4 lg:gap-x-5 lg:gap-y-7">
        <AnimatePresence initial={false} mode="popLayout">
          {shown.map((id, index) => (
            <WidgetFrame
              key={id}
              id={id}
              index={index}
              canMoveUp={index > 0}
              canMoveDown={index < shown.length - 1}
              editing={editing}
              register={(node) => {
                if (node) frames.current.set(id, node)
                else frames.current.delete(id)
              }}
              onDragOver={dragOver}
              onMove={(dir) => {
                const targetId = shown[index + dir]
                if (!targetId) return
                const next = [...order]
                const from = next.indexOf(id)
                const to = next.indexOf(targetId)
                next.splice(from, 1)
                next.splice(to, 0, id)
                haptic()
                saveHome({ order: next })
              }}
              onRemove={() => {
                haptic()
                saveHome({ hidden: [...hidden, id] })
              }}
            >
              {renderWidget(id)}
            </WidgetFrame>
          ))}
        </AnimatePresence>
      </div>

      {/* --- Recordatorio de copia, solo sin cuenta y de tarde en tarde. Al
          final: no debe empujar «Ahora» y «Para hoy» fuera de la pantalla. --- */}
      <BackupNudge />

      {shown.length === 0 && !editing && (
        <p className="text-center text-[0.9375rem] text-ink-3 py-10">
          Has quitado todas las tarjetas. Toca «Editar» para volver a poner alguna.
        </p>
      )}

      <EditTray
        open={editing}
        hidden={HOME_WIDGETS.filter((id) => hidden.includes(id))}
        onAdd={(id) => {
          haptic()
          saveHome({ hidden: hidden.filter((h) => h !== id) })
        }}
        onDone={() => setEditing(false)}
      />

      <TaskEditor open={!!editingTask} task={editingTask} onClose={() => setEditingTask(null)} />
      <TaskEditor open={creatingTask} onClose={() => setCreatingTask(false)} />
      <ExamEditor open={creatingExam} onClose={() => setCreatingExam(false)} />
      <ExamEditor open={!!editingExam} exam={editingExam} onClose={() => setEditingExam(null)} />
    </Page>
  )
}

/**
 * El día de un vistazo, bajo el saludo: tareas de hoy, próximo examen y
 * minutos estudiados, como las cifras de Actividad o de Salud. Una sola
 * tarjeta con tres columnas: la cifra manda, el color solo marca el icono.
 * Cada columna lleva a su sitio.
 */
function TodaySummary({
  tasks,
  exam,
}: {
  tasks: number
  exam: { days: number; name: string; color: string } | null
}) {
  const { data } = useStore()
  const today = useToday()
  const studied = useMemo(() => minutesByDay(data.sessions).get(today) ?? 0, [data.sessions, today])
  const cells: {
    key: string
    href: string
    icon: LucideIcon
    tint: string
    label: string
    value: string
    unit?: string
  }[] = [
    {
      key: 'tareas',
      href: hrefFor('tareas', { vista: 'hoy' }),
      icon: ListChecks,
      tint: TINT.orange,
      label: 'Para hoy',
      value: String(tasks),
      unit: tasks === 1 ? 'tarea' : 'tareas',
    },
    exam
      ? {
          key: 'examen',
          href: hrefFor('examenes'),
          icon: NotebookPen,
          tint: exam.color,
          label: exam.name,
          value: exam.days <= 0 ? 'Hoy' : exam.days === 1 ? 'Mañana' : String(exam.days),
          unit: exam.days > 1 ? 'días' : undefined,
        }
      : {
          key: 'examen',
          href: hrefFor('examenes'),
          icon: NotebookPen,
          tint: TINT.pink,
          label: 'Exámenes',
          value: '—',
          unit: 'ninguno',
        },
    {
      key: 'estudio',
      href: hrefFor('jardin'),
      icon: Timer,
      tint: TINT.indigo,
      label: 'Estudiado',
      value: studied >= 60 ? (studied / 60).toLocaleString('es-ES', { maximumFractionDigits: 1 }) : String(studied),
      unit: studied >= 60 ? 'h hoy' : 'min hoy',
    },
  ]
  return (
    <div className="card today-summary grid grid-cols-3 mb-6 lg:mb-7 overflow-hidden" role="list">
      {cells.map((cell, i) => (
        <a
          key={cell.key}
          role="listitem"
          href={cell.href}
          className={cx(
            'pressable group relative min-w-0 flex flex-col gap-1 px-3.5 max-[359px]:px-3 sm:px-5 py-3.5 sm:py-4 active:bg-fill transition-colors',
            i > 0 && 'today-summary-cell',
          )}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            {/* Iconos en el color principal: tres colores en una fila era arcoíris.
                En pantallas de 320 pt no caben icono y rótulo: manda el rótulo. */}
            <cell.icon aria-hidden className="max-[359px]:hidden size-[15px] shrink-0 text-accent" strokeWidth={2.4} />
            <span className="text-[0.8125rem] font-semibold text-ink-2 truncate">{cell.label}</span>
          </span>
          <span className="flex items-baseline gap-1 min-w-0">
            <span className="numeral text-[1.75rem] sm:text-[2rem] leading-none text-ink">{cell.value}</span>
            {cell.unit && <span className="text-[0.8125rem] font-medium text-ink-3 truncate">{cell.unit}</span>}
          </span>
        </a>
      ))}
    </div>
  )
}

/** Avisos de Inicio: sin los que ya cuentan otras tarjetas (tareas, exámenes). */
function useHomeAlerts() {
  const alerts = useAlerts()
  return useMemo(() => {
    const order = { critico: 0, aviso: 1, info: 2 } as const
    return alerts
      .filter(
        (a) =>
          a.id !== 'tareas-atrasadas' &&
          a.id !== 'examenes-proximos' &&
          !a.id.startsWith('examen-'),
      )
      .sort((a, b) => order[a.level] - order[b.level])
      .slice(0, 3)
  }, [alerts])
}

// ---------------------------------------------------------------------------
// Marco de tarjeta y modo edición
// ---------------------------------------------------------------------------

function WidgetFrame({
  id,
  index,
  canMoveUp,
  canMoveDown,
  editing,
  register,
  onDragOver,
  onMove,
  onRemove,
  children,
}: {
  id: HomeWidgetId
  index: number
  canMoveUp: boolean
  canMoveDown: boolean
  editing: boolean
  register: (node: HTMLElement | null) => void
  onDragOver: (id: HomeWidgetId, point: { x: number; y: number }) => void
  onMove: (dir: -1 | 1) => void
  onRemove: () => void
  children: ReactNode
}) {
  const controls = useDragControls()
  const meta = WIDGETS[id]

  return (
    <motion.div
      ref={register}
      layout={editing ? 'position' : false}
      initial={{ opacity: 0, scale: 0.86 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8, transition: exitFast }}
      transition={spring.smooth}
      drag={editing}
      dragControls={controls}
      dragListener={false}
      dragSnapToOrigin
      dragElastic={1}
      onDrag={(_, info) => onDragOver(id, info.point)}
      whileDrag={{ scale: 1.04, zIndex: 40 }}
      className={cx('relative min-w-0', SPAN[meta.size])}
    >
      <div
        className={cx('h-full', editing && 'animate-jiggle')}
        style={{ '--i': index } as React.CSSProperties}
      >
        {/* En edición el contenido no responde: se está colocando, no usando. */}
        <div
          className="h-full [&[inert]_.widget-action]:opacity-0 [&_.widget-action]:transition-opacity"
          inert={editing}
        >
          {children}
        </div>
      </div>

      <AnimatePresence>
        {editing && (
          <>
            <motion.button
              key="quitar"
              type="button"
              aria-label={`Quitar ${meta.label} de Inicio`}
              onClick={onRemove}
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              transition={spring.bouncy}
              className="absolute -top-2 -left-2 z-10 grid place-items-center size-7 rounded-full bg-[#636366] text-white shadow-md"
            >
              <Minus className="size-4" strokeWidth={3} />
            </motion.button>
            <motion.div
              key="controles"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              transition={spring.bouncy}
              className="absolute top-2 right-2 z-10 flex items-center gap-1"
            >
              <button
                type="button"
                aria-label={`Subir ${meta.label}`}
                disabled={!canMoveUp}
                onClick={() => onMove(-1)}
                className="liquid grid place-items-center size-8 rounded-full text-ink-2 disabled:opacity-35"
              >
                <ArrowUp className="relative z-[2] size-4" strokeWidth={2.4} />
              </button>
              <button
                type="button"
                aria-label={`Bajar ${meta.label}`}
                disabled={!canMoveDown}
                onClick={() => onMove(1)}
                className="liquid grid place-items-center size-8 rounded-full text-ink-2 disabled:opacity-35"
              >
                <ArrowDown className="relative z-[2] size-4" strokeWidth={2.4} />
              </button>
              <button
                type="button"
                aria-label={`Arrastrar ${meta.label}`}
                onPointerDown={(event) => controls.start(event)}
                className="liquid grid place-items-center h-8 w-10 rounded-full text-ink-2 touch-none cursor-grab active:cursor-grabbing"
              >
                <GripHorizontal className="relative z-[2] size-5" strokeWidth={2.2} />
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

/** Bandeja del modo edición: las tarjetas ocultas y «Listo». */
function EditTray({
  open,
  hidden,
  onAdd,
  onDone,
}: {
  open: boolean
  hidden: HomeWidgetId[]
  onAdd: (id: HomeWidgetId) => void
  onDone: () => void
}) {
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 30, scale: 0.96, transition: exitFast }}
          transition={spring.bouncy}
          className={cx(
            'liquid fixed z-40 rounded-[28px] p-2',
            'inset-x-3 bottom-[calc(5.75rem+env(safe-area-inset-bottom))]',
            'lg:left-[calc(var(--content-left)+2rem)] lg:right-8 lg:bottom-6 lg:max-w-[640px] lg:mx-auto',
          )}
        >
          <div className="relative z-[2] flex items-center gap-2">
            <div className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 pl-1">
              {hidden.length === 0 ? (
                <span className="text-[0.8125rem] text-ink-3 px-2 whitespace-nowrap">
                  Arrastra por el tirador para ordenar
                </span>
              ) : (
                <AnimatePresence initial={false} mode="popLayout">
                  {hidden.map((id) => {
                    const meta = WIDGETS[id]
                    return (
                      <motion.button
                        key={id}
                        layout
                        type="button"
                        onClick={() => onAdd(id)}
                        initial={{ opacity: 0, scale: 0.7 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.7 }}
                        transition={spring.snappy}
                        className="shrink-0 inline-flex items-center gap-1.5 h-10 pl-1.5 pr-3.5 rounded-full bg-fill text-[0.875rem] font-semibold text-ink"
                      >
                        <span
                          className="grid place-items-center size-7 rounded-full text-white"
                          style={{ background: meta.tint }}
                        >
                          <Plus className="size-4" strokeWidth={2.8} />
                        </span>
                        {meta.label}
                      </motion.button>
                    )
                  })}
                </AnimatePresence>
              )}
            </div>
            <Button variant="primary" size="sm" className="h-10 px-5 shrink-0" onClick={onDone}>
              Listo
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/**
 * Una tarjeta de Inicio: el título va FUERA, encima, en negro y negrita, como
 * las secciones de Fitness, Salud o la App Store («Para hoy ›»). El color lo
 * pone el contenido (asignaturas, anillos), no la cabecera: antes cada
 * tarjeta llevaba su título de un color y el conjunto parecía un arcoíris.
 */
function WidgetCard({
  id,
  action,
  children,
  flush,
  className,
  style,
  outside,
  natural,
}: {
  /** La tarjeta mide lo que su contenido, sin estirarse al alto de la fila. */
  natural?: boolean
  id: HomeWidgetId
  action?: ReactNode
  children?: ReactNode
  /** El cuerpo llega hasta los bordes (listas). */
  flush?: boolean
  className?: string
  style?: React.CSSProperties
  /** Contenido sin tarjeta, bajo el título (el carrusel de exámenes del iPhone). */
  outside?: ReactNode
}) {
  const meta = WIDGETS[id]
  const title = (
    <>
      <h2 className="text-[1.1875rem] sm:text-[1.25rem] font-bold tracking-[-0.022em] text-ink truncate">
        {meta.label}
      </h2>
      {meta.href && (
        <ChevronRight
          aria-hidden
          className="size-[18px] text-ink-3 shrink-0 transition-transform duration-300 ease-[var(--spring)] group-hover:translate-x-0.5"
          strokeWidth={2.6}
        />
      )}
    </>
  )
  return (
    <section className="h-full flex flex-col min-w-0" aria-label={meta.label}>
      <header className="flex items-center justify-between gap-2 px-1 pb-2 min-h-[2.25rem]">
        {meta.href ? (
          <a href={meta.href} className="group pressable hit relative flex items-center gap-1 min-w-0 rounded-full">
            {title}
          </a>
        ) : (
          <div className="flex items-center gap-1 min-w-0">{title}</div>
        )}
        {action && <div className="widget-action shrink-0">{action}</div>}
      </header>
      {outside}
      {children !== undefined && (
        <div className={cx('card flex flex-col overflow-hidden', !natural && 'flex-1', className)} style={style}>
          <div className={cx('flex-1 min-h-0 flex flex-col', !flush && 'p-[1.125rem]')}>{children}</div>
        </div>
      )}
    </section>
  )
}

function Quiet({ children }: { children: ReactNode }) {
  return (
    <p className="text-[0.9375rem] leading-snug text-ink-3 text-pretty p-4">{children}</p>
  )
}

// ---------------------------------------------------------------------------
// Ahora
// ---------------------------------------------------------------------------

/**
 * Qué toca ahora y qué viene después, con el día entero dibujado como una
 * línea de tiempo: cada clase es un tramo del color de su asignatura y una
 * marca señala la hora actual. La luz ambiente de la pantalla toma el color
 * de la clase en curso (o de la siguiente).
 */
function NowWidget({ hasSubjects }: { hasSubjects: boolean }) {
  const subjects = useSubjects()
  const now = useClock()
  const minutes = now.getHours() * 60 + now.getMinutes()
  const classes = useMemo(() => classesOn(subjects, now.getDay()), [subjects, now.getDay()])
  const status = useMemo(() => dayStatus(classes, minutes), [classes, minutes])
  const anySchedule = subjects.some((s) => s.schedule.length > 0)

  const focus = status.current ?? status.next
  useAmbient(focus ? colorVar(focus.subject.color) : null)

  if (!anySchedule) {
    return (
      <WidgetCard id="ahora" natural>
        {/* Una fila: sin horario no hay nada urgente aquí, y no debe
            empujar «Para hoy» y los exámenes fuera de la primera pantalla. */}
        <div className="flex items-center gap-3 pt-0.5">
          <p className="flex-1 text-[0.875rem] leading-snug text-ink-3 text-pretty">
            Con tu horario, aquí verás qué clase toca ahora.
          </p>
          <Button
            size="sm"
            variant="secondary"
            className="shrink-0"
            onClick={() => (window.location.hash = '/asignaturas')}
          >
            {hasSubjects ? 'Poner el horario' : 'Crear asignaturas'}
          </Button>
        </div>
      </WidgetCard>
    )
  }

  // La primera clase del siguiente día con horario: lo útil cuando hoy ya no
  // queda ninguna.
  const nextSchoolDay = () => {
    for (let offset = 1; offset <= 7; offset++) {
      const day = new Date(now)
      day.setDate(day.getDate() + offset)
      const first = classesOn(subjects, day.getDay())[0]
      if (first) {
        const label =
          offset === 1
            ? 'Mañana'
            : `El ${day.toLocaleDateString('es-ES', { weekday: 'long' })}`
        return `${label} empiezas a las ${first.slot.start} con ${first.subject.name}.`
      }
    }
    return null
  }

  // Sin clase hoy, o ya terminadas: una tarjeta corta que mira a mañana. La
  // franja del día ya pasado ocupaba media pantalla del iPhone sin decir nada.
  if (classes.length === 0 || (!status.current && !status.next)) {
    const upcoming = nextSchoolDay()
    return (
      <WidgetCard id="ahora" natural>
        <p className="display text-[1.1875rem] sm:text-[1.375rem] leading-tight mt-0.5">
          {classes.length === 0 ? 'Hoy no tienes clase' : 'Clases terminadas por hoy'}
        </p>
        {upcoming && (
          <p className="text-[0.875rem] sm:text-[0.9375rem] text-ink-3 mt-1 text-pretty">{upcoming}</p>
        )}
      </WidgetCard>
    )
  }

  const first = classes[0].start
  const last = classes[classes.length - 1].end
  const span = Math.max(1, last - first)
  const pct = (value: number) => `${((value - first) / span) * 100}%`
  const tint = focus ? colorVar(focus.subject.color) : 'var(--c-ink-3)'

  let eyebrow: string
  let title: string
  let detail: string
  if (status.current) {
    eyebrow = `En clase · ${status.current.slot.start} – ${status.current.slot.end}`
    title = status.current.subject.name
    detail = `Quedan ${formatMinutes(status.current.minutesLeft)}`
  } else if (status.next) {
    eyebrow = status.done === 0 ? 'Empiezas' : 'Descanso · después'
    title = status.next.subject.name
    detail = `A las ${status.next.slot.start} · en ${formatMinutes(status.next.startsIn)}`
  } else {
    eyebrow = 'Por hoy'
    title = 'Clases terminadas'
    detail = classes.length === 1 ? '1 clase' : `${classes.length} clases`
  }
  const room = focus ? (focus.slot.room ?? focus.subject.room) : undefined

  return (
    <WidgetCard
      id="ahora"
      style={{
        background: focus
          ? `linear-gradient(140deg, color-mix(in srgb, ${tint} 18%, transparent), transparent 62%), var(--pane)`
          : undefined,
      }}
      action={
        status.next && status.current ? (
          <span className="text-[0.8125rem] text-ink-3 pr-1 truncate">
            Después: <span className="font-semibold text-ink-2">{status.next.subject.shortName}</span>{' '}
            {status.next.slot.start}
          </span>
        ) : undefined
      }
    >
      <div className="flex items-end justify-between gap-4 mt-1">
        <div className="min-w-0">
          <p className="text-[0.75rem] font-semibold uppercase tracking-[0.04em]" style={{ color: tint }}>
            {eyebrow}
          </p>
          <p className="display text-[1.625rem] sm:text-[1.875rem] leading-[1.1] mt-1 text-balance">
            {title}
          </p>
          <p className="text-[0.9375rem] text-ink-2 mt-1 tabular-nums">
            {detail}
            {room && <span className="text-ink-3"> · {room}</span>}
          </p>
        </div>
        {status.current && (
          <Ring
            value={status.current.progress}
            size={54}
            stroke={6}
            color={tint}
            label={`${Math.round(status.current.progress * 100)} % de la clase`}
          />
        )}
      </div>

      {/* --- iPad (también en vertical): lo que queda del día, en lista. La tarjeta es tan alta como
          «Para hoy» y sin esto quedaba un hueco vacío en medio. --- */}
      {(() => {
        const rest = classes.filter((c) => c.end > minutes && c.slot.id !== focus?.slot.id).slice(0, 4)
        if (rest.length === 0) return null
        return (
          <ul className="max-md:hidden mt-5 flex flex-col" aria-label="Siguientes clases">
            {rest.map((item) => (
              <li
                key={item.slot.id}
                className="flex items-center gap-3 py-2.5 border-t border-[var(--c-hairline)] first:border-t-0"
              >
                <span
                  aria-hidden
                  className="size-2.5 rounded-full shrink-0"
                  style={{ background: colorVar(item.subject.color) }}
                />
                <span className="flex-1 min-w-0 truncate text-[0.9375rem] font-medium text-ink">
                  {item.subject.name}
                </span>
                <span className="text-[0.8125rem] text-ink-3 tabular-nums shrink-0">
                  {item.slot.start}–{item.slot.end}
                  {item.slot.room ? ` · ${item.slot.room}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )
      })()}

      {/* --- El día, de la primera clase a la última --- */}
      <div className="mt-auto pt-5" aria-hidden>
        <div className="relative h-9">
          {classes.map((item, i) => {
            const state = minutes >= item.end ? 'done' : minutes >= item.start ? 'now' : 'next'
            const color = colorVar(item.subject.color)
            return (
              <motion.div
                key={item.slot.id}
                initial={{ opacity: 0, scaleX: 0.4 }}
                animate={{ opacity: 1, scaleX: 1 }}
                transition={{ ...spring.smooth, delay: 0.04 * i }}
                className={cx(
                  'absolute inset-y-0 rounded-[10px] grid place-items-center overflow-hidden origin-left',
                  state === 'now' ? 'glass-chip-now' : 'tag-glass',
                )}
                style={{
                  left: `calc(${pct(item.start)} + 1.5px)`,
                  width: `calc(${((item.end - item.start) / span) * 100}% - 3px)`,
                  background: state === 'now' ? color : quietVar(item.subject.color),
                  color: state === 'now' ? '#fff' : color,
                  opacity: state === 'done' ? 0.5 : 1,
                }}
              >
                <span className="text-[0.6875rem] font-bold truncate px-1">
                  {item.subject.shortName}
                </span>
              </motion.div>
            )
          })}
          {minutes > first && minutes < last && (
            // Dos muescas, arriba y abajo: una línea entera tapaba la
            // abreviatura de la clase en curso.
            <motion.div
              className="absolute -inset-y-1.5 w-[3px] -ml-[1.5px] flex flex-col justify-between"
              initial={false}
              animate={{ left: pct(minutes) }}
              transition={spring.smooth}
            >
              {[0, 1].map((n) => (
                <span key={n} className="block h-3 rounded-full bg-ink shadow-[0_0_0_2px_var(--pane-solid)]" />
              ))}
            </motion.div>
          )}
        </div>
        <div className="flex justify-between text-[0.6875rem] font-medium text-ink-3 tabular-nums mt-1.5">
          <span>{classes[0].slot.start}</span>
          <span>{classes[classes.length - 1].slot.end}</span>
        </div>
      </div>
      <ul className="sr-only">
        {classes.map((item) => (
          <li key={item.slot.id}>
            {item.slot.start} a {item.slot.end}: {item.subject.name}
          </li>
        ))}
      </ul>
    </WidgetCard>
  )
}

// ---------------------------------------------------------------------------
// Para hoy
// ---------------------------------------------------------------------------

const TODAY_LIMIT = 5

function TodayWidget({
  subjects,
  onOpen,
  onCreate,
}: {
  subjects: Map<string, Subject>
  onOpen: (task: Task) => void
  onCreate: () => void
}) {
  const { data } = useStore()
  const today = useToday()
  const summary = useTaskSummary()
  const doneToday = useMemo(
    () =>
      data.tasks.filter(
        (t) => t.status === 'completada' && t.completedAt && toDay(new Date(t.completedAt)) === today,
      ).length,
    [data.tasks, today],
  )
  const pending = summary.today.length
  const total = pending + doneToday
  const rest = pending - TODAY_LIMIT
  // El repaso que toca hoy para los exámenes cercanos (el mismo plan que se
  // ve en Exámenes): una fila que despega un vuelo con ese tiempo.
  // Solo exámenes por hacer: ni los de hoy ya pasados ni los de asignaturas
  // archivadas.
  const pendingExams = usePendingExams()
  const prep = useMemo(() => {
    const list: { exam: Exam; minutes: number }[] = []
    for (const exam of pendingExams) {
      const plan = examPlan(exam, data.sessions, data.exams, today)
      if (plan.daysLeft > PREP_WINDOW_DAYS || plan.todayLeft <= 0) continue
      list.push({ exam, minutes: plan.todayLeft })
    }
    return list.sort((a, b) => a.exam.date.localeCompare(b.exam.date)).slice(0, 2)
  }, [pendingExams, data.exams, data.sessions, today])
  const prepRows = prep.length > 0 && (
    <ul className="border-t border-hairline">
      {prep.map(({ exam, minutes }) => {
        const subject = subjects.get(exam.subjectId)
        return (
          <li key={exam.id}>
            <a
              href={studyHref({ minutes, examId: exam.id, subjectId: exam.subjectId })}
              className="flex items-center gap-3 px-4 py-2.5 active:bg-fill"
            >
              <PlaneTakeoff aria-hidden className="size-4 shrink-0 text-accent" strokeWidth={2.2} />
              <span className="min-w-0 flex-1 text-[0.875rem] text-ink-2 leading-snug line-clamp-2">
                <b className="font-semibold text-ink tabular-nums">{minutes} min</b> para{' '}
                {subject?.name ?? exam.title}
                <span className="text-ink-3"> · examen {relativeDay(exam.date, today).toLowerCase()}</span>
              </span>
            </a>
          </li>
        )
      })}
    </ul>
  )

  return (
    <WidgetCard
      id="hoy"
      flush
      action={
        total > 0 ? (
          <span className="flex items-center gap-2 pr-1">
            <span className="text-[0.8125rem] font-semibold text-ink-3 tabular-nums">
              {doneToday}/{total}
            </span>
            <Ring
              value={doneToday / total}
              size={26}
              stroke={4}
              color="var(--c-switch-on)"
              label={`${doneToday} de ${total} hechas hoy`}
            >
              {pending === 0 && <Check className="size-3 text-ok" strokeWidth={4} />}
            </Ring>
          </span>
        ) : (
          <button type="button" className="group-link px-1" onClick={onCreate}>
            Añadir
          </button>
        )
      }
    >
      {pending === 0 ? (
        <Quiet>
          {doneToday > 0
            ? 'Todo lo de hoy está hecho. Buen momento para adelantar algo de mañana.'
            : 'Nada vence hoy ni tienes tareas atrasadas.'}
        </Quiet>
      ) : null}
      {pending === 0 ? (
        prepRows
      ) : (
        <>
          <TaskList tasks={summary.today.slice(0, TODAY_LIMIT)} subjects={subjects} onOpen={onOpen} />
          {rest > 0 && (
            <a
              href={hrefFor('tareas', { vista: 'hoy' })}
              className="block px-4 py-3 text-[0.9375rem] font-medium text-accent border-t border-hairline active:bg-fill"
            >
              {rest === 1 ? 'Y 1 más' : `Y ${rest} más`}
            </a>
          )}
          {prepRows}
        </>
      )}
    </WidgetCard>
  )
}

// ---------------------------------------------------------------------------
// Exámenes
// ---------------------------------------------------------------------------

function ExamsWidget({
  exams,
  subjects,
  hasSubjects,
  onOpen,
  onCreate,
}: {
  exams: Exam[]
  subjects: Map<string, Subject>
  hasSubjects: boolean
  onOpen: (exam: Exam) => void
  onCreate: () => void
}) {
  const today = useToday()
  return (
    <WidgetCard
      id="examenes"
      flush
      action={
        hasSubjects ? (
          <button type="button" className="group-link px-1" onClick={onCreate}>
            Añadir
          </button>
        ) : undefined
      }
      outside={
        exams.length > 0 ? (
          <ExamCarousel className="sm:hidden" bleed exams={exams} subjects={subjects} today={today} onOpen={onOpen} />
        ) : undefined
      }
      className={exams.length > 0 ? 'max-sm:hidden' : undefined}
    >
      {exams.length === 0 ? (
        <Quiet>
          {hasSubjects
            ? 'Sin exámenes apuntados. Apunta el próximo en cuanto lo sepas y verás aquí la cuenta atrás.'
            : 'Crea alguna asignatura y luego apunta sus exámenes.'}
        </Quiet>
      ) : (
        <>
          <ul>
            {exams.map((exam, i) => (
              <li key={exam.id} className={cx(i > 0 && 'inset-separator-wide')}>
                <ExamCard exam={exam} subject={subjects.get(exam.subjectId)} today={today} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        </>
      )}
    </WidgetCard>
  )
}

// ---------------------------------------------------------------------------
// Media
// ---------------------------------------------------------------------------

function AverageWidget() {
  const settings = useSettings()
  const { data } = useStore()
  const subjects = useSubjects()
  const average = useGlobalAverage(settings.activeTerm)
  const scale = settings.gradeScale
  const term = termName(settings.activeTerm, settings.periodScheme)
  const timeline = useMemo(
    () => gradeTimeline(subjects, data.grades, scale, settings.averageMode, settings.activeTerm),
    [subjects, data.grades, scale, settings.averageMode, settings.activeTerm],
  )
  const results = useSubjectResults(settings.activeTerm)
  // iPad y ordenador: la tarjeta es tan alta como la de exámenes. Ahí caben
  // las asignaturas con su nota, de más baja a más alta: lo que hay que mirar
  // primero va arriba.
  const rows = useMemo(
    () =>
      subjects
        .map((subject) => ({ subject, result: results.get(subject.id) }))
        .filter((r): r is { subject: Subject; result: SubjectResult } => !!r.result && r.result.average !== null)
        .sort((a, b) => (a.result.average ?? 0) - (b.result.average ?? 0))
        .slice(0, 5),
    [subjects, results],
  )
  const tone = numeralTone(average, scale)
  const color =
    tone === 'danger' ? 'var(--c-danger)' : tone === 'warn' ? 'var(--c-warn)' : 'var(--c-accent-fill)'

  return (
    <WidgetCard id="media">
      <a href={hrefFor('notas')} className="flex-1 flex flex-col justify-between min-h-[5.5rem]">
        <span>
          <span
            className={cx(
              'numeral block text-[2.25rem]',
              tone === 'danger' && 'text-danger',
              tone === 'warn' && 'text-warn',
              tone === 'ok' && 'text-ink',
            )}
          >
            <CountUp value={average} format={(v) => formatGrade(v, scale)} />
          </span>
          <span className="block text-[0.75rem] text-ink-3 mt-1.5 truncate">
            {average === null ? 'Sin notas todavía' : term}
          </span>
        </span>
        {rows.length > 1 && (
          <span className="max-md:hidden flex flex-col gap-2 mt-4" role="list" aria-label="Asignaturas, de menor a mayor nota">
            {rows.map(({ subject, result }) => {
              const figure = gradeFigure(result, scale)
              const rowTone = numeralTone(figure.tone, scale)
              return (
                <span key={subject.id} role="listitem" className="flex items-center gap-2 text-[0.8125rem] min-w-0">
                  <span aria-hidden className="size-2 rounded-full shrink-0" style={{ background: colorVar(subject.color) }} />
                  <span className="flex-1 min-w-0 truncate text-ink-2">{subject.name}</span>
                  <span
                    className={cx(
                      'font-semibold tabular-nums shrink-0',
                      rowTone === 'danger' ? 'text-danger' : rowTone === 'warn' ? 'text-warn' : 'text-ink',
                    )}
                  >
                    {figure.main}
                  </span>
                </span>
              )
            })}
          </span>
        )}
        {timeline.length >= 2 && (
          <Sparkline values={timeline.map((p) => p.average)} color={color} className="mt-3" />
        )}
      </a>
    </WidgetCard>
  )
}

// ---------------------------------------------------------------------------
// Objetivos
// ---------------------------------------------------------------------------

/** Hasta tres objetivos como anillos concéntricos, del más externo al centro. */
function GoalsWidget() {
  const goals = useGoalsProgress()
  const subjects = useSubjectMap()
  const top = goals.slice(0, 3)
  const achieved = goals.filter((g) => g.progress.done).length
  const size = 84
  const stroke = 9
  const gap = 2.5
  const fallback = [TINT.pink, TINT.green, TINT.blue]

  return (
    <WidgetCard id="objetivos">
      <a href={hrefFor('objetivos')} className="flex-1 flex flex-col justify-between min-h-[5.5rem]">
        {goals.length === 0 ? (
          <span className="text-[0.875rem] leading-snug text-ink-3 text-pretty">
            Ponte una meta y síguela aquí.
          </span>
        ) : (
          <>
            <span
              className="relative block self-center my-1"
              style={{ width: size, height: size }}
              role="img"
              aria-label={top
                .map((g) => `${g.goal.title}: ${Math.round(g.progress.percent)} %`)
                .join('. ')}
            >
              {top.map(({ goal, progress }, i) => {
                const subject = goal.subjectId ? subjects.get(goal.subjectId) : undefined
                const ringSize = size - i * (stroke + gap) * 2
                return (
                  <span
                    key={goal.id}
                    className="absolute grid place-items-center"
                    style={{ inset: i * (stroke + gap) }}
                  >
                    <Ring
                      value={progress.percent / 100}
                      size={ringSize}
                      stroke={stroke}
                      color={subject ? colorVar(subject.color) : fallback[i]}
                    />
                  </span>
                )
              })}
            </span>
            <span className="max-md:hidden flex flex-col gap-2 mt-4" aria-hidden>
              {top.map(({ goal, progress }, i) => {
                const subject = goal.subjectId ? subjects.get(goal.subjectId) : undefined
                return (
                  <span key={goal.id} className="flex items-start gap-2 text-[0.8125rem] leading-snug min-w-0">
                    <span
                      className="size-2 mt-[0.3rem] rounded-full shrink-0"
                      style={{ background: subject ? colorVar(subject.color) : fallback[i] }}
                    />
                    <span className="flex-1 min-w-0 line-clamp-2 text-ink-2">{goal.title}</span>
                    {progress.done ? (
                      <Check className="size-3.5 mt-0.5 text-ok shrink-0" strokeWidth={3} />
                    ) : (
                      <span className="font-semibold tabular-nums text-ink shrink-0">
                        {Math.round(progress.percent)}&nbsp;%
                      </span>
                    )}
                  </span>
                )
              })}
            </span>
            <span className="block text-[0.75rem] text-ink-3 mt-2 text-center tabular-nums truncate">
              {achieved > 0
                ? `${achieved} de ${goals.length} conseguidos`
                : goals.length === 1
                  ? '1 en marcha'
                  : `${goals.length} en marcha`}
            </span>
          </>
        )}
      </a>
    </WidgetCard>
  )
}

// ---------------------------------------------------------------------------
// Próximos 7 días
// ---------------------------------------------------------------------------

function WeekWidget() {
  const today = useToday()
  const index = useCalendarIndex()
  const subjects = useSubjectMap()
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i))

  return (
    <WidgetCard id="semana">
      <div className="grid grid-cols-7 gap-1 pt-1">
        {days.map((day, i) => {
          const date = parseDay(day)
          const items = index.get(day) ?? []
          const exam = items.some((item) => item.kind === 'examen')
          return (
            <a
              key={day}
              href={hrefFor('calendario', { dia: day })}
              className="group pressable flex flex-col items-center gap-1.5 min-w-0 rounded-2xl py-1 hover:bg-fill/60 transition-colors"
            >
              <span className="text-[0.6875rem] font-semibold text-ink-3">
                {WEEKDAYS_SHORT[date.getDay()]}
              </span>
              <span
                className={cx(
                  'numeral grid place-items-center size-9 rounded-full text-[1.0625rem]',
                  'transition-transform duration-300 ease-[var(--spring)] group-hover:scale-[1.08]',
                  i === 0
                    ? 'bg-accent-fill text-white shadow-[inset_0_1px_0.5px_rgb(255_255_255/0.55),0_4px_14px_-2px_color-mix(in_srgb,var(--c-accent-fill)_55%,transparent)]'
                    : exam
                      ? 'tag-glass bg-danger-quiet text-danger'
                      : 'text-ink',
                )}
              >
                {date.getDate()}
              </span>
              {/* Carga del día: un punto por cosa, del color de su asignatura. */}
              <span className="flex flex-wrap justify-center gap-[3px] min-h-[14px] max-w-[2.25rem]">
                {items.slice(0, 6).map((item) => {
                  const subject = item.subjectId ? subjects.get(item.subjectId) : undefined
                  return (
                    <span
                      key={`${item.kind}-${item.id}`}
                      className={cx(
                        'size-[5px]',
                        item.kind === 'examen' ? 'rotate-45 rounded-[1px]' : 'rounded-full',
                      )}
                      style={{ background: subject ? colorVar(subject.color) : 'var(--c-ink-3)' }}
                    />
                  )
                })}
              </span>
              {/* El nombre accesible empieza por lo que se ve («J 26») y
                  sigue con la fecha completa y la carga del día. */}
              <span className="sr-only">
                , {formatLongDate(day)}, {items.length} {items.length === 1 ? 'elemento' : 'elementos'}
                {exam ? ', con examen' : ''}
              </span>
            </a>
          )
        })}
      </div>
    </WidgetCard>
  )
}

// ---------------------------------------------------------------------------
// Avisos
// ---------------------------------------------------------------------------

function AlertsWidget({ alerts }: { alerts: ReturnType<typeof useHomeAlerts> }) {
  return (
    <WidgetCard id="avisos" flush>
      {alerts.length === 0 ? (
        <Quiet>Nada que avisar ahora mismo.</Quiet>
      ) : (
        <ul>
          {alerts.map((alert, i) => (
            <li key={alert.id} className={cx(i > 0 && 'inset-separator')}>
              <a
                href={alert.href ?? hrefFor('inicio')}
                className="flex items-center gap-3 pl-4 pr-3 py-3 transition-colors duration-150 active:bg-fill"
              >
                <span
                  className={cx(
                    'grid place-items-center size-8 rounded-full shrink-0',
                    alert.level === 'critico'
                      ? 'bg-danger-quiet text-danger'
                      : alert.level === 'aviso'
                        ? 'bg-warn-quiet text-warn'
                        : 'bg-accent-quiet text-accent',
                  )}
                >
                  {alert.level === 'critico' ? (
                    <TriangleAlert className="size-4" strokeWidth={2.3} />
                  ) : alert.level === 'aviso' ? (
                    <CircleAlert className="size-4" strokeWidth={2.3} />
                  ) : (
                    <Sparkles className="size-4" strokeWidth={2.3} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.9375rem] font-semibold text-ink truncate">
                    {alert.title}
                  </span>
                  <span className="block text-[0.8125rem] text-ink-3 line-clamp-2">
                    {alert.detail}
                  </span>
                </span>
                <ChevronRight className="size-4 text-ink-3 shrink-0" strokeWidth={2.4} />
              </a>
            </li>
          ))}
        </ul>
      )}
    </WidgetCard>
  )
}

// ---------------------------------------------------------------------------
// Actividad reciente
// ---------------------------------------------------------------------------

function ActivityWidget({ subjects }: { subjects: Map<string, Subject> }) {
  const { data } = useStore()
  const entries = data.activity.slice(0, 4)

  return (
    <WidgetCard id="actividad" flush>
      {entries.length === 0 ? (
        <Quiet>Lo último que hagas en la app aparecerá aquí.</Quiet>
      ) : (
        <ul>
          {entries.map((entry, i) => {
            const subject = entry.subjectId ? subjects.get(entry.subjectId) : undefined
            return (
              <li
                key={entry.id}
                className={cx('flex items-start gap-3 px-4 py-2.5', i > 0 && 'inset-separator')}
              >
                <span
                  aria-hidden
                  className="mt-[7px] size-2 rounded-full shrink-0"
                  style={{
                    background: subject ? colorVar(subject.color) : 'var(--c-hairline-strong)',
                  }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.875rem] text-ink-2 leading-snug">{entry.text}</span>
                  <span className="block text-[0.75rem] text-ink-3 mt-0.5 tabular-nums">
                    {new Date(entry.at).toLocaleString('es-ES', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </WidgetCard>
  )
}
