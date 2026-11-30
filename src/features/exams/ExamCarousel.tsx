import { daysUntil, MONTHS_LONG, parseDay, WEEKDAYS_LONG } from '@/domain/dates'
import { colorVar } from '@/domain/palette'
import type { Exam, Subject } from '@/domain/types'
import { cx } from '@/ui/primitives'
import { ExamPrep } from './ExamPrep'

interface ExamCarouselProps {
  exams: Exam[]
  subjects: Map<string, Subject>
  today: string
  onOpen: (exam: Exam) => void
  className?: string
  /** Fuera de una tarjeta: llega a los bordes de la pantalla. */
  bleed?: boolean
}

/**
 * Los próximos exámenes en el iPhone: tarjetas que se deslizan de lado, como
 * las de la App Store o Fitness. Cada una enseña en grande lo que decide el
 * día (cuántos días quedan), teñida del color de su asignatura. La siguiente
 * asoma por el borde: se ve que hay más sin decirlo.
 */
export function ExamCarousel({ exams, subjects, today, onOpen, className, bleed }: ExamCarouselProps) {
  return (
    <ul
      className={cx(
        'exam-carousel flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory',
        bleed ? '-mx-4 px-4 scroll-px-4 py-1' : 'px-[1.125rem] pb-[1.125rem] pt-1 scroll-px-[1.125rem]',
        className,
      )}
    >
      {exams.map((exam) => (
        <li key={exam.id} className={cx('snap-start shrink-0', exams.length === 1 ? 'w-full' : 'w-[78%]', bleed && 'exam-countdown-lifted')}>
          <ExamCountdownCard exam={exam} subject={subjects.get(exam.subjectId)} today={today} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  )
}

function ExamCountdownCard({
  exam,
  subject,
  today,
  onOpen,
}: {
  exam: Exam
  subject?: Subject
  today: string
  onOpen: (exam: Exam) => void
}) {
  const days = daysUntil(exam.date, today)
  const date = parseDay(exam.date)
  const tint = subject ? colorVar(subject.color) : 'var(--c-ink-3)'
  const urgent = days >= 0 && days <= 2
  // Un examen pasado nunca dice «Hoy»: dice cuánto hace.
  const big = days < 0 ? `Hace ${-days}` : days === 0 ? 'Hoy' : days === 1 ? 'Mañana' : String(days)
  const unit = days > 1 || days < -1 ? 'días' : days === -1 ? 'día' : null

  return (
    <button
      type="button"
      onClick={() => onOpen(exam)}
      className="exam-countdown pressable w-full h-full text-left flex flex-col rounded-[22px] p-4"
      style={{ ['--tint' as string]: tint }}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-[0.8125rem] font-semibold truncate" style={{ color: tint }}>
          {subject?.name ?? 'Sin asignatura'}
        </span>
        <span className="text-[0.75rem] font-semibold uppercase tracking-[0.04em] text-ink-3 shrink-0">
          {WEEKDAYS_LONG[date.getDay()].slice(0, 3)} {date.getDate()}
        </span>
      </span>

      <span className="flex items-baseline gap-1.5 mt-3">
        <span
          className={cx('numeral leading-none tracking-[-0.03em]', unit ? 'text-[2.75rem]' : 'text-[2rem]')}
          style={{ color: urgent ? 'var(--c-danger)' : 'var(--c-ink)' }}
        >
          {big}
        </span>
        {unit && <span className="text-[1rem] font-semibold text-ink-2">{unit}</span>}
      </span>

      <span className="block text-[1.0625rem] font-semibold text-ink leading-snug mt-2 line-clamp-2">
        {exam.title}
      </span>
      <span className="block text-[0.8125rem] text-ink-3 mt-0.5 tabular-nums truncate">
        {date.getDate()} de {MONTHS_LONG[date.getMonth()]}
        {exam.time && ` · ${exam.time}`}
      </span>
      <span className="mt-auto">
        <ExamPrep exam={exam} color={tint} />
      </span>
    </button>
  )
}
