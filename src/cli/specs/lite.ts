import { COMMAND_SPECS } from './index'

// Keep the full protocol catalog for shared tooling while limiting local dispatch and discovery.
const excludedGroups = new Set([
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

export const LITE_COMMAND_SPECS = COMMAND_SPECS.filter((spec) => !excludedGroups.has(spec.path[0]))
