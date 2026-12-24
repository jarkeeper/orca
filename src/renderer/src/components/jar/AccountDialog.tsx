import { LogOut } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { HostDot } from './Health'
import { SignIn } from './SignIn'

export function AccountDialog({
  account,
  setAccount,
  username,
  online,
  busy,
  wait,
  warn,
  notice,
  logout
}: {
  account: boolean
  setAccount: (value: boolean) => void
  username: string
  online: boolean
  busy: boolean
  wait: (value: boolean) => void
  warn: (text: string) => void
  notice: React.ReactNode
  logout: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Dialog open={account} onOpenChange={setAccount}>
      <DialogContent surface="security" size="compact" scrollable>
        <DialogTitle className={username ? '' : 'sr-only'}>
          {username ? username : t('jar.signInToJar', 'Sign in to Jar')}
        </DialogTitle>
        <DialogDescription className={username ? '' : 'sr-only'}>
          {t('jar.coreUsejarAi', 'core.usejar.ai')}
        </DialogDescription>
        {username ? (
          <>
            {notice}
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <HostDot online={online} />
              {online
                ? t('jar.connectedToJarCore', 'Connected to Jar Core')
                : t('jar.reconnecting', 'Reconnecting…')}
              <Button className="ml-auto" variant="ghost" size="sm" onClick={logout}>
                <LogOut />
                {t('jar.signOut', 'Sign out')}
              </Button>
            </div>
          </>
        ) : (
          <SignIn busy={busy} wait={wait} warn={warn} notice={notice} />
        )}
      </DialogContent>
    </Dialog>
  )
}
