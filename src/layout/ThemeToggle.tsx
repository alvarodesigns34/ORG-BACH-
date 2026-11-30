import { Monitor, Moon, Sun } from 'lucide-react'

import { useDispatch, useSettings } from '@/state/StoreProvider'
import type { ThemePreference } from '@/domain/types'
import { Segmented } from '@/ui/primitives'

const OPTIONS: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
  { value: 'light', label: 'Claro', Icon: Sun },
  { value: 'dark', label: 'Oscuro', Icon: Moon },
  { value: 'system', label: 'Automático', Icon: Monitor },
]

/**
 * Tres estados explícitos en lugar de un interruptor de dos.
 * «Automático» debe poder elegirse: es el que sigue al sistema del alumno.
 * Es un segmentado de cristal como los demás: se desliza con el dedo.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const settings = useSettings()
  const dispatch = useDispatch()
  return (
    <Segmented
      label="Tema de la aplicación"
      size="sm"
      className={className}
      value={settings.theme}
      onChange={(theme) => dispatch({ type: 'settings/update', patch: { theme } })}
      options={OPTIONS.map(({ value, label, Icon }) => ({
        value,
        label,
        iconOnly: true,
        icon: <Icon className="size-[15px]" strokeWidth={2} />,
      }))}
    />
  )
}
