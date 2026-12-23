import { useTranslate } from '@/i18n/use-translate'
import { ComputerPopup } from './ComputerList'
import { workerActions } from './actions'
import { useEffect, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Ellipsis,
  House,
  Layers,
  LogOut,
  Plus,
  Server,
  Terminal,
  X
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Header, SignIn } from './SignIn'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { bridge, remember, recalled, send, type State } from './bridge'
import { Workspace } from './Workspace'
import { Health, HostDot } from './Health'
import { Enrollment } from './Enrollment'
type Modal = { title: string; content: React.ReactNode }
export function Jar({ legacy }: { legacy: () => void }): React.JSX.Element {
  const t = useTranslate()
  const [state, set] = useState<State>()
  const [current, pick] = useState(recalled('worker'))
  const [computers, manage] = useState(false)
  const [online, connect] = useState(false)
  const [alarm, warn] = useState('')
  const [modal, show] = useState<Modal>()
  const [installing, install] = useState(false)
  const [status, progress] = useState('')
  const [collapsed, collapse] = useState(recalled('collapsed').split(','))
  const [popup, pop] = useState(false)
  const [busy, wait] = useState(false)
  const [pending, setPending] = useState('')

  function select(id: string): void {
    manage(false)
    pick(id)
    remember('worker', id)
    pop(false)
  }
  function fold(id: string): void {
    const ids = collapsed.includes(id) ? collapsed.filter((v) => v !== id) : [...collapsed, id]
    collapse(ids)
    remember('collapsed', ids.join(','))
  }
  useEffect(() => {
    document.title = 'Jar'
    const off = bridge.listen((m) => {
      if (m.op === 'state') {
        set({ projects: m.projects, hosts: m.hosts, workers: m.workers })
        connect(true)
        wait(false)
      }
      if (m.op === 'lost') {
        connect(false)
        wait(false)
        warn(t('jar.connectionLostRetrying', 'Connection lost. Retrying…'))
      }
      if (m.op === 'denied') {
        set(undefined)
        connect(false)
        wait(false)
        warn(t('jar.signInFailedCheckThe', 'Sign-in failed. Check the password and paired Mac.'))
      }
      if (m.op === 'error') {
        warn(m.error)
        setPending('')
      }
      if (m.op === 'setup') {
        progress(m.label)
      }
    })
    const error = (ev: Event): void => {
      if (ev instanceof CustomEvent && typeof ev.detail === 'string') {
        warn(ev.detail)
      }
    }
    window.addEventListener('jar-error', error)
    return () => {
      off()
      window.removeEventListener('jar-error', error)
    }
  }, [t])
  useEffect(() => {
    if (online) {
      warn('')
    }
  }, [online])
  useEffect(() => {
    if (pending && state?.workers.some((w) => w.id === pending)) {
      select(pending)
      setPending('')
    }
  }, [state, pending])
  function addHost(): void {
    pop(false)
    progress('')
    install(true)
  }
  const { confirm, form, move, menu, projectMenu } = workerActions(
    t,
    state,
    online,
    collapsed,
    fold,
    show,
    addHost,
    setPending
  )
  const worker = state?.workers.find((w) => w.id === current)
  const computer = state?.hosts.find((h) => h.id === worker?.host)
  const notice = alarm && (
    <div role="alert" className="flex items-center gap-2 p-2 border rounded-md bg-card text-sm">
      <span className="flex-1">{alarm}</span>
      <Button variant="ghost" size="icon-xs" onClick={() => warn('')}>
        <X />
      </Button>
    </div>
  )
  const legacyButton = (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => {
        void bridge.call({ op: 'logout' })
        legacy()
      }}
    >
      <Layers />
      {t('jar.localWorkspaces', 'Local workspaces')}
    </Button>
  )
  if (!state) {
    return (
      <SignIn busy={busy} wait={wait} warn={warn} notice={notice} legacyButton={legacyButton} />
    )
  }
  return (
    <div
      className="h-full flex flex-col bg-sidebar text-foreground"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          pop(false)
        }
      }}
    >
      <Header />
      <div className="flex min-h-0 flex-1" onClick={() => pop(false)}>
        <div className="flex flex-col items-center gap-2 p-1">
          <Button
            size="icon"
            variant={worker || computers ? 'ghost' : 'secondary'}
            aria-label={t('jar.home', 'Home')}
            onClick={() => select('')}
          >
            <House />
          </Button>
          <Button
            aria-label={t('jar.computers', 'Computers')}
            variant={computers ? 'secondary' : 'ghost'}
            size="icon"
            onClick={() => {
              select('')
              manage(true)
            }}
          >
            <Server />
          </Button>
          <div className="flex-1" />
          <Button
            size="icon"
            aria-label={t('jar.signOut', 'Sign out')}
            variant="ghost"
            onClick={() => {
              void bridge.call({ op: 'logout' })
              location.reload()
            }}
          >
            <LogOut />
          </Button>
        </div>
        <aside className="flex w-60 flex-col gap-2 p-2 overflow-y-auto scrollbar-sleek">
          <div className="flex items-center px-2">
            <h2 className="text-xs font-semibold text-muted-foreground flex-1">
              {t('jar.projects', 'Projects')}
            </h2>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t('jar.addProject', 'Add project')}
              onClick={() => form(t('jar.newProject', 'New project'), 'project')}
            >
              <Plus />
            </Button>
          </div>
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
                if (src && src !== p.id && state.projects.some((v) => v.id === src)) {
                  const ids = state.projects.map((v) => v.id).filter((v) => v !== src)
                  ids.splice(ids.indexOf(p.id), 0, src)
                  send({ op: 'order', ids })
                }
              }}
            >
              <div
                className="flex items-center"
                draggable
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
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={t('jar.projectOptions', 'Project options')}
                  onClick={() => projectMenu(p)}
                >
                  <Ellipsis />
                </Button>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={t('jar.addWorkerToName', 'Add worker to {{name}}', { name: p.name })}
                  onClick={() =>
                    form(
                      t('jar.addWorkerName', 'Add worker · {{name}}', { name: p.name }),
                      'create',
                      p
                    )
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
                        className={`flex items-center rounded-md ${
                          current === w.id ? 'bg-secondary ring-1 ring-border' : ''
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
                          onClick={() => select(w.id)}
                        >
                          <HostDot online={online && !!h?.online} />
                          <span className="text-left min-w-0">
                            <span className="block truncate">{w.name}</span>
                            <span className="block truncate text-xs text-muted-foreground font-normal">
                              {h?.name}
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
          <div className="flex-1" />
          {legacyButton}
        </aside>
        <main className="min-w-0 flex flex-col flex-1 bg-background border rounded-lg mr-2 overflow-auto scrollbar-sleek">
          {notice}
          {worker ? (
            <>
              <div className="h-10 px-4 flex items-center gap-2 border-b text-sm">
                <Terminal className="size-4" />
                <strong className="flex-1">{worker.name}</strong>
                <HostDot online={online && !!computer?.online} />
                {computer?.name}
              </div>
              <Workspace
                key={worker.id}
                worker={worker}
                online={online && !!computer?.online}
                confirm={confirm}
              />
            </>
          ) : (
            <Health
              summary={!computers}
              workerCount={state.workers.length}
              hosts={online ? state.hosts : state.hosts.map((h) => ({ ...h, online: false }))}
              add={addHost}
              remove={(h) =>
                confirm(
                  t('jar.revokeAccessForName', 'Revoke access for {{name}}?', { name: h.name }),
                  () => send({ op: 'removeHost', host: h.id })
                )
              }
            />
          )}
        </main>
      </div>
      <footer className="flex items-center px-3 py-1 gap-2 text-xs text-muted-foreground">
        <HostDot online={online} />
        {online
          ? t('jar.connectedToJarCore', 'Connected to Jar Core')
          : t('jar.reconnecting', 'Reconnecting…')}
        <div className="flex-1" />
        <Button variant="ghost" size="xs" onClick={() => pop(!popup)}>
          <Server />
          {t('jar.computers', 'Computers')}{' '}
          {online ? state.hosts.filter((h) => h.online).length : 0}
        </Button>
      </footer>
      {popup && (
        <ComputerPopup
          hosts={state.hosts}
          online={online}
          open={() => {
            select('')
            manage(true)
          }}
          addHost={addHost}
        />
      )}
      <Dialog
        open={!!modal || installing}
        onOpenChange={(v) => {
          if (!v) {
            show(undefined)
            install(false)
          }
        }}
      >
        <DialogContent>
          <DialogTitle>
            {installing ? t('jar.addComputer', 'Add computer') : modal?.title}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t('jar.jarControls', 'Jar controls')}
          </DialogDescription>
          {installing ? <Enrollment done={() => install(false)} status={status} /> : modal?.content}
        </DialogContent>
      </Dialog>
    </div>
  )
}
