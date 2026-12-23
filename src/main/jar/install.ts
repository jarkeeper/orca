import type { Client } from 'ssh2'
import { loadSsh2 } from '../ssh/authentication/ssh2-module-load'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { app } from 'electron'

type Computer = {
  host: string
  name: string
  key?: string
  port: number
  user: string
  method: 'password' | 'key'
  password: string
  passphrase: string
  sudo: string
  fingerprint?: string
}

export function parseComputer(value: unknown): Computer {
  if (
    !value ||
    typeof value !== 'object' ||
    !('host' in value) ||
    typeof value.host !== 'string' ||
    !('port' in value) ||
    typeof value.port !== 'number' ||
    !('name' in value) ||
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    !('user' in value) ||
    typeof value.user !== 'string' ||
    !('method' in value) ||
    (value.method !== 'password' && value.method !== 'key')
  ) {
    throw new Error('Invalid computer details.')
  }
  return {
    host: value.host.trim(),
    user: value.user.trim(),
    name: value.name.trim(),
    port: value.port,
    method: value.method,
    password: 'password' in value && typeof value.password === 'string' ? value.password : '',
    sudo: 'sudo' in value && typeof value.sudo === 'string' ? value.sudo : '',
    passphrase:
      'passphrase' in value && typeof value.passphrase === 'string' ? value.passphrase : '',
    fingerprint:
      'fingerprint' in value && typeof value.fingerprint === 'string' ? value.fingerprint : '',
    key: 'key' in value && typeof value.key === 'string' ? value.key : ''
  }
}

function execute(
  client: Client,
  command: string,
  input: Buffer | string = '',
  timeout = 120000
): Promise<string> {
  return new Promise((resolve, reject) => {
    client.exec(command, (err, stream) => {
      if (err) {
        reject(err)
        return
      }
      let out = ''
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error('Setup timed out. Check the computer and retry.'))
      }, timeout)
      stream.on('data', (b: Buffer) => {
        if (out.length < 8192) {
          out += b.toString()
        }
      })
      stream.stderr.on('data', () => {})
      stream.on('error', reject)
      stream.on('close', (code: number) => {
        clearTimeout(timer)
        if (code === 0) {
          resolve(out.trim())
        } else {
          reject(
            new Error(
              out.trim().split('\n').at(-1)?.slice(0, 180) ||
                'Remote setup failed. Check Ubuntu, sudo and network access.'
            )
          )
        }
      })
      stream.end(input)
    })
  })
}

export async function install(
  options: Computer,
  grant: () => Promise<string>,
  report: (label: string) => void,
  key?: string
): Promise<string> {
  const { host, port, user, method, password, passphrase, sudo, fingerprint } = options
  if (!host || !user || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Enter the host, SSH port and username.')
  }
  const privateKey =
    method === 'key' && fingerprint
      ? await readFile(key || join(homedir(), '.ssh/id_ed25519'))
      : undefined
  const client = new (loadSsh2().Client)()
  let seen = ''
  try {
    await new Promise<void>((resolve, reject) => {
      client
        .on('ready', resolve)
        .on('error', reject)
        .on('close', () => reject(new Error('SSH closed')))
      client.connect({
        host,
        port,
        username: user,
        privateKey,
        passphrase: passphrase || undefined,
        password: method === 'password' ? password : undefined,
        readyTimeout: 15000,
        hostVerifier: (raw: Buffer) => {
          seen = `SHA256:${createHash('sha256').update(raw).digest('base64').replace(/=+$/, '')}`
          return fingerprint === seen
        }
      })
    })
    if (!seen || seen !== fingerprint) {
      throw new Error('SSH identity changed')
    }
    const arch = await execute(client, 'set -e; . /etc/os-release; test "$ID" = ubuntu && uname -m')
    if (arch !== 'x86_64' && arch !== 'aarch64') {
      throw new Error('Requires Ubuntu on x86-64 or ARM64.')
    }
    const path = app.isPackaged
      ? join(process.resourcesPath, 'jar-hosts')
      : join(app.getAppPath(), 'server/target/jar-hosts')
    const binary = await readFile(join(path, arch, 'jar-host'))
    const admin = (await execute(client, 'id -u')) === '0'
    const asUser = admin ? 'runuser -u jar-worker -- ' : ''
    report('Preparing Ubuntu, tmux and Zsh…')
    const setup = [
      'set -eu',
      admin ? 'id jar-worker >/dev/null 2>&1 || useradd -m -s /bin/bash jar-worker' : '',
      'export DEBIAN_FRONTEND=noninteractive',
      'if ! command -v zsh >/dev/null || ! command -v tmux >/dev/null || ! command -v git >/dev/null; then apt-get -qq update >&2; apt-get install -y -qq git tmux zsh ca-certificates >&2; fi',
      `loginctl enable-linger ${admin ? 'jar-worker' : '"$SUDO_USER"'}`
    ]
      .filter(Boolean)
      .join('; ')
    await execute(
      client,
      admin ? setup : `${sudo ? 'sudo -S -p "" ' : 'sudo -n '}sh -c '${setup}'`,
      !admin && sudo ? `${sudo}\n` : '',
      300000
    )
    const tmp = await execute(client, `${asUser}mktemp -d /tmp/jar.XXXXXXXXXX`)
    if (!/^\/tmp\/jar\.[a-zA-Z0-9]{10}$/.test(tmp)) {
      throw new Error('Could not create staging folder.')
    }
    try {
      report('Verifying and installing Jar Host…')
      const files: Record<string, Buffer | string> = {
        'jar-host': binary,
        'jar-host.service': await readFile(join(path, 'jar-host.service')),
        'install-host.sh': await readFile(join(path, 'install-host.sh')),
        SHA256SUMS: `${createHash('sha256').update(binary).digest('hex')}  jar-host\n`,
        enroll: await grant()
      }
      for (const [file, data] of Object.entries(files)) {
        await execute(client, `${asUser}sh -c 'umask 077; cat >${tmp}/${file}'`, data)
      }
      report('Connecting the secure tunnel…')
      await execute(client, `${asUser}bash ${tmp}/install-host.sh ${tmp}`)
      return 'connected'
    } finally {
      await execute(client, `${asUser}rm -rf -- ${tmp}`).catch(() => {})
    }
  } catch (e) {
    if (seen && !fingerprint) {
      return seen
    }
    if (seen !== fingerprint && seen) {
      throw new Error('The SSH fingerprint changed. Verify the host before retrying.')
    }
    throw e
  } finally {
    client.end()
  }
}
