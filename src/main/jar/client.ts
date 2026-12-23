import { app, dialog, ipcMain } from 'electron'
import { guardedSafeStorage as safeStorage } from '../host/safe-storage-availability'
import { readFile, writeFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { sign } from 'node:crypto'
import { WebSocket } from 'ws'
import { mainWindow } from '../window/app-window-registry'
import { install, parseComputer } from './install'

type Meta = Record<string, unknown>
let socket: WebSocket | undefined
let retry: ReturnType<typeof setTimeout> | undefined
let generation = 0
let authenticated = false
let selectedKey: string | undefined
let grant: ((code: string) => void) | undefined
function notify(m: Meta, b?: Uint8Array): void {
  mainWindow()?.webContents.send('jar:event', m, b)
}
function send(m: Meta, b?: Uint8Array): void {
  if (socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount > 2097152) {
    throw new Error('Disconnected or busy. Try again after reconnecting.')
  }
  socket.send(Buffer.concat([Buffer.from(`${JSON.stringify(m)}\n`), b || Buffer.alloc(0)]))
}
async function deviceKey(): Promise<string> {
  const path = join(app.getPath('userData'), 'jar-device.key')
  const bootstrap = join(homedir(), '.config/jar-admin/client.key')
  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    throw new Error('Unlock your Mac Keychain first.')
  }
  try {
    return (await safeStorage.decryptStringAsync(await readFile(path))).result
  } catch (e) {
    if (!(e instanceof Error) || !('code' in e) || e.code !== 'ENOENT') {
      throw e
    }
  }
  const pem = await readFile(bootstrap, 'utf8').catch(() => {
    throw new Error('This Mac needs a Jar pairing key.')
  })
  const encrypted = await safeStorage.encryptStringAsync(pem)
  if ((await safeStorage.decryptStringAsync(encrypted)).result !== pem) {
    throw new Error('Could not verify the Jar pairing key.')
  }
  await writeFile(path, encrypted, { flag: 'wx', mode: 0o600 })
  if (
    !app.commandLine.hasSwitch('use-mock-keychain') &&
    !app.commandLine.hasSwitch('user-data-dir')
  ) {
    await unlink(bootstrap)
  }
  return pem
}
function logout(): void {
  authenticated = false
  selectedKey = undefined
  generation++
  clearTimeout(retry)
  socket?.terminate()
  socket = undefined
}
async function login(password: string): Promise<void> {
  logout()
  const session = generation
  const key = await deviceKey()
  let attempts = 0
  function dial(): void {
    if (generation !== session) {
      return
    }
    const ws = new WebSocket('wss://core.usejar.ai/v1/client', {
      perMessageDeflate: false,
      maxPayload: 2097152,
      handshakeTimeout: 12000
    })
    socket = ws
    authenticated = false
    const deadline = setTimeout(() => ws.terminate(), 50000)
    ws.on('ping', () => deadline.refresh())
    ws.on('message', (raw, binary) => {
      if (generation !== session || socket !== ws) {
        return
      }
      deadline.refresh()
      if (!Buffer.isBuffer(raw)) {
        ws.terminate()
        return
      }
      const data = raw
      if (!binary) {
        const msg = data.toString()
        if (msg === 'denied') {
          logout()
          notify({ op: 'denied' })
          return
        }
        if (/^jar-v1:ali:[a-f0-9-]{36}$/.test(msg)) {
          ws.send(
            Buffer.concat([
              sign('sha256', data, { key, dsaEncoding: 'ieee-p1363' }),
              Buffer.from(password)
            ])
          )
        }
        return
      }
      const split = data.indexOf(10)
      if (split === -1) {
        return
      }
      let meta: Meta
      try {
        meta = JSON.parse(data.subarray(0, split).toString())
        if (!meta || typeof meta.op !== 'string') {
          ws.terminate()
          return
        }
      } catch {
        ws.terminate()
        return
      }
      if (meta.op === 'state') {
        authenticated = true
        attempts = 0
      }
      if (meta.op === 'enroll') {
        grant?.(String(meta.code))
        return
      }
      notify(meta, data.subarray(split + 1))
    })
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      clearTimeout(deadline)
      if (generation !== session || socket !== ws) {
        return
      }
      authenticated = false
      notify({ op: 'lost' })
      retry = setTimeout(dial, Math.min(30000, 800 * 2 ** attempts++) + Math.random() * 400)
    })
  }
  dial()
}

export function registerJarClient(): void {
  ipcMain.handle('jar:call', async (event, m: Meta, b?: Uint8Array) => {
    if (
      event.sender !== mainWindow()?.webContents ||
      event.senderFrame !== event.sender.mainFrame ||
      !event.senderFrame.url.startsWith('file://')
    ) {
      throw new Error('Untrusted client')
    }
    if (m.op !== 'login' && m.op !== 'logout' && !authenticated) {
      if (m.op === 'detach') {
        return
      }
      throw new Error('Connect to Jar Core first.')
    }
    switch (m.op) {
      case 'login':
        if (m.user !== 'ali' || typeof m.password !== 'string' || !m.password) {
          throw new Error('Enter the account credentials.')
        }
        return login(m.password)
      case 'logout':
        logout()
        return
      case 'key': {
        const result = await dialog.showOpenDialog({
          title: 'Choose SSH private key',
          defaultPath: join(homedir(), '.ssh'),
          properties: ['openFile']
        })
        selectedKey = result.filePaths[0]
        return selectedKey?.split('/').pop()
      }
      case 'install': {
        const args = parseComputer(m.computer)
        return install(
          args,
          () =>
            new Promise<string>((resolve, reject) => {
              if (grant) {
                reject(new Error('Enrollment in progress'))
                return
              }
              const timer = setTimeout(() => {
                grant = undefined
                reject(new Error('Enrollment expired'))
              }, 10000)
              grant = (code) => {
                clearTimeout(timer)
                grant = undefined
                resolve(code)
              }
              send({ op: 'enroll', name: args.name })
            }),
          (label) => notify({ op: 'setup', label }),
          args.key ? selectedKey : undefined
        )
      }
      case 'enroll':
        throw new Error('Use SSH enrollment')
      default:
        send(m, b)
    }
  })
  app.on('before-quit', logout)
}
