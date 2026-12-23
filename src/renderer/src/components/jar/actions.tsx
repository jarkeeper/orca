import { hasUnsavedFiles } from './worker-documents'
import { ComputerList } from './ComputerList'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { Server, Monitor, Plus, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { report, send, type State, type Worker, type Project } from './bridge'
export type Modal = {
  title: string
  content?: React.ReactNode
  form?: { op: string; p?: Project; name?: string }
}
import type { Translate } from '@/i18n/use-translate'
const computerRow =
  'flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 hover:bg-muted has-checked:bg-accent has-checked:font-medium has-focus-visible:ring-2 has-focus-visible:ring-ring has-disabled:cursor-default has-disabled:opacity-50'
export function workerActions(
  t: Translate,
  state: State | undefined,
  online: boolean,
  collapsed: string[],
  fold: (id: string) => void,
  show: (v: Modal | undefined) => void,
  addHost: () => void,
  create: (worker: Worker) => void,
  changeLocal: (worker: Worker, project?: string) => void,
  changeProject: (op: string, name: string, p?: Project) => void
): {
  confirm: (text: string, action: () => void) => void
  renderForm: (modal: Modal) => React.ReactNode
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
            {t('jar.cancel', 'Cancel')}
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              show(undefined)
              action()
            }}
          >
            {t('jar.confirm', 'Confirm')}
          </Button>
        </div>
      )
    })
  }
  function form(title: string, op: string, p?: Project): void {
    show({ title, form: { op, p } })
  }
  function renderForm(modal: Modal): React.ReactNode {
    if (!modal.form) {
      return modal.content
    }
    const { op, p, name: initialName } = modal.form
    const worker = op === 'create'
    return (
      <form
        className="space-y-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          const name = String(fd.get('name')).trim()
          if (!name) {
            return
          }
          const id = createNonSecureContextUuid()
          if (worker && p) {
            create({ id, name, project: p.id, host: String(fd.get('host')), folder: '' })
            if (collapsed.includes(p.id)) {
              fold(p.id)
            }
          } else {
            changeProject(op, name, p)
          }
          show(undefined)
        }}
      >
        <label className="block space-y-1">
          <span className="font-medium">
            {worker ? t('jar.workerName', 'Worker name') : t('jar.name', 'Name')}
          </span>
          <Input
            required
            maxLength={80}
            name="name"
            defaultValue={op === 'rename' ? p?.name : (initialName ?? '')}
            placeholder={
              worker
                ? t('jar.backendEngineer', 'Backend Engineer')
                : t('jar.engineering', 'Engineering')
            }
          />
        </label>
        {worker && (
          <fieldset className="min-w-0" aria-labelledby="worker-computer">
            <div className="mb-1.5 flex items-center justify-between">
              <span id="worker-computer" className="font-medium">
                {t('jar.computer', 'Computer')}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="text-muted-foreground"
                onClick={(event) => {
                  const name = String(
                    new FormData(event.currentTarget.form ?? undefined).get('name') ?? ''
                  )
                  show({ title: modal.title, form: { op, p, name } })
                  addHost()
                }}
              >
                <Plus />
                {online
                  ? t('jar.addComputer', 'Add computer')
                  : t('jar.signInToJar', 'Sign in to Jar')}
              </Button>
            </div>
            <div className="space-y-1 rounded-lg border p-1">
              <label className={computerRow}>
                <input
                  className="peer sr-only"
                  type="radio"
                  name="host"
                  value="local"
                  defaultChecked
                  required
                />
                <Monitor className="size-4 shrink-0 text-muted-foreground" />
                {t('jar.local', 'Local')}
                <Check className="ml-auto size-4 opacity-0 peer-checked:opacity-100" />
              </label>
              <ComputerList hosts={state?.hosts ?? []}>
                {(h) => (
                  <label key={h.id} className={computerRow}>
                    <input
                      className="peer sr-only"
                      type="radio"
                      name="host"
                      value={h.id}
                      required
                      disabled={!online || !h.online}
                    />
                    <Server className="size-4 shrink-0 text-muted-foreground" />
                    <span className="truncate">{h.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {online && h.online ? t('jar.online', 'Online') : t('jar.offline', 'Offline')}
                    </span>
                    <Check className="ml-auto size-4 shrink-0 opacity-0 peer-checked:opacity-100" />
                  </label>
                )}
              </ComputerList>
            </div>
          </fieldset>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => show(undefined)}>
            {t('jar.cancel', 'Cancel')}
          </Button>
          <Button>
            {worker
              ? t('jar.createWorker', 'Create worker')
              : op === 'project'
                ? t('jar.createProject', 'Create project')
                : t('jar.save', 'Save')}
          </Button>
        </div>
      </form>
    )
  }
  function projectMenu(p: Project): void {
    show({
      title: p.name,
      content: (
        <div className="flex flex-col gap-2">
          <Button
            variant="outline"
            onClick={() => form(t('jar.renameProject', 'Rename project'), 'rename', p)}
          >
            {t('jar.renameProject', 'Rename project')}
          </Button>
          <Button
            variant="outline"
            disabled={state?.workers.some((w) => w.project === p.id)}
            onClick={() =>
              confirm(t('jar.confirmDeleteProject', 'Delete empty project?'), () =>
                changeProject('dropProject', '', p)
              )
            }
          >
            {t('jar.deleteEmptyProject', 'Delete empty project')}
          </Button>
        </div>
      )
    })
  }
  function move(w: Worker, project: string): void {
    if (w.host === 'local') {
      changeLocal(w, project)
    } else if (!project.startsWith('local:')) {
      send({ op: 'move', worker: w.id, project })
    } else {
      return
    }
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
          <span className="text-xs text-muted-foreground">
            {t('jar.moveToProject', 'Move to project')}
          </span>
          {state?.projects
            .filter((p) => p.id !== w.project && (w.host === 'local' || !p.id.startsWith('local:')))
            .map((p) => (
              <Button key={p.id} variant="outline" onClick={() => move(w, p.id)}>
                {p.name}
              </Button>
            ))}
          <Button
            variant="ghost"
            onClick={() =>
              confirm(
                t(
                  'jar.deleteNameAndStopAll',
                  'Delete {{name}} and stop all its terminals? Files will stay on the computer.',
                  { name: w.name }
                ),
                () => {
                  if (w.host === 'local') {
                    changeLocal(w)
                    return
                  }
                  if (hasUnsavedFiles(w.id)) {
                    report(
                      t(
                        'jar.saveBeforeDelete',
                        'Open this worker and save or discard its pending edits before deleting it.'
                      )
                    )
                    return
                  }
                  send({ op: 'destroy', worker: w.id })
                }
              )
            }
          >
            {t('jar.deleteWorker', 'Delete worker')}
          </Button>
        </div>
      )
    })
  }
  return { confirm, form, renderForm, move, menu, projectMenu }
}
