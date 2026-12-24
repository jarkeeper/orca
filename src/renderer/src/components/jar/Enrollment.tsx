import { useTranslate } from '@/i18n/use-translate'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { KeyRound, Lock, ClipboardPaste, FolderOpen, ChevronRight } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { bridge } from './bridge'
export function Enrollment({
  done,
  onBusy
}: {
  done: () => void
  onBusy: (busy: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [method, setMethod] = useState('key')
  const [key, setKey] = useState('')
  const [fingerprint, verify] = useState('')
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [status, progress] = useState({ label: '', value: 0 })
  const [host, setHost] = useState('')
  const [username, setUsername] = useState('')
  const [port, setPort] = useState('22')
  function address(raw: string) {
    const text = raw.trim().replace(/^ssh(?:\s+|:\/\/)/i, '')
    const match = /^(?:([\w.-]+)@)?(\[[\da-f:]+\]|[\w.-]+)(?::(\d+))?\/?$/i.exec(text)
    const target = match?.[2].replace(/^\[|\]$/g, '') ?? text
    const user = match?.[1] ?? username
    const sshPort = match?.[3] ?? port
    if (text && (target !== host || user !== username || sshPort !== port)) {
      verify('')
      fail('')
      setHost(target)
      setUsername(user)
      setPort(sshPort)
    }
    return { host: target, user, port: Number(sshPort) }
  }
  async function install(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault()
    if (busy) {
      return
    }
    const form = new FormData(e.currentTarget)
    const target = address(host)
    if (/[@\s/]/.test(target.host)) {
      fail(t('jar.badAddress', 'Enter a hostname, IP address or user@host.'))
      return
    }
    const computer = {
      ...Object.fromEntries(form),
      ...target,
      method,
      key,
      fingerprint
    }
    progress({ label: t('jar.connecting', 'Connecting…'), value: 1 })
    const off = bridge.listen((m) => {
      if (m.op === 'setup') {
        progress({ label: m.label, value: m.progress })
      }
    })
    onBusy(true)
    wait(true)
    fail('')
    try {
      const result = await bridge.call({ op: 'install', computer })
      if (result === 'connected') {
        done()
      } else {
        verify(result || '')
      }
    } catch (e) {
      verify('')
      fail(String(e).replace(/^Error: Error invoking remote method .*?Error: /, ''))
    }
    off()
    wait(false)
    onBusy(false)
  }
  return (
    <form className="space-y-4 text-sm" onSubmit={(e) => void install(e)}>
      <fieldset
        disabled={busy}
        className="min-w-0 space-y-3 font-medium"
        onChange={() => {
          verify('')
          fail('')
        }}
      >
        <label className="block space-y-1">
          <span>{t('jar.computerName', 'Computer name')}</span>
          <Input
            name="name"
            maxLength={80}
            required
            placeholder={t('jar.engineering', 'Engineering')}
          />
        </label>
        <div className="flex gap-2">
          <div className="flex-1 min-w-0 space-y-1">
            <label htmlFor="jar-host">{t('jar.sshHostnameOrIp', 'SSH hostname or IP')}</label>
            <div className="flex gap-1">
              <Input
                id="jar-host"
                name="host"
                placeholder={t('jar.hostExample', 'root@203.0.113.10')}
                value={host}
                required
                autoCapitalize="none"
                onChange={(e) => setHost(e.target.value)}
                onBlur={(e) => address(e.target.value)}
                onPaste={(e) => {
                  e.preventDefault()
                  address(e.clipboardData.getData('text/plain'))
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t('jar.pasteAddress', 'Paste SSH address')}
                onClick={() =>
                  void window.api.ui
                    .readClipboardText()
                    .then(address)
                    .catch(() => fail(t('jar.clipboardError', 'Could not read the clipboard.')))
                }
              >
                <ClipboardPaste />
              </Button>
            </div>
          </div>
        </div>
        <div className="flex gap-3">
          <label className="block flex-1 min-w-0 space-y-1">
            <span>{t('jar.sshUsername', 'SSH username')}</span>
            <Input
              name="user"
              placeholder={t('jar.usernameExample', 'ubuntu')}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required={!/^(?:ssh(?:\s+|:\/\/))?[\w.-]+@/.test(host)}
            />
          </label>
          <label className="w-24 space-y-1">
            <span>{t('jar.port', 'Port')}</span>
            <Input
              name="port"
              value={port}
              onChange={(e) => setPort(e.target.value)}
              required
              type="number"
              min={1}
              max={65535}
            />
          </label>
        </div>

        <Tabs
          value={method}
          onValueChange={(value) => {
            setMethod(value)
            verify('')
            fail('')
          }}
        >
          <TabsList className="w-full" aria-label={t('jar.authentication', 'Authentication')}>
            <TabsTrigger disabled={busy} value="key">
              <KeyRound />
              {t('jar.sshKey', 'SSH key')}
            </TabsTrigger>
            <TabsTrigger disabled={busy} value="password">
              <Lock />
              {t('jar.password', 'Password')}
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {method === 'key' ? (
          <Button
            type="button"
            className="w-full justify-start"
            variant="outline"
            onClick={() => {
              verify('')
              void bridge
                .call({ op: 'key' })
                .then((v) => {
                  if (v) {
                    setKey(v)
                  }
                })
                .catch(() => fail(t('jar.keyError', 'Could not open the key picker.')))
            }}
          >
            <FolderOpen />
            <span className="truncate">{key || t('jar.defaultKeyName', 'id_ed25519')}</span>
            <span className="ml-auto text-xs text-muted-foreground">
              {t('jar.chooseKeyFile', 'Choose key…')}
            </span>
          </Button>
        ) : (
          <Input
            type="password"
            name="password"
            aria-label={t('jar.sshPassword', 'SSH password')}
            placeholder={t('jar.sshPassword', 'SSH password')}
            required
            autoComplete="off"
          />
        )}
        {(method === 'key' || username !== 'root') && (
          <details className="group space-y-2">
            <summary className="flex cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              <ChevronRight className="size-3.5 group-open:rotate-90" />
              {method === 'password'
                ? t('jar.sudoOptional', 'Sudo password')
                : username === 'root'
                  ? t('jar.keyOptional', 'Key passphrase')
                  : t('jar.extraPasswords', 'Key passphrase and sudo password')}
            </summary>
            {method === 'key' && (
              <Input
                aria-label={t('jar.keyOptional', 'Key passphrase')}
                name="passphrase"
                type="password"
                placeholder={t('jar.keyPassphraseIfNeeded', 'Key passphrase if needed')}
                autoComplete="off"
              />
            )}
            {username !== 'root' && (
              <Input
                aria-label={t('jar.sudoOptional', 'Sudo password')}
                name="sudo"
                type="password"
                placeholder={t('jar.sudoPasswordIfRequired', 'sudo password if required')}
                autoComplete="off"
              />
            )}
          </details>
        )}
      </fieldset>
      <p className="text-xs text-muted-foreground">
        {t(
          'jar.ubuntuSetup',
          'One-time SSH setup installs Jar Host, tmux and Zsh on Ubuntu. Root logins create a separate jar-worker account.'
        )}
      </p>
      {fingerprint && (
        <p className="space-y-1 rounded-md bg-muted p-3 text-xs break-all">
          {t(
            'jar.verifyTheSshFingerprintWith',
            'Verify the SSH fingerprint with the host owner before installing.'
          )}
          <br />
          <code>{fingerprint}</code>
        </p>
      )}
      {busy && (
        <div className="space-y-2" aria-live="polite">
          <div className="flex gap-2">
            <span className="flex-1">{status.label}</span>
            <span className="tabular-nums">{status.value}%</span>
          </div>
          <Progress value={status.value} aria-label={status.label} />
        </div>
      )}
      {error && (
        <p role="alert" className="text-destructive text-sm break-words">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" disabled={busy} variant="ghost" onClick={done}>
          {t('jar.cancel', 'Cancel')}
        </Button>
        <Button disabled={busy}>
          {busy
            ? t('jar.working', 'Setting up…')
            : fingerprint
              ? t('jar.trustFingerprintAndInstall', 'Trust fingerprint and install')
              : t('jar.checkHost', 'Check host')}
        </Button>
      </div>
    </form>
  )
}
