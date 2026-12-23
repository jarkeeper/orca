import { useEffect, useState } from 'react'
import { Button } from '../../ui/button'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { SettingsRow, SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { useTranslate } from '@/i18n/use-translate'

export function LiteZshSettings(): React.JSX.Element | null {
  const t = useTranslate()
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const run = window.api?.settings?.liteZsh
  useEffect(() => {
    let active = true
    void run?.('status')
      .then((value) => {
        if (active) {
          setStatus(value)
        }
      })
      .catch(() => {
        if (active) {
          setStatus('unavailable')
        }
      })
    return () => {
      active = false
    }
  }, [run])
  if (!run || !status) {
    return null
  }
  const apply = async (action: 'update' | 'manage' | 'system') => {
    setBusy(true)
    try {
      setStatus(await run(action))
    } catch {
      setStatus('unavailable')
    }
    setBusy(false)
  }
  return (
    <SettingsGroup title={t('settings.lite.ohMyZsh', 'Oh My Zsh')}>
      <SettingsRow
        label={
          status === 'personal'
            ? t(
                'settings.lite.personal',
                'Your personal installation manages its own configuration and updates.'
              )
            : status === 'unavailable'
              ? t(
                  'settings.lite.unavailable',
                  'Setup or update failed. Your previous shell configuration is still available.'
                )
              : status === 'managed'
                ? t(
                    'settings.lite.managed',
                    'Orca Lite checks for updates weekly in new local Zsh sessions.'
                  )
                : t('settings.lite.system', 'New terminals use your system configuration.')
        }
        control={
          status === 'managed' ? (
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => void apply('update')}
            >
              {t('settings.lite.update', 'Update Oh My Zsh')}
            </Button>
          ) : null
        }
      />
      {status !== 'personal' && (
        <SettingsSwitchRow
          label={t('settings.lite.manage', 'Use managed Oh My Zsh in new terminals')}
          checked={status === 'managed'}
          disabled={busy}
          onChange={() => void apply(status === 'managed' ? 'system' : 'manage')}
        />
      )}
    </SettingsGroup>
  )
}
