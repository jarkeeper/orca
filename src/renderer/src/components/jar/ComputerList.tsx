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
      <div className="max-h-[min(24rem,55vh)] overflow-y-auto scrollbar-sleek space-y-1">
        {rows.shown.map(children)}
      </div>
      <HostListOverflowNote hiddenCount={rows.hiddenCount} />
    </>
  )
}
