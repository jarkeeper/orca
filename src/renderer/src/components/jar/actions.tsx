import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { Server, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { send, type State, type Worker, type Project } from './bridge'
type Modal = { title: string; content: React.ReactNode }
export function workerActions(
  state: State | undefined,
  online: boolean,
  collapsed: string[],
  fold: (id: string) => void,
  show: (v: Modal | undefined) => void,
  addHost: () => void,
  setPending: (value: string) => void
): {
  confirm: (text: string, action: () => void) => void
  form: (title: string, op: string, p?: Project) => void
  move: (w: Worker, project: string) => void
  menu: (w: Worker) => void
  projectMenu: (p: Project) => void
} {
  function confirm(text: string, action: () => void): void {
    show({
      title: text,
      content: (
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => show(undefined)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              show(undefined)
              action()
            }}
          >
            Confirm
          </Button>
        </div>
      )
    })
  }
  function form(title: string, op: string, p?: Project): void {
    const worker = op === 'create'
    show({
      title,
      content: (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            const name = String(fd.get('name')).trim()
            if (!name) {
              return
            }
            const id = createNonSecureContextUuid()
            if (worker) {
              setPending(id)
              if (p && collapsed.includes(p.id)) {
                fold(p.id)
              }
            }
            send({ op, name, project: p?.id, host: fd.get('host'), worker: id })
            show(undefined)
          }}
        >
          <label className="block space-y-1">
            <span>Name</span>
            <Input
              required
              maxLength={80}
              name="name"
              defaultValue={op === 'rename' ? p?.name : ''}
              placeholder={worker ? 'Backend Engineer' : 'Engineering'}
            />
          </label>
          {worker && (
            <>
              <label className="block space-y-2">
                <span>Computer</span>
                {state?.hosts.map((h) => (
                  <span key={h.id} className="flex items-center gap-2 p-2 border rounded-md">
                    <input
                      type="radio"
                      name="host"
                      value={h.id}
                      required
                      disabled={!h.online}
                      defaultChecked={state.hosts.find((v) => v.online)?.id === h.id}
                    />
                    <Server className="size-4" />
                    {h.name}
                    {!h.online && ' · Offline'}
                  </span>
                ))}
              </label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  show(undefined)
                  addHost()
                }}
              >
                <Plus />
                Add computer
              </Button>
            </>
          )}
          <div className="flex justify-end">
            <Button disabled={!online || (worker && !state?.hosts.some((h) => h.online))}>
              {worker ? 'Create worker' : op === 'project' ? 'Create project' : 'Save'}
            </Button>
          </div>
        </form>
      )
    })
  }
  function projectMenu(p: Project): void {
    show({
      title: p.name,
      content: (
        <div className="flex flex-col gap-2">
          <Button variant="outline" onClick={() => form('Rename project', 'rename', p)}>
            Rename project
          </Button>
          <Button
            variant="outline"
            disabled={state?.workers.some((w) => w.project === p.id)}
            onClick={() =>
              confirm('Delete empty project?', () => send({ op: 'dropProject', project: p.id }))
            }
          >
            Delete empty project
          </Button>
        </div>
      )
    })
  }
  function move(w: Worker, project: string): void {
    send({ op: 'move', worker: w.id, project })
    if (collapsed.includes(project)) {
      fold(project)
    }
    show(undefined)
  }
  function menu(w: Worker): void {
    show({
      title: w.name,
      content: (
        <div className="flex flex-col gap-2">
          <span className="text-xs text-muted-foreground">Move to project</span>
          {state?.projects
            .filter((p) => p.id !== w.project)
            .map((p) => (
              <Button key={p.id} variant="outline" onClick={() => move(w, p.id)}>
                {p.name}
              </Button>
            ))}
          <Button
            variant="ghost"
            onClick={() =>
              confirm(
                `Delete ${w.name} and stop all its terminals? Files will stay on the computer.`,
                () => send({ op: 'destroy', worker: w.id })
              )
            }
          >
            Delete worker
          </Button>
        </div>
      )
    })
  }
  return { confirm, form, move, menu, projectMenu }
}
