import { Check, Palette, Sparkles, Type } from 'lucide-react'

import { ListRow } from '@/ui/list'
import { ACCENTS, setLook, useLook, type AmbientMode, type TextSize } from '@/ui/look'
import { haptic } from '@/ui/motion'
import { Segmented, cx } from '@/ui/primitives'
import { TINT } from '@/ui/tints'

/**
 * Filas de Apariencia que son de este dispositivo: color principal, fondo y
 * tamaño del texto (ver ui/look.ts). El tema claro/oscuro sigue en los
 * ajustes de la cuenta.
 */
export function AppearanceRows() {
  const look = useLook()
  return (
    <>
      <li className="list-item" data-icon="">
        <div className="flex items-center gap-3 pl-4">
          <span
            aria-hidden
            className="tile grid place-items-center size-[30px] rounded-[8px] text-white shrink-0"
            style={{ background: 'linear-gradient(180deg, color-mix(in srgb, var(--c-accent-fill) 72%, white), var(--c-accent-fill))' }}
          >
            <Palette className="size-[17px]" strokeWidth={2.2} />
          </span>
          <span className="list-row-body flex-1 min-w-0 flex items-center min-h-[3.25rem] pr-4">
            <span className="flex-1 text-[1rem] text-ink">Color principal</span>
            <span className="text-[1rem] text-ink-3">
              {ACCENTS.find((a) => a.id === look.accent)?.label}
            </span>
          </span>
        </div>
        <div
          role="radiogroup"
          aria-label="Color principal"
          className="hit-kids flex flex-wrap justify-between gap-y-3 px-4 pb-4 pt-1 sm:justify-start sm:gap-x-3.5 sm:pl-[3.625rem]"
        >
          {ACCENTS.map((accent) => {
            const on = accent.id === look.accent
            return (
              <button
                key={accent.id}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={accent.label}
                onClick={() => {
                  haptic()
                  setLook({ accent: accent.id })
                }}
                className={cx(
                  'accent-swatch pressable relative grid place-items-center size-9 rounded-full',
                  on && 'is-on',
                )}
                style={{ ['--sw' as string]: accent.swatch }}
              >
                {on && <Check className="relative size-4 text-white" strokeWidth={3.2} />}
              </button>
            )
          })}
        </div>
      </li>
      <ListRow
        icon={Sparkles}
        tint={TINT.cyan}
        label="Fondo"
        accessory={
          <Segmented<AmbientMode>
            label="Fondo de la aplicación"
            size="sm"
            value={look.ambient}
            onChange={(ambient) => setLook({ ambient })}
            options={[
              { value: 'color', label: 'Color' },
              { value: 'asignatura', label: 'Clase' },
              { value: 'liso', label: 'Liso' },
            ]}
          />
        }
      />
      <ListRow
        icon={Type}
        tint={TINT.gray}
        label="Texto"
        accessory={
          <Segmented<TextSize>
            label="Tamaño del texto"
            size="sm"
            value={look.text}
            onChange={(text) => setLook({ text })}
            options={[
              { value: 'normal', label: 'Normal' },
              { value: 'grande', label: 'Grande' },
            ]}
          />
        }
      />
    </>
  )
}
