import { getIntlLocale } from '@/i18n/i18n'
import { useEffect, useState } from 'react'
import { Activity, Plus, Server } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { bridge, send, type Point, type Host } from './bridge'
export function HostDot({ online }: { online: boolean }): React.JSX.Element {
  return (
    <span
      className={
        online
          ? 'size-2 shrink-0 rounded-full bg-[var(--status-success)]'
          : 'size-2 shrink-0 rounded-full bg-muted-foreground/50'
      }
    />
  )
}
function gb(n?: number): string {
  return n === undefined ? '—' : `${(n / 1073741824).toFixed(1)} GB`
}
export function Health({
  hosts,
  summary,
  workerCount,
  add,
  remove
}: {
  summary: boolean
  workerCount: number
  hosts: Host[]
  add: () => void
  remove: (host: Host) => void
}): React.JSX.Element {
  const [now, clock] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => clock(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])
  const [active, select] = useState('')
  const [points, setPoints] = useState<Point[]>([])
  const connected = hosts.filter((h) => h.online && now / 1000 - h.last <= 90)
  const selected = hosts.find((h) => h.id === active)
  useEffect(() => {
    if (!active) {
      return
    }
    setPoints([])
    const sub = bridge.listen((m) => {
      if (m.op === 'history' && m.host === active) {
        setPoints((v) => [...v, ...m.points])
      }
    })
    send({ op: 'history', host: active })
    return sub
  }, [active, selected?.last])
  return (
    <div className="mx-auto max-w-4xl p-8 space-y-6">
      {summary && (
        <section className="space-y-4">
          <h1 className="text-xl font-semibold">Home</h1>
          <div className="grid grid-cols-3 gap-4">
            {[
              ['Computers online', `${connected.length} / ${hosts.length}`],
              ['Workers', workerCount],
              [
                'Live terminals',
                connected.reduce((total, h) => total + (h.metrics.terminals ?? 0), 0)
              ]
            ].map(([title, value]) => (
              <div key={title} className="rounded-lg border bg-card p-4 space-y-2">
                <div className="text-sm text-muted-foreground">{title}</div>
                <strong className="text-xl tabular-nums">{value}</strong>
              </div>
            ))}
          </div>
        </section>
      )}
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-semibold flex-1">Computers</h1>
        <Button size="sm" onClick={add}>
          <Plus />
          Add computer
        </Button>
      </div>
      {!hosts.length && (
        <div className="flex flex-col items-center gap-3 py-16 border rounded-lg">
          <Server className="size-5" />
          <strong>Connect an Ubuntu computer</strong>
          <p className="text-muted-foreground">
            Use SSH once to set up persistent terminals and health reporting.
          </p>
        </div>
      )}
      {hosts.map((h) => {
        const m = h.metrics
        const stale = now / 1000 - h.last > 90
        const metrics = [
          ['CPU', m.cpu === undefined ? '—' : `${m.cpu.toFixed(1)}%`, m.cpu],
          [
            'Memory',
            `${gb(m.ram)} / ${gb(m.ramTotal)}`,
            m.ramTotal && (100 * (m.ram || 0)) / m.ramTotal
          ],
          [
            'Storage',
            `${gb(m.disk)} / ${gb(m.diskTotal)}`,
            m.diskTotal && (100 * (m.disk || 0)) / m.diskTotal
          ]
        ] as const
        return (
          <section key={h.id} className="rounded-lg border bg-card p-5 space-y-5">
            <div className="flex items-center gap-3">
              <HostDot online={h.online && !stale} />
              <strong className="text-base">{h.name}</strong>
              <span className="text-muted-foreground text-xs">
                {!h.online ? 'Offline' : stale ? 'Stale' : 'Online'} ·{' '}
                {m.terminals === undefined
                  ? 'Waiting for first reading'
                  : new Date(h.last * 1000).toLocaleString(getIntlLocale())}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-6">
              {metrics.map(([label, value, percent], i) => (
                <div key={label} className="space-y-2">
                  <div className="text-xs text-muted-foreground">{label}</div>
                  <div className="font-medium tabular-nums">{value}</div>
                  <div className="h-1 rounded bg-muted">
                    <div
                      className="h-1 rounded bg-foreground"
                      style={{ width: `${percent || 0}%` }}
                    />
                  </div>
                  {active === h.id && (
                    <svg
                      className="h-16 w-full text-foreground"
                      viewBox="0 0 200 60"
                      preserveAspectRatio="none"
                      aria-label={`${label} history`}
                    >
                      <polyline
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        points={points
                          .map(([, cpu, ram, disk], k) =>
                            [
                              (k * 200) / Math.max(1, points.length - 1),
                              58 -
                                Math.min(
                                  56,
                                  (i === 0
                                    ? cpu / 100
                                    : i === 1
                                      ? ram / (m.ramTotal || 1)
                                      : disk / (m.diskTotal || 1)) * 56
                                )
                            ].join(',')
                          )
                          .join(' ')}
                      />
                    </svg>
                  )}
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="flex-1">
                {m.workers ?? '—'} {m.workers === 1 ? 'worker' : 'workers'} · {m.terminals ?? '—'}{' '}
                {m.terminals === 1 ? 'terminal' : 'terminals'} ·{' '}
                {m.uptime === undefined
                  ? '—'
                  : `${Math.floor(m.uptime / 3600)}h ${Math.floor((m.uptime % 3600) / 60)}m`}{' '}
                uptime
              </span>
              <Button variant="ghost" size="sm" onClick={() => select(active === h.id ? '' : h.id)}>
                <Activity />
                {active === h.id ? 'Hide history' : 'Last 7 days'}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => remove(h)}>
                Remove
              </Button>
            </div>
            {active === h.id && (
              <p className="text-muted-foreground text-xs">
                {points.length} samples{' '}
                {points.length > 0 &&
                  `since ${new Date(points[0][0] * 1000).toLocaleString(getIntlLocale())}`}
              </p>
            )}
          </section>
        )
      })}
    </div>
  )
}
