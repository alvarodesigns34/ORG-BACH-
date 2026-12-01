import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'

import { parseDecimal, toDecimalInput } from '@/domain/number'
import {
  TERM_REPORT_KEYS,
  periodLabel,
  termName,
  termReportOf,
  type Subject,
  type TermId,
  type TermReport,
} from '@/domain/types'
import { useDispatch, useSettings } from '@/state/StoreProvider'
import { usePeriods } from '@/state/selectors'
import { FormGroup, FormRow, NumberInput, Select } from '@/ui/fields'
import { Modal } from '@/ui/Modal'
import { Button } from '@/ui/primitives'

interface TermReportEditorProps {
  open: boolean
  onClose: () => void
  subject: Subject
  term: TermId
}

/**
 * Boletín de una asignatura en un periodo: la nota entera que sale en el
 * boletín y la media exacta, sin redondear. Las dos son opcionales y no
 * dependen la una de la otra.
 */
export function TermReportEditor({ open, onClose, subject, term: initialTerm }: TermReportEditorProps) {
  const dispatch = useDispatch()
  const settings = useSettings()
  const { periods, scheme } = usePeriods()
  const max = settings.gradeScale.max

  const [term, setTerm] = useState<TermId>(initialTerm)
  const [final, setFinal] = useState('')
  const [average, setAverage] = useState('')
  const [errors, setErrors] = useState<{ final?: string; average?: string }>({})

  const load = (t: TermId) => {
    const report = termReportOf(subject, t)
    setFinal(toDecimalInput(report?.final))
    setAverage(toDecimalInput(report?.average))
    setErrors({})
  }

  useEffect(() => {
    if (!open) return
    setTerm(initialTerm)
    load(initialTerm)
    // Solo al abrir: recargar con cada render pisaría lo que se escribe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTerm, subject.id])

  const existing = termReportOf(subject, term)

  const save = (report: TermReport | undefined) => {
    dispatch({ type: 'subject/update', id: subject.id, patch: { [TERM_REPORT_KEYS[term]]: report } })
    onClose()
  }

  const submit = () => {
    const next: typeof errors = {}
    const f = final.trim() === '' ? undefined : parseDecimal(final)
    const a = average.trim() === '' ? undefined : parseDecimal(average)
    if (f !== undefined) {
      if (!Number.isFinite(f) || f < 0 || f > max) next.final = `Entre 0 y ${max}.`
      else if (!Number.isInteger(f)) next.final = 'La del boletín es entera, sin decimales.'
    }
    if (a !== undefined && (!Number.isFinite(a) || a < 0 || a > max)) {
      next.average = `Entre 0 y ${max}.`
    }
    if (Object.keys(next).length > 0) {
      setErrors(next)
      return
    }
    save(
      f === undefined && a === undefined
        ? undefined
        : { ...(f !== undefined && { final: f }), ...(a !== undefined && { average: a }) },
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Boletín"
      description={subject.name}
      size="sm"
      footer={
        <>
          {existing && (
            <Button variant="danger" onClick={() => save(undefined)} className="mr-auto">
              <Trash2 className="size-4" />
              Quitar
            </Button>
          )}
          <Button variant="ghost" onClick={onClose} className="max-sm:hidden">
            Cancelar
          </Button>
          <Button variant="primary" onClick={submit}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {periods.length > 1 && (
          <FormGroup>
            <FormRow label={periodLabel(scheme)}>
              {({ id }) => (
                <Select
                  id={id}
                  variant="row"
                  value={term}
                  onChange={(e) => {
                    const t = e.target.value as TermId
                    setTerm(t)
                    load(t)
                  }}
                >
                  {periods.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              )}
            </FormRow>
          </FormGroup>
        )}

        <FormGroup
          footer={
            <p>
              Las dos son opcionales. Si apuntas la media exacta, es la que cuenta para la media
              del curso; si no, cuenta la del boletín. Mandan sobre la media calculada con tus
              notas de {termName(term, scheme).toLowerCase()}.
            </p>
          }
        >
          <FormRow label="Nota del boletín" hint="Entera, como sale en el boletín." error={errors.final}>
            {({ id, describedBy, invalid }) => (
              <NumberInput
                id={id}
                variant="row"
                aria-describedby={describedBy}
                aria-invalid={invalid}
                className="text-ink! font-semibold"
                placeholder="Sin poner"
                value={final}
                onChange={(e) => setFinal(e.target.value)}
              />
            )}
          </FormRow>
          <FormRow label="Media exacta" hint="Con todos sus decimales, sin redondear." error={errors.average}>
            {({ id, describedBy, invalid }) => (
              <NumberInput
                id={id}
                variant="row"
                aria-describedby={describedBy}
                aria-invalid={invalid}
                className="text-ink! font-semibold"
                placeholder="Sin poner"
                value={average}
                onChange={(e) => setAverage(e.target.value)}
              />
            )}
          </FormRow>
        </FormGroup>
      </div>
    </Modal>
  )
}
