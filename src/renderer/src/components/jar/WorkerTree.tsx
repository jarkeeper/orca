import { ChevronDown, ChevronRight, Ellipsis, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { HostDot } from './Health'
import { send, type State, type Worker } from './bridge'
import type { workerActions } from './actions'

export function WorkerTree({
  state,
  current,
  reconnecting,
  online,
  collapsed,
  fold,
  select,
  actions,
  linking
}: {
  state: State
  current: string
  reconnecting: boolean
  online: boolean
  collapsed: string[]
  fold: (id: string) => void
  select: (w: Worker) => void
  actions: ReturnType<typeof workerActions>
  linking: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const { form, menu, move, projectMenu } = actions
  const projects = state.projects.filter((p) => !p.id.startsWith('local:'))
  return (
    <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek px-3 py-1 space-y-2">
      {state.projects.map((p) => (
        <section
          key={p.id}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const w = state.workers.find((w) => w.id === e.dataTransfer.getData('jar-worker'))
            if (w) {
              move(w, p.id)
              return
            }
            const src = e.dataTransfer.getData('jar-project')
            if (
              src &&
              src !== p.id &&
              !p.id.startsWith('local:') &&
              projects.some((v) => v.id === src)
            ) {
              const ids = projects.map((v) => v.id).filter((v) => v !== src)
              ids.splice(ids.indexOf(p.id), 0, src)
              send({ op: 'order', ids })
            }
          }}
        >
          <div
            className="flex items-center"
            draggable={!p.id.startsWith('local:')}
            onDragStart={(e) => e.dataTransfer.setData('jar-project', p.id)}
          >
            <Button
              variant="ghost"
              size="sm"
              className="min-w-0 flex-1 justify-start"
              onClick={() => fold(p.id)}
            >
              {collapsed.includes(p.id) ? <ChevronRight /> : <ChevronDown />}
              <span className="truncate">{p.name}</span>
            </Button>
            {(!p.id.startsWith('local:') || p.id.startsWith('local:custom:')) && (
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={t('jar.projectOptions', 'Project options')}
                disabled={!online && !p.id.startsWith('local:')}
                onClick={() => projectMenu(p)}
              >
                <Ellipsis />
              </Button>
            )}
            <Button
              size="icon-xs"
              variant="ghost"
              disabled={!!linking}
              title={t('jar.addWorkerToName', 'Add worker to {{name}}', { name: p.name })}
              aria-label={t('jar.addWorkerToName', 'Add worker to {{name}}', { name: p.name })}
              onClick={() =>
                form(t('jar.addWorkerName', 'Add worker · {{name}}', { name: p.name }), 'create', p)
              }
            >
              <Plus />
            </Button>
          </div>
          {!collapsed.includes(p.id) &&
            state.workers
              .filter((w) => w.project === p.id)
              .map((w) => {
                const h = state.hosts.find((h) => h.id === w.host)
                return (
                  <div
                    key={w.id}
                    data-current={current === w.id || undefined}
                    className={`flex items-center rounded-md ${
                      current === w.id ? 'bg-sidebar-foreground/10' : ''
                    }`}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('jar-worker', w.id)}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      menu(w)
                    }}
                  >
                    <Button
                      variant="ghost"
                      size="lg"
                      className="flex-1 min-w-0 justify-start"
                      aria-current={current === w.id ? 'true' : undefined}
                      onClick={() => select(w)}
                    >
                      {current === w.id && w.host !== 'local' && (reconnecting || !online) ? (
                        <span
                          className="size-2 rounded-full bg-muted-foreground animate-pulse shrink-0"
                          role="status"
                          aria-label={t('jar.reconnecting', 'Reconnecting…')}
                        />
                      ) : (
                        <HostDot online={w.host === 'local' || (online && !!h?.online)} />
                      )}
                      <span className="text-left min-w-0">
                        <span
                          className={
                            current === w.id ? 'block truncate font-semibold' : 'block truncate'
                          }
                        >
                          {w.name}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground font-normal">
                          {w.host === 'local' ? t('jar.local', 'Local') : h?.name}
                        </span>
                      </span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t('jar.workerOptions', 'Worker options')}
                      onClick={() => menu(w)}
                    >
                      <Ellipsis />
                    </Button>
                  </div>
                )
              })}
        </section>
      ))}
    </div>
  )
}

export function WorkerNotice({
  alarm,
  dismiss
}: {
  alarm: string
  dismiss: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      role="alert"
      className="mx-2 flex items-center gap-2 p-2 border rounded-md bg-card text-xs"
    >
      <span className="flex-1 min-w-0 break-words">{alarm}</span>
      <Button
        aria-label={t('jar.dismissError', 'Dismiss error')}
        variant="ghost"
        size="icon-xs"
        onClick={() => dismiss()}
      >
        <X />
      </Button>
    </div>
  )
}
