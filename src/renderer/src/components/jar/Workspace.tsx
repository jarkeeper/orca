import { Files } from './Files'
import { useTranslate } from '@/i18n/use-translate'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { useEffect, useState, useCallback } from 'react'
import { Columns2, FileText, PanelRight, Plus, SquareTerminal, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Console } from './Console'
import {
  bridge,
  recalled,
  remember,
  send,
  type Tab,
  type Worker,
  type Packet,
  report
} from './bridge'

type Doc = { path: string; revision: string; text: string; original: string; pending?: string }
const drafts = new Map<string, Doc[]>()
const decoder = new TextDecoder()
const title = (path: string): string => path.split('/').pop() || '/'
const gitKey = 'Git status'
export function Workspace({
  worker,
  online,
  confirm
}: {
  worker: Worker
  online: boolean
  confirm: (text: string, action: () => void) => void
}): React.JSX.Element {
  const t = useTranslate()
  const id = worker.id
  const [tabs, setTabs] = useState<Tab[]>([])
  const [selected, select] = useState(recalled(id))
  const [split, divide] = useState(recalled(`${id}.split`))
  const [entries, setEntries] = useState<Packet['items']>([])
  const [dir, setDir] = useState(worker.folder)
  const [restore] = useState<string[]>(() =>
    drafts.has(id) ? [] : JSON.parse(recalled(`${id}.files`) || '[]')
  )
  const [docs, setDocs] = useState<Doc[]>(drafts.get(id) || [])
  const [explorer, toggle] = useState(true)
  const [picking, pick] = useState(false)
  const doc = docs.find((d) => d.path === selected)
  const first = tabs.find((tabItem) => tabItem.id === selected)
  const second = tabs.find((tabItem) => tabItem.id === split && split !== selected)
  const req = useCallback(
    (op: string, more: Record<string, unknown> = {}, data?: Uint8Array): void => {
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
  function splitWith(tab: string): void {
    divide(tab)
    remember(`${id}.split`, tab)
  }
  useEffect(() => {
    drafts.set(id, docs)
    remember(`${id}.files`, JSON.stringify(docs.map((d) => d.path).filter((p) => p !== gitKey)))
  }, [id, docs])
  useEffect(() => {
    if (!online) {
      return
    }
    const off = bridge.listen((m, bytes) => {
      if (m.worker !== id) {
        return
      }
      if (m.op === 'tabs') {
        setTabs(m.tabs)
        select((value) => {
          const next =
            m.tab && m.tabs.some((tabItem) => tabItem.id === m.tab)
              ? m.tab
              : value.startsWith('/') ||
                  (value === gitKey && drafts.get(id)?.some((d) => d.path === gitKey)) ||
                  m.tabs.some((tabItem) => tabItem.id === value)
                ? value
                : m.tabs[0]?.id || ''
          remember(id, next)
          return next
        })
        const path = worker.folder || m.home
        setDir(path)
        req('list', { path })
      }
      if (m.op === 'list') {
        const items: Packet['items'] = bytes.length ? JSON.parse(decoder.decode(bytes)) : m.items
        setEntries(
          [...items].sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name))
        )
        setDir(m.path)
      }
      if (m.op === 'file' || m.op === 'git') {
        const path = m.op === 'git' ? gitKey : m.path
        const text = decoder.decode(bytes)
        setDocs((v) => [
          ...v.filter((d) => d.path !== path),
          { path, text, original: text, revision: m.revision }
        ])
        if (!m.restore) {
          activate(path)
        }
      }
      if (m.op === 'saved') {
        setDocs((v) =>
          v.map((d) =>
            d.path === m.path
              ? {
                  ...d,
                  revision: m.revision,
                  original: d.pending ?? d.original,
                  pending: undefined
                }
              : d
          )
        )
      }
    })
    req('open')
    for (const path of restore) {
      if (!drafts.get(id)?.some((d) => d.path === path)) {
        req('read', { path, restore: true })
      }
    }
    return off
  }, [id, online, worker.folder, req, activate, restore])
  function create(): void {
    splitWith('')
    req('new', {
      tab: createNonSecureContextUuid(),
      name: `Terminal ${tabs.length + 1}`,
      folder: dir
    })
  }
  function save(): void {
    if (!doc || doc.path === gitKey || !online) {
      return
    }
    const bytes = new TextEncoder().encode(doc.text)
    if (bytes.length > 1048576) {
      report(t('jar.limit', 'File exceeds the 1 MiB edit limit.'))
      return
    }
    setDocs((v) => v.map((d) => (d === doc ? { ...d, pending: d.text } : d)))
    req('write', { path: doc.path, revision: doc.revision }, bytes)
  }
  function closeFile(d: Doc): void {
    const action = (): void => {
      setDocs((v) => v.filter((f) => f !== d))
      if (d === doc) {
        activate(tabs[0]?.id || '')
      }
    }
    if (d.original !== d.text) {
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
      <div className="flex flex-col flex-1 min-w-0">
        <div className="flex items-center gap-1 p-1 border-b">
          <div className="flex flex-1 min-w-0 overflow-auto scrollbar-sleek gap-1">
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
                label: `${title(d.path)}${d.original === d.text ? '' : ' •'}`,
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
                  {tabItem.label}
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
              disabled={!online}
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
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t('jar.toggleFiles', 'Toggle files')}
            onClick={() => toggle(!explorer)}
          >
            <PanelRight />
          </Button>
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
          <div
            className="flex min-h-0 flex-col flex-1"
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 's') {
                e.preventDefault()
                save()
              }
            }}
          >
            <div className="flex items-center border-b px-3 py-1 text-xs">
              <span className="flex-1 truncate">{doc.path}</span>
              {doc.path !== gitKey && (
                <Button
                  variant="outline"
                  size="xs"
                  disabled={!online || doc.text === doc.original}
                  onClick={save}
                >
                  {t('jar.save', 'Save')}
                </Button>
              )}
            </div>
            <textarea
              aria-label={t('jar.fileEditor', 'File editor')}
              className="resize-none flex-1 p-4 font-mono text-sm bg-background outline-none"
              spellCheck={false}
              value={doc.text}
              readOnly={doc.path === gitKey}
              onChange={(e) =>
                setDocs((v) => v.map((d) => (d === doc ? { ...d, text: e.target.value } : d)))
              }
            />
          </div>
        ) : first ? (
          <div className="flex flex-1 min-h-0 divide-x">
            {[first, second].map(
              (tabItem) =>
                tabItem && (
                  <Console key={tabItem.id} tab={tabItem} worker={worker} online={online} />
                )
            )}
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <Button variant="outline" disabled={!online} onClick={create}>
              <Plus />
              {t('jar.openTerminal', 'Open terminal')}
            </Button>
          </div>
        )}
      </div>
      {explorer && (
        <Files
          dir={dir}
          folder={worker.folder}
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
        />
      )}
    </div>
  )
}
