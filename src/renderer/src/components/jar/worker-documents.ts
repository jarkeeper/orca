import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { bridge, isTerminalDisconnect, recalled, remember, report, send } from './bridge'

import { dirty, gitKey, reconcileDocument, type Doc } from './document-recovery'
export { dirty, gitKey, type Doc } from './document-recovery'
const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
const encoder = new TextEncoder()
const cache = new Map<string, Doc[]>()
export function hasUnsavedFiles(id: string): boolean {
  return cache.get(id)?.some(dirty) ?? !!recalled(`${id}.drafts`)
}

function restored(id: string): Doc[] {
  const cached = cache.get(id)
  if (cached) {
    return cached
  }
  const raw = recalled(`${id}.drafts`)
  if (!raw) {
    return []
  }
  try {
    const value: unknown = JSON.parse(raw)
    return Array.isArray(value)
      ? value.filter(
          (v) =>
            typeof v?.path === 'string' &&
            v.path.startsWith('/') &&
            typeof v.text === 'string' &&
            typeof v.original === 'string' &&
            typeof v.revision === 'string'
        )
      : []
  } catch {
    return []
  }
}

function documents(id: string) {
  let docs = restored(id)
  let connected = false
  let blocked = false
  const listeners = new Set<() => void>()
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  const awaiting = new Map<string, string>()
  function commit(next: Doc[]): void {
    docs = next
    cache.set(id, docs)
    try {
      const drafts = docs.filter((d) => d.path !== gitKey && dirty(d))
      remember(`${id}.drafts`, drafts.length ? JSON.stringify(drafts) : '')
      blocked = false
      remember(`${id}.files`, JSON.stringify(docs.map((d) => d.path).filter((p) => p !== gitKey)))
    } catch {
      if (!blocked) {
        report('Local recovery storage is full. Keep the file open until it is saved.')
      }
      blocked = true
    }
    for (const listener of listeners) {
      listener()
    }
  }
  function replace(doc: Doc): void {
    commit(docs.map((d) => (d.path === doc.path ? doc : d)))
  }
  function cancel(path: string): void {
    clearTimeout(timers.get(path))
    timers.delete(path)
  }
  function queue(path: string): void {
    cancel(path)
    timers.set(
      path,
      setTimeout(() => save(path), 500)
    )
  }
  function fail(path: string, token: string): void {
    const doc = docs.find((d) => d.path === path)
    if (!connected || doc?.pending?.token !== token) {
      return
    }
    cancel(path)
    replace({ ...doc, failed: true })
  }
  function read(path: string): void {
    cancel(path)
    const readId = createNonSecureContextUuid()
    awaiting.set(path, readId)
    timers.set(
      path,
      setTimeout(() => {
        if (!awaiting.delete(path)) {
          return
        }
        const doc = docs.find((d) => d.path === path)
        if (doc) {
          replace({ ...doc, failed: true })
        }
      }, 15000)
    )
    send({ op: 'read', worker: id, path, restore: true, readId })
  }
  function save(path: string, manual = false): void {
    const doc = docs.find((d) => d.path === path)
    if (!connected || !doc || path === gitKey || !dirty(doc) || doc.conflict) {
      return
    }
    if (doc.failed) {
      if (manual) {
        read(path)
      }
      return
    }
    if (doc.pending || awaiting.has(path)) {
      return
    }
    cancel(path)
    const data = encoder.encode(doc.text)
    if (data.length > 1048576) {
      replace({ ...doc, failed: true })
      report('File exceeds the 1 MiB edit limit.')
      return
    }
    const token = createNonSecureContextUuid()
    replace({ ...doc, pending: { text: doc.text, token } })
    timers.set(
      path,
      setTimeout(() => fail(path, token), 15000)
    )
    void bridge
      .call({ op: 'write', worker: id, path, revision: doc.revision, saveId: token }, data)
      .catch(() => fail(path, token))
  }
  function start(activate: (tab: string) => void): () => void {
    connected = true
    const off = bridge.listen((m, bytes) => {
      if (m.worker !== id) {
        return
      }
      if (m.op === 'error' && !m.attachment && !isTerminalDisconnect(m)) {
        for (const doc of docs) {
          if (
            doc.pending &&
            !doc.failed &&
            !awaiting.has(doc.path) &&
            (!m.path || doc.path === m.path) &&
            (!m.saveId || doc.pending.token === m.saveId)
          ) {
            if (m.error.startsWith('File changed')) {
              read(doc.path)
            } else if (m.path || m.error.includes('edit') || m.error.includes('write')) {
              fail(doc.path, doc.pending.token)
            }
          }
        }
      }
      if (m.op === 'file' || m.op === 'git') {
        const path = m.op === 'git' ? gitKey : m.path
        const doc = docs.find((d) => d.path === path)
        if (m.restore) {
          if (!m.readId || awaiting.get(path) !== m.readId) {
            return
          }
          awaiting.delete(path)
          cancel(path)
        }
        if (doc && !m.restore && path !== gitKey) {
          activate(path)
          return
        }
        const next = reconcileDocument(doc, path, decoder.decode(bytes), m.revision)
        if (doc) {
          replace(next)
        } else {
          commit([...docs, next])
        }
        if (!m.restore) {
          activate(path)
        }
        if (dirty(next) && !next.conflict) {
          queue(path)
        }
      }
      if (m.op === 'saved') {
        const doc = docs.find((d) => d.path === m.path)
        if (!doc?.pending || doc.pending.token !== m.saveId) {
          return
        }
        cancel(doc.path)
        const next = {
          ...doc,
          revision: m.revision,
          original: doc.pending.text,
          pending: undefined,
          failed: false
        }
        replace(next)
        if (dirty(next)) {
          queue(doc.path)
        }
      }
    })
    let paths: string[] = []
    try {
      const value: unknown = JSON.parse(recalled(`${id}.files`) || '[]')
      if (Array.isArray(value)) {
        paths = value.filter((v) => typeof v === 'string')
      }
    } catch {
      report('Could not restore the list of open files.')
    }
    for (const path of new Set([...paths, ...docs.map((d) => d.path)])) {
      if (path.startsWith('/')) {
        read(path)
      }
    }
    return () => {
      for (const doc of docs) {
        save(doc.path)
      }
      connected = false
      off()
      awaiting.clear()
      for (const path of timers.keys()) {
        cancel(path)
      }
    }
  }
  return {
    start,
    save,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    snapshot: () => docs,
    edit: (path: string, text: string) => {
      const doc = docs.find((d) => d.path === path)
      if (!doc || path === gitKey) {
        return
      }
      const value =
        doc.original.includes('\r\n') && !/(^|[^\r])\n/.test(doc.original)
          ? text.replace(/\r?\n/g, '\r\n')
          : text
      replace({ ...doc, text: value, conflict: doc.conflict && value !== doc.original })
      if (connected && !doc.pending && !awaiting.has(path)) {
        queue(path)
      }
    },
    resolveConflict: (doc: Doc, keepLocal: boolean) => {
      if (!docs.includes(doc) || !doc.conflict || !connected) {
        return
      }
      replace({ ...doc, text: keepLocal ? doc.text : doc.original, conflict: false })
      if (keepLocal) {
        save(doc.path)
      } else {
        read(doc.path)
      }
    },
    discard: (path: string) => {
      cancel(path)
      awaiting.delete(path)
      commit(docs.filter((d) => d.path !== path))
    }
  }
}

export function useWorkerDocuments(id: string, online: boolean, activate: (tab: string) => void) {
  const model = useMemo(() => documents(id), [id])
  const docs = useSyncExternalStore(model.subscribe, model.snapshot)
  useEffect(() => (online ? model.start(activate) : undefined), [model, online, activate])
  return { docs, ...model }
}

export function useLocalAutosave(): void {
  const t = useTranslate()
  const editorAutoSave = useAppStoreKey('settings', (settings) => settings?.editorAutoSave)
  useEffect(() => {
    if (editorAutoSave === undefined || recalled('autosave')) {
      return
    }
    if (!editorAutoSave) {
      void appStoreActions
        .updateSettings({ editorAutoSave: true })
        .catch(() => report(t('jar.enableAutosaveFailed', 'Could not turn on local autosave.')))
    }
    remember('autosave', '1')
  }, [editorAutoSave, t])
}
