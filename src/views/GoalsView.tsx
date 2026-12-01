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
          <Button variant="primary" onClick={() => setCreating(true)}>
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
        // Un solo lenguaje de progreso en iPhone y iPad: el anillo. En iPad,
        // en rejilla de dos columnas (antes, barras planas a todo el ancho).
        <div className="grid gap-3.5 sm:grid-cols-2">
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
                  'card animate-rise stagger w-full text-left p-4 sm:p-5 block',
                  'transition-[background-color,transform] duration-200 active:scale-[0.99] hover:bg-raised',
                  progress.done && 'ring-1 ring-inset ring-ok/35 bg-ok-quiet/60',
                )}
              >
                <span className="flex items-center gap-3.5 sm:gap-4">
                  <GoalRing
                    percent={progress.percent}
                    done={progress.done}
                    label={goal.title}
                    valueText={progress.label}
                  />
                  <span className="min-w-0 block flex-1">
                    <span className="flex items-center gap-2 min-w-0">
                      {subject && (
                        <span
                          aria-hidden
                          className="size-2 rounded-full shrink-0"
                          style={{ background: colorVar(subject.color) }}
                        />
                      )}
                      <span className="text-[1.0625rem] font-semibold text-ink line-clamp-2 min-w-0 leading-snug">
                        {goal.title}
                      </span>
                    </span>
                    <span className="block text-[0.75rem] text-ink-3 mt-1">
                      {KIND_LABEL[goal.kind]} · {scopeLabel}
                      {subject && ` · ${subject.name}`}
                    </span>
                    <span
                      className={cx(
                        'block text-[0.8125rem] mt-1 tabular-nums',
                        progress.done ? 'text-ok font-semibold' : progress.measurable ? 'text-ink-2' : 'text-ink-3',
                      )}
                    >
                      {progress.done ? 'Conseguido' : progress.label}
                    </span>
                  </span>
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
 * Cada objetivo lleva un anillo, como los de Actividad: se lee de un vistazo
 * cuánto falta sin ir a buscar la cifra. A 0 % se ve el punto de salida, para
 * que se lea como progreso y no como un círculo vacío.
 */
function GoalRing({
  percent,
  done,
  label,
  valueText,
}: {
  percent: number
  done: boolean
  label: string
  valueText: string
}) {
  const r = 22
  const c = 2 * Math.PI * r
  const p = Math.max(0, Math.min(100, percent))
  return (
    <span
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(p)}
      aria-valuetext={valueText}
      aria-label={label}
      className="relative grid place-items-center size-14 sm:size-16 shrink-0"
    >
      <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="28" cy="28" r={r} fill="none" strokeWidth="6" className="stroke-sunken" />
        {p === 0 ? (
          <circle cx={28 + r} cy="28" r="3" className={done ? 'fill-ok' : 'fill-accent'} />
        ) : (
          <circle
            cx="28"
            cy="28"
            r={r}
            fill="none"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - p / 100)}
            className={cx('transition-[stroke-dashoffset] duration-500 ease-out', done ? 'stroke-ok' : 'stroke-accent')}
          />
        )}
      </svg>
      {done ? (
        <Check aria-hidden className="relative size-5 text-ok" strokeWidth={3} />
      ) : (
        <span aria-hidden className="relative text-[0.75rem] sm:text-[0.8125rem] font-semibold tabular-nums text-ink">
          {Math.round(p)}%
        </span>
      )}
    </span>
  )
}
