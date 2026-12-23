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
    Buffer.byteLength(value.name.trim()) > 120 ||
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
      let stderr = ''
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error('Setup timed out. Check the computer and retry.'))
      }, timeout)
      stream.on('data', (b: Buffer) => {
        if (out.length < 8192) {
          out += b.toString()
        }
      })
      stream.stderr.on('data', (b: Buffer) => {
        stderr = (stderr + b.toString()).slice(-4096)
      })
      stream.on('error', reject)
      stream.on('close', (code: number) => {
        clearTimeout(timer)
        if (code === 0) {
          resolve(out.trim())
        } else {
          const lines = stderr.trim().split('\n')
          const reason = (
            lines.findLast((line) => line.startsWith('E:')) ||
            lines.at(-1) ||
            out.trim().split('\n').at(-1) ||
            'SSH command interrupted'
          )
            .replace(/https?:\/\/\S+/g, '[URL]')
            .replace(/\p{Cc}/gu, '')
            .slice(0, 240)
          reject(new Error(code == null ? reason : `${reason} (exit ${code})`))
        }
      })
      stream.end(input)
    })
  })
}

export async function install(
  options: Computer,
  grant: () => Promise<string>,
  report: (label: string, progress: number) => void,
  key?: string
): Promise<string> {
  const { host, port, user, method, password, passphrase, sudo, fingerprint } = options
  if (!host || !user || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Enter the host, SSH port and username.')
  }
  let stage = 'Connecting over SSH'
  function step(label: string, percent: number): void {
    stage = label
    report(label, percent)
  }
  step(stage, 5)
  let privateKey: Buffer | undefined
  if (method === 'key' && fingerprint) {
    step('Reading the SSH key', 8)
    privateKey = await readFile(key || join(homedir(), '.ssh/id_ed25519')).catch(() => {
      throw new Error(
        key
          ? 'Cannot read the selected SSH key. Choose a readable private key.'
          : 'Cannot read ~/.ssh/id_ed25519. Choose a private key or use Password.'
      )
    })
    step('Authenticating over SSH', 10)
  }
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
    step('Checking Ubuntu and CPU architecture', 15)
    const arch = await execute(
      client,
      'if . /etc/os-release && [ "$ID" = ubuntu ]; then uname -m; fi'
    )
    if (arch !== 'x86_64' && arch !== 'aarch64') {
      throw new Error('Requires Ubuntu on x86-64 or ARM64.')
    }
    const path = app.isPackaged
      ? join(process.resourcesPath, 'jar-hosts')
      : join(app.getAppPath(), 'server/target/jar-hosts')
    const binary = await readFile(join(path, arch, 'jar-host'))
    const admin = (await execute(client, 'id -u')) === '0'
    const asUser = admin ? 'runuser -u jar-worker -- ' : ''
    step('Waiting for Ubuntu to finish first boot', 25)
    await execute(
      client,
      'if command -v cloud-init >/dev/null; then timeout 180 cloud-init status --wait || test "$?" = 2; fi',
      '',
      190000
    )
    step('Preparing the worker account, tmux and Zsh', 40)
    const setup = [
      'set -eu',
      admin ? 'id jar-worker >/dev/null 2>&1 || useradd -m -s /bin/bash jar-worker' : '',
      'export DEBIAN_FRONTEND=noninteractive LC_ALL=C',
      'update_index() { for attempt in $(seq 1 30); do if msg=$(apt-get -qq update 2>&1); then return 0; fi; case "$msg" in *"Could not get lock"*) sleep 3 ;; *) break ;; esac; done; echo "$msg" >&2; return 1; }',
      'if ! command -v zsh >/dev/null || ! command -v tmux >/dev/null || ! command -v git >/dev/null; then update_index; apt-get -o DPkg::Lock::Timeout=120 install -y -qq git tmux zsh ca-certificates >&2; fi',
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
    step('Creating a private staging folder', 55)
    const tmp = await execute(client, `${asUser}mktemp -d /tmp/jar.XXXXXXXXXX`)
    if (!/^\/tmp\/jar\.[a-zA-Z0-9]{10}$/.test(tmp)) {
      throw new Error('Could not create staging folder.')
    }
    try {
      step('Requesting a one-time enrollment code', 60)
      const files: Record<string, Buffer | string> = {
        'jar-host': binary,
        'jar-host.service': await readFile(join(path, 'jar-host.service')),
        'install-host.sh': await readFile(join(path, 'install-host.sh')),
        SHA256SUMS: `${createHash('sha256').update(binary).digest('hex')}  jar-host\n`,
        enroll: await grant()
      }
      step('Uploading Jar Host', 65)
      for (const [file, data] of Object.entries(files)) {
        await execute(client, `${asUser}sh -c 'umask 077; cat >${tmp}/${file}'`, data)
      }
      step('Installing Oh My Zsh and connecting Jar Host', 85)
      await execute(client, `${asUser}bash ${tmp}/install-host.sh ${tmp}`)
      step('Connected', 100)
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
    const reason = e instanceof Error ? e.message : 'Setup failed'
    if (reason.includes('All configured authentication methods failed')) {
      throw new Error(
        method === 'key'
          ? 'SSH rejected the login. Check the username and private key.'
          : 'SSH rejected the login. Check the username and password.'
      )
    }
    if (reason.includes('ENOTFOUND')) {
      throw new Error('SSH could not find this host. Check the hostname or IP address.')
    }
    if (reason.includes('ECONNREFUSED')) {
      throw new Error('SSH connection refused. Check the port and whether SSH is running.')
    }
    const safe = [password, passphrase, sudo].reduce(
      (text, secret) => (secret ? text.replaceAll(secret, '[redacted]') : text),
      reason
    )
    throw new Error(`${stage} — ${safe}`)
  } finally {
    client.end()
  }
}
