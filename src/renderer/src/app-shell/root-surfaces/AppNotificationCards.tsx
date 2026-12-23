import { Suspense, type JSX } from 'react'
import type { TopLevelView } from '../../../../shared/ui-chrome/ui-chrome-types'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { CodexSharedSettingsNoticeCard } from '../../components/terminal-pane/provider-notices/codex-settings/CodexSharedSettingsNoticeCard'
import { SidebarSectionsIntroHost } from '../../components/sidebar/sections-intro/SidebarSectionsIntroHost'
import { NotificationCardStack } from '../../components/notifications/NotificationCardStack'
import { StarNagCard } from '../../components/star-nag/StarNagCard'
import { WorkspaceCleanupRunCard } from '../../components/workspace-cleanup/removal/run/WorkspaceCleanupRunCard'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { OverlayBoundary } from './app-root-surface-boundaries'

const ChatUiHereCornerCard = lazy(() =>
  import('../../components/feature-tips/ChatUiHereCornerCard').then((module) => ({
    default: module.ChatUiHereCornerCard
  }))
)
const UpdateCard = lazy(() =>
  import('../../components/maintenance/update-card/UpdateCard').then((module) => ({
    default: module.UpdateCard
  }))
)
const UnexpectedSignoutCard = lazy(() =>
  import('../../components/unexpected-signout/UnexpectedSignoutCard').then((module) => ({
    default: module.UnexpectedSignoutCard
  }))
)

/** The bottom-right notification stack and every card that shares it. */
export function AppNotificationCards({
  activeView,
  shouldMountUpdateCard,
  chatUiHereCornerCardOpen,
  onChatUiHereCornerCardClose
}: {
  activeView: TopLevelView
  shouldMountUpdateCard: boolean
  chatUiHereCornerCardOpen: boolean
  onChatUiHereCornerCardClose: () => void
  /** Undefined until onboarding state loads; null while onboarding is still open. */
  onboardingClosedAt: number | null | undefined
}): JSX.Element {
  const mainWindow = isMainWindow()
  return (
    <>
      {mainWindow ? (
        <OverlayBoundary boundaryId="overlay.sidebar-sections-intro" resetKey={activeView}>
          <SidebarSectionsIntroHost />
        </OverlayBoundary>
      ) : null}
      <NotificationCardStack>
        {mainWindow && chatUiHereCornerCardOpen ? (
          <Suspense fallback={null}>
            <OverlayBoundary boundaryId="overlay.chat-ui-here-corner-card" resetKey={activeView}>
              <ChatUiHereCornerCard onClose={onChatUiHereCornerCardClose} />
            </OverlayBoundary>
          </Suspense>
        ) : null}
        {mainWindow && shouldMountUpdateCard ? (
          <Suspense fallback={null}>
            <OverlayBoundary boundaryId="overlay.update-card" resetKey={activeView}>
              <UpdateCard />
            </OverlayBoundary>
          </Suspense>
        ) : null}
        {mainWindow ? (
          <Suspense fallback={null}>
            <OverlayBoundary boundaryId="overlay.unexpected-signout" resetKey={activeView}>
              <UnexpectedSignoutCard />
            </OverlayBoundary>
          </Suspense>
        ) : null}
        <OverlayBoundary boundaryId="overlay.workspace-cleanup-run" resetKey={activeView}>
          <WorkspaceCleanupRunCard />
        </OverlayBoundary>
        {mainWindow ? (
          <OverlayBoundary boundaryId="overlay.star-nag" resetKey={activeView}>
            <StarNagCard />
          </OverlayBoundary>
        ) : null}
        {mainWindow ? (
          <OverlayBoundary boundaryId="overlay.codex-shared-settings-notice" resetKey={activeView}>
            <CodexSharedSettingsNoticeCard />
          </OverlayBoundary>
        ) : null}
      </NotificationCardStack>
    </>
  )
}
