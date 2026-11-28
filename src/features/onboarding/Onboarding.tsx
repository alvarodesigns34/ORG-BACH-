import { useEffect, useMemo, useRef, useState } from 'react'

import { takeLandingIntent } from '@/landing/entry'
import { ArrowLeft, ArrowRight, Check, Plus } from 'lucide-react'

import { LEVELS, levelOf, type CatalogSubject, type StudyLevel } from '@/data/defaults'
import { nextColor } from '@/domain/palette'
import { PERIOD_SCHEMES, type PeriodScheme, type SubjectColor } from '@/domain/types'
import { useDispatch, useSettings, useStore } from '@/state/StoreProvider'
import { SnapshotsSheet } from '@/features/backup/Backups'
import { listSnapshots } from '@/storage/snapshots'
import { importJSON } from '@/storage/persistence'
import { APP_NAME, BrandMark } from '@/layout/Brand'
import { Checkbox, Field, Input } from '@/ui/fields'
import { Button, cx } from '@/ui/primitives'
import { haptic } from '@/ui/motion'
import { Modal } from '@/ui/Modal'
import { AuthForm } from '@/features/account/Account'
import { SYNC_AVAILABLE } from '@/sync/config'
import { recordConsent } from '@/legal/consent'

type Step = 'perfil' | 'asignaturas'

/**
 * Alta inicial.
 *
 * Dos pasos y nada más: nombre y asignaturas. Todo lo demás —pesos, objetivos,
 * horarios— se configura después, cuando el alumno tenga motivo para hacerlo.
 * Un formulario largo aquí garantiza que nadie llegue al segundo día.
 */
export function Onboarding() {
  const settings = useSettings()
  const dispatch = useDispatch()

  const [step, setStep] = useState<Step>('perfil')
  const [name, setName] = useState(settings.userName)
  const [course, setCourse] = useState(settings.course)
  const [level, setLevel] = useState<StudyLevel | null>(() => levelOf(settings.course))
  const levelInfo = LEVELS.find((l) => l.id === level) ?? null
  // Cómo se divide el curso. Sigue a la etapa (la universidad va por
  // cuatrimestres) hasta que el alumno elige otro a mano.
  const [scheme, setScheme] = useState<PeriodScheme>(settings.periodScheme)
  const [schemeTouched, setSchemeTouched] = useState(false)
  const catalog = levelInfo?.catalog ?? []
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [custom, setCustom] = useState<string[]>([])
  const [customDraft, setCustomDraft] = useState('')
  // «Iniciar sesión» desde la web de presentación abre directamente el acceso.
  const [accepted, setAccepted] = useState(false)
  const [consentError, setConsentError] = useState(false)
  const consentRef = useRef<HTMLDivElement>(null)
  const [signingIn, setSigningIn] = useState(() => SYNC_AVAILABLE && takeLandingIntent() === 'signin')

  const catalogByName = useMemo(() => {
    const map = new Map<string, CatalogSubject>()
    for (const group of LEVELS.flatMap((l) => l.catalog)) {
      for (const subject of group.subjects) map.set(subject.name, subject)
    }
    return map
  }, [])

  const toggle = (name: string) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })

  const goToSubjects = () => {
    if (!name.trim()) {
      setError('Escribe tu nombre para personalizar la aplicación.')
      return
    }
    setError(null)
    setStep('asignaturas')
  }

  const finish = () => {
    if (!accepted) {
      // Sin modal ni texto que grite: la fila tiembla, se ilumina y deja el
      // foco en la casilla para aceptarla con un toque o con Espacio.
      setConsentError(true)
      haptic('tick')
      const row = consentRef.current
      if (row) {
        row.querySelector('input')?.focus({ preventScroll: true })
        row.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          // Temblor corto y amortiguado (4 px), como un campo de contraseña de iOS.
          row.animate(
            [
              { transform: 'translateX(0)' },
              { transform: 'translateX(-4px)' },
              { transform: 'translateX(4px)' },
              { transform: 'translateX(-2.5px)' },
              { transform: 'translateX(1.5px)' },
              { transform: 'translateX(0)' },
            ],
            { duration: 380, easing: 'cubic-bezier(0.25, 1, 0.5, 1)' },
          )
        }
      }
      return
    }
    recordConsent()
    const chosen = [...picked, ...custom]
    if (chosen.length > 0) {
      const used: SubjectColor[] = []
      dispatch({
        type: 'subject/addMany',
        subjects: chosen.map((subjectName) => {
          const preset = catalogByName.get(subjectName)
          const color = preset?.color ?? nextColor(used)
          used.push(color)
          return {
            name: subjectName,
            color,
            weight: preset?.weight ?? 4,
            schedule: [],
            // Sin categorías: cada nota pondera directamente sobre el 100 %
            // de la asignatura hasta que el alumno decida repartirla él mismo
            // desde la ficha. Un reparto de ejemplo (70/20/10) que nadie pidió
            // hacía que un peso puesto a mano se calculara sobre esa plantilla
            // en vez de sobre el total.
            categories: [],
          }
        }),
      })
    }

    dispatch({
      type: 'settings/update',
      patch: {
        userName: name.trim(),
        course: course.trim(),
        periodScheme: scheme,
        onboarded: true,
      },
    })
  }

  const total = picked.size + custom.length

  return (
    <>
      <div className="min-h-dvh grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[5fr_7fr] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        {/* --- Columna de presentación --- */}
        <div className="hidden lg:flex flex-col justify-between p-12 xl:p-16 bg-surface border-r border-hairline">
          <div className="flex items-center gap-3">
            <BrandMark size={34} />
            <span className="display text-[1.125rem]">{APP_NAME}</span>
          </div>

          <div className="max-w-[30ch]">
            <p className="eyebrow mb-5">Curso {settings.academicYear}</p>
            <h1 className="display text-[3rem] xl:text-[3.5rem] leading-[1.02] tracking-[-0.018em]">
              Todo el curso,
              <br />
              en un sitio.
            </h1>
            <p className="text-[0.9375rem] text-ink-2 mt-6 leading-relaxed">
              Tareas, exámenes, horario y notas. Funciona sin cuenta y sin conexión; si
              quieres, crea una para tenerlo en el móvil y en el ordenador.
            </p>
          </div>

          <p className="text-[0.75rem] text-ink-3">
            Podrás cambiar cualquiera de estas opciones más adelante en Ajustes.
          </p>
        </div>

        {/* --- Columna de formulario --- */}
        <div className="flex flex-col justify-center px-6 sm:px-10 lg:px-16 py-12">
          <div className="w-full max-w-[540px] mx-auto lg:mx-0">
            <div className="lg:hidden flex items-center gap-2.5 mb-10">
              <BrandMark size={30} />
              <span className="display text-[0.9375rem]">{APP_NAME}</span>
            </div>

            <StepDots step={step} />

            {step === 'perfil' ? (
              <div className="animate-rise-soft">
                <h2 className="display text-[1.75rem] leading-tight tracking-[-0.015em] mt-6">
                  Empecemos por lo básico
                </h2>
                <p className="text-[0.875rem] text-ink-3 mt-2">
                  Solo se usa para saludarte y para etiquetar tus datos.
                </p>

                <div className="flex flex-col gap-4 mt-8">
                  <Field label="¿Cómo te llamas?" required error={error}>
                    {({ id, describedBy }) => (
                      <Input
                        id={id}
                        aria-describedby={describedBy}
                        value={name}
                        autoFocus
                        placeholder="Tu nombre"
                        onChange={(e) => {
                          setName(e.target.value)
                          if (error) setError(null)
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && goToSubjects()}
                      />
                    )}
                  </Field>

                  <div>
                    <p className="text-[0.875rem] font-medium text-ink-2 mb-2">¿Qué estudias?</p>
                    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Etapa">
                      {LEVELS.map((l) => {
                        const active = level === l.id
                        return (
                          <button
                            key={l.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => {
                              setLevel(l.id)
                              // Las asignaturas marcadas de otra etapa no aplican.
                              setPicked(new Set())
                              if (!schemeTouched) setScheme(defaultSchemeFor(l.id))
                            }}
                            className={cx(
                              'pressable inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-[0.875rem] transition-colors',
                              active
                                ? 'bg-accent-fill text-white font-semibold'
                                : 'bg-fill text-ink-2 hover:text-ink',
                            )}
                          >
                            {active && <Check className="size-3.5" strokeWidth={3} />}
                            {l.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-[0.875rem] font-medium text-ink-2 mb-2">¿Cómo se divide tu curso?</p>
                    <div
                      className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-[14px] bg-fill"
                      role="radiogroup"
                      aria-label="Periodos del curso"
                    >
                      {PERIOD_SCHEMES.map((option) => {
                        const active = scheme === option.id
                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => {
                              setScheme(option.id)
                              setSchemeTouched(true)
                            }}
                            className={cx(
                              'pressable flex flex-col items-center justify-center gap-0.5 h-12 rounded-[10px] transition-[background-color,color,box-shadow] duration-200',
                              active
                                ? 'bg-raised shadow-[0_1px_3px_rgb(0_0_0/0.12)] text-ink'
                                : 'text-ink-3 hover:text-ink-2',
                            )}
                          >
                            <span className="text-[0.8125rem] font-semibold leading-none">{option.label}</span>
                            <span className="text-[0.6875rem] leading-none tabular-nums">
                              {option.periods.length === 1 ? 'Un periodo' : `${option.periods.length} periodos`}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <Field label="Curso (opcional)">
                    {({ id }) => (
                      <Input
                        id={id}
                        value={course}
                        placeholder={levelInfo ? `p. ej. ${levelInfo.example}` : 'p. ej. 2.º de ESO'}
                        onChange={(e) => setCourse(e.target.value)}
                      />
                    )}
                  </Field>
                </div>

                <Button
                  variant="primary"
                  size="lg"
                  onClick={goToSubjects}
                  className="mt-8 w-full sm:w-auto"
                >
                  Continuar
                  <ArrowRight className="size-4" />
                </Button>

                <RestoreLinks />

                {SYNC_AVAILABLE && (
                  <div className="mt-10 pt-6 border-t border-hairline">
                    <p className="text-[0.875rem] text-ink-2">
                      ¿Ya usas {APP_NAME} en otro dispositivo?
                    </p>
                    <Button
                      variant="ghost"
                      onClick={() => setSigningIn(true)}
                      className="-ml-3.5 mt-1"
                    >
                      Iniciar sesión y recuperar mi curso
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="animate-rise">
                <h2 className="display text-[1.75rem] leading-tight tracking-[-0.015em] mt-6">
                  ¿Qué asignaturas tienes?
                </h2>
                <p className="text-[0.875rem] text-ink-3 mt-2">
                  {catalog.length > 0
                    ? 'Marca las tuyas y añade las que falten. Puedes saltarte este paso y hacerlo después.'
                    : 'Escríbelas una a una: las que quieras, con el nombre que quieras. También puedes añadirlas después.'}
                </p>

                <div className="flex flex-col gap-6 mt-7 max-h-[46vh] overflow-y-auto pr-1 -mr-1">
                  {catalog.map((group) => (
                    <div key={group.id}>
                      <p className="eyebrow mb-1">{group.label}</p>
                      <p className="text-[0.75rem] text-ink-3 mb-2.5">{group.hint}</p>
                      <div className="flex flex-wrap gap-2">
                        {group.subjects.map((subject) => {
                          const active = picked.has(subject.name)
                          return (
                            <button
                              key={subject.name}
                              type="button"
                              aria-pressed={active}
                              onClick={() => toggle(subject.name)}
                              className={cx(
                                'pressable inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full',
                                'text-[0.8125rem]',
                                active
                                  ? 'bg-accent-fill text-white font-semibold'
                                  : 'bg-fill text-ink-2 hover:text-ink',
                              )}
                            >
                              {active && <Check className="size-3.5" strokeWidth={3} />}
                              {subject.name}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ))}

                  {custom.length > 0 && (
                    <div>
                      <p className="eyebrow mb-2.5">Añadidas por ti</p>
                      <div className="flex flex-wrap gap-2">
                        {custom.map((name) => (
                          <button
                            key={name}
                            type="button"
                            aria-pressed
                            onClick={() => setCustom((prev) => prev.filter((n) => n !== name))}
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-sm border bg-accent-quiet border-accent/40 text-accent font-semibold text-[0.8125rem]"
                          >
                            <Check className="size-3.5" strokeWidth={3} />
                            {name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex gap-2 mt-5">
                  <Input
                    value={customDraft}
                    placeholder={levelInfo?.customHint ?? 'Nombre de la asignatura'}
                    aria-label="Añadir otra asignatura"
                    onChange={(e) => setCustomDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter') return
                      e.preventDefault()
                      const value = customDraft.trim()
                      if (value && !custom.includes(value)) setCustom((prev) => [...prev, value])
                      setCustomDraft('')
                    }}
                  />
                  <Button
                    aria-label="Añadir asignatura"
                    disabled={!customDraft.trim()}
                    onClick={() => {
                      const value = customDraft.trim()
                      const norm = (s: string) =>
                        s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                      const needle = norm(value)
                      const exists =
                        [...picked].some((p) => norm(p) === needle) ||
                        custom.some((c) => norm(c) === needle)
                      if (value && !exists) setCustom((prev) => [...prev, value])
                      setCustomDraft('')
                    }}
                  >
                    <Plus className="size-4" />
                  </Button>
                </div>

                <div
                  ref={consentRef}
                  className={cx(
                    'consent-row flex items-start gap-3 mt-8',
                    consentError && 'consent-row-alert',
                  )}
                >
                  <Checkbox
                    checked={accepted}
                    onChange={(v) => {
                      setAccepted(v)
                      if (v) setConsentError(false)
                    }}
                    label="Tengo al menos 14 años y acepto las condiciones de uso y la política de privacidad"
                    hideLabel
                    size="sm"
                    className="mt-0.5"
                  />
                  <p
                    className="text-[0.875rem] leading-snug text-ink-2 cursor-pointer select-none"
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest('a')) return
                      setAccepted((v) => {
                        const next = !v
                        if (next) setConsentError(false)
                        return next
                      })
                    }}
                  >
                    Tengo al menos 14 años y acepto las{' '}
                    <a href={`${import.meta.env.BASE_URL}legal/condiciones.html`} target="_blank" rel="noopener" className="text-accent underline-offset-2 hover:underline">
                      condiciones de uso
                    </a>{' '}
                    y la{' '}
                    <a href={`${import.meta.env.BASE_URL}legal/privacidad.html`} target="_blank" rel="noopener" className="text-accent underline-offset-2 hover:underline">
                      política de privacidad
                    </a>
                    .
                  </p>
                </div>
                {consentError && (
                  <p role="alert" className="text-[0.8125rem] text-danger mt-2 pl-[32px]">
                    Marca la casilla para empezar.
                  </p>
                )}

                <div className="flex items-center gap-3 mt-6">
                  <Button variant="ghost" onClick={() => setStep('perfil')} aria-label="Atrás">
                    <ArrowLeft className="size-4" />
                    <span className="max-sm:sr-only">Atrás</span>
                  </Button>
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={finish}
                    className="ml-auto max-sm:flex-1 min-w-0"
                  >
                    {total > 0
                      ? `Empezar con ${total} asignatura${total === 1 ? '' : 's'}`
                      : 'Empezar sin asignaturas'}
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal open={signingIn} onClose={() => setSigningIn(false)} title="Iniciar sesión" size="sm">
        <p className="text-[0.875rem] text-ink-2 mb-5">
          Al entrar se descarga tu curso. Este dispositivo se mantendrá sincronizado con los demás.
        </p>
        <AuthForm onDone={() => setSigningIn(false)} />
      </Modal>
    </>
  )
}

/** Esquema de periodos más habitual en cada etapa. */
function defaultSchemeFor(level: StudyLevel): PeriodScheme {
  return level === 'universidad' ? 'cuatrimestres' : 'trimestres'
}

function StepDots({ step }: { step: Step }) {
  const steps: Step[] = ['perfil', 'asignaturas']
  const index = steps.indexOf(step)
  return (
    <div className="flex items-center gap-2" role="group" aria-label={`Paso ${index + 1} de 2`}>
      {steps.map((s, i) => (
        <span
          key={s}
          aria-hidden
          className={cx(
            'h-1 rounded-full transition-all duration-300 ease-out',
            i <= index ? 'bg-accent' : 'bg-hairline-strong',
            i === index ? 'w-8' : 'w-4',
          )}
        />
      ))}
      <span className="text-[0.75rem] text-ink-3 ml-1.5 tabular-nums">Paso {index + 1} de 2</span>
    </div>
  )
}

/**
 * Recuperar un curso sin cuenta: una copia automática de este dispositivo
 * (si la hay; por ejemplo, tras «Empezar de cero») o un archivo exportado.
 */
function RestoreLinks() {
  const { replaceAndSave } = useStore()
  const [snapshots, setSnapshots] = useState(0)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void listSnapshots().then((list) => setSnapshots(list.length))
  }, [])

  return (
    <div className="mt-8 flex flex-wrap items-center gap-x-1 gap-y-1 -ml-3.5">
      {snapshots > 0 && (
        <Button variant="ghost" onClick={() => setOpen(true)}>
          Restaurar una copia automática
        </Button>
      )}
      <Button variant="ghost" onClick={() => file.current?.click()}>
        Importar una copia
      </Button>
      {error && <p className="w-full pl-3.5 text-[0.8125rem] text-danger">{error}</p>}
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={async (e) => {
          const picked = e.target.files?.[0]
          e.target.value = ''
          if (!picked) return
          const result = importJSON(await picked.text())
          if (!result.ok) setError(result.error)
          else replaceAndSave(result.data)
        }}
      />
      <SnapshotsSheet open={open} onClose={() => setOpen(false)} />
    </div>
  )
}
