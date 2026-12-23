import { useTranslate } from '@/i18n/use-translate'
import { useIntlLocale } from '@/i18n/use-translate'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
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
  const t = useTranslate()
  const locale = useIntlLocale()
  const [now, clock] = useState(() => Date.now())
  useEffect(() => {
    return installWindowVisibilityInterval({ run: () => clock(Date.now()), intervalMs: 30000 })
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
          <h1 className="text-xl font-semibold">{t('jar.home', 'Home')}</h1>
          <div className="grid grid-cols-3 gap-4">
            {[
              [
                t('jar.computersOnline', 'Computers online'),
                `${connected.length} / ${hosts.length}`
              ],
              [t('jar.workerTotal', 'Workers'), workerCount],
              [
                t('jar.liveTerminals', 'Live terminals'),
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
        <h1 className="text-xl font-semibold flex-1">{t('jar.computers', 'Computers')}</h1>
        <Button size="sm" onClick={add}>
          <Plus />
          {t('jar.addComputer', 'Add computer')}
        </Button>
      </div>
      {!hosts.length && (
        <div className="flex flex-col items-center gap-3 py-16 border rounded-lg">
          <Server className="size-5" />
          <strong>{t('jar.connectAnUbuntuComputer', 'Connect an Ubuntu computer')}</strong>
          <p className="text-muted-foreground">
            {t(
              'jar.useSshOnceToSet',
              'Use SSH once to set up persistent terminals and health reporting.'
            )}
          </p>
        </div>
      )}
      {hosts.map((h) => {
        const m = h.metrics
        const stale = now / 1000 - h.last > 90
        const metrics = [
          [t('jar.cpu', 'CPU'), m.cpu === undefined ? '—' : `${m.cpu.toFixed(1)}%`, m.cpu],
          [
            t('jar.memory', 'Memory'),
            `${gb(m.ram)} / ${gb(m.ramTotal)}`,
            m.ramTotal && (100 * (m.ram || 0)) / m.ramTotal
          ],
          [
            t('jar.storage', 'Storage'),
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
                {!h.online
                  ? t('jar.offline', 'Offline')
                  : stale
                    ? t('jar.stale', 'Stale')
                    : t('jar.online', 'Online')}{' '}
                ·{' '}
                {m.terminals === undefined
                  ? t('jar.waitingForFirstReading', 'Waiting for first reading')
                  : new Date(h.last * 1000).toLocaleString(locale)}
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
                      aria-label={t('jar.labelHistory', '{{label}} history', { label })}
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
                {m.workers ?? '—'}{' '}
                {m.workers === 1 ? t('jar.worker', 'worker') : t('jar.workers', 'workers')} ·{' '}
                {m.terminals ?? '—'}{' '}
                {m.terminals === 1
                  ? t('jar.terminal', 'terminal')
                  : t('jar.terminals', 'terminals')}{' '}
                ·{' '}
                {m.uptime === undefined
                  ? '—'
                  : `${Math.floor(m.uptime / 3600)}h ${Math.floor((m.uptime % 3600) / 60)}m`}{' '}
                {t('jar.uptime', 'uptime')}
              </span>
              <Button variant="ghost" size="sm" onClick={() => select(active === h.id ? '' : h.id)}>
                <Activity />
                {active === h.id
                  ? t('jar.hideHistory', 'Hide history')
                  : t('jar.last7Days', 'Last 7 days')}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => remove(h)}>
                {t('jar.remove', 'Remove')}
              </Button>
            </div>
            {active === h.id && (
              <p className="text-muted-foreground text-xs">
                {t('jar.samples', '{{count}} samples', { count: points.length })}{' '}
                {points.length > 0 &&
                  t('jar.sinceDate', 'since {{date}}', {
                    date: new Date(points[0][0] * 1000).toLocaleString(locale)
                  })}
              </p>
            )}
          </section>
        )
      })}
    </div>
  )
}
