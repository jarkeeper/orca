import { ORCA_BROWSER_CLI_COMMAND_KEYS } from '../../shared/browser/automation/orca-browser-cli-commands'
import { COMMAND_SPECS } from './index'

// Keep the full protocol catalog for shared tooling while limiting local dispatch and discovery.
const excludedGroups = new Set([
  'automations',
  'webhooks',
  'artifacts',
  'bot',
  'computer',
  'emulator',
  'lark',
  'plugin',
  'slack',
  'speech',
  'telegram'
])

const browserCommands = new Set<string>(Object.values(ORCA_BROWSER_CLI_COMMAND_KEYS).flat())
export const LITE_COMMAND_SPECS = COMMAND_SPECS.filter((spec) => {
  const name = spec.path.join(' ')
  return !excludedGroups.has(spec.path[0]) && !browserCommands.has(name) && name !== 'google bot'
}).map((spec) => {
  const name = spec.path.join(' ')
  if (name === 'google status') {
    return { ...spec, summary: 'Show connected Google accounts and available services' }
  }
  if (name === 'google default') {
    return { ...spec, summary: 'Show or set the default Google account' }
  }
  if (name !== 'open' && name !== 'repo set') {
    return spec
  }
  const open = name === 'open'
  const flag = open ? 'bot' : 'browser-profile'
  return {
    ...spec,
    summary: open
      ? 'Launch Orca Lite or open a project or workspace in a new window'
      : 'Set external worktree visibility for a project',
    usage: open
      ? 'orca open [--new-window [<project|workspace>]] [--host <host>] [--json]'
      : 'orca repo set --repo <selector> --external-worktree-visibility show|hide|inherit [--json]',
    allowedFlags: spec.allowedFlags.filter((item) => item !== flag),
    notes: spec.notes?.filter((line) => !line.includes(`--${flag}`)),
    examples: spec.examples?.filter((line) => !line.includes(`--${flag}`))
  }
})
