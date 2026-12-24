import { useTranslate } from '@/i18n/use-translate'
import logo from '../../../../../resources/icon.png'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { bridge, report } from './bridge'
export function SignIn({
  busy,
  wait,
  warn,
  notice
}: {
  busy: boolean
  wait: (v: boolean) => void
  warn: (v: string) => void
  notice: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <form
      className="w-full space-y-4 text-sm"
      onSubmit={(e) => {
        e.preventDefault()
        warn('')
        wait(true)
        const f = new FormData(e.currentTarget)
        void bridge
          .call({ op: 'login', user: f.get('user'), password: f.get('password') })
          .catch((e) => {
            wait(false)
            report(e)
          })
      }}
    >
      <div className="flex flex-col items-center gap-1 mb-5">
        <img src={logo} className="size-12" alt="" />
        <h1 className="text-lg font-semibold">{t('jar.signInToJar', 'Sign in to Jar')}</h1>
        <p className="text-sm text-muted-foreground">{t('jar.coreUsejarAi', 'core.usejar.ai')}</p>
      </div>
      <label className="block space-y-1.5 font-medium">
        <span>{t('jar.username', 'Username')}</span>
        <Input name="user" autoComplete="username" required />
      </label>
      <label className="block space-y-1.5 font-medium">
        <span>{t('jar.password', 'Password')}</span>
        <Input type="password" name="password" autoComplete="current-password" required />
      </label>
      {notice}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? t('jar.connecting', 'Connecting…') : t('jar.signIn', 'Sign in')}
      </Button>
    </form>
  )
}
