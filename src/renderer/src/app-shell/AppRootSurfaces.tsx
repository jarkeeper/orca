import { ModalBoundary, OverlayBoundary } from './root-surfaces/app-root-surface-boundaries'
import { LazyBackgroundService } from './LazyBackgroundService'
import { memo, Suspense } from 'react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { useTranslate } from '@/i18n/use-translate'
import { CrashReportDialog } from '../components/crash-report/CrashReportDialog'
import { MarkdownTemplatePicker } from '../components/editor/markdown/documents/MarkdownTemplatePicker'
import RecentTabSwitcher from '../components/tab-bar/recent-switcher/RecentTabSwitcher'
import { SkillFreshnessUpdateDialogHost } from '../components/skills/freshness/SkillFreshnessUpdateDialogHost'
import { McpStaleTerminalsStartupOffer } from '../components/settings/mcp-servers/McpStaleTerminalsStartupOffer'
import { LanguagePackDiscoveryHost } from '../components/languages/LanguagePackDiscoveryHost'
import { ZoomOverlay } from './chrome/ZoomOverlay'
import { HistorySwipeIndicator } from './chrome/HistorySwipeIndicator'
import { WslMoveDialogHost } from '../components/wsl-move/WslMoveDialog'
import { AgentCliUpdateFailedDialogHost } from '../components/agent-cli-update/AgentCliUpdateFailedDialogHost'
import { AgentHookNotices } from '../components/agent-hooks/AgentHookNotices'
import { OrcaYamlTrustDialogHost } from '../components/sidebar/workspace-creation/hook-trust/OrcaYamlTrustDialogHost'
import { MacosUpdateRequirementHost } from '../components/macos-update-requirement/MacosUpdateRequirementHost'
import { isSingleWorkspaceWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { shouldMountUpdateCardForStatus } from './root-surfaces/update-notification-visibility'
import { useLazyModalMounts } from './root-surfaces/use-lazy-modal-mounts'
import { AppNotificationCards } from './root-surfaces/AppNotificationCards'
import { WorktreeJumpPalette } from '@/components/worktree-jump/worktree-jump-palette-preload'
import { NewWorkspaceComposerModal } from '@/components/new-workspace/composer/new-workspace-composer-modal-preload'
import { WorkspaceDialogLoading } from './root-surfaces/WorkspaceDialogLoading'
import { useWorkspaceDialogPreloads } from './root-surfaces/use-workspace-dialog-preloads'
import { AiVaultSessionHistoryDialog } from '../components/right-sidebar/ai-vault/session-list/agent-session-history-dialog-preload'
import { useLocalAgentCliUpdateCheck } from '../components/agent-cli-update/use-local-agent-cli-update-check'
import type { FloatingWorkspacePanelState } from '../components/floating-terminal/workspace/use-floating-workspace-panel'
import type { OnboardingGate } from './startup/use-onboarding-and-feature-tips'

import {
  AddProjectFromFolderDialog,
  AddRepoDialog,
  DeleteOldOrcaChatsDialog,
  DeleteWorktreeDialog,
  DiagramViewerModal,
  NativeChatAccountUsageDialog,
  NodeDistMirrorDialog,
  NonGitFolderDialog,
  PreservedBranchBatchReviewModal,
  ProjectAddedDialog,
  QuickOpen,
  RemoteServerUpdateDialog,
  SshPassphraseDialog,
  StatusBar,
  WorkspaceCleanupDialog
} from './root-surfaces/app-root-lazy-surfaces'

// Headless toast driver over async-loaded restart offers.
const NativeChatResumeToasts = lazyWithRetry(() =>
  import('../components/native-chat-recovery/toast/NativeChatResumeToastHost').then((module) => ({
    default: module.NativeChatResumeToasts
  }))
)
const WorkspaceCleanupSetupDialog = lazyWithRetry(
  () => import('../components/settings/workspace-cleanup/WorkspaceCleanupSetupDialog'),
  { reloadKey: 'workspace-cleanup-setup-dialog' }
)

/** Keep root overlays in stable sibling order; fetch gated chunks only when their surfaces can appear. Memoized so active-workspace App renders skip every root overlay. */
export const AppRootSurfaces = memo(function AppRootSurfaces({
  floatingWorkspace,
  onboardingGate
}: {
  floatingWorkspace: FloatingWorkspacePanelState
  onboardingGate: OnboardingGate
}): React.JSX.Element {
  const t = useTranslate()
  const { mountedLazyModalIds, shouldMountAddRepoDialog } = useLazyModalMounts()
  useLocalAgentCliUpdateCheck()
  const activeView = useAppStoreKey('activeView')
  const activeModal = useAppStoreKey('activeModal')
  const statusBarVisible = useAppStoreKey('statusBarVisible')
  const persistedUIReady = useAppStoreKey('persistedUIReady')
  useWorkspaceDialogPreloads(persistedUIReady)
  const shouldMountUpdateCard = useAppStoreKey('updateStatus', (updateStatus) =>
    shouldMountUpdateCardForStatus(updateStatus)
  )
  const hasSshCredentialRequest = useAppStoreKey(
    'sshCredentialQueue',
    (sshCredentialQueue) => sshCredentialQueue.length > 0
  )
  const remoteServerUpdateDialogOpen = useAppStoreKey('remoteServerUpdateDialogOpen')

  return (
    <>
      {statusBarVisible && !isSingleWorkspaceWindow() ? (
        <Suspense fallback={<div className="h-6 min-h-[24px] shrink-0 bg-shell-frame" />}>
          <OverlayBoundary
            boundaryId="overlay.status-bar"
            resetKey={activeView}
            title={t('auto.App.2e8ff36f94', 'The status bar hit an error.')}
            description={t('auto.App.8a023cea1f', 'Retry the status bar to remount its controls.')}
          >
            <StatusBar floatingTerminalOpen={floatingWorkspace.open} />
          </OverlayBoundary>
        </Suspense>
      ) : null}
      {activeModal === 'new-workspace-composer' ? (
        <ModalBoundary boundaryId="modal.new-workspace-composer" resetKey>
          <Suspense fallback={<WorkspaceDialogLoading modal="new-workspace-composer" />}>
            <NewWorkspaceComposerModal />
          </Suspense>
        </ModalBoundary>
      ) : null}
      <Suspense fallback={null}>
        {shouldMountAddRepoDialog ? (
          <ModalBoundary boundaryId="modal.add-repo" resetKey={activeModal === 'add-repo'}>
            <AddRepoDialog />
          </ModalBoundary>
        ) : null}
        {/* Settings can add projects without Sidebar; host its handoff dialogs here too. */}
        {activeModal === 'confirm-non-git-folder' ? (
          <ModalBoundary boundaryId="modal.confirm-non-git-folder" resetKey>
            <NonGitFolderDialog />
          </ModalBoundary>
        ) : null}
        {activeModal === 'confirm-add-project-from-folder' ? (
          <ModalBoundary boundaryId="modal.confirm-add-project-from-folder" resetKey>
            <AddProjectFromFolderDialog />
          </ModalBoundary>
        ) : null}
        {activeModal === 'project-added' ? (
          <ModalBoundary boundaryId="modal.project-added" resetKey>
            <ProjectAddedDialog />
          </ModalBoundary>
        ) : null}
        {/* Root hosting prevents chat capture handlers receiving /resume and /usage dialog events. */}
        {activeModal === 'agent-session-history' ? (
          <ModalBoundary boundaryId="modal.agent-session-history" resetKey>
            <AiVaultSessionHistoryDialog />
          </ModalBoundary>
        ) : null}
        {activeModal === 'chat-account-usage' ? (
          <ModalBoundary boundaryId="modal.chat-account-usage" resetKey>
            <NativeChatAccountUsageDialog />
          </ModalBoundary>
        ) : null}
        {/* Own store, not activeModal: another modal must never evict a running move. */}
        <WslMoveDialogHost />
        {/* Opened by toast, SSH host row and terminal pane. */}
        {activeModal === 'node-dist-mirror' ? (
          <ModalBoundary boundaryId="modal.node-dist-mirror" resetKey>
            <NodeDistMirrorDialog />
          </ModalBoundary>
        ) : null}
        <AgentCliUpdateFailedDialogHost />
        <AgentHookNotices />
        {/* The viewer must outlive the virtualized chat row that opened it. */}
        {activeModal === 'diagram-viewer' ? (
          <ModalBoundary boundaryId="modal.diagram-viewer" resetKey>
            <DiagramViewerModal />
          </ModalBoundary>
        ) : null}
      </Suspense>
      {/* Keep lazy root surfaces under the shared Radix Tooltip provider. */}
      <Suspense fallback={null}>
        {mountedLazyModalIds.has('workspace-cleanup') ? (
          <ModalBoundary
            boundaryId="modal.workspace-cleanup"
            resetKey={activeModal === 'workspace-cleanup'}
          >
            <WorkspaceCleanupDialog />
          </ModalBoundary>
        ) : null}
        {activeModal === 'workspace-cleanup-setup' ? (
          <ModalBoundary boundaryId="modal.workspace-cleanup-setup" resetKey>
            <WorkspaceCleanupSetupDialog />
          </ModalBoundary>
        ) : null}
        {mountedLazyModalIds.has('quick-open') ? (
          <ModalBoundary boundaryId="modal.quick-open" resetKey={activeModal === 'quick-open'}>
            <QuickOpen />
          </ModalBoundary>
        ) : null}
      </Suspense>
      {mountedLazyModalIds.has('worktree-palette') ? (
        <ModalBoundary
          boundaryId="modal.worktree-palette"
          resetKey={activeModal === 'worktree-palette'}
        >
          <Suspense fallback={<WorkspaceDialogLoading modal="worktree-palette" />}>
            <WorktreeJumpPalette />
          </Suspense>
        </ModalBoundary>
      ) : null}
      <MacosUpdateRequirementHost />
      <AppNotificationCards
        activeView={activeView}
        shouldMountUpdateCard={shouldMountUpdateCard}
        chatUiHereCornerCardOpen={onboardingGate.chatUiHereCornerCardOpen}
        onChatUiHereCornerCardClose={() => onboardingGate.setChatUiHereCornerCardOpen(false)}
        onboardingClosedAt={onboardingGate.onboarding?.closedAt}
      />
      <OverlayBoundary boundaryId="overlay.native-chat-resume-on-restart" resetKey={activeView}>
        <LazyBackgroundService
          boundaryId="app.background.native-chat-resume-toasts"
          resetKey={activeView}
        >
          <NativeChatResumeToasts />
        </LazyBackgroundService>
        <McpStaleTerminalsStartupOffer />
      </OverlayBoundary>
      <LanguagePackDiscoveryHost
        onboardingKnown={onboardingGate.onboarding !== null}
        onboardingVisible={onboardingGate.shouldRender}
      />
      <OverlayBoundary boundaryId="overlay.zoom" resetKey={activeView}>
        <ZoomOverlay />
      </OverlayBoundary>
      <OverlayBoundary boundaryId="overlay.history-swipe" resetKey>
        <HistorySwipeIndicator />
      </OverlayBoundary>
      <Suspense fallback={null}>
        {activeModal === 'delete-old-orca-chats' ? (
          <ModalBoundary boundaryId="modal.delete-old-orca-chats" resetKey>
            <DeleteOldOrcaChatsDialog />
          </ModalBoundary>
        ) : null}
        {activeModal === 'delete-worktree' ? (
          <ModalBoundary boundaryId="modal.delete-worktree" resetKey>
            <DeleteWorktreeDialog />
          </ModalBoundary>
        ) : null}
        {activeModal === 'preserved-branch-review' ? (
          <ModalBoundary boundaryId="modal.preserved-branch-review" resetKey>
            <PreservedBranchBatchReviewModal />
          </ModalBoundary>
        ) : null}
        <OrcaYamlTrustDialogHost />
      </Suspense>
      {hasSshCredentialRequest ? (
        <Suspense fallback={null}>
          <ModalBoundary boundaryId="modal.ssh-passphrase" resetKey={activeModal}>
            <SshPassphraseDialog />
          </ModalBoundary>
        </Suspense>
      ) : null}
      <ModalBoundary boundaryId="modal.markdown-template-picker" resetKey={activeModal}>
        <MarkdownTemplatePicker />
      </ModalBoundary>
      <ModalBoundary
        boundaryId="modal.crash-report"
        reportAsCrash={false}
        resetKey={activeModal}
        title={t('auto.App.722d03aa62', 'The crash report dialog hit an error.')}
        description={t(
          'auto.App.acd66311dc',
          'Use the Help menu after retrying if you still need diagnostics.'
        )}
      >
        <CrashReportDialog />
      </ModalBoundary>
      <OverlayBoundary boundaryId="overlay.recent-tab-switcher" resetKey={activeView}>
        <RecentTabSwitcher />
      </OverlayBoundary>
      {/* Its live terminal requires the link-routing preference context. */}
      <OverlayBoundary boundaryId="overlay.skill-freshness-update-dialog">
        <SkillFreshnessUpdateDialogHost />
      </OverlayBoundary>
      {remoteServerUpdateDialogOpen && (
        <Suspense fallback={null}>
          <OverlayBoundary boundaryId="overlay.remote-server-update-dialog">
            <RemoteServerUpdateDialog />
          </OverlayBoundary>
        </Suspense>
      )}
    </>
  )
})
