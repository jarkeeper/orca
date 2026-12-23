import { createPrivateKey, type KeyObject } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, open, readFile } from 'node:fs/promises'
import { join } from 'node:path'

function signingKey(pem: string): KeyObject {
  try {
    const key = createPrivateKey(pem)
    if (key.asymmetricKeyType === 'ec' && key.asymmetricKeyDetails?.namedCurve === 'prime256v1') {
      return key
    }
  } catch {
    // Keep OpenSSL details out of the sign-in dialog.
  }
  throw new Error('Invalid Jar pairing key. Pair this Mac again.')
}

async function provisionedKey(home: string): Promise<KeyObject> {
  const dir = join(home, '.config', 'jar-admin')
  const uid = process.getuid?.()
  const folder = await lstat(dir).catch(() => undefined)
  if (!folder) {
    throw new Error('This Mac needs a Jar pairing key.')
  }
  if (!folder.isDirectory() || folder.uid !== uid || (folder.mode & 0o077) !== 0) {
    throw new Error('The Jar pairing directory must be private to your Mac account (mode 700).')
  }
  const file = await open(
    join(dir, 'client.key'),
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
  ).catch(() => undefined)
  if (!file) {
    throw new Error('Cannot open the Jar pairing key. Check this Mac’s pairing setup.')
  }
  try {
    const info = await file.stat()
    if (!info.isFile() || info.uid !== uid || info.nlink !== 1 || (info.mode & 0o077) !== 0) {
      throw new Error(
        'The Jar pairing key must be a private file owned by your account (mode 600).'
      )
    }
    return signingKey(await file.readFile('utf8'))
  } finally {
    await file.close()
  }
}

export async function loadPairingKey(
  profile: string,
  home: string,
  decrypt: (cipher: Buffer) => Promise<{ result: string }>
): Promise<KeyObject> {
  let cipher: Buffer
  try {
    cipher = await readFile(join(profile, 'jar-device.key'))
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return provisionedKey(home)
    }
    throw new Error(
      'Unable to read your encrypted Jar pairing key. Check your profile permissions.'
    )
  }

  // An existing encrypted identity must never silently switch to a file identity.
  const { result } = await decrypt(cipher).catch(() => {
    throw new Error('Unlock your login Keychain and allow Jar access, then try signing in again.')
  })
  return signingKey(result)
}
