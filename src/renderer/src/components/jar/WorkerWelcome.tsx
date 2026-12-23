import { useWorkerTheme } from './worker-theme'
import { Layers, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { State } from './bridge'
import type { workerActions } from './actions'

export function WorkerWelcome({
  state,
  linking,
  actions
}: {
  state: State
  linking: boolean
  actions: ReturnType<typeof workerActions>
}): React.JSX.Element {
  const t = useTranslate()
  const theme = useWorkerTheme()?.theme
  return (
    <div
      className="flex flex-1 items-center justify-center p-6"
      style={{ backgroundColor: theme?.background, color: theme?.foreground }}
    >
      <div className="flex flex-col gap-3 items-center max-w-sm text-center">
        <Layers className="size-6 opacity-75" />
        <h1 className="text-base font-semibold">
          {state.workers.length
            ? t('jar.selectWorker', 'Select a worker')
            : t('jar.startWorker', 'Start a worker')}
        </h1>
        <p className="text-sm opacity-75">
          {state.workers.length
            ? t('jar.openFromProjects', 'Choose a worker under Projects to open its terminal.')
            : t('jar.workerIntro', 'Choose a project, then select Local or a remote computer.')}
        </p>
        <div className="max-h-48 overflow-auto scrollbar-sleek w-full">
          {state.projects.map((project) => (
            <Button
              key={project.id}
              variant="ghost"
              className="w-full justify-center"
              disabled={linking}
              onClick={() =>
                actions.form(
                  t('jar.addWorkerName', 'Add worker · {{name}}', { name: project.name }),
                  'create',
                  project
                )
              }
            >
              <Plus />
              <span className="truncate">
                {t('jar.addWorkerToName', 'Add worker to {{name}}', { name: project.name })}
              </span>
            </Button>
          ))}
        </div>
      </div>
    </div>
  )
}
