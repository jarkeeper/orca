import { QuickCommandsPane } from '../quick-commands/QuickCommandsPane'
import { TerminalPane } from '../terminal/TerminalPane'
import { SettingsSection } from '../section-layout/SettingsSection'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { SettingsRenderContext } from './settings-render-context'
import { SettingsGroup } from '../section-layout/SettingsGroup'

export function renderTerminalSettingsSection(
  context: SettingsRenderContext,
  t: Translate = translate
): React.JSX.Element {
  const { model, navigation, terminal, view } = context
  return (
    <SettingsSection
      id="terminal"
      title={t('auto.components.settings.Settings.3de4bbb841', 'Terminal')}
      description={t(
        'auto.components.settings.Settings.b79b5b31e9',
        'Shells, renderer, sessions, and terminal behavior.'
      )}
      searchEntries={navigation.getSectionSearchEntries('terminal')}
    >
      {view.isSectionMounted('terminal') ? (
        <TerminalPane
          hostScope={model.settingsHostScope}
          settings={model.settings}
          updateSettings={model.updateSettings}
          scrollbackMode={model.scrollbackMode}
          setScrollbackMode={model.setScrollbackMode}
          pwshAvailable={terminal.terminalWindowsShellCapabilities.pwshAvailable}
          gitBashAvailable={terminal.terminalWindowsShellCapabilities.gitBashAvailable}
          isLocalWindowsHost={terminal.localWslSupportedPlatform}
          isWindowsTerminalHost={terminal.runtimeWslSupportedPlatform}
        />
      ) : null}
    </SettingsSection>
  )
}

export function renderQuickCommandsSettingsSection(
  context: SettingsRenderContext,
  t: Translate = translate
): React.JSX.Element {
  const { model, navigation, view } = context
  return (
    <SettingsSection
      id="quick-commands"
      title={t('auto.components.settings.Settings.d60b7f0e58', 'Quick commands')}
      description={t(
        'auto.components.settings.Settings.6742c7932c',
        'Saved terminal commands, scoped globally or per project.'
      )}
      searchEntries={navigation.getSectionSearchEntries('quick-commands')}
    >
      {view.isSectionMounted('quick-commands') ? (
        <SettingsGroup bodyClassName="py-4">
          <QuickCommandsPane
            settings={model.settings}
            addCommandIntentSignal={model.quickCommandAddIntentSignal}
          />
        </SettingsGroup>
      ) : null}
    </SettingsSection>
  )
}
