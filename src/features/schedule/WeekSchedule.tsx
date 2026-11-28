import { useMemo, useState } from 'react'
import { CalendarClock, Download } from 'lucide-react'

import { colorVar, quietVar } from '@/domain/palette'
import { classesOn } from '@/domain/schedule'
import { hasTimetableChanges, planTimetable } from '@/domain/timetable'
import { levelOf } from '@/data/defaults'
import { useDispatch, useSettings, useStore } from '@/state/StoreProvider'
import { useSubjects } from '@/state/selectors'
import { Button, Card, EmptyState, GroupTitle, Segmented, cx } from '@/ui/primitives'
import { useToast } from '@/ui/Toast'
import { hrefFor } from '@/router'

const DAYS: { day: number; label: string }[] = [
  { day: 1, label: 'Lunes' },
  { day: 2, label: 'Martes' },
  { day: 3, label: 'Miércoles' },
  { day: 4, label: 'Jueves' },
  { day: 5, label: 'Viernes' },
  { day: 6, label: 'Sábado' },
  { day: 0, label: 'Domingo' },
]

/**
 * Horario semanal: cada día con sus clases, tal y como las dice el centro.
 * Sin ninguna franja guardada ofrece cargar el horario del centro; con ellas
 * solo lo muestra (se edita desde la ficha de cada asignatura).
 */
export function WeekSchedule() {
  const { data } = useStore()
  const dispatch = useDispatch()
  const toast = useToast()
  const subjects = useSubjects()
  const settings = useSettings()
  // El horario que trae la app es el de un centro concreto de Bachillerato:
  // solo se ofrece a quien estudia Bachillerato. El resto lo pone a mano.
  const canLoad = levelOf(settings.course) === 'bachillerato'

  const week = useMemo(
    () =>
      DAYS.map(({ day, label }) => ({ day, label, classes: classesOn(subjects, day) })).filter(
        // Sábado y domingo solo si alguien tiene clase.
        (d, i) => i < 5 || d.classes.length > 0,
      ),
    [subjects],
  )
  const hasSchedule = week.some((d) => d.classes.length > 0)
  // En el iPhone se ve un día cada vez, como en Calendario: empieza en hoy
  // (o en el lunes si hoy no hay columna) y se cambia con el selector.
  const [picked, setPicked] = useState(() => String(new Date().getDay()))
  const shown = week.some((d) => String(d.day) === picked) ? picked : String(week[0]?.day ?? 1)
  // Con el horario ya cargado, el botón solo vuelve a aparecer si falta una
  // asignatura o alguna conserva el nombre largo.
  const outdated = useMemo(
    () => canLoad && hasTimetableChanges(planTimetable(data.subjects)),
    [data.subjects, canLoad],
  )

  const load = () => {
    const before = data
    const plan = planTimetable(data.subjects)
    if (plan.add.length > 0) dispatch({ type: 'subject/addMany', subjects: plan.add })
    for (const item of plan.update) {
      dispatch({ type: 'subject/update', id: item.id, patch: item.patch })
    }
    toast({
      text: `Horario cargado: ${plan.add.length} nuevas, ${plan.update.length} actualizadas`,
      action: { label: 'Deshacer', run: () => dispatch({ type: 'data/replace', data: before }) },
    })
  }

  if (!hasSchedule) {
    return (
      <Card className="max-w-[760px]">
        <EmptyState
          compact
          icon={<CalendarClock className="size-5" />}
          title="Tu horario semanal"
          description={
            canLoad
              ? 'Carga el de tu centro; luego puedes retocar cada clase.'
              : 'Añade las clases de cada asignatura y verás aquí la semana.'
          }
          action={
            canLoad ? (
              <Button variant="primary" size="sm" onClick={load}>
                <Download className="size-4" />
                Cargar horario
              </Button>
            ) : subjects[0] ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() =>
                  (window.location.hash = hrefFor('asignaturas', { id: subjects[0].id }).slice(1))
                }
              >
                Añadir clases
              </Button>
            ) : undefined
          }
        />
      </Card>
    )
  }

  return (
    <section aria-label="Horario semanal">
      <GroupTitle
        title="Horario semanal"
        hint="Lo que toca cada día."
        action={
          outdated ? (
            <Button size="sm" onClick={load}>
              <Download className="size-3.5" />
              Actualizar
            </Button>
          ) : undefined
        }
      />
      <div className="sm:hidden mb-3">
        <Segmented
          label="Día del horario"
          value={shown}
          onChange={setPicked}
          options={week.map(({ day, label }) => ({ value: String(day), label: label.slice(0, 3) }))}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 max-w-[1180px]">
        {week.map(({ day, label, classes }) => (
          <Card key={label} flush className={cx('overflow-hidden', String(day) !== shown && 'max-sm:hidden')}>
            <h3 className="px-4 pt-3.5 pb-2 text-[0.8125rem] font-semibold uppercase tracking-[0.06em] text-ink-3 max-sm:hidden">
              {label}
            </h3>
            {classes.length === 0 ? (
              <p className="px-4 pb-4 max-sm:pt-4 text-[0.875rem] text-ink-3">Sin clase</p>
            ) : (
              <ul>
                {classes.map(({ subject, slot }, i) => (
                  <li
                    key={slot.id}
                    className={cx('flex items-center gap-3 px-4 py-2.5 max-sm:py-3', i > 0 && 'inset-separator-wide')}
                  >
                    <span className="w-[5.75rem] shrink-0 text-[0.8125rem] tabular-nums text-ink-3">
                      {slot.start} – {slot.end}
                    </span>
                    <span
                      className="grid place-items-center h-7 min-w-[2.75rem] px-2 rounded-full text-[0.75rem] font-bold shrink-0"
                      style={{ background: quietVar(subject.color), color: colorVar(subject.color) }}
                    >
                      {subject.shortName}
                    </span>
                    <span className="min-w-0 flex-1 text-[0.875rem] text-ink truncate">
                      {slot.room ? `${subject.name} · ${slot.room}` : subject.name}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))}
      </div>
    </section>
  )
}
