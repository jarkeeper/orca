import { hostShellEnvironment } from '../runtime/agent-session/environment/structured-agent-shell-environment'
import { lstat, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { compareAppVersions } from '../../shared/app-lifecycle/identity/app-version'
import { hasExplicitTuiLaunchCommand } from '../../shared/agent-launch/startup/tui-agent-launch-command-override'
import {
  hasNativeExecutableMagic,
  NATIVE_EXECUTABLE_HEAD_BYTES,
  readFileHead
} from '../../shared/shell/launch/cli-runtime-pairing-inputs'
import {
  findOwnAgentCli,
  type AgentCliUpdateSettings,
  type OwnAgentCli
} from './agent-cli-own-install'
import { checkAgentCliUpdates, runAgentCliUpdate } from './agent-cli-update-service'
import { notifyAgentCliUpdateFinished } from './agent-cli-update-events'
import { updatePlan } from './agent-cli-update-plan'

type StandaloneAgent = 'codex' | 'opencode'

export async function eligibleStandaloneInstall(
  agent: StandaloneAgent,
  cli: OwnAgentCli,
  version: string,
  userEnv: NodeJS.ProcessEnv
) {
  const home = homedir()
  if (
    cli.managedPackage ||
    cli.packageManager ||
    cli.unwritableDirectory ||
    cli.env.HOME !== home ||
    cli.env.DISABLE_UPDATES ||
    (agent === 'opencode' && userEnv.OPENCODE_DISABLE_AUTOUPDATE)
  ) {
    return false
  }
  const codex = agent === 'codex'
  const program = join(home, codex ? '.local/bin/codex' : '.opencode/bin/opencode')
  const expected = codex
    ? join(
        home,
        '.codex/packages/standalone/releases',
        `${version}-${process.arch === 'arm64' ? 'aarch64' : 'x86_64'}-apple-darwin/bin/codex`
      )
    : program
  if (
    cli.program !== program ||
    cli.realPath !== expected ||
    (await realpath(program)) !== expected
  ) {
    return false
  }
  const plan = updatePlan(agent, cli, version)
  if (!plan.runnable || plan.args.length !== 1 || plan.args[0] !== (codex ? 'update' : 'upgrade')) {
    return false
  }
  const file = await lstat(expected)
  if (
    !file.isFile() ||
    file.uid !== process.getuid?.() ||
    !(file.mode & 0o100) ||
    file.mode & 0o6022
  ) {
    return false
  }
  const head = await readFileHead(expected, NATIVE_EXECUTABLE_HEAD_BYTES)
  return hasNativeExecutableMagic(head) && (head[0] === 0xcf || head[0] === 0xca)
}

export async function updateStandaloneClis(
  settings: AgentCliUpdateSettings,
  signal: AbortSignal,
  permitted: (agent: StandaloneAgent) => boolean
) {
  const agents = (['codex', 'opencode'] as const).filter(
    (agent) => permitted(agent) && !hasExplicitTuiLaunchCommand(settings, agent)
  )
  if (!agents.length || signal.aborted) {
    return
  }
  const { updates } = await checkAgentCliUpdates(settings, agents, { signal })
  for (const { agent, installedVersion, latestVersion, runnable } of updates) {
    if ((agent !== 'codex' && agent !== 'opencode') || !agents.includes(agent) || !runnable) {
      continue
    }
    const valid = () => !signal.aborted && permitted(agent)
    if (
      !valid() ||
      !/^\d+\.\d+\.\d+$/.test(latestVersion) ||
      !/^\d+\.\d+\.\d+$/.test(installedVersion) ||
      compareAppVersions(latestVersion, installedVersion) <= 0
    ) {
      continue
    }
    const cli = await findOwnAgentCli(agent, settings)
    if (!cli || !valid()) {
      continue
    }
    let started = false
    const result = await runAgentCliUpdate(agent, settings, {
      cli,
      valid,
      signal,
      targetVersion: latestVersion,
      onStart: () => {
        started = true
      },
      admit: async (current, version) =>
        version === installedVersion &&
        !settings.agentDefaultEnv?.[agent]?.OPENCODE_DISABLE_AUTOUPDATE &&
        eligibleStandaloneInstall(agent, current, version, await hostShellEnvironment())
    })
    if (started) {
      notifyAgentCliUpdateFinished(agent)
      if (!result.ok) {
        console.warn('[agent-cli-update] Could not verify update for', agent)
      }
    }
  }
}
