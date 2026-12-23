import { UNCONFIRMED_DAEMON_STOP } from './daemon-preflight-guard'
import { prepareDaemonReplacement } from './daemon-replacement-preflight'
import { lstat } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import type { DaemonPidOwner } from '../endpoint/identity/daemon-endpoint-incarnation'
import {
  endpointIsProvenDead,
  probeSocketConnect
} from '../endpoint/publication/daemon-endpoint-probe'
import { DaemonEndpointOwnershipError } from './daemon-endpoint-adoption'
import { isTargetDaemonProcessExited } from './daemon-process-exit-probe'
import type { ReplacementPreflightOptions } from './daemon-spawner-types'
import type { DaemonProcessHandle } from './daemon-spawner'

export type { DaemonLaunchPolicy } from './daemon-spawner-types'

// An idle daemon can retire between an authenticated probe and adoption.
export async function runPreflight(
  pidPath: string,
  options: ReplacementPreflightOptions,
  prepare = prepareDaemonReplacement
): Promise<DaemonProcessHandle | null> {
  if (process.platform === 'win32' || options.restartOwner || options.attributedReason) {
    return prepare(options)
  }
  const observed = new Set<DaemonPidOwner>()
  try {
    return await prepare({
      ...options,
      onIncumbentReplaced(owner, details) {
        if (owner && details?.unprovenLiveOwner) {
          observed.add(owner)
        }
        options.onIncumbentReplaced?.(owner, details)
      }
    })
  } catch (error) {
    if (
      !(error instanceof DaemonEndpointOwnershipError) ||
      error.canceled ||
      error.message !== UNCONFIRMED_DAEMON_STOP
    ) {
      throw error
    }
    const canRetry = () =>
      !options.signal?.aborted &&
      !options.isRestartCanceled?.() &&
      !options.isRestartInFlight?.() &&
      Date.now() < options.recoveryDeadlineMs
    const owners = [options.initialOwner, options.adoptionIdentity, options.knownOwner, ...observed]
    const absent = async () => {
      if (!canRetry() || !endpointIsProvenDead(await probeSocketConnect(options.socketPath))) {
        return false
      }
      const missing = await lstat(pidPath).then(
        () => false,
        (e: NodeJS.ErrnoException) => e.code === 'ENOENT'
      )
      return (
        missing &&
        [...owners, options.getKnownOwner?.()].every(
          (owner) => !owner || isTargetDaemonProcessExited(owner.pid, owner)
        )
      )
    }
    if (!canRetry()) {
      throw error
    }
    await delay(150, undefined, { signal: options.signal })
    if (!(await absent())) {
      throw error
    }
    await delay(100, undefined, { signal: options.signal })
    if (!(await absent()) || !canRetry()) {
      throw error
    }
    options.releaseAdoptionClient()
    for (const owner of new Set(owners)) {
      if (owner) {
        options.onIncumbentReplaced?.(owner, { confirmedAbsentOnly: true })
      }
    }
    return prepare({ ...options, initialOwner: null, adoptionIdentity: null, knownOwner: null })
  }
}
