import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { ComputerList } from './ComputerList'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { useEffect, useState } from 'react'
import { ChevronDown, Plus, Server } from 'lucide-react'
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
type ComputerActions = {
  hosts: Host[]
  remove: (host: Host) => void
}

export function Health({
  hosts,
  signedIn,
  online,
  add,
  remove
}: ComputerActions & {
  signedIn: boolean
  online: boolean
  add: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const label = t('jar.computers', 'Computers')
  const [now, clock] = useState(() => Date.now())
  useEffect(() => {
    return installWindowVisibilityInterval({ run: () => clock(Date.now()), intervalMs: 30000 })
  }, [])
  const connected = online ? hosts.filter((h) => h.online && now / 1000 - h.last <= 90).length : 0
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={label}
          aria-label={label}
          className="inline-flex shrink-0 items-center gap-1.5 cursor-pointer rounded px-1 py-0.5 text-muted-foreground hover:bg-accent/70 data-[state=open]:bg-accent"
        >
          <Server className="size-3" />
          {connected}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={6}
        aria-label={label}
        tone="panel"
        className="w-96 max-w-[calc(100vw-1rem)]"
      >
        <h2 className="px-4 pt-3 pb-2 text-2xs uppercase font-semibold tracking-wider text-muted-foreground">
          {label}
        </h2>
        {hosts.length ? (
          <ComputerRows
            hosts={online ? hosts : hosts.map((h) => ({ ...h, online: false }))}
            now={now}
            remove={(h) => {
              setOpen(false)
              remove(h)
            }}
          />
        ) : (
          <p className="px-3 pb-3 text-xs text-muted-foreground">
            {t('jar.connectAnUbuntuComputer', 'Connect an Ubuntu computer')}
          </p>
        )}
        <div className="border-t p-1">
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start"
            disabled={signedIn && !online}
            onClick={() => {
              setOpen(false)
              add()
            }}
          >
            {signedIn && <Plus />}
            {signedIn
              ? online
                ? t('jar.addComputer', 'Add computer')
                : t('jar.reconnecting', 'Reconnecting…')
              : t('jar.signInToJar', 'Sign in to Jar')}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

function ComputerRows({
  hosts,
  remove,
  now
}: ComputerActions & { now: number }): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const [active, select] = useState('')
  const [points, setPoints] = useState<Point[]>([])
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
  }, [active])
  return (
    <div className="px-2 pb-2 text-sm">
      <ComputerList hosts={hosts}>
        {(h) => {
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
            <section key={h.id} className={active === h.id ? 'rounded-lg bg-muted/50' : undefined}>
              <button
                type="button"
                aria-expanded={active === h.id}
                onClick={() => select(active === h.id ? '' : h.id)}
                className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
              >
                <HostDot online={h.online && !stale} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="flex-1 truncate font-medium">{h.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {!h.online
                        ? t('jar.offline', 'Offline')
                        : stale
                          ? t('jar.stale', 'Stale')
                          : t('jar.online', 'Online')}
                    </span>
                    <ChevronDown className={active === h.id ? 'size-3 rotate-180' : 'size-3'} />
                  </span>
                  {active !== h.id && (
                    <span className="block text-xs tabular-nums text-muted-foreground">
                      {m.ram === undefined ? (
                        t('jar.waitingForFirstReading', 'Waiting for first reading')
                      ) : (
                        <>
                          {metrics[0][0]} {metrics[0][1]} · {metrics[1][0]} {metrics[1][1]}
                        </>
                      )}
                    </span>
                  )}
                </span>
              </button>
              {active === h.id && (
                <div className="px-3 pb-2 space-y-3">
                  {m.ram === undefined ? (
                    <p className="text-xs text-muted-foreground">
                      {t('jar.waitingForFirstReading', 'Waiting for first reading')}
                    </p>
                  ) : (
                    <>
                      <div className="flex justify-between gap-2 text-2xs text-muted-foreground">
                        <span>
                          {t('jar.lastReading', 'Updated {{time}}', {
                            time: new Date(h.last * 1000).toLocaleString(locale, {
                              month: 'short',
                              day: 'numeric',
                              hour: 'numeric',
                              minute: '2-digit'
                            })
                          })}
                        </span>
                        {points.length > 1 && <span>{t('jar.last7Days', 'Last 7 days')}</span>}
                      </div>
                      <div className="space-y-3">
                        {metrics.map(([label, value, percent], i) => (
                          <div key={label} className="flex items-center gap-4">
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap justify-between gap-x-2 text-xs">
                                <span className="text-muted-foreground">{label}</span>
                                <span className="whitespace-nowrap font-medium tabular-nums">
                                  {value}
                                </span>
                              </div>
                              <div className="h-1 rounded-full bg-foreground/10">
                                <div
                                  className="h-full rounded-full bg-foreground/70"
                                  style={{ width: `${Math.min(100, Math.max(0, percent || 0))}%` }}
                                />
                              </div>
                            </div>
                            {points.length > 1 && (
                              <svg
                                className="h-5 w-16 shrink-0 text-muted-foreground"
                                viewBox="0 0 200 60"
                                preserveAspectRatio="none"
                                aria-label={t('jar.labelHistory', '{{label}} history', { label })}
                              >
                                <polyline
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="3"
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
                    </>
                  )}
                  <div className="flex items-center gap-2 border-t pt-2 text-xs text-muted-foreground">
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
                    <Button variant="ghost-muted-destructive" size="xs" onClick={() => remove(h)}>
                      {t('jar.remove', 'Remove')}
                    </Button>
                  </div>
                </div>
              )}
            </section>
          )
        }}
      </ComputerList>
    </div>
  )
}
