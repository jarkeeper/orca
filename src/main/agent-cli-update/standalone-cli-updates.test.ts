import { chmod, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { eligibleStandaloneInstall } from './standalone-cli-updates'

it.skipIf(process.platform !== 'darwin')(
  'only admits user-owned native standalone targets for unattended updates',
  async () => {
    const home = await realpath(await mkdtemp(join(tmpdir(), 'cli-admission-')))
    vi.stubEnv('HOME', home)
    try {
      for (const command of ['codex', 'opencode'] as const) {
        const codex = command === 'codex'
        const version = codex ? '0.179.0' : '1.19.5'
        const program = join(home, codex ? '.local/bin/codex' : '.opencode/bin/opencode')
        const arch = process.arch === 'arm64' ? 'aarch64' : 'x86_64'
        const realPath = codex
          ? join(
              home,
              '.codex/packages/standalone/releases',
              `0.179.0-${arch}-apple-darwin/bin/codex`
            )
          : program
        await mkdir(dirname(realPath), { recursive: true })
        await writeFile(realPath, Buffer.from([0xcf, 0xfa, 0xed, 0xfe]), { mode: 0o755 })
        if (codex) {
          await mkdir(dirname(program), { recursive: true })
          await symlink(realPath, program)
        }
        const cli = {
          command,
          program,
          realPath,
          env: { HOME: home },
          version: { prefixArgs: [], env: {} }
        }
        expect(await eligibleStandaloneInstall(command, cli, version, {})).toBe(true)
        expect(
          await eligibleStandaloneInstall(
            command,
            { ...cli, unwritableDirectory: home },
            version,
            {}
          )
        ).toBe(false)
        await chmod(realPath, 0o777)
        expect(await eligibleStandaloneInstall(command, cli, version, {})).toBe(false)
        await chmod(realPath, 0o755)
        await writeFile(realPath, '#!/bin/sh')
        expect(await eligibleStandaloneInstall(command, cli, version, {})).toBe(false)
      }
    } finally {
      vi.unstubAllEnvs()
      await rm(home, { recursive: true, force: true })
    }
  }
)
