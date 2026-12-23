import type { GlobalSettings } from './settings/global-settings-types'

export const BOTS_DISABLED_CODE = 'bots_disabled'

export const BOTS_DISABLED_MESSAGE = 'Bots are unavailable in Orca Lite.'

export class BotsDisabledError extends Error {
  readonly code = BOTS_DISABLED_CODE

  constructor(message = BOTS_DISABLED_MESSAGE) {
    super(message)
    this.name = 'BotsDisabledError'
  }
}

export function isBotsEnabled(
  _settings: Pick<GlobalSettings, 'botsEnabled'> | null | undefined
): boolean {
  return false
}
