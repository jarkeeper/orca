import logo from '../../../../../resources/icon.png'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { bridge, report } from './bridge'
export function Header(): React.JSX.Element {
  return (
    <header className="titlebar-left">
      <div className="titlebar-traffic-light-pad" />
      <img src={logo} alt="" className="size-6" />
      <strong className="ml-1 text-sm">Jar</strong>
    </header>
  )
}

export function SignIn({
  busy,
  wait,
  warn,
  notice,
  legacyButton
}: {
  busy: boolean
  wait: (v: boolean) => void
  warn: (v: string) => void
  notice: React.ReactNode
  legacyButton: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="h-full flex flex-col bg-background">
      <Header />
      <div className="flex flex-1 items-center justify-center">
        <form
          className="w-80 space-y-4"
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
          <div className="flex flex-col items-center gap-1 mb-6">
            <img src={logo} className="size-20" alt="" />
            <h1 className="text-xl font-semibold">Sign in to Jar</h1>
            <p className="text-sm text-muted-foreground">core.usejar.ai</p>
          </div>
          <label className="block space-y-1">
            <span>Username</span>
            <Input name="user" autoComplete="username" required defaultValue="ali" />
          </label>
          <label className="block space-y-1">
            <span>Password</span>
            <Input type="password" name="password" autoComplete="current-password" required />
          </label>
          {notice}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Connecting…' : 'Sign in'}
          </Button>
          <div className="flex justify-center">{legacyButton}</div>
        </form>
      </div>
    </div>
  )
}
