import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { runPreflight } from './daemon-retirement-recovery'
import { UNCONFIRMED_DAEMON_STOP } from './daemon-preflight-guard'
import { DaemonEndpointOwnershipError } from './daemon-endpoint-adoption'
import type { ReplacementPreflightOptions } from './daemon-spawner-types'

it.skipIf(process.platform === 'win32')(
  'retries adoption only after the listener, PID record and live owner are all gone',
  async () => {
    const runtimeDir = await mkdtemp(join(tmpdir(), 'retire-'))
    const pidPath = join(runtimeDir, 'pid')
    const socketPath = join(runtimeDir, 'sock')
    const server = createServer((client) => client.end())
    const failure = new DaemonEndpointOwnershipError(UNCONFIRMED_DAEMON_STOP)
    const options: ReplacementPreflightOptions = {
      runtimeDir,
      socketPath,
      entryPath: '',
      tokenPath: '',
      launchNonce: 'next',
      recoveryDeadlineMs: Number.MAX_SAFE_INTEGER,
      attributedReason: null,
      initialOwner: null,
      adoptionIdentity: null,
      releaseAdoptionClient() {},
      takeAdoptionClient: () => null,
      preserveDaemon: async () => {
        throw failure
      }
    }
    const attempt = () => {
      let failed = false
      return runPreflight(
        pidPath,
        async () => {
          if (failed) {
            return null
          }
          failed = true
          throw failure
        },
        options
      )
    }
    try {
      server.listen(socketPath)
      await once(server, 'listening')
      await expect(attempt()).rejects.toBe(failure)
      server.close()
      await once(server, 'close')
      await writeFile(pidPath, 'unreadable pid')
      await expect(attempt()).rejects.toBe(failure)
      await rm(pidPath)
      options.knownOwner = { pid: process.pid, startedAtMs: null, launchNonce: null }
      await expect(attempt()).rejects.toBe(failure)
      options.knownOwner = null
      await expect(attempt()).resolves.toBeNull()
    } finally {
      if (server.listening) {
        server.close()
      }
      await rm(runtimeDir, { recursive: true, force: true })
    }
  }
)
