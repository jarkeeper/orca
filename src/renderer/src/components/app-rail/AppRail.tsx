import { useJarShell } from '@/components/jar/shell'
import { appStoreActions } from '@/store/actions'
import React, { useCallback, useLayoutEffect, useRef, useState } from 'react'
import {
  BookOpen,
  CircleUserRound,
  House,
  Settings,
  Layers,
  List,
  PanelLeftDashed,
  Smartphone
} from 'lucide-react'
import { useAppStore } from '@/store/index'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useTranslate } from '@/i18n/use-translate'

import { nextAppRailFocusIndex } from './app-rail-roving-focus'
import { WORKSPACE_LIST_REGION_ID, selectAppRailAutoHide } from './app-rail-layout'
import { AppRailFrame } from './AppRailFrame'
import { trackAppRailAutoHideToggled } from './app-rail-telemetry'
import { activateListRailItem, navigateFromRail } from './app-rail-navigation'
import { decodeRailListState, selectRailListState } from './app-rail-list-state'
import { WorkspaceBoardRailButton } from './WorkspaceBoardRailButton'
import { isWorkspaceBoardAvailable } from '../../../../shared/settings/workspace-board-availability'
import {
  APP_RAIL_ICON_SIZE,
  APP_RAIL_ICON_STROKE_WIDTH,
  APP_RAIL_ITEM_ATTRIBUTE,
  AppRailButton,
  RailItem,
  isAppRailItemId,
  type AppRailItemId
} from './AppRailButton'
import { AppRailMoreMenu, useAppRailSlotCapacity } from './AppRailMoreMenu'
import { AppRailCustomizeMenu, type AppRailCustomizeRow } from './AppRailCustomizeMenu'

import { partitionAppRail } from './app-rail-overflow'
import { railItemOwningFocus } from './app-rail-focus-ownership'
import { useWorkspaceListRegionPresent } from './workspace-list-region-presence'
import {
  APP_RAIL_DESTINATION_IDS,
  activateRailDestination,
  selectCurrentRailDestination,
  selectShownRailDestinationsKey,
  setRailDestinationShown,
  shownRailDestinationsFromKey,
  type AppRailDestinationId
} from './app-rail-destinations'
import { getTitlebarSidebarToggle } from '@/app-shell/chrome/titlebar-sidebar-toggle-ref'

const railIcon = {
  size: APP_RAIL_ICON_SIZE,
  strokeWidth: APP_RAIL_ICON_STROKE_WIDTH,
  'aria-hidden': true
}

/** Icon-only app navigation below the left titlebar; one tab stop, arrow keys move within it. */
export function AppRail({
  listVisible,
  style
}: {
  listVisible: boolean
  style?: React.CSSProperties
}): React.JSX.Element {
  const t = useTranslate()
  const jar = useJarShell()
  const accountLabel = jar?.username
    ? t('jar.accountFor', 'Account · {{name}}', { name: jar.username })
    : t('jar.signInToJar', 'Sign in to Jar')
  const workersActive = !!jar?.workersActive
  const railListState = useAppStore(selectRailListState)
  const { workspacesActive, listShowsWorkspaces } = decodeRailListState(railListState)
  const homeActive = useAppStoreKey('activeView', (view) => view === 'activity')
  const homeLabel = t('liteHome.title', 'Home')
  const settingsLabel = t('auto.components.sidebar.SidebarSettingsHelpMenu.a428c25998', 'Settings')
  const settingsActive = useAppStoreKey('activeView', (activeView) => activeView === 'settings')
  const skillsPageAvailable = useAppStoreKey(
    'settings',
    (settings) => settings?.skillsPageAvailable === true
  )
  const workspaceBoardAvailable = useAppStoreKey('settings', isWorkspaceBoardAvailable)
  const autoHide = useAppStore(selectAppRailAutoHide)
  const shownDestinationsKey = useAppStore(selectShownRailDestinationsKey)
  const currentDestination = useAppStore(selectCurrentRailDestination)
  const listRegionPresent = useWorkspaceListRegionPresent()

  const toolbarRef = useRef<HTMLDivElement | null>(null)
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)
  // Why stable: a new ref callback each render makes React detach (null) and reattach it, and those two setToolbar
  // calls schedule an extra rail render per update when the compiler is off (ORCA_REACT_COMPILER=0).
  const attachToolbar = useCallback((node: HTMLDivElement | null) => {
    toolbarRef.current = node
    setToolbar(node)
  }, [])
  // Focus ownership sampled at the moment a fold/unfold is about to commit; only that transition may recover it.
  const transitionOwnerRef = useRef<AppRailItemId | null>(null)
  const capacity = useAppRailSlotCapacity(toolbar, () => {
    transitionOwnerRef.current = toolbarRef.current ? railItemOwningFocus(toolbarRef.current) : null
  })
  // Customize can change the shown set with its menu open; sample focus before that commits, as for a fold.
  useLayoutEffect(
    () =>
      useAppStore.subscribe((state, prev) => {
        const shownChanged =
          (state.settings !== prev.settings || state.appRailPreview !== prev.appRailPreview) &&
          selectShownRailDestinationsKey(state) !== selectShownRailDestinationsKey(prev)
        if (
          toolbarRef.current &&
          (shownChanged || selectRailListState(state) !== selectRailListState(prev))
        ) {
          // A second change before the commit must not drop the owner the first one sampled.
          transitionOwnerRef.current =
            railItemOwningFocus(toolbarRef.current) ?? transitionOwnerRef.current
        }
      }),
    []
  )
  // Hidden destinations are left out before partitioning; hidden is never folded.
  const allowed = (id: AppRailDestinationId): boolean => !jar || (id !== 'tasks' && id !== 'mobile')
  const shownDestinations = shownRailDestinationsFromKey(shownDestinationsKey).filter(allowed)
  const workspaceBoardShown = !jar && workspacesActive && listVisible && workspaceBoardAvailable
  const fixedExtraSlots = (jar ? 2 : 1) + (workspaceBoardShown ? 1 : 0)
  const partition = partitionAppRail(
    shownDestinations.length,
    Math.max(0, capacity - fixedExtraSlots)
  )
  const railDestinations = shownDestinations.slice(0, partition.shownDestinations)
  const foldedDestinations = shownDestinations.slice(partition.shownDestinations)
  const destinationActive = (id: AppRailDestinationId): boolean => id === currentDestination

  const renderedItems: AppRailItemId[] = [
    'home',
    jar ? 'workers' : 'workspaces',
    ...railDestinations,
    ...(partition.more ? (['more'] as const) : jar ? [] : (['customize'] as const)),
    ...(workspaceBoardShown ? (['workspaceBoard'] as const) : []),
    'settings',
    ...(jar ? (['account'] as const) : [])
  ]
  const shownCurrentDestination =
    currentDestination && shownDestinations.includes(currentDestination) ? currentDestination : null
  const activeItem: AppRailItemId | null = workersActive
    ? 'workers'
    : homeActive
      ? 'home'
      : !jar && workspacesActive
        ? 'workspaces'
        : shownCurrentDestination
          ? railDestinations.includes(shownCurrentDestination)
            ? shownCurrentDestination
            : 'more'
          : settingsActive
            ? 'settings'
            : null
  const [lastFocusedItem, setLastFocusedItem] = useState<AppRailItemId | null>(null)
  const tabStopItem =
    lastFocusedItem && renderedItems.includes(lastFocusedItem)
      ? lastFocusedItem
      : activeItem && renderedItems.includes(activeItem)
        ? activeItem
        : renderedItems[0]

  const renderedKey = renderedItems.join(',')
  const renderedItemsRef = useRef(renderedItems)
  // An owner whose recovery frame has not run yet; a change that cancels the frame must hand it to the next one.
  const pendingRecoveryOwnerRef = useRef<AppRailItemId | null>(null)
  useLayoutEffect(() => {
    renderedItemsRef.current = renderedItems
  })
  // If the transition removed the focused button or its open menu, focus its new home: the button itself if it is
  // still rendered, else the "…" slot (More it folded into, or Customize/More swapping forms). Connected focus stays.
  useLayoutEffect(() => {
    const owner = transitionOwnerRef.current ?? pendingRecoveryOwnerRef.current
    transitionOwnerRef.current = null
    pendingRecoveryOwnerRef.current = owner
    if (!owner) {
      return
    }
    const frame = requestAnimationFrame(() => {
      pendingRecoveryOwnerRef.current = null
      const active = document.activeElement
      if (active && active !== document.body && active.isConnected) {
        return
      }
      const rendered = renderedItemsRef.current
      const home = rendered.includes(owner)
        ? owner
        : rendered.includes('more')
          ? 'more'
          : 'customize'
      toolbarRef.current
        ?.querySelector<HTMLElement>(`[${APP_RAIL_ITEM_ATTRIBUTE}="${home}"]`)
        ?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
    // The shown set and the list state are deps so a sample taken for a change that moved nothing on the rail is
    // consumed, not kept for a later unrelated transition.
  }, [renderedKey, shownDestinationsKey, railListState])

  // Turning the experiment off unmounts the rail (cleanup runs before its nodes leave the DOM): if a rail button or a
  // menu opened from one has focus, hand it to the titlebar's sidebar toggle, else blur. Other focus is untouched.
  useLayoutEffect(() => {
    const ownedToolbar = toolbarRef.current
    return () => {
      if (!ownedToolbar || railItemOwningFocus(ownedToolbar) === null) {
        return
      }
      const fallback = getTitlebarSidebarToggle()
      if (fallback) {
        fallback.focus({ preventScroll: true })
      } else {
        const active = document.activeElement
        if (active instanceof HTMLElement) {
          active.blur()
        }
      }
    }
  }, [])

  const navigationLabel = t('appRail.navigationLabel', 'App navigation')
  // The toolbar inside the landmark gets its own name so screen readers don't hear "App navigation" twice.
  const toolsLabel = t('appRail.toolsLabel', 'App tools')
  const workspacesLabel = jar
    ? t('jar.workerTotal', 'Workers')
    : t('appRail.workspaces', 'Workspaces')
  // The list rows' labels and icons, so the rail reads the same.
  const destinationLabel = (id: AppRailDestinationId): string => {
    switch (id) {
      case 'tasks':
        return t('auto.components.sidebar.SidebarNav.fee535205b', 'Tasks')
      case 'skills':
        return t('auto.components.sidebar.SidebarNav.skills', 'Skills')
      case 'mobile':
        return t('auto.components.sidebar.SidebarNav.1b5c41caee', 'Orca Mobile')
      default:
        return ''
    }
  }
  const destinationIcon = (
    id: AppRailDestinationId,
    size: number,
    strokeWidth?: number,
    className?: string
  ): React.ReactNode => {
    const props = { size, strokeWidth, className, 'aria-hidden': true }
    switch (id) {
      case 'tasks':
        return <List {...props} />
      case 'skills':
        return <BookOpen {...props} />
      case 'mobile':
        return <Smartphone {...props} />
      default:
        return null
    }
  }
  const shownDestinationSet = new Set<AppRailDestinationId>(shownDestinations)
  const customizeRows: AppRailCustomizeRow[] = APP_RAIL_DESTINATION_IDS.filter(
    (id) =>
      allowed(id) &&
      id !== 'automations' &&
      id !== 'artifacts' &&
      id !== 'plugins' &&
      (id !== 'skills' || skillsPageAvailable)
  ).map((id) => ({
    id,
    label: destinationLabel(id),
    icon: destinationIcon(id, 14, undefined, 'size-3.5'),
    shown: shownDestinationSet.has(id),
    onToggle: () => setRailDestinationShown(id, !shownDestinationSet.has(id))
  }))
  // The Dock's "Turn Hiding On": a rail setting, so it sits below the page rows in the same menu.
  if (!jar) {
    customizeRows.push({
      id: 'autoHide',
      label: t('appRail.autoHide', 'Auto-hide rail'),
      icon: <PanelLeftDashed className="size-3.5" aria-hidden />,
      shown: autoHide,
      separatorBefore: true,
      onToggle: () => {
        trackAppRailAutoHideToggled(!autoHide, 'customize_menu')
        appStoreActions.updateAppRailPreferences({ appRailAutoHide: !autoHide })
      }
    })
  }
  const openSettings = appStoreActions.openSettingsPage

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    const items = Array.from(
      toolbarRef.current?.querySelectorAll<HTMLElement>(`[${APP_RAIL_ITEM_ATTRIBUTE}]`) ?? []
    )
    // Capture phase + preventDefault keeps Radix menu triggers from opening on ArrowDown; menu content portals but still propagates here, so only rail buttons rove.
    const target = event.target
    const index = target instanceof HTMLElement ? items.indexOf(target) : -1
    if (index === -1) {
      return
    }
    const next = nextAppRailFocusIndex(event.key, index, items.length)
    if (next === null) {
      return
    }
    event.preventDefault()
    items[next].focus()
  }

  const handleFocus = (event: React.FocusEvent<HTMLDivElement>): void => {
    const itemId =
      event.target instanceof HTMLElement
        ? event.target.getAttribute(APP_RAIL_ITEM_ATTRIBUTE)
        : null
    if (isAppRailItemId(itemId)) {
      setLastFocusedItem(itemId)
    }
  }

  return (
    // The list and the Settings nav share the rail's color, so only they need its divider.
    <AppRailFrame
      autoHide={autoHide}
      divider={listVisible || settingsActive}
      label={navigationLabel}
      style={style}
    >
      <div
        ref={attachToolbar}
        role="toolbar"
        aria-orientation="vertical"
        aria-label={toolsLabel}
        className="flex min-h-0 flex-1 flex-col items-center justify-between overflow-hidden pt-2 pb-1"
        onKeyDownCapture={handleKeyDown}
        onFocus={handleFocus}
      >
        <div className="flex flex-col items-center gap-3.5">
          <RailItem tooltip={homeLabel}>
            <AppRailButton
              itemId="home"
              label={homeLabel}
              active={homeActive}
              tabStop={tabStopItem === 'home'}
              icon={<House {...railIcon} />}
              onClick={() => navigateFromRail(() => appStoreActions.openActivityPage())}
            />
          </RailItem>
          <RailItem tooltip={workspacesLabel}>
            <AppRailButton
              itemId={jar ? 'workers' : 'workspaces'}
              icon={<Layers {...railIcon} />}
              label={workspacesLabel}
              active={jar ? workersActive : workspacesActive}
              aria-expanded={listShowsWorkspaces ? listVisible : undefined}
              aria-controls={
                listShowsWorkspaces && listRegionPresent ? WORKSPACE_LIST_REGION_ID : undefined
              }
              tabStop={tabStopItem === (jar ? 'workers' : 'workspaces')}
              onClick={() =>
                navigateFromRail(() =>
                  jar ? jar.showWorkers(true) : activateListRailItem(useAppStore, 'workspaces')
                )
              }
            />
          </RailItem>
          {railDestinations.map((id) => (
            <RailItem key={id} tooltip={destinationLabel(id)}>
              <AppRailButton
                itemId={id}
                icon={destinationIcon(id, APP_RAIL_ICON_SIZE, APP_RAIL_ICON_STROKE_WIDTH)}
                label={destinationLabel(id)}
                active={destinationActive(id)}
                tabStop={tabStopItem === id}
                onClick={() => activateRailDestination(id)}
              />
            </RailItem>
          ))}
          {partition.more ? (
            <AppRailMoreMenu
              tabStop={tabStopItem === 'more'}
              customizeRows={customizeRows}
              destinations={foldedDestinations.map((id) => ({
                id,
                label: destinationLabel(id),
                icon: destinationIcon(id, 14),
                current: destinationActive(id),
                // Automations focuses its own title when opened.
                ownsFocusOnOpen: id === 'automations',
                onSelect: () => activateRailDestination(id)
              }))}
            />
          ) : jar ? null : (
            <AppRailCustomizeMenu rows={customizeRows} tabStop={tabStopItem === 'customize'} />
          )}
        </div>
        <div className="flex flex-col items-center gap-3.5">
          {workspaceBoardShown ? (
            <WorkspaceBoardRailButton tabStop={tabStopItem === 'workspaceBoard'} />
          ) : null}
          <RailItem tooltip={settingsLabel}>
            <AppRailButton
              itemId="settings"
              label={settingsLabel}
              active={settingsActive}
              tabStop={tabStopItem === 'settings'}
              icon={<Settings {...railIcon} />}
              onClick={openSettings}
            />
          </RailItem>
          {jar && (
            <RailItem tooltip={accountLabel}>
              <AppRailButton
                itemId="account"
                label={accountLabel}
                tabStop={tabStopItem === 'account'}
                icon={
                  jar.username ? (
                    <span className="flex size-5 items-center justify-center rounded-full bg-foreground text-background text-2xs font-semibold">
                      {jar.username[0].toUpperCase()}
                    </span>
                  ) : (
                    <CircleUserRound className="size-5" aria-hidden />
                  )
                }
                onClick={jar.openAccount}
              />
            </RailItem>
          )}
        </div>
      </div>
    </AppRailFrame>
  )
}
