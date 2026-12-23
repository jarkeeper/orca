import type { GlobalSettings } from './global-settings-types'

export function shouldAutoUpdateLiteClis(): boolean {
  return (
    typeof process !== 'undefined' &&
    process.type === 'browser' &&
    process.platform === 'darwin' &&
    process.env.ORCA_BACKGROUND_LAUNCH !== '1'
  )
}

// Enforce on new profiles, restored settings and writes from older paired clients.
export const liteSettings: Partial<GlobalSettings> = {
  experimentalActivity: false,
  experimentalAgentHibernation: false,
  experimentalSharedCodexServers: false,
  experimentalNewWorktreeCardStyle: false,
  experimentalWorktreeCardV2: false,
  experimentalCompactWorktreeCards: false,
  experimentalAppRail: true,
  experimentalActivityCenter: false,
  experimentalEphemeralVms: false,
  experimentalBunAotRuntime: false,
  experimentalWslHosts: false,
  experimentalMobile: false,
  experimentalOrchestrationPanel: false,
  experimentalSlackQuestionCards: false,
  experimentalPluginIsolatedFrames: false,
  agentBrowserUseEnabled: false,
  showAutomationsButton: false,
  browserClientHostedRemoteEnabled: false,
  openLinksInApp: false,
  openLinksInAppPreferencePrompted: true,
  openLinksInAppModifierInverts: false,
  claudeCodeThemeSync: false,
  pluginAppThemeLight: null,
  pluginAppThemeDark: null,
  pluginIconTheme: null,
  terminalCustomThemes: [],
  editorThemeLight: null,
  editorThemeDark: null,
  botsEnabled: false,
  pluginSystemEnabled: false,
  showPluginsButton: false,
  browserExtensionsEnabled: false,
  mobileEmulatorEnabled: false,
  artifactsEnabled: false,
  showArtifactsButton: false,
  artifactSharingEnabled: false,
  agentSkillSharingEnabled: false,
  experimentalAgentDashboardPopout: false,
  experimentalAgentDashboardEverEnabled: false,
  experimentalPet: false,
  floatingTerminalEnabled: false
}

export function filterLiteSettingsUpdate(
  updates: Partial<GlobalSettings>
): Partial<GlobalSettings> {
  const allowed = { ...updates }
  for (const key of Object.keys(liteSettings)) {
    Reflect.deleteProperty(allowed, key)
  }
  if (allowed.voice) {
    allowed.voice = { ...allowed.voice, enabled: false }
  }
  return allowed
}
