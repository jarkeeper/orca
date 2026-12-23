import { WorkerEditor } from './WorkerEditor'
import { useWorkerTheme } from './worker-theme'
import { createPortal } from 'react-dom'
import { RightSidebarToggle } from '@/app-shell/chrome/RightSidebarToggle'
import { Files } from './Files'
import { useTranslate } from '@/i18n/use-translate'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { useEffect, useState, useCallback, useRef } from 'react'
import { Columns2, FileText, Plus, SquareTerminal, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Console } from './Console'
import {
  isTerminalDisconnect,
  bridge,
  recalled,
  remember,
  send,
  type Tab,
  type Worker,
  type Packet
} from './bridge'
import { dirty, gitKey, useWorkerDocuments, type Doc } from './worker-documents'

const decoder = new TextDecoder()
const title = (path: string): string => path.split('/').pop() || '/'
export function Workspace({
  worker,
  online,
  onConnection,
  filesTarget,
  confirm
}: {
  onConnection: (tab: string, waiting: boolean) => void
  filesTarget: HTMLDivElement | null
  worker: Worker
  online: boolean
  confirm: (text: string, action: () => void) => void
}): React.JSX.Element {
  const t = useTranslate()
  const id = worker.id
  const appearance = useWorkerTheme()
  const [tabs, setTabs] = useState<Tab[]>([])
  const [selected, select] = useState(() => (recalled(id) === gitKey ? '' : recalled(id)))
  const [split, divide] = useState(recalled(`${id}.split`))
  const [entries, setEntries] = useState<Packet['items']>([])
  const [dir, setDir] = useState('')
  const strip = useRef<HTMLDivElement>(null)
  const listing = useRef('')
  const [newTab, setNewTab] = useState('')
  const [retryOpen, retry] = useState(0)
  const [openFailed, failOpen] = useState(false)
  const [computerRoot, setComputerRoot] = useState(() => recalled(`root.${worker.host}`))
  const [home, setHome] = useState('')
  const folder = retryOpen ? home : worker.folder || computerRoot
  const [picking, pick] = useState(false)
  const first = tabs.find((tabItem) => tabItem.id === selected)
  const second = tabs.find((tabItem) => tabItem.id === split && split !== selected)
  const req = useCallback(
    (op: string, more: Record<string, unknown> = {}, data?: Uint8Array): void => {
      if (op === 'list') {
        listing.current = createNonSecureContextUuid()
        send({ op, worker: id, ...more, listId: listing.current })
        return
      }
      send({ op, worker: id, ...more }, data)
    },
    [id]
  )
  const activate = useCallback(
    (tab: string): void => {
      select(tab)
      remember(id, tab)
    },
    [id]
  )
  const documents = useWorkerDocuments(id, online, activate)
  const { docs, discard } = documents
  const doc = docs.find((d) => d.path === selected)
  function splitWith(tab: string): void {
    divide(tab)
    remember(`${id}.split`, tab)
  }
  useEffect(() => {
    if (!online) {
      return
    }
    let initial = true
    failOpen(false)
    setNewTab('')
    const timeout = setTimeout(() => failOpen(true), 15000)
    const off = bridge.listen((m, bytes) => {
      if (m.worker !== id) {
        return
      }
      if (m.op === 'error' && m.error && !isTerminalDisconnect(m)) {
        if (initial && folder && !retryOpen && !m.path) {
          failOpen(true)
        }
        setNewTab('')
      }
      if (m.op === 'tabs') {
        clearTimeout(timeout)
        failOpen(false)
        setNewTab((value) => (m.tab === value ? '' : value))
        setTabs(m.tabs)
        select((value) => {
          const next =
            m.tab && m.tabs.some((tabItem) => tabItem.id === m.tab)
              ? m.tab
              : value.startsWith('/') ||
                  value === gitKey ||
                  m.tabs.some((tabItem) => tabItem.id === value)
                ? value
                : m.tabs[0]?.id || ''
          remember(id, next)
          return next
        })
        if (!initial) {
          return
        }
        initial = false
        setHome(m.home)
        const path = retryOpen ? m.home : folder || m.home
        setDir('')
        setEntries([])
        req('list', { path })
      }
      if (m.op === 'list' && (!m.listId || m.listId === listing.current)) {
        const items: Packet['items'] = bytes.length ? JSON.parse(decoder.decode(bytes)) : m.items
        setEntries(
          [...items].sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name))
        )
        setDir(m.path)
      }
    })
    req('open', { folder: retryOpen ? '' : folder })
    return () => {
      clearTimeout(timeout)
      off()
    }
  }, [id, online, folder, req, retryOpen])
  useEffect(() => {
    if (!newTab) {
      return
    }
    const timer = setTimeout(() => {
      setNewTab('')
      if (online) {
        req('open', { folder })
      }
    }, 15000)
    return () => clearTimeout(timer)
  }, [newTab, req, folder, online])
  useEffect(() => {
    const tab = strip.current?.querySelector('[aria-pressed=true]')
    tab?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [selected, doc?.path])

  function create(): void {
    splitWith('')
    const names = new Set(tabs.map((tab) => tab.name))
    let number = 1
    while (names.has(`Terminal ${number}`)) {
      number++
    }
    const tab = createNonSecureContextUuid()
    setNewTab(tab)
    req('new', {
      tab,
      name: `Terminal ${number}`,
      folder: folder || home
    })
  }
  function closeFile(d: Doc): void {
    const action = (): void => {
      discard(d.path)
      if (d === doc) {
        activate(tabs[0]?.id || '')
      }
    }
    if (dirty(d)) {
      confirm(
        t('jar.discardUnsavedChangesToName', 'Discard unsaved changes to {{name}}?', {
          name: title(d.path)
        }),
        action
      )
    } else {
      action()
    }
  }
  return (
    <div className="flex flex-1 min-h-0">
      <div
        className="flex flex-col flex-1 min-w-0"
        style={{
          backgroundColor: appearance?.theme.background,
          color: appearance?.theme.foreground
        }}
      >
        <div className="flex items-center gap-1 px-1 h-(--app-header-height) border-b">
          <div ref={strip} className="flex flex-1 min-w-0 overflow-auto scrollbar-sleek gap-1">
            {[
              ...tabs.map((tabItem) => ({
                id: tabItem.id,
                label: tabItem.name,
                file: false,
                close: () =>
                  confirm(
                    t('jar.endNameAndItsRunning', 'End {{name}} and its running processes?', {
                      name: tabItem.name
                    }),
                    () => req('close', { tab: tabItem.id })
                  )
              })),
              ...docs.map((d) => ({
                id: d.path,
                label: `${title(d.path)}${dirty(d) ? ' •' : ''}`,
                file: true,
                close: () => closeFile(d)
              }))
            ].map((tabItem) => (
              <div
                key={tabItem.id}
                className={`flex items-center rounded-md shrink-0 ${
                  selected === tabItem.id ? 'bg-secondary' : ''
                }`}
              >
                <Button
                  size="sm"
                  title={tabItem.file ? tabItem.id : tabItem.label}
                  aria-pressed={selected === tabItem.id}
                  variant="ghost"
                  onClick={() => {
                    if (picking && !tabItem.file) {
                      splitWith(tabItem.id)
                      pick(false)
                    } else {
                      activate(tabItem.id)
                    }
                  }}
                >
                  {tabItem.file ? <FileText /> : <SquareTerminal />}
                  <span className="max-w-48 truncate">{tabItem.label}</span>
                </Button>
                <Button
                  disabled={!online && !tabItem.file}
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t('jar.closeLabel', 'Close {{label}}', { label: tabItem.label })}
                  onClick={tabItem.close}
                >
                  <X />
                </Button>
              </div>
            ))}
            <Button
              disabled={!online || !home || !!newTab}
              variant="ghost"
              size="icon-sm"
              aria-label={t('jar.newTerminal', 'New terminal')}
              onClick={create}
            >
              <Plus />
            </Button>
          </div>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t('jar.splitTerminal', 'Split terminal')}
            disabled={!first || tabs.length < 2}
            onClick={() => (second ? splitWith('') : pick(!picking))}
          >
            <Columns2 />
          </Button>
          {!filesTarget && <RightSidebarToggle />}
        </div>
        {picking && (
          <div className="p-2 text-xs text-muted-foreground">
            {t(
              'jar.selectAnotherTerminalTabTo',
              'Select another terminal tab to show beside this one.'
            )}
          </div>
        )}
        {doc ? (
          <WorkerEditor
            key={doc.path}
            doc={doc}
            online={online}
            confirm={confirm}
            model={documents}
          />
        ) : first ? (
          <div className="flex flex-1 min-h-0 divide-x">
            {[first, second].map(
              (tabItem) =>
                tabItem && (
                  <Console
                    onConnection={onConnection}
                    appearance={appearance}
                    key={tabItem.id}
                    tab={tabItem}
                    worker={{ ...worker, folder: folder || home }}
                    online={online}
                  />
                )
            )}
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            {!online ? (
              <span className="text-sm opacity-75">
                {t('jar.waitingForComputer', 'Waiting for computer…')}
              </span>
            ) : openFailed ? (
              <Button variant="outline" onClick={() => retry((n) => n + 1)}>
                {t('jar.retryHome', 'Retry from home folder')}
              </Button>
            ) : !home || newTab ? (
              <span className="text-sm opacity-75">{t('jar.connecting', 'Connecting…')}</span>
            ) : (
              <Button variant="outline" onClick={create}>
                <Plus />
                {t('jar.openTerminal', 'Open terminal')}
              </Button>
            )}
          </div>
        )}
      </div>
      {filesTarget &&
        createPortal(
          <Files
            dir={dir}
            home={home}
            folder={folder || home}
            override={!!worker.folder}
            root={computerRoot || home}
            pinned={!!computerRoot}
            setRoot={(path) => {
              remember(`root.${worker.host}`, path)
              setComputerRoot(path)
              retry(0)
            }}
            online={online}
            entries={entries}
            req={req}
            openFile={(path) => {
              if (docs.some((d) => d.path === path)) {
                activate(path)
              } else {
                req('read', { path })
              }
            }}
          />,
          filesTarget
        )}
    </div>
  )
}
