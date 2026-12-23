import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { ArrowUp, House, Pin, PinOff, FileText, Folder, GitBranch, RefreshCw } from 'lucide-react'
import type { Packet } from './bridge'
export function Files({
  root,
  home,
  override,
  pinned,
  setRoot,
  dir,
  folder,
  online,
  entries,
  req,
  openFile
}: {
  root: string
  home: string
  override: boolean
  pinned: boolean
  setRoot: (path: string) => void
  dir: string
  folder: string
  online: boolean
  entries: Packet['items']
  req: (op: string, options: { path: string }) => void
  openFile: (path: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const pinLabel =
    pinned && dir === root
      ? t('jar.resetComputerRoot', 'Reset computer default to home')
      : t('jar.pinComputerRoot', 'Set as default folder for this computer')
  function browse(path: string): void {
    req('list', { path })
  }
  return (
    <section className="flex-1 min-w-0 min-h-0 overflow-auto scrollbar-sleek p-2">
      <div className="flex items-center gap-1">
        <Button
          disabled={!online || !root}
          variant="ghost"
          size="icon-sm"
          title={root}
          aria-label={t('jar.computerRoot', 'Go to computer default folder')}
          onClick={() => browse(root)}
        >
          <House />
        </Button>
        <Button
          disabled={!online || !dir || dir === '/'}
          variant="ghost"
          size="icon-sm"
          aria-label={t('jar.parentFolder', 'Parent folder')}
          onClick={() => browse(dir.slice(0, dir.lastIndexOf('/')) || '/')}
        >
          <ArrowUp />
        </Button>
        <span className="text-muted-foreground text-xs truncate flex-1" title={dir}>
          {dir}
        </span>
        <Button
          disabled={!online || !dir}
          variant="ghost"
          size="icon-sm"
          title={pinLabel}
          aria-label={pinLabel}
          onClick={() => setRoot(pinned && dir === root ? '' : dir)}
        >
          {pinned && dir === root ? <PinOff /> : <Pin />}
        </Button>
        <Button
          disabled={!online || !dir}
          variant="ghost"
          size="icon-sm"
          aria-label={t('jar.gitStatus', 'Git status')}
          onClick={() => req('git', { path: dir })}
        >
          <GitBranch />
        </Button>
        <Button
          disabled={!online || !dir}
          variant="ghost"
          size="icon-sm"
          aria-label={t('jar.refresh', 'Refresh')}
          onClick={() => browse(dir)}
        >
          <RefreshCw />
        </Button>
      </div>
      {home && (pinned || override) && (
        <div className="flex flex-wrap items-center gap-1 my-1">
          {pinned && (
            <Button
              variant="ghost"
              size="xs"
              disabled={!online}
              onClick={() => {
                setRoot('')
                browse(home)
              }}
            >
              {t('jar.unpinFolder', 'Unpin folder')}
            </Button>
          )}
          {override && folder !== home && (
            <Button
              variant="ghost"
              disabled={!online}
              size="xs"
              onClick={() => {
                req('folder', { path: home })
                browse(home)
              }}
            >
              {t('jar.resetWorkerHome', 'Reset worker to home')}
            </Button>
          )}
        </div>
      )}
      {dir && dir !== folder && (
        <Button
          disabled={!online}
          variant="outline"
          size="xs"
          className="my-2 w-full"
          onClick={() => req('folder', { path: dir })}
        >
          {t('jar.useForNewTerminals', 'Use for new terminals')}
        </Button>
      )}
      {entries.map((e) => (
        <Button
          key={e.name}
          disabled={!online}
          variant="ghost"
          size="sm"
          className="flex w-full justify-start"
          onClick={() => {
            const path = `${dir === '/' ? '' : dir}/${e.name}`
            if (e.dir) {
              browse(path)
            } else {
              openFile(path)
            }
          }}
        >
          {e.dir ? <Folder /> : <FileText />}
          <span className="truncate">{e.name}</span>
        </Button>
      ))}
    </section>
  )
}
