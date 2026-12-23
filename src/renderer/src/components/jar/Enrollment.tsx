import { useTranslate } from '@/i18n/use-translate'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { bridge } from './bridge'
export function Enrollment({
  done,
  status
}: {
  done: () => void
  status: string
}): React.JSX.Element {
  const t = useTranslate()
  const [method, setMethod] = useState('key')
  const [key, setKey] = useState('')
  const [fingerprint, verify] = useState('')
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  async function install(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const computer = {
      ...Object.fromEntries(form),
      port: Number(form.get('port')),
      method,
      key,
      fingerprint
    }
    wait(true)
    fail('')
    try {
      const result = await bridge.call({ op: 'install', computer })
      if (result === 'connected') {
        wait(false)
        done()
        return
      }
      verify(result || '')
    } catch (e) {
      verify('')
      fail(String(e).split('Error: ').at(-1) || 'Setup failed')
    }
    wait(false)
  }
  return (
    <form className="space-y-4" onSubmit={(e) => void install(e)}>
      <fieldset disabled={busy} className="space-y-3" onChange={() => verify('')}>
        <label className="block space-y-1">
          <span>{t('jar.computerName', 'Computer name')}</span>
          <Input name="name" required placeholder={t('jar.engineering', 'Engineering')} />
        </label>
        <div className="flex gap-2">
          <label className="flex-1 space-y-1">
            <span>{t('jar.sshHostnameOrIp', 'SSH hostname or IP')}</span>
            <Input name="host" required />
          </label>
          <label className="w-24 space-y-1">
            <span>{t('jar.port', 'Port')}</span>
            <Input name="port" defaultValue="22" required type="number" min={1} max={65535} />
          </label>
        </div>
        <label className="block space-y-1">
          <span>{t('jar.sshUsername', 'SSH username')}</span>
          <Input name="user" required />
        </label>
        <div className="flex gap-2">
          {['key', 'password'].map((m) => (
            <Button
              key={m}
              type="button"
              variant={method === m ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => {
                setMethod(m)
                verify('')
              }}
            >
              {m === 'key' ? t('jar.sshKey', 'SSH key') : t('jar.password', 'Password')}
            </Button>
          ))}
        </div>
        {method === 'key' ? (
          <>
            <Button
              size="sm"
              type="button"
              variant="outline"
              onClick={() => {
                verify('')
                void bridge.call({ op: 'key' }).then((v) => setKey(v || ''))
              }}
            >
              {t('jar.chooseKey', 'Choose key · {{file}}', { file: key || 'id_ed25519' })}
            </Button>
            <Input
              name="passphrase"
              type="password"
              placeholder={t('jar.keyPassphraseIfNeeded', 'Key passphrase if needed')}
              autoComplete="off"
            />
          </>
        ) : (
          <Input
            type="password"
            name="password"
            placeholder={t('jar.sshPassword', 'SSH password')}
            required
            autoComplete="off"
          />
        )}
        <Input
          name="sudo"
          type="password"
          placeholder={t('jar.sudoPasswordIfRequired', 'sudo password if required')}
          autoComplete="off"
        />
      </fieldset>
      <p className="text-xs text-muted-foreground">
        {t(
          'jar.installsJarHostTmuxAnd',
          'Installs Jar Host, tmux and Zsh on Ubuntu. Root connections create a separate jar-worker user. SSH credentials are used for setup only.'
        )}
      </p>
      {fingerprint && (
        <p className="text-xs break-all">
          {t(
            'jar.verifyTheSshFingerprintWith',
            'Verify the SSH fingerprint with the host owner before installing.'
          )}
          <br />
          <code>{fingerprint}</code>
        </p>
      )}
      {error && <p className="text-destructive text-sm">{error}</p>}
      <Button disabled={busy} className="w-full">
        {busy
          ? status || t('jar.connecting', 'Connecting…')
          : fingerprint
            ? t('jar.trustFingerprintAndInstall', 'Trust fingerprint and install')
            : t('jar.checkHost', 'Check host')}
      </Button>
    </form>
  )
}
