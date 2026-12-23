import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { useEffect, useState, useCallback } from 'react'
import {
  ArrowUp,
  Columns2,
  FileText,
  Folder,
  GitBranch,
  PanelRight,
  Plus,
  RefreshCw,
  SquareTerminal,
  X
} from 'lucide-react'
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
  const first = tabs.find((t) => t.id === selected)
  const second = tabs.find((t) => t.id === split && split !== selected)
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
            m.tab && m.tabs.some((t) => t.id === m.tab)
              ? m.tab
              : value.startsWith('/') ||
                  (value === gitKey && drafts.get(id)?.some((d) => d.path === gitKey)) ||
                  m.tabs.some((t) => t.id === value)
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
        setEntries(
          (bytes.length ? (JSON.parse(decoder.decode(bytes)) as Packet['items']) : m.items).sort(
            (a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name)
          )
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
      report('File exceeds the 1 MiB edit limit.')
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
      confirm(`Discard unsaved changes to ${title(d.path)}?`, action)
    } else {
      action()
    }
  }
  function browse(path: string): void {
    req('list', { path })
  }
  return (
    <div className="flex flex-1 min-h-0">
      <div className="flex flex-col flex-1 min-w-0">
        <div className="flex items-center gap-1 p-1 border-b">
          <div className="flex flex-1 min-w-0 overflow-auto scrollbar-sleek gap-1">
            {[
              ...tabs.map((t) => ({
                id: t.id,
                label: t.name,
                file: false,
                close: () =>
                  confirm(`End ${t.name} and its running processes?`, () =>
                    req('close', { tab: t.id })
                  )
              })),
              ...docs.map((d) => ({
                id: d.path,
                label: `${title(d.path)}${d.original === d.text ? '' : ' •'}`,
                file: true,
                close: () => closeFile(d)
              }))
            ].map((t) => (
              <div
                key={t.id}
                className={`flex items-center rounded-md shrink-0 ${
                  selected === t.id ? 'bg-secondary' : ''
                }`}
              >
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (picking && !t.file) {
                      splitWith(t.id)
                      pick(false)
                    } else {
                      activate(t.id)
                    }
                  }}
                >
                  {t.file ? <FileText /> : <SquareTerminal />}
                  {t.label}
                </Button>
                <Button
                  disabled={!online && !t.file}
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Close ${t.label}`}
                  onClick={t.close}
                >
                  <X />
                </Button>
              </div>
            ))}
            <Button
              disabled={!online}
              variant="ghost"
              size="icon-sm"
              aria-label="New terminal"
              onClick={create}
            >
              <Plus />
            </Button>
          </div>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Split terminal"
            disabled={!first || tabs.length < 2}
            onClick={() => (second ? splitWith('') : pick(!picking))}
          >
            <Columns2 />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Toggle files"
            onClick={() => toggle(!explorer)}
          >
            <PanelRight />
          </Button>
        </div>
        {picking && (
          <div className="p-2 text-xs text-muted-foreground">
            Select another terminal tab to show beside this one.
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
                  Save
                </Button>
              )}
            </div>
            <textarea
              aria-label="File editor"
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
              (t) => t && <Console key={t.id} tab={t} worker={worker} online={online} />
            )}
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <Button variant="outline" disabled={!online} onClick={create}>
              <Plus />
              Open terminal
            </Button>
          </div>
        )}
      </div>
      {explorer && (
        <section className="w-64 shrink-0 overflow-auto scrollbar-sleek border-l p-2">
          <div className="flex items-center gap-1">
            <strong className="text-sm flex-1 px-2">Files</strong>
            <Button
              disabled={!online}
              variant="ghost"
              size="icon-sm"
              aria-label="Git status"
              onClick={() => req('git', { path: dir })}
            >
              <GitBranch />
            </Button>
            <Button
              disabled={!online}
              variant="ghost"
              size="icon-sm"
              aria-label="Refresh"
              onClick={() => browse(dir)}
            >
              <RefreshCw />
            </Button>
          </div>
          <div className="flex items-center gap-1">
            <Button
              disabled={!online || dir === '/'}
              variant="ghost"
              size="icon-sm"
              aria-label="Parent folder"
              onClick={() => browse(dir.slice(0, dir.lastIndexOf('/')) || '/')}
            >
              <ArrowUp />
            </Button>
            <span className="text-muted-foreground text-xs truncate" title={dir}>
              {dir}
            </span>
          </div>
          {dir && dir !== worker.folder && (
            <Button
              variant="outline"
              size="xs"
              className="my-2 w-full"
              onClick={() => req('folder', { path: dir })}
            >
              Use for new terminals
            </Button>
          )}
          {entries.map((e) => (
            <Button
              key={e.name}
              disabled={!online}
              variant="ghost"
              size="sm"
              className="flex w-full justify-start font-normal"
              onClick={() => {
                const path = `${dir === '/' ? '' : dir}/${e.name}`
                if (e.dir) {
                  browse(path)
                } else if (docs.some((d) => d.path === path)) {
                  activate(path)
                } else {
                  req('read', { path })
                }
              }}
            >
              {e.dir ? <Folder /> : <FileText />}
              <span className="truncate">{e.name}</span>
            </Button>
          ))}
        </section>
      )}
    </div>
  )
}
