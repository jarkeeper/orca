import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

// Ship the worktree and shallow Git objects so first use is offline and omz update still works.
const revision = '85eb471f60886ff4344dc7ede65b247640ccb287'
const remote = 'https://github.com/ohmyzsh/ohmyzsh.git'
const cwd = mkdtempSync(join(tmpdir(), 'orca-omz-'))
const git = (...args) => execFileSync('git', args, { cwd, stdio: 'inherit' })
try {
  git('init', '--quiet', '--template=', '-b', 'master')
  git('remote', 'add', '-t', 'master', 'origin', remote)
  git('fetch', '--quiet', '--no-tags', '--depth=1', 'origin', revision)
  git('reset', '--quiet', '--hard', revision)
  git('config', 'oh-my-zsh.remote', 'origin')
  git('config', 'oh-my-zsh.branch', 'master')
  git('config', 'branch.master.remote', 'origin')
  git('config', 'branch.master.merge', 'refs/heads/master')
  for (const name of ['logs', 'FETCH_HEAD', 'ORIG_HEAD']) {
    rmSync(join(cwd, '.git', name), { recursive: true, force: true })
  }
  writeFileSync(join(cwd, '.orca-revision'), revision)
  mkdirSync('.build', { recursive: true })
  execFileSync('/usr/bin/tar', ['-czf', resolve('.build/oh-my-zsh.tar.gz'), '-C', cwd, '.'])
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
