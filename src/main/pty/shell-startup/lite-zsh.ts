import type { PtySpawnOptions } from '../../providers/pty/provider-contract'
import { runProcess } from '@orca/process-host'
import { access, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

async function run(
  program: string,
  args: string[],
  options: { cwd?: string; env: NodeJS.ProcessEnv }
): Promise<void> {
  const result = await runProcess({ program, args, ...options, timeoutMs: 60000 })
  if (result.code !== 0 || result.timedOut) {
    throw new Error('Oh My Zsh setup or update failed')
  }
}

let managed: string | undefined
let root: string
let archive: string
let personal = false
let pending: Promise<string> | undefined

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false
  )
}

async function prepare(): Promise<string> {
  managed = undefined
  const home = homedir()
  const zdot = process.env.ZDOTDIR || home
  const rc = await readFile(join(zdot, '.zshrc'), 'utf8').catch(() => '')
  personal =
    (await exists(join(process.env.ZSH || join(home, '.oh-my-zsh'), 'oh-my-zsh.sh'))) ||
    rc
      .split('\n')
      .some((line) => !line.trimStart().startsWith('#') && line.includes('oh-my-zsh.sh'))
  if (personal) {
    return 'personal'
  }
  if (await exists(join(root, 'system'))) {
    return 'system'
  }
  const dir = join(root, 'profile')
  if (!(await exists(join(dir, 'oh-my-zsh', 'oh-my-zsh.sh')))) {
    await mkdir(root, { recursive: true, mode: 0o700 })
    const stage = await mkdtemp(join(root, 'install-'))
    try {
      const target = join(stage, 'oh-my-zsh')
      await mkdir(target)
      await run('/usr/bin/tar', ['-xzf', archive, '-C', target], { env: { PATH: '/usr/bin:/bin' } })
      await mkdir(join(stage, 'cache'))
      await writeFile(
        join(stage, 'cache', '.zsh-update'),
        `LAST_EPOCH=${Math.floor(Date.now() / 86400000)}\n`
      )
      await writeFile(
        join(stage, '.zprofile'),
        '[[ ! -r "$HOME/.zprofile" ]] || source "$HOME/.zprofile"\n'
      )
      await writeFile(
        join(stage, '.zshenv'),
        '[[ ! -r "$HOME/.zshenv" ]] || source "$HOME/.zshenv"\n'
      )
      await writeFile(
        join(stage, '.zshrc'),
        [
          'typeset _orca_omz_dir="$ZDOTDIR"',
          'unset ZDOTDIR',
          '[[ ! -r "$HOME/.zshrc" ]] || source "$HOME/.zshrc"',
          'if ! (( $+functions[omz] )); then',
          '  export ZSH="$_orca_omz_dir/oh-my-zsh"',
          '  export ZSH_CACHE_DIR="$_orca_omz_dir/cache"',
          '  ZSH_THEME=robbyrussell',
          '  plugins=(git)',
          "  zstyle ':omz:update' mode auto",
          "  zstyle ':omz:update' frequency 7",
          "  zstyle ':omz:update' verbose minimal",
          "  [[ -z ${ORCA_LITE_AGENT_START:-} ]] || zstyle ':omz:update' mode disabled",
          '  source "$ZSH/oh-my-zsh.sh"',
          'fi',
          'unset _orca_omz_dir ORCA_LITE_AGENT_START',
          ''
        ].join('\n')
      )
      await rename(stage, dir)
    } finally {
      await rm(stage, { recursive: true, force: true })
    }
  }
  managed = dir
  return 'managed'
}

export function startLiteZsh(userData: string, resources: string): Promise<string> {
  root = join(userData, 'shell')
  archive = join(resources, 'oh-my-zsh.tar.gz')
  return liteZshAction('status')
}

export function liteZshAction(action: unknown): Promise<string> {
  if (process.platform !== 'darwin' || !root) {
    return Promise.resolve('unavailable')
  }
  if (pending) {
    return pending
  }
  pending = (async () => {
    if (personal) {
      return 'personal'
    }
    if (action === 'system') {
      await mkdir(root, { recursive: true, mode: 0o700 })
      await writeFile(join(root, 'system'), '')
    } else if (action === 'manage') {
      await rm(join(root, 'system'), { force: true })
    } else if (action === 'update' && managed) {
      const cwd = join(managed, 'oh-my-zsh')
      await run('/bin/zsh', ['-f', join(cwd, 'tools', 'upgrade.sh'), '-v', 'minimal'], {
        cwd,
        env: {
          HOME: homedir(),
          PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
          ZSH: cwd,
          GIT_TERMINAL_PROMPT: '0'
        }
      })
    }
    return prepare()
  })()
    .catch(() => 'unavailable')
    .finally(() => {
      pending = undefined
    })
  return pending
}

export function liteZshEnvironment(
  shell: string | undefined,
  agent: boolean,
  dotDir?: string
): Record<string, string> {
  if (
    !managed ||
    dotDir ||
    process.env.ZDOTDIR ||
    !(shell || process.env.SHELL || '').endsWith('/zsh')
  ) {
    return {}
  }
  return { ZDOTDIR: managed, ...(agent ? { ORCA_LITE_AGENT_START: '1' } : {}) }
}

export function liteSpawnEnvironment(opts: PtySpawnOptions): PtySpawnOptions['env'] {
  if (!managed || opts.terminalShellArgs?.length) {
    return opts.env
  }
  return {
    ...opts.env,
    ...liteZshEnvironment(
      opts.shellOverride,
      Boolean(opts.command || opts.launchAgent),
      opts.env?.ZDOTDIR
    )
  }
}
