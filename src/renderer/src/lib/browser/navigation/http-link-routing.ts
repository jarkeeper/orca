import {
  openOwnedSystemHttpLink,
  localhostLabelRouteForHttpLink,
  openLabeledLocalhostLink
} from './http-link-localhost-route'
import type {
  LocalhostLinkRepo,
  LocalhostLinkProject,
  LocalhostLinkWorktree
} from './http-link-localhost-route'
import { captureLinkOpenIntent } from '../../links/placement/link-open-intent'
import type { LinkOpenIntent, LinkSourceState } from '../../links/placement/link-open-intent'
import { showBrowserOpenFailure } from '../workspace/workspace-browser-open-failure-toast'

import type { BrowserLinkSelectionSubscriber } from './browser-link-reveal'

import type { HttpLinkBrowserTabState } from './http-link-browser-placement'

import type { WorkspacePortScanResult } from '../../../../../shared/workspace/ports/workspace-ports'
import type { AppState } from '@/store/types'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'

import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { OpenHttpLinkOptions, WorkspaceHttpLinkBrowserOpener } from './http-link-destinations'

export type HttpLinkSourceOwner =
  | { kind: 'local' }
  | { kind: 'runtime'; runtimeEnvironmentId: string; executionHostId?: ExecutionHostId }
  | { kind: 'ssh'; connectionId: string }
  | { kind: 'unknown' }

export type HttpLinkStoreState = HttpLinkBrowserTabState & {
  unifiedTabsByWorktree?: LinkSourceState['unifiedTabsByWorktree']
  groupsByWorktree?: AppState['groupsByWorktree']
  layoutByWorktree?: AppState['layoutByWorktree']
  settings?: Partial<
    Pick<
      GlobalSettings,
      | 'openLinksInAppInBackground'
      | 'openLinksInAppPlacement'
      | 'openLinksInApp'
      | 'openLinksInAppModifierInverts'
      | 'activeRuntimeEnvironmentId'
      | 'localhostWorktreeLabelsEnabled'
    >
  > | null
  setActiveWorktree: (worktreeId: string, executionHostId?: ExecutionHostId) => void
  activeWorktreeId?: string | null
  activeWorkspaceExecutionHostId?: ExecutionHostId | null
  repos?: readonly LocalhostLinkRepo[]
  projects?: readonly LocalhostLinkProject[]
  worktreesByRepo?: Record<string, LocalhostLinkWorktree[]>
  allWorktrees?: () => LocalhostLinkWorktree[]
  workspacePortScan?: { result: WorkspacePortScanResult } | null
  workspacePortScansByKey?: Record<string, WorkspacePortScanResult>
}

export type HttpLinkGroupActionRequest = {
  workspaceId: string
  sourceTabId?: string | null
  url?: string
  sourceOwner?: HttpLinkSourceOwner
}
export function registerHttpLinkGroupActionAvailability(
  _check: (request: HttpLinkGroupActionRequest) => boolean
): void {}

// Inject store access to break editor-slice → HTTP routing → store initialization cycles.
let storeAccessor: (() => HttpLinkStoreState) | null = null

export function registerHttpLinkStoreAccessor(
  fn: () => HttpLinkStoreState,
  _subscribe?: BrowserLinkSelectionSubscriber
): void {
  storeAccessor = fn
}

export function registerWorkspaceHttpLinkBrowserOpener(
  _fn: WorkspaceHttpLinkBrowserOpener | null
): void {}

export function captureHttpLinkIntent(
  workspaceId: string,
  sourceTabId?: string | null,
  explicitSourceGroup = false
): LinkOpenIntent | null {
  const state = storeAccessor?.()
  return state
    ? captureLinkOpenIntent(state, workspaceId, sourceTabId, { explicitSourceGroup })
    : null
}

export function canHttpLinkOpenInSourceGroup(
  _workspaceId: string,
  _sourceTabId?: string | null,
  _url?: string,
  _sourceOwner?: HttpLinkSourceOwner
): boolean {
  return false
}

/** The one renderer route to the system browser for an address already resolved for it. */
export async function openSystemHttpLink(url: string): Promise<void> {
  await openSystemHttpLinkReportingOutcome(url)
}

/** openSystemHttpLink for a caller that reports success: false when the launch failed, which it
 *  has already reported. */
export async function openSystemHttpLinkReportingOutcome(url: string): Promise<boolean> {
  try {
    await window.api.shell.openUrl(url)
    return true
  } catch {
    showBrowserOpenFailure(null)
    return false
  }
}

export type HttpLinkDestination = 'orca-browser' | 'system-browser' | 'none'

// Route only external http(s); file/markdown targets stay with resolveMarkdownLinkTarget. Modifier-held resolves the user’s Shift choice; forceSystemBrowser is unconditional.
export function openHttpLink(url: string, opts: OpenHttpLinkOptions = {}): HttpLinkDestination {
  // Ownerless legacy callers retain their default-server classification without asserting an owner.
  const ownerlessRemoteActive =
    !opts.sourceOwner && Boolean(storeAccessor?.()?.settings?.activeRuntimeEnvironmentId?.trim())
  return executeHttpLink(url, opts, ownerlessRemoteActive)
}

export function openOwnedHttpLink(
  url: string,
  opts: OpenHttpLinkOptions & { sourceOwner: HttpLinkSourceOwner }
): HttpLinkDestination {
  return executeHttpLink(url, opts, false)
}

function executeHttpLink(
  url: string,
  opts: OpenHttpLinkOptions,
  remoteRuntimeActive: boolean
): HttpLinkDestination {
  if (opts.linkContext?.isCurrentRequest?.() === false) {
    return 'none'
  }
  const { worktreeId, sourceOwner } = opts
  if (
    sourceOwner?.kind === 'unknown' ||
    (!sourceOwner && remoteRuntimeActive) ||
    !/^https?:\/\//i.test(url)
  ) {
    return 'none'
  }
  const state = storeAccessor?.()
  const requestedHost = opts.linkContext?.linkIntent?.hostId
  if (
    requestedHost &&
    worktreeId &&
    state?.activeWorktreeId === worktreeId &&
    state.activeWorkspaceExecutionHostId &&
    state.activeWorkspaceExecutionHostId !== requestedHost
  ) {
    return 'none'
  }
  const localhostRoute = state ? localhostLabelRouteForHttpLink(url, state, sourceOwner) : null
  if (localhostRoute) {
    void openLabeledLocalhostLink(url, localhostRoute, (labeledUrl) => {
      if (opts.linkContext?.isCurrentRequest?.() !== false) {
        void openSystemHttpLink(labeledUrl)
      }
    })
  } else {
    openOwnedSystemHttpLink(url, sourceOwner, worktreeId, openSystemHttpLink)
  }
  return 'system-browser'
}

export async function resolveLocalhostHttpLinkDisplayUrl(
  url: string,
  sourceOwner?: HttpLinkSourceOwner
): Promise<string | null> {
  const state = storeAccessor?.()
  if (!state) {
    return null
  }
  // Resolve hover and click through the same route so remote loopback cannot borrow a local workspace label.
  const localhostRoute = localhostLabelRouteForHttpLink(url, state, sourceOwner)
  if (!localhostRoute) {
    return null
  }
  try {
    const result = await window.api.localhostWorktreeLabels.register(localhostRoute)
    return result.url
  } catch {
    return null
  }
}
