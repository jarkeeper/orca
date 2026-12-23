import type { GlobalSettings } from './global-settings-types'

// Enforce on new profiles, restored settings and writes from older paired clients.
export const liteSettings: Partial<GlobalSettings> = {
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
  for (const key of Object.keys(liteSettings) as (keyof GlobalSettings)[]) {
    delete allowed[key]
  }
  if (allowed.voice) {
    allowed.voice = { ...allowed.voice, enabled: false }
  }
  return allowed
}
