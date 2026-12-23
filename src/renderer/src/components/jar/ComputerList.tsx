import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { Plus } from 'lucide-react'
import { HostDot } from './Health'
import { useBoundedHostRows } from '@/components/host-picker/use-bounded-host-rows'
import { HostListSearchField } from '@/components/host-picker/HostListSearchField'
import { HostListOverflowNote } from '@/components/host-picker/HostListOverflowNote'
import type { Host } from './bridge'

export function ComputerList({
  hosts,
  children
}: {
  hosts: Host[]
  children: (host: Host) => React.ReactNode
}): React.JSX.Element {
  const rows = useBoundedHostRows(hosts.map((h) => ({ ...h, label: h.name })))
  return (
    <>
      {rows.searchable && <HostListSearchField value={rows.query} onChange={rows.setQuery} />}
      <div className="max-h-64 overflow-y-auto scrollbar-sleek space-y-1">
        {rows.shown.map(children)}
      </div>
      <HostListOverflowNote hiddenCount={rows.hiddenCount} />
    </>
  )
}

export function ComputerPopup({
  hosts,
  online,
  open,
  addHost
}: {
  hosts: Host[]
  online: boolean
  open: () => void
  addHost: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="absolute bottom-10 right-3 bg-popover p-3 w-72 rounded-lg border shadow-floating">
      <h2 className="text-2xs uppercase tracking-wider text-muted-foreground px-2 py-1 font-semibold">
        {t('jar.computers', 'Computers')}
      </h2>
      <ComputerList hosts={hosts}>
        {(h) => (
          <Button variant="ghost" className="justify-start w-full" key={h.id} onClick={open}>
            <HostDot online={online && h.online} />
            {h.name}
            <span className="ml-auto text-xs">
              {online && h.online ? t('jar.connected', 'Connected') : t('jar.offline', 'Offline')}
            </span>
          </Button>
        )}
      </ComputerList>
      <Button variant="ghost" onClick={addHost}>
        <Plus />
        {t('jar.addComputer', 'Add computer')}
      </Button>
    </div>
  )
}
