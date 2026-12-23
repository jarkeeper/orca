import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { ArrowUp, FileText, Folder, GitBranch, RefreshCw } from 'lucide-react'
import type { Packet } from './bridge'
export function Files({
  dir,
  folder,
  online,
  entries,
  req,
  openFile
}: {
  dir: string
  folder: string
  online: boolean
  entries: Packet['items']
  req: (op: string, options: { path: string }) => void
  openFile: (path: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  function browse(path: string): void {
    req('list', { path })
  }
  return (
    <section className="w-64 shrink-0 overflow-auto scrollbar-sleek border-l p-2">
      <div className="flex items-center gap-1">
        <strong className="text-sm flex-1 px-2">{t('jar.files', 'Files')}</strong>
        <Button
          disabled={!online}
          variant="ghost"
          size="icon-sm"
          aria-label={t('jar.gitStatus', 'Git status')}
          onClick={() => req('git', { path: dir })}
        >
          <GitBranch />
        </Button>
        <Button
          disabled={!online}
          variant="ghost"
          size="icon-sm"
          aria-label={t('jar.refresh', 'Refresh')}
          onClick={() => browse(dir)}
        >
          <RefreshCw />
        </Button>
      </div>
      <div className="flex items-center gap-1">
        <Button
          disabled={!online || dir === '/'}
          variant="ghost"
          size="icon-sm"
          aria-label={t('jar.parentFolder', 'Parent folder')}
          onClick={() => browse(dir.slice(0, dir.lastIndexOf('/')) || '/')}
        >
          <ArrowUp />
        </Button>
        <span className="text-muted-foreground text-xs truncate" title={dir}>
          {dir}
        </span>
      </div>
      {dir && dir !== folder && (
        <Button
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
