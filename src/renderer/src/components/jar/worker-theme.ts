import { useMemo } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useShallow } from '@/store/shallow'
import { useForcedColorsPalette } from '@/hooks/theme/use-forced-colors-palette'
import { useSystemPrefersDark } from '@/hooks/theme/use-system-prefers-dark'
import {
  resolveEffectiveTerminalAppearance,
  resolveAppearanceMinimumContrastRatio
} from '@/lib/terminal/appearance/terminal-theme'
import { composeActiveTerminalTheme } from '@/components/terminal-pane/appearance/terminal-view-attributes-startup'

export function useWorkerTheme() {
  const system = useSystemPrefersDark()
  const forced = useForcedColorsPalette()
  const settings = useAppStoreKey(
    'settings',
    useShallow(
      (s) =>
        s && {
          theme: s.theme,
          terminalThemeDark: s.terminalThemeDark,
          terminalThemeLight: s.terminalThemeLight,
          terminalUseSeparateLightTheme: s.terminalUseSeparateLightTheme,
          terminalCustomThemes: s.terminalCustomThemes,
          terminalPluginPalettes: s.terminalPluginPalettes,
          pluginSystemEnabled: s.pluginSystemEnabled,
          disabledPlugins: s.disabledPlugins,
          terminalDividerColorDark: s.terminalDividerColorDark,
          terminalDividerColorLight: s.terminalDividerColorLight,
          terminalColorOverrides: s.terminalColorOverrides,
          terminalColorOverridesLight: s.terminalColorOverridesLight,
          terminalMinimumContrastRatio: s.terminalMinimumContrastRatio,
          terminalBackgroundOpacity: s.terminalBackgroundOpacity,
          terminalCursorOpacity: s.terminalCursorOpacity
        }
    )
  )
  return useMemo(() => {
    if (!settings) {
      return undefined
    }
    const appearance = resolveEffectiveTerminalAppearance(settings, system, forced)
    const theme = composeActiveTerminalTheme(appearance.theme, settings)
    if (!theme) {
      return undefined
    }
    return {
      theme,
      minimumContrastRatio: resolveAppearanceMinimumContrastRatio(
        appearance,
        theme.background,
        settings.terminalMinimumContrastRatio
      )
    }
  }, [settings, system, forced])
}
