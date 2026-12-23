import { useState } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { recalled, remember, send, type Project, type State } from './bridge'
import type { LocalWorker } from './local-workers'

function savedProjects(): Project[] {
  try {
    const list: unknown = JSON.parse(recalled('projects') || '[]')
    return Array.isArray(list)
      ? list.filter(
          (p) =>
            typeof p?.id === 'string' &&
            p.id.startsWith('local:custom:') &&
            typeof p.name === 'string'
        )
      : []
  } catch {
    return []
  }
}

export function useWorkerProjects(remote: State | undefined, locals: LocalWorker[], home: string) {
  const groups = useAppStoreKey('projectGroups')
  const repos = useAppStoreKey('repos')
  const [custom, save] = useState(savedProjects)
  const projects = remote?.projects ?? []
  const local = [
    ...groups
      .filter((g) => !g.connectionId && (!g.executionHostId || g.executionHostId === 'local'))
      .map((g) => ({ id: `local:group:${g.id}`, name: g.name })),
    ...repos
      .filter(
        (r) =>
          !r.projectGroupId &&
          !r.connectionId &&
          (!r.executionHostId || r.executionHostId === 'local')
      )
      .map((r) => ({ id: `local:repo:${r.id}`, name: r.displayName })),
    ...custom
  ]
  const fallback = { id: 'local:home', name: home }
  if (!local.length || locals.some((w) => w.project === fallback.id) || recalled(fallback.id)) {
    local.push(fallback)
  }
  const links = new Map<string, string>()
  const merged = local.map((p) => {
    const id = recalled(p.id)
    const cloud = projects.find((v) => v.id === id)
    if (cloud) {
      links.set(cloud.id, p.id)
    }
    return cloud ?? p
  })
  const rows = [...projects.filter((p) => !links.has(p.id)), ...merged]
  const workers = locals.map((w) => {
    const project = rows.find((p) => (links.get(p.id) ?? p.id) === w.project)
    if (!project && !rows.some((p) => p.id === fallback.id)) {
      rows.push(fallback)
    }
    return { ...w, project: project?.id ?? fallback.id }
  })
  function changeProject(op: string, name: string, p?: Project): void {
    if (p ? !p.id.startsWith('local:') : !!remote) {
      send({ op, name, project: p?.id })
      return
    }
    const next = !p
      ? [...custom, { id: `local:custom:${createNonSecureContextUuid()}`, name }]
      : op === 'rename'
        ? custom.map((v) => (v.id === p.id ? { ...p, name } : v))
        : custom.filter((v) => v.id !== p.id)
    remember('projects', JSON.stringify(next))
    save(next)
  }
  const state: State = {
    projects: rows,
    hosts: remote?.hosts ?? [],
    workers: [...(remote?.workers ?? []), ...workers]
  }
  return { state, changeProject, localId: (id: string) => links.get(id) ?? id }
}
