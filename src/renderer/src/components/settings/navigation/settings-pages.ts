import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { SettingsNavInstallStatus, SettingsNavSection } from './settings-navigation-types'
import { isBotsSettingsSection } from '../bots/bot-settings-section-ids'

// Sidebar pages group the existing sections; each section keeps its own id, visibility and deep links.
export type SettingsPageGroupId = 'top' | 'agents' | 'connections' | 'workspace' | 'app' | 'pinned'

type SettingsPageDefinition = {
  id: string
  group: SettingsPageGroupId
  titleKey: string
  titleDefault: string
  /** Existing section ids, in navigation order. The first visible one leads the page. */
  members: readonly string[]
}

export const SETTINGS_PAGE_GROUPS: readonly {
  id: SettingsPageGroupId
  titleKey: string | null
  titleDefault: string
}[] = [{ id: 'top', titleKey: null, titleDefault: '' }]

export const SETTINGS_PAGES: readonly SettingsPageDefinition[] = [
  {
    id: 'general',
    group: 'top',
    titleKey: 'settings.lite.general',
    titleDefault: 'General',
    members: ['general', 'input']
  },
  {
    id: 'appearance',
    group: 'top',
    titleKey: 'settings.lite.appearance',
    titleDefault: 'Appearance',
    members: ['appearance']
  },
  {
    id: 'terminal',
    group: 'top',
    titleKey: 'settings.lite.terminal',
    titleDefault: 'Terminal',
    members: ['terminal', 'quick-commands']
  },
  {
    id: 'agents',
    group: 'top',
    titleKey: 'settings.lite.agents',
    titleDefault: 'Agents',
    members: ['agents', 'accounts', 'chat', 'orchestration', 'mcp-servers', 'notifications']
  },
  {
    id: 'git-review',
    group: 'top',
    titleKey: 'settings.lite.git-review',
    titleDefault: 'Projects & Git',
    members: ['git', 'workspace-cleanup', 'tasks', 'integrations', 'linear']
  },
  {
    id: 'remote-hosts',
    group: 'top',
    titleKey: 'settings.lite.remote-hosts',
    titleDefault: 'Remote',
    members: ['servers', 'ssh', 'mobile']
  },
  {
    id: 'shortcuts',
    group: 'top',
    titleKey: 'settings.lite.shortcuts',
    titleDefault: 'Keyboard Shortcuts',
    members: ['shortcuts']
  },
  {
    id: 'privacy-security',
    group: 'top',
    titleKey: 'settings.lite.privacy-security',
    titleDefault: 'Security',
    members: ['developer-permissions', 'session-history']
  }
]

const PAGE_BY_MEMBER = new Map<string, SettingsPageDefinition>(
  SETTINGS_PAGES.flatMap((page) => page.members.map((member) => [member, page] as const))
)

export function getSettingsPageDefinition(sectionId: string): SettingsPageDefinition | undefined {
  return PAGE_BY_MEMBER.get(sectionId)
}

export type SettingsPageRow = {
  id: string
  group: SettingsPageGroupId
  title: string
  icon: SettingsNavSection['icon']
  badge?: string
  installStatus?: SettingsNavInstallStatus
  /** Visible member sections in navigation order; the first is where the row navigates. */
  members: readonly SettingsNavSection[]
  /** Per-bot pages, opened from the Bots page; they highlight the Bots row instead of listing under it. */
  children: readonly SettingsNavSection[]
}

export type SettingsPageNavGroup = {
  id: SettingsPageGroupId
  title: string | null
  pages: SettingsPageRow[]
}

const INSTALL_STATUS_PRIORITY: readonly SettingsNavInstallStatus[] = [
  'needs-attention',
  'update-available'
]

function pickInstallStatus(
  sections: readonly SettingsNavSection[]
): SettingsNavInstallStatus | undefined {
  for (const status of INSTALL_STATUS_PRIORITY) {
    if (sections.some((section) => section.installStatus === status)) {
      return status
    }
  }
  return sections.length === 1 ? sections[0].installStatus : undefined
}

export function buildSettingsPageRows(
  sections: readonly SettingsNavSection[],
  t: Translate = translate
): SettingsPageRow[] {
  const sectionById = new Map(sections.map((section) => [section.id, section] as const))
  const botSections = sections.filter(
    (section) => section.id !== 'bots' && isBotsSettingsSection(section.id)
  )
  return SETTINGS_PAGES.flatMap((page) => {
    const members = page.members.flatMap((id) => {
      const section = sectionById.get(id)
      return section ? [section] : []
    })
    if (members.length === 0) {
      return []
    }
    const lead = members[0]
    return [
      {
        id: page.id,
        group: page.group,
        title: t(page.titleKey, page.titleDefault),
        icon: lead.icon,
        // Only a single-section page inherits a badge (Plugins Alpha); individual sections keep their own badges.
        badge: members.length === 1 ? lead.badge : undefined,
        installStatus: pickInstallStatus(members),
        members,
        children: page.id === 'bots' ? botSections : []
      }
    ]
  })
}

export function buildSettingsPageNavGroups(
  rows: readonly SettingsPageRow[],
  t: Translate = translate
): SettingsPageNavGroup[] {
  return SETTINGS_PAGE_GROUPS.flatMap((group) => {
    const pages = rows.filter((row) => row.group === group.id)
    if (pages.length === 0) {
      return []
    }
    return [
      {
        id: group.id,
        title: group.titleKey ? t(group.titleKey, group.titleDefault) : null,
        pages
      }
    ]
  })
}

export function findSettingsPageRow(
  rows: readonly SettingsPageRow[],
  sectionId: string
): SettingsPageRow | undefined {
  return rows.find(
    (row) =>
      row.members.some((section) => section.id === sectionId) ||
      row.children.some((child) => child.id === sectionId)
  )
}
