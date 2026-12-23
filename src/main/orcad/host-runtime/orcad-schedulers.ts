import { registerAgentCliConsent } from '../../runtime/host-runtime-capabilities'
import { disposeAgentCliAutoUpdate } from '../../runtime/construction/runtime-agent-cli-auto-update'

import type { Store } from '../../persistence/loading-store/store'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { startWorkspaceCleanupRunner } from '../../workspaces/cleanup/workspace-cleanup-runner-startup'
import { getWorkspaceCleanupRunner } from '../../workspaces/cleanup/workspace-cleanup-runner-registry'

/** The host's own background jobs: automation schedules and workspace cleanup rules. */
export function startOrcadSchedulers(
  runtime: OrcaRuntimeService,
  store: Store,
  registerCleanup: (cleanup: () => void) => void
): void {
  const cleanupRunner = startWorkspaceCleanupRunner(runtime, store)
  registerCleanup(() => cleanupRunner?.stop())
  registerAgentCliConsent(runtime, store)
  void store.gcStaleWorktreeMeta().catch((error) => {
    console.warn('[worktrees] Failed to collect stale worktree metadata:', error)
  })
  runtime.agentCliAutoUpdate().activate()
  registerCleanup(() => disposeAgentCliAutoUpdate(runtime))
}

/** A cleanup run mid-removal must finish before idle exit, like a pending automation run. */
export function orcadSchedulersKeepHostBusy(runtime: OrcaRuntimeService, _store: Store): boolean {
  return (
    runtime.agentCliAutoUpdate().loaded?.installing() === true ||
    getWorkspaceCleanupRunner(runtime)?.isRunning() === true
  )
}
