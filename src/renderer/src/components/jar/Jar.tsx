import { useLatestHandler } from '@/lib/use-latest-handler'
import { useLocalAutosave } from './worker-documents'
import { useTranslate } from '@/i18n/use-translate'
import { useWorkerProjects } from './projects'
import { JarContext, JarSlots } from './shell'
import { appStoreActions } from '@/store/actions'
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { returnToTerminalView } from '@/components/app-rail/app-rail-navigation'
import { savedLocalWorkers, openLocalWorker, type LocalWorker } from './local-workers'
import { WorkerNotice, WorkerTree } from './WorkerTree'
import { workerActions, type Modal } from './actions'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { WorkerWelcome } from './WorkerWelcome'
import { FolderOpen, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AccountDialog } from './AccountDialog'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import {
  bridge,
  remember,
  recalled,
  send,
  isTerminalDisconnect,
  type Worker,
  type State
} from './bridge'
import { Workspace } from './Workspace'
import { Health } from './Health'
import { Enrollment } from './Enrollment'
export function Jar({ children }: { children: React.ReactNode }): React.JSX.Element {
  const t = useTranslate()
  const [remote, set] = useState<State>()
  const [locals, save] = useState(savedLocalWorkers)
  const [workersOpen, open] = useState(recalled('pane') !== 'workspaces')
  const terminalView = useAppStoreKey('activeView', (v) => v === 'terminal')
  const visible = workersOpen && terminalView
  const projects = remote?.projects ?? []
  const { state, changeProject, localId } = useWorkerProjects(remote, locals, t('jar.home', 'Home'))
  const [current, pick] = useState(() => recalled('worker'))
  const [waiting, setWaiting] = useState<string[]>([])
  const setConnection = useCallback((tab: string, pending: boolean) => {
    setWaiting((previous) =>
      pending
        ? previous.includes(tab)
          ? previous
          : [...previous, tab]
        : previous.filter((id) => id !== tab)
    )
  }, [])
  useLocalAutosave()
  const [account, setAccount] = useState(false)
  const [username, setUsername] = useState('')
  const [filesTarget, setFilesTarget] = useState<HTMLDivElement | null>(null)
  const [online, connect] = useState(false)
  const [alarm, warn] = useState('')
  const [modal, show] = useState<Modal>()
  const [installing, install] = useState(false)
  const [installBusy, setInstallBusy] = useState(false)
  const [collapsed, collapse] = useState(recalled('collapsed').split(','))

  const [busy, wait] = useState(false)
  const [pending, setPending] = useState('')

  const [linking, link] = useState<{ w: Worker; name: string; known: string[] }>()
  function create(w: Worker): void {
    if (w.host === 'local') {
      select(w)
      return
    }
    const p = state.projects.find((v) => v.id === w.project)
    if (!p || !online || !state.hosts.some((h) => h.id === w.host && h.online)) {
      warn(t('jar.offline', 'Offline'))
      return
    }
    if (p.id.startsWith('local:')) {
      link({ w, name: p.name, known: projects.map((v) => v.id) })
      send({ op: 'project', name: p.name })
      return
    }
    setPending(w.id)
    send({ op: 'create', worker: w.id, name: w.name, project: w.project, host: w.host })
  }
  useEffect(() => {
    if (!linking || !remote) {
      return
    }
    const p = remote.projects.find((v) => v.name === linking.name && !linking.known.includes(v.id))
    if (p) {
      const { w } = linking
      remember(w.project, p.id)
      link(undefined)
      setPending(w.id)
      send({ op: 'create', worker: w.id, name: w.name, project: p.id, host: w.host })
    }
  }, [linking, remote])
  function updateLocal(next: LocalWorker[]): void {
    remember('local', JSON.stringify(next))
    save(next)
  }
  function select(w: Worker): void {
    if (w.host === 'local') {
      const result = openLocalWorker(
        { ...w, project: localId(w.project) },
        locals.find((v) => v.id === w.id)
      )
      if (!result) {
        warn(t('jar.chooseLocal', 'Open a local workspace before starting this worker.'))
        return
      }
      updateLocal(
        locals.some((v) => v.id === w.id)
          ? locals.map((v) => (v.id === w.id ? result : v))
          : [...locals, result]
      )
    }
    pick(w.id)
  }
  function changeLocal(w: Worker, project?: string): void {
    const item = locals.find((v) => v.id === w.id)
    if (!item) {
      return
    }
    if (
      !project &&
      useAppStore.getState().tabsByWorktree[item.folder]?.some((v) => v.id === item.tab)
    ) {
      appStoreActions.closeTab(item.tab)
    }
    updateLocal(
      project
        ? locals.map((v) => (v.id === w.id ? { ...v, project: localId(project) } : v))
        : locals.filter((v) => v.id !== w.id)
    )
  }
  function fold(id: string): void {
    const ids = collapsed.includes(id) ? collapsed.filter((v) => v !== id) : [...collapsed, id]
    collapse(ids)
    remember('collapsed', ids.join(','))
  }
  useEffect(() => {
    const off = bridge.listen((m) => {
      if (m.op === 'state') {
        setUsername(m.user)
        set({ projects: m.projects, hosts: m.hosts, workers: m.workers })
        connect(true)
        wait(false)
      }
      if (m.op === 'lost') {
        connect(false)
        wait(false)
        link(undefined)
        if (busy) {
          warn(t('jar.connectionLostRetrying', 'Connection lost. Retrying…'))
        }
      }
      if (m.op === 'unavailable') {
        wait(false)
        warn(
          t(
            'jar.coreUnavailable',
            'Cannot reach Jar Core. Check your connection and try signing in again.'
          )
        )
      }
      if (m.op === 'denied') {
        set(undefined)
        connect(false)
        wait(false)
        warn(t('jar.signInFailedCheckThe', 'Sign-in failed. Check the password and paired Mac.'))
      }
      if (m.op === 'error' && !isTerminalDisconnect(m)) {
        link(undefined)
        warn(m.error)
        setPending('')
      }
    })
    const error = (ev: Event): void => {
      if (ev instanceof CustomEvent && typeof ev.detail === 'string') {
        link(undefined)
        warn(ev.detail)
      }
    }
    window.addEventListener('jar-error', error)
    return () => {
      off()
      window.removeEventListener('jar-error', error)
    }
  }, [t, busy])
  useEffect(() => {
    if (online) {
      warn('')
    }
  }, [online])
  useEffect(() => {
    if (pending && remote?.workers.some((w) => w.id === pending)) {
      pick(pending)
      setPending('')
    }
  }, [remote, pending])
  function addHost(): void {
    if (remote) {
      install(true)
    } else {
      setAccount(true)
    }
  }
  const actions = workerActions(
    t,
    state,
    online,
    collapsed,
    fold,
    show,
    addHost,
    create,
    changeLocal,
    changeProject
  )
  const activeTabId = useAppStoreKey('activeTabId')
  const activeLocal =
    visible && locals.some((w) => w.id === current)
      ? locals.find((w) => w.tab === activeTabId)
      : undefined
  const selectedId = activeLocal?.id ?? current
  const recent = state.workers.find((w) => w.id === selectedId)
  useEffect(() => {
    if (activeLocal && activeLocal.id !== current) {
      pick(activeLocal.id)
    }
    if (selectedId) {
      remember('worker', selectedId)
    }
  }, [activeLocal, current, selectedId])
  const showWorkers = useLatestHandler((value: boolean) => {
    if (value) {
      returnToTerminalView({ getState: useAppStore.getState, setState: useAppStore.setState })
      appStoreActions.setSidebarBody('workspaces')
      appStoreActions.setSidebarOpen(true)
      if (recent) {
        if (collapsed.includes(recent.project)) {
          fold(recent.project)
        }
        select(recent)
      }
    }
    remember('pane', value ? 'workers' : 'workspaces')
    open(value)
  })
  const worker = remote?.workers.find((w) => w.id === current)
  const computer = state?.hosts.find((h) => h.id === worker?.host)
  const notice = alarm && <WorkerNotice alarm={alarm} dismiss={() => warn('')} />
  const sidebar = visible && (
    <>
      {!account && notice}
      <WorkerTree
        state={state}
        current={selectedId}
        reconnecting={waiting.length > 0}
        online={online}
        collapsed={collapsed}
        fold={fold}
        select={select}
        actions={actions}
        linking={!!linking}
      />
    </>
  )
  const addProject = visible && (
    <>
      <Button
        variant="ghost-muted"
        size="icon-xs"
        title={t('jar.localWorkspaces', 'Local workspaces')}
        aria-label={t('jar.localWorkspaces', 'Local workspaces')}
        onClick={() => showWorkers(false)}
      >
        <FolderOpen />
      </Button>
      <Button
        size="icon-xs"
        variant="ghost-muted"
        aria-label={t('jar.addProject', 'Add project')}
        onClick={() => actions.form(t('jar.newProject', 'New project'), 'project')}
      >
        <Plus />
      </Button>
    </>
  )
  const terminal = visible && worker && (
    <Workspace
      key={worker.id}
      worker={worker}
      online={online && !!computer?.online}
      confirm={actions.confirm}
      filesTarget={filesTarget}
      onConnection={setConnection}
    />
  )
  const empty = visible && !recent
  const shell = useMemo(
    () => ({
      showWorkers,
      empty,
      workersActive: visible,
      recentWorker: recent?.name,
      username: remote ? username : '',
      openAccount: () => setAccount(true)
    }),
    [showWorkers, empty, visible, recent?.name, remote, username]
  )
  return (
    <JarContext.Provider value={shell}>
      <JarSlots
        sidebar={sidebar}
        terminal={
          empty ? <WorkerWelcome state={state} linking={!!linking} actions={actions} /> : terminal
        }
        filesRef={setFilesTarget}
        addProject={addProject}
        computers={
          <Health
            signedIn={!!remote}
            online={online}
            hosts={state.hosts}
            add={addHost}
            remove={(h) =>
              actions.confirm(
                t('jar.revokeAccessForName', 'Revoke access for {{name}}?', { name: h.name }),
                () => send({ op: 'removeHost', host: h.id })
              )
            }
          />
        }
      >
        {children}
      </JarSlots>
      <AccountDialog
        account={account}
        setAccount={setAccount}
        username={remote ? username : ''}
        online={online}
        busy={busy}
        wait={wait}
        warn={warn}
        notice={notice}
        logout={() => {
          void bridge.call({ op: 'logout' })
          link(undefined)
          setPending('')
          set(undefined)
          connect(false)
          if (worker) {
            pick('')
          }
          warn('')
          setAccount(false)
        }}
      />
      <Dialog
        open={!account && (!!modal || installing)}
        onOpenChange={(v) => {
          if (!v && !installBusy) {
            if (!installing) {
              show(undefined)
            }
            install(false)
          }
        }}
      >
        <DialogContent
          surface="security"
          showCloseButton={!installBusy}
          scrollable
          className={installing ? 'sm:max-w-md' : 'sm:max-w-sm'}
        >
          <DialogTitle>
            {installing ? t('jar.addComputer', 'Add computer') : modal?.title}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t('jar.jarControls', 'Jar controls')}
          </DialogDescription>
          {installing ? (
            <Enrollment done={() => install(false)} onBusy={setInstallBusy} />
          ) : (
            modal && actions.renderForm(modal)
          )}
        </DialogContent>
      </Dialog>
    </JarContext.Provider>
  )
}
