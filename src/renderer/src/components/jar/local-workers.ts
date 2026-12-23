import { appStoreActions } from '@/store/actions'
import { useAppStore } from '@/store'
import {
  selectFolderWorkspaces,
  selectWorktreesByRepo
} from '@/store/workspaces/catalog/workspace-record-fields'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { resolveWorktreeOperationRoute } from '@/lib/workspace/ownership/worktree-operation-route'
import { recalled, type Worker } from './bridge'

export type LocalWorker = Worker & { tab: string }

export function savedLocalWorkers(): LocalWorker[] {
  try {
    const list: unknown = JSON.parse(recalled('local') || '[]')
    return Array.isArray(list)
      ? list.filter(
          (w) =>
            w?.host === 'local' &&
            [w.id, w.name, w.folder, w.project, w.tab].every((value) => typeof value === 'string')
        )
      : []
  } catch {
    return []
  }
}

export function openLocalWorker(worker: Worker, previous?: LocalWorker): LocalWorker | undefined {
  const state = useAppStore.getState()
  const folders = selectFolderWorkspaces(state)
    .filter(
      (f) => !f.connectionId && !f.botOwner && (!f.executionHostId || f.executionHostId === 'local')
    )
    .map((f) => folderWorkspaceKey(f.id))
  const owned = selectFolderWorkspaces(state)
    .filter((f) => `local:group:${f.projectGroupId}` === worker.project)
    .map((f) => folderWorkspaceKey(f.id))
  const worktrees = selectWorktreesByRepo(state)
  const repos = state.repos.filter(
    (r) =>
      `local:repo:${r.id}` === worker.project ||
      (r.projectGroupId && `local:group:${r.projectGroupId}` === worker.project)
  )
  const paths = repos.flatMap((r) => worktrees[r.id] ?? []).map((w) => w.id)
  const candidates = previous
    ? [previous.folder]
    : owned.length || paths.length
      ? [...owned, ...paths]
      : [
          state.activeWorktreeId,
          ...folders,
          ...Object.values(worktrees)
            .flat()
            .map((w) => w.id)
        ]
  const folder = candidates.find((id) => {
    if (!id) {
      return false
    }
    const route = resolveWorktreeOperationRoute(state, id)
    return route?.executionHostId === 'local' && !route.runtimeEnvironmentId
  })
  if (!folder || !appStoreActions.setActiveWorktree(folder, 'local')) {
    return
  }
  const existing = state.tabsByWorktree[folder]?.find((tab) => tab.id === previous?.tab)
  const tab =
    existing ?? appStoreActions.createTab(folder, undefined, undefined, { drawLocally: true })
  if (!existing) {
    appStoreActions.setTabCustomTitle(tab.id, worker.name)
  }
  appStoreActions.setActiveTab(tab.id)
  appStoreActions.setActiveTabType('terminal', folder)
  return { ...worker, folder, tab: tab.id }
}
