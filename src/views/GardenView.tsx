import { Page, PageHeader } from '@/layout/AppShell'
import { GardenScreen } from '@/features/garden/Garden'
import { useSubjectMap } from '@/state/selectors'

/**
 * Jardín: un juego tranquilo que crece con lo que estudias, las tareas que
 * completas y los exámenes que bordas. Ver `domain/garden.ts`.
 */
export function GardenView() {
  const subjects = useSubjectMap()
  return (
    <Page className="max-w-[1080px]">
      <PageHeader title="Jardín" subtitle="Estudia, completa tareas y haz florecer tus plantas" />
      <GardenScreen subjects={subjects} />
    </Page>
  )
}
