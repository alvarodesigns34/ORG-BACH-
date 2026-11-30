import { useState } from 'react'
import { Check, Plus, Target } from 'lucide-react'

import { KIND_LABEL, scopeLabel as scopeName } from '@/domain/goals'
import { colorVar } from '@/domain/palette'
import { termName, type Goal } from '@/domain/types'
import { useGoalsProgress, useSubjectMap } from '@/state/selectors'
import { useSettings } from '@/state/StoreProvider'
import { Page, PageHeader } from '@/layout/AppShell'
import { GoalEditor } from '@/features/goals/GoalEditor'
import { Button, Card, EmptyState, cx } from '@/ui/primitives'

export function GoalsView() {
  const subjects = useSubjectMap()
  const settings = useSettings()
  const withProgress = useGoalsProgress()
  const goals = withProgress.map((entry) => entry.goal)

  const [editing, setEditing] = useState<Goal | null>(null)
  const [creating, setCreating] = useState(false)

  const achieved = withProgress.filter((g) => g.progress.done).length

  return (
    <Page className="max-w-[860px]">
      <PageHeader
        title="Objetivos"
        subtitle={
          goals.length === 0
            ? undefined
            : achieved > 0
              ? `${achieved} de ${goals.length} conseguidos`
              : `${goals.length} en marcha`
        }
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" strokeWidth={2.5} />
            <span className="hidden sm:inline">Nuevo objetivo</span>
            <span className="sm:hidden">Nuevo</span>
          </Button>
        }
      />

      {goals.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Target className="size-5" />}
            title="Ningún objetivo todavía"
            description="Un objetivo convierte una intención vaga en una cifra que puedes mirar: subir la media a 9, sacar un 8 en Física, no dejar tareas sin hacer esta semana."
            action={
              <Button variant="primary" onClick={() => setCreating(true)}>
                <Plus className="size-4" />
                Crear el primero
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-3.5">
          {withProgress.map(({ goal, progress }, i) => {
            const subject = goal.subjectId ? subjects.get(goal.subjectId) : undefined
            const scopeLabel =
              goal.kind === 'media' && goal.scope === 'trimestral' && goal.term
                ? termName(goal.term, settings.periodScheme)
                : scopeName(goal.scope, settings.periodScheme)

            return (
              <button
                key={goal.id}
                type="button"
                onClick={() => setEditing(goal)}
                style={{ '--i': i } as React.CSSProperties}
                className={cx(
                  'card animate-rise stagger w-full text-left p-5 block',
                  'transition-[background-color,transform] duration-200 active:scale-[0.99] hover:bg-raised',
                  progress.done && 'ring-1 ring-inset ring-ok/35 bg-ok-quiet/60',
                )}
              >
                <span className="flex items-start justify-between gap-4 max-sm:items-center max-sm:gap-3.5">
                  <GoalRing percent={progress.percent} done={progress.done} />
                  <span className="min-w-0 block max-sm:flex-1">
                    <span className="flex items-center gap-2 min-w-0">
                      {subject && (
                        <span
                          aria-hidden
                          className="size-2 rounded-full shrink-0"
                          style={{ background: colorVar(subject.color) }}
                        />
                      )}
                      <span className="text-[0.9375rem] max-sm:text-[1.0625rem] font-semibold text-ink line-clamp-2 min-w-0 leading-snug">
                        {goal.title}
                      </span>
                    </span>
                    <span className="block text-[0.75rem] text-ink-3 mt-1">
                      {KIND_LABEL[goal.kind]} · {scopeLabel}
                      {subject && ` · ${subject.name}`}
                    </span>
                    <span
                      className={cx(
                        'sm:hidden block text-[0.8125rem] mt-1 tabular-nums',
                        progress.done ? 'text-ok font-semibold' : progress.measurable ? 'text-ink-2' : 'text-ink-3',
                      )}
                    >
                      {progress.done ? 'Conseguido' : progress.label}
                    </span>
                  </span>

                  {progress.done ? (
                    <span className="max-sm:hidden inline-flex items-center gap-1 rounded-full bg-ok-quiet px-2.5 py-1 text-[0.75rem] font-semibold text-ok shrink-0">
                      <Check className="size-3.5" strokeWidth={3} />
                      Conseguido
                    </span>
                  ) : (
                    <span
                      className={cx(
                        'max-sm:hidden text-[0.8125rem] font-semibold tabular-nums shrink-0',
                        progress.measurable ? 'text-ink' : 'text-ink-3',
                      )}
                    >
                      {progress.headline}
                    </span>
                  )}
                </span>

                {/* Barra con marcas cada 25 %: da una referencia sin cargar de
                    números una barra que ya lleva su porcentaje al lado. */}
                <span
                  className="max-sm:hidden block relative h-2.5 rounded-full bg-sunken overflow-hidden mt-4"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress.percent)}
                  aria-valuetext={progress.label}
                  aria-label={goal.title}
                >
                  <span
                    className={cx(
                      'block h-full rounded-full transition-[width] duration-500 ease-out',
                      progress.done ? 'bg-ok' : 'bg-accent',
                    )}
                    style={{ width: `${progress.percent}%` }}
                  />
                  {[25, 50, 75].map((mark) => (
                    <span
                      key={mark}
                      aria-hidden
                      className="absolute top-0 bottom-0 w-px bg-surface/70"
                      style={{ left: `${mark}%` }}
                    />
                  ))}
                </span>

                <span
                  className={cx(
                    'max-sm:hidden block text-[0.8125rem] mt-2 tabular-nums',
                    progress.measurable ? 'text-ink-2' : 'text-ink-3',
                  )}
                >
                  {progress.label}
                </span>
              </button>
            )
          })}
        </div>
      )}

      <GoalEditor open={creating} onClose={() => setCreating(false)} />
      <GoalEditor open={!!editing} goal={editing} onClose={() => setEditing(null)} />
    </Page>
  )
}

/**
 * En el iPhone cada objetivo lleva un anillo, como los de Actividad: se lee
 * de un vistazo cuánto falta sin ir a buscar la cifra. La barra (iPad) ya
 * hace de lector de pantalla, así que el anillo es solo decorativo.
 */
function GoalRing({ percent, done }: { percent: number; done: boolean }) {
  const r = 22
  const c = 2 * Math.PI * r
  const p = Math.max(0, Math.min(100, percent))
  return (
    <span aria-hidden className="sm:hidden relative grid place-items-center size-14 shrink-0">
      <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90">
        <circle cx="28" cy="28" r={r} fill="none" strokeWidth="6" className="stroke-sunken" />
        <circle
          cx="28"
          cy="28"
          r={r}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - p / 100)}
          className={done ? 'stroke-ok' : 'stroke-accent'}
          style={{ opacity: p === 0 ? 0 : 1 }}
        />
      </svg>
      {done ? (
        <Check className="relative size-5 text-ok" strokeWidth={3} />
      ) : (
        <span className="relative text-[0.75rem] font-semibold tabular-nums text-ink">{Math.round(p)}%</span>
      )}
    </span>
  )
}
