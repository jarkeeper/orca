import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { buildMacLocalElectronBuilderArgs, getLocalBuildIdentity } from './build-mac-local.mjs'

if (process.platform !== 'darwin' || process.arch !== 'arm64') {
  throw new Error('Orca Lite requires an Apple Silicon Mac to package.')
}

const version = '0.2.2'
const output = resolve('dist/lite')
const app = join(output, 'mac-arm64', 'Orca Lite.app')
const filename = `Orca-Lite-${version}-arm64.dmg`
const dmg = join(output, filename)
const run = (command, args, env = process.env) =>
  execFileSync(command, args, { stdio: 'inherit', env })
run(
  'pnpm',
  buildMacLocalElectronBuilderArgs({
    extraArgs: ['--dir', '--arm64', '--publish', 'never', `-c.directories.output=${output}`]
  }),
  {
    ...process.env,
    CSC_IDENTITY_AUTO_DISCOVERY: 'false',
    ORCA_LOCAL_BUILD_VERSION: version,
    ORCA_BUILD_COMMIT: getLocalBuildIdentity().commit,
    ORCA_BACKGROUND_LAUNCH: '1'
  }
)
run('codesign', ['--force', '--deep', '--sign', '-', app])
run('codesign', ['--verify', '--deep', '--strict', app])
const stage = mkdtempSync(join(output, 'image-'))
try {
  run('ditto', [app, join(stage, 'Orca Lite.app')])
  symlinkSync('/Applications', join(stage, 'Applications'))
  run('hdiutil', [
    'create',
    '-ov',
    '-volname',
    'Orca Lite',
    '-format',
    'ULFO',
    '-srcfolder',
    stage,
    dmg
  ])
} finally {
  rmSync(stage, { recursive: true, force: true })
}
run('hdiutil', ['verify', dmg])
const hash = createHash('sha256')
for await (const chunk of createReadStream(dmg)) {
  hash.update(chunk)
}
writeFileSync(join(output, 'SHA256SUMS.txt'), `${hash.digest('hex')}  ${filename}\n`)
