import { useMemo, useState } from 'react'
import { CircleCheck, CircleSlash, TrendingUp } from 'lucide-react'

import { formatShort } from '@/domain/dates'
import { formatGrade, numeralTone } from '@/domain/grades'
import { colorVar } from '@/domain/palette'
import {
  gradeTimeline,
  rankGrades,
  subjectRanking,
  taskStats,
} from '@/domain/stats'
import { schemeInfo, type TermId } from '@/domain/types'
import { useSettings, useStore, useToday } from '@/state/StoreProvider'
import { useGlobalAverage, usePeriodOptions, useSubjectResults, useSubjects } from '@/state/selectors'
import { Page, PageHeader } from '@/layout/AppShell'
import { LineChart, RankedBars, type RankedBar } from '@/ui/charts'
import { StudyStatsCard } from '@/features/study/StudyStatsCard'
import { PrepCard, StreakCard } from '@/features/study/StudyInsights'
import { Button, Card, EmptyState, Numeral, SectionHeader, Segmented, cx } from '@/ui/primitives'

type Scope = TermId | 'todas'

export function StatsView() {
  const settings = useSettings()
  const today = useToday()
  const { data } = useStore()
  const subjects = useSubjects()

  const [scope, setScope] = useState<Scope>('todas')
  const periodOptions = usePeriodOptions()
  const schemeIds = useMemo(
    () => schemeInfo(settings.periodScheme).periods.map((p) => p.id),
    [settings.periodScheme],
  )
  const results = useSubjectResults(scope)
  const average = useGlobalAverage(scope)
  const scale = settings.gradeScale

  const timeline = useMemo(
    () => gradeTimeline(subjects, data.grades, scale, settings.averageMode, scope, schemeIds),
    [subjects, data.grades, scale, settings.averageMode, scope, schemeIds],
  )
  const ranking = useMemo(() => subjectRanking(subjects, results), [subjects, results])
  const tasks = useMemo(() => taskStats(data.tasks, today), [data.tasks, today])
  const ranked = useMemo(
    () => rankGrades(data.grades, subjects, scale, scope),
    [data.grades, subjects, scale, scope],
  )
  /**
   * Ventana vertical del gráfico de evolución.
   *
   * Se recorta al tramo donde ocurre algo, pero nunca deja fuera el aprobado:
   * así se ve el movimiento real de la media sin perder la referencia de si se
   * está por encima o por debajo. El eje va rotulado, así que el recorte no
   * engaña a nadie.
   */
  const timelineRange = useMemo(() => {
    if (timeline.length === 0) return { min: 0, max: scale.max }
    const values = timeline.map((p) => p.average)
    return {
      min: Math.max(0, Math.min(Math.floor(Math.min(...values)) - 1, scale.pass)),
      max: Math.min(scale.max, Math.max(Math.ceil(Math.max(...values)) + 1, scale.pass + 1)),
    }
  }, [timeline, scale])
  const hasFlights = data.sessions.some((s) => s.status !== 'en_vuelo')
  const hasAnything = data.grades.length > 0 || data.tasks.length > 0 || hasFlights

  if (!hasAnything) {
    return (
      <Page className="max-w-[760px]">
        <PageHeader title="Estadísticas" />
        <Card>
          <EmptyState
            icon={<TrendingUp className="size-5" />}
            title="Todavía no hay nada que analizar"
            description="Con tus notas, tareas o sesiones del modo estudio verás aquí cómo va el curso."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" onClick={() => (window.location.hash = '/notas')}>
                  Apuntar una nota
                </Button>
                <Button onClick={() => (window.location.hash = '/estudio')}>Estudiar ahora</Button>
              </div>
            }
          />
        </Card>
      </Page>
    )
  }

  const subjectBars: RankedBar[] = ranking.map((stat) => ({
    id: stat.subject.id,
    label: stat.subject.name,
    value: stat.average,
    formatted: formatGrade(stat.average, scale),
    dotColor: colorVar(stat.subject.color),
    tone: numeralTone(stat.average, scale) ?? 'accent',
    marker:
      stat.subject.targetGrade !== undefined
        ? {
            value: stat.subject.targetGrade,
            label: `Objetivo ${formatGrade(stat.subject.targetGrade, scale)}`,
          }
        : undefined,
  }))

  return (
    <Page>
      <PageHeader
        title="Estadísticas"
        subtitle="Todo lo que ves sale de lo que has ido registrando."
        toolbar={
          data.grades.length > 0 ? (
            periodOptions.length > 1 ? (
              <Segmented label="Periodo" value={scope} onChange={setScope} options={periodOptions} />
            ) : undefined
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 mt-5 items-start">
        {/* Dos columnas que se apilan por separado: con filas de rejilla, la
            tarjeta corta («Tareas») dejaba un hueco hasta la fila siguiente. */}
        <div className="lg:col-span-7 flex flex-col gap-5 lg:gap-6">
          {/* --- Evolución --- */}
          <div>
            <Card>
              {/* La cifra vive con su curva: la media global encabeza su propia
                  evolución, en vez de ser una casilla más de una tabla. */}
              <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 mb-5">
                <div>
                  <p className="text-[0.8125rem] font-semibold text-ink-3">Media global</p>
                  <Numeral
                    value={formatGrade(average, scale)}
                    size="xl"
                    tone={numeralTone(average, scale)}
                    className="grade-hero-figure mt-1"
                  />
                </div>
                <p className="text-[0.8125rem] text-ink-3 max-w-[22rem] text-balance pb-2">
                  {timeline.length < 2
                    ? 'Hará falta más de una nota para dibujar una evolución.'
                    : `Cómo ha ido cambiando desde ${formatShort(timeline[0].date)}, nota a nota.`}
                </p>
              </div>
              {timeline.length < 2 ? (
                <EmptyState
                  compact
                  title="Aún no hay recorrido"
                  description="Con la segunda nota empezará a verse la curva."
                  action={
                    <Button size="sm" onClick={() => (window.location.hash = '/notas')}>
                      Añadir nota
                    </Button>
                  }
                />
              ) : (
                <LineChart
                  title="Evolución de la media global"
                  points={timeline.map((point) => ({
                    label: formatShort(point.date),
                    value: point.average,
                    detail: `${point.count} ${point.count === 1 ? 'nota' : 'notas'}`,
                  }))}
                  yMin={timelineRange.min}
                  yMax={timelineRange.max}
                  formatValue={(value) => formatGrade(value, { ...scale, decimals: 1 })}
                  reference={{
                    value: scale.pass,
                    label: `Aprobado ${formatGrade(scale.pass, { ...scale, decimals: 0 })}`,
                  }}
                />
              )}
              <dl className="grid grid-cols-3 divide-x divide-hairline -mx-5 sm:-mx-6 -mb-5 sm:-mb-6 mt-5 border-t border-hairline">
                <Stat
                  label="Mejor asignatura"
                  short="Mejor"
                  value={ranking.length > 0 ? formatGrade(ranking[0].average, scale) : '—'}
                  hint={ranking.length > 0 ? ranking[0].subject.shortName : undefined}
                />
                <Stat label="Tareas hechas" short="Hechas" value={String(tasks.completed)} />
                <Stat
                  label="A tiempo"
                  value={tasks.onTimeRate === null ? '—' : `${tasks.onTimeRate} %`}
                  hint={tasks.judged > 0 ? `de ${tasks.judged}` : undefined}
                />
              </dl>
            </Card>
          </div>

          {/* --- Comparativa entre asignaturas y estudio frente a notas --- */}
          <div className="flex flex-col gap-5 lg:gap-6">
            <Card>
              <SectionHeader
                title="Media por asignatura"
                hint={
                  subjectBars.length > 0 ? 'La marca vertical es tu objetivo en cada una.' : undefined
                }
                className="mb-5"
              />
              <RankedBars
                bars={subjectBars}
                max={scale.max}
                title="Media por asignatura"
                emptyLabel="Ninguna asignatura tiene notas todavía."
              />
            </Card>
            <PrepCard />
          </div>

        </div>
        <div className="lg:col-span-5 flex flex-col gap-5 lg:gap-6">
          {/* --- Tareas --- */}
          <div>
            <Card>
              <SectionHeader title="Tareas" className="mb-5" />
              {tasks.total === 0 ? (
                <EmptyState
                  compact
                  title="Sin tareas"
                  description="Todavía no has creado ninguna."
                  action={
                    <Button size="sm" onClick={() => (window.location.hash = '/tareas')}>
                      Ir a Tareas
                    </Button>
                  }
                />
              ) : (
                <div className="flex flex-col gap-4">
                  <div className="grid grid-cols-2 gap-4">
                    <TaskTile
                      icon={<CircleCheck className="size-4" />}
                      label="Completadas"
                      value={tasks.completed}
                      tone="ok"
                    />
                    <TaskTile
                      icon={<CircleSlash className="size-4" />}
                      label="Atrasadas"
                      value={tasks.overdue}
                      tone={tasks.overdue > 0 ? 'danger' : 'neutral'}
                    />
                  </div>

                  {tasks.onTimeRate !== null && (
                    <div className="pt-4 border-t border-hairline">
                      <p className="eyebrow">Entregadas a tiempo</p>
                      <div className="flex items-baseline gap-2 mt-2">
                        <Numeral
                          value={`${tasks.onTimeRate}`}
                          suffix="%"
                          size="md"
                          tone={
                            tasks.onTimeRate >= 80 ? 'ok' : tasks.onTimeRate >= 50 ? 'warn' : 'danger'
                          }
                        />
                      </div>
                      <p className="text-[0.75rem] text-ink-3 mt-1.5 text-balance">
                        De {tasks.judged} {tasks.judged === 1 ? 'tarea' : 'tareas'} con fecha ya
                        completadas (no cuentan las que apuntaste cuando ya habían vencido).
                      </p>
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>

          {/* --- Modo estudio --- */}
          <div className="flex flex-col gap-5 lg:gap-6">
            <StudyStatsCard />
            <StreakCard />
          </div>

        </div>
        {/* --- Mejores y peores ---
            Sin solaparse: con pocas notas, las dos listas enseñaban las
            mismas (la mejor nota salía también como «donde hay margen»). */}
        {ranked.length >= 4 && (
          <>
            <div className="lg:col-span-6">
              <Card flush>
                <SectionHeader
                  title="Tus mejores notas"
                  className="px-5 sm:px-6 pt-5 pb-4 border-b border-hairline"
                />
                <GradeList entries={ranked.slice(0, Math.min(4, Math.floor(ranked.length / 2)))} scale={scale} />
              </Card>
            </div>
            <div className="lg:col-span-6">
              <Card flush>
                <SectionHeader
                  title="Donde hay más margen"
                  className="px-5 sm:px-6 pt-5 pb-4 border-b border-hairline"
                />
                <GradeList
                  entries={[...ranked].reverse().slice(0, Math.min(4, Math.floor(ranked.length / 2)))}
                  scale={scale}
                />
              </Card>
            </div>
          </>
        )}
      </div>
    </Page>
  )
}

// ---------------------------------------------------------------------------

function Stat({
  label,
  short,
  value,
  hint,
  tone,
}: {
  label: string
  /** Rótulo corto para el iPhone, donde las tres cifras van en una fila. */
  short?: string
  value: string
  hint?: string
  tone?: 'ok' | 'warn' | 'danger'
}) {
  return (
    <div className="px-3.5 sm:px-5 py-4 sm:py-5 min-w-0">
      <dt className="eyebrow truncate">
        {short ? (
          <>
            <span className="sm:hidden" aria-hidden>{short}</span>
            <span className="max-sm:sr-only">{label}</span>
          </>
        ) : (
          label
        )}
      </dt>
      <dd className="mt-2 flex items-baseline gap-x-2 min-w-0 max-sm:flex-wrap">
        <Numeral value={value} size="sm" tone={tone} className="whitespace-nowrap" />
        {hint && <span className="text-[0.6875rem] text-ink-3 truncate">{hint}</span>}
      </dd>
    </div>
  )
}

function TaskTile({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode
  label: string
  value: number
  tone: 'ok' | 'danger' | 'neutral'
}) {
  return (
    <div
      className={cx(
        'rounded-md px-4 py-3.5 border',
        tone === 'ok' && 'bg-ok-quiet border-ok/20',
        tone === 'danger' && 'bg-danger-quiet border-danger/20',
        tone === 'neutral' && 'bg-sunken border-hairline',
      )}
    >
      <span
        className={cx(
          // El icono no encoge: con «COMPLETADAS» en una baldosa estrecha se
          // quedaba en un punto.
          'flex items-center gap-1.5 text-[0.6875rem] font-semibold tracking-[0.06em] uppercase min-w-0 [&>svg]:shrink-0',
          tone === 'ok' && 'text-ok',
          tone === 'danger' && 'text-danger',
          tone === 'neutral' && 'text-ink-3',
        )}
      >
        {icon}
        {label}
      </span>
      <span className="block numeral text-[1.5rem] mt-2 text-ink">{value}</span>
    </div>
  )
}

function GradeList({
  entries,
  scale,
}: {
  entries: ReturnType<typeof rankGrades>
  scale: { max: number; pass: number; decimals: number }
}) {
  return (
    <ul className="divide-y divide-hairline">
      {entries.map(({ grade, subject, normalized }) => (
        <li key={grade.id} className="flex items-center gap-3 px-5 sm:px-6 py-3">
          <span
            aria-hidden
            className="size-2 rounded-full shrink-0"
            style={{ background: subject ? colorVar(subject.color) : 'var(--c-ink-3)' }}
          />
          <div className="min-w-0 flex-1">
            <p className="text-[0.875rem] text-ink truncate">{grade.name}</p>
            <p className="text-[0.6875rem] text-ink-3 mt-0.5 truncate">
              {subject?.name ?? 'Sin asignatura'} · {formatShort(grade.date)}
            </p>
          </div>
          <span
            className={cx(
              'text-[0.9375rem] font-semibold tabular-nums shrink-0',
              numeralTone(normalized, scale) === 'danger' && 'text-danger',
              numeralTone(normalized, scale) === 'warn' && 'text-warn',
              numeralTone(normalized, scale) === 'ok' && 'text-ok',
            )}
          >
            {formatGrade(normalized, scale)}
          </span>
        </li>
      ))}
    </ul>
  )
}
