import type { JSX } from 'react'
import { ArrowRight, Cpu, Layers, MemoryStick, Terminal } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useJarShell } from '@/components/jar/shell'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatAgentTypeLabel } from '../../../../shared/agent-status/presentation/agent-type-label'
import { StatsPane } from '../stats/StatsPane'
import { useResourceMemorySnapshot } from '../status-bar/resources/use-resource-memory-snapshot'
import { useResourceViewVisible } from '../status-bar/resources/use-resource-view-visible'
import {
  formatCpu,
  formatMemoryCompact
} from '../status-bar/resources/popover/resource-usage-metrics'
import { useLiveDashboardSnapshot } from './snapshot/useLiveDashboardSnapshot'
import { revealDashboardAgent } from './navigation/reveal-dashboard-agent'

function AgentOverview(): JSX.Element {
  const t = useTranslate()
  const jar = useJarShell()
  const visible = useResourceViewVisible()
  useResourceMemorySnapshot(visible)
  const memory = useAppStoreKey('memorySnapshot')
  const { cards } = useLiveDashboardSnapshot()
  const sessions = memory?.worktrees.flatMap((w) => w.sessions) ?? []
  const byId = new Map(sessions.map((session) => [session.sessionId, session]))
  const buckets = {
    working: t('liteHome.working', 'Working'),
    attention: t('liteHome.attention', 'Needs input'),
    done: t('liteHome.done', 'Done'),
    idle: t('liteHome.idle', 'Idle')
  }
  const colors = {
    working: 'bg-primary',
    attention: 'bg-status-warning',
    done: 'bg-status-success',
    idle: 'bg-muted-foreground'
  }
  const cpu = t('liteHome.cpu', 'CPU')
  const ram = t('liteHome.memory', 'Memory')
  const stats = [
    [cpu, memory ? formatCpu(memory.totalCpu) : '—', Cpu],
    [ram, memory ? formatMemoryCompact(memory.totalMemory) : '—', MemoryStick],
    [t('liteHome.terminals', 'Terminals'), memory ? sessions.length : '—', Terminal]
  ] as const
  return (
    <div className="space-y-7">
      {jar && (
        <div className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-5">
          <div className="flex size-10 items-center justify-center rounded-lg bg-muted">
            <Layers className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">
              {jar.recentWorker
                ? t('jar.recentWorker', 'Last worker')
                : t('jar.workerTotal', 'Workers')}
            </p>
            <p className="truncate text-base font-semibold">
              {jar.recentWorker ?? t('jar.homeWorkers', 'Local and remote terminals')}
            </p>
          </div>
          <Button size="sm" onClick={() => jar.showWorkers(true)}>
            {jar.recentWorker ? t('jar.resume', 'Resume') : t('jar.openWorkers', 'Open workers')}
            <ArrowRight />
          </Button>
        </div>
      )}
      <section className="space-y-3">
        <h2 className="text-sm font-medium">{t('liteHome.agents', 'Agents across workspaces')}</h2>
        {cards.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(['working', 'attention', 'done', 'idle'] as const).map((bucket) => (
              <div key={bucket} className="space-y-2 rounded-lg border bg-card p-4">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className={`size-2 rounded-full ${colors[bucket]}`} />
                  {buckets[bucket]}
                </div>
                <p className="text-xl font-semibold tabular-nums">
                  {cards.filter((card) => card.bucket === bucket).length}
                </p>
              </div>
            ))}
          </div>
        )}
        <div className="overflow-hidden rounded-xl border bg-card">
          {cards.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
              <Terminal className="size-5 text-muted-foreground" />
              <p className="text-sm font-medium">{t('liteHome.empty', 'No agents running')}</p>
              <p className="text-xs text-muted-foreground">
                {t(
                  'liteHome.start',
                  'Start an agent in a terminal or Chat to see its activity here.'
                )}
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 bg-muted/50 px-4 py-2 text-xs text-muted-foreground">
                <span className="flex-1">{t('liteHome.agent', 'Agent')}</span>
                <span className="w-24">{t('liteHome.status', 'Status')}</span>
                <span className="w-16 text-right">{cpu}</span>
                <span className="w-20 text-right">{ram}</span>
              </div>
              {cards.map((card) => {
                const usage =
                  card.ptyId && card.hostKind === 'local' ? byId.get(card.ptyId) : undefined
                const agent = formatAgentTypeLabel(card.agentType)
                return (
                  <div key={card.paneKey} className="border-t py-1">
                    <Button
                      variant="ghost-inset"
                      onClick={() => revealDashboardAgent(card)}
                      className="h-auto w-full"
                    >
                      <span className="flex w-full min-w-0 items-center gap-3 text-left text-xs tabular-nums">
                        <AgentTypeIcon agentType={card.agentType} size={16} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {card.conversationName || card.task || agent}
                          </span>
                          <span className="block truncate text-muted-foreground">
                            {[agent, card.worktreeName, card.hostLabel].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                        <span className="w-24">{buckets[card.bucket]}</span>
                        <span className="w-16 text-right">
                          {usage ? formatCpu(usage.cpu) : '—'}
                        </span>
                        <span className="w-20 text-right">
                          {usage ? formatMemoryCompact(usage.memory) : '—'}
                        </span>
                      </span>
                    </Button>
                  </div>
                )
              })}
            </>
          )}
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-sm font-medium">
          {jar
            ? t('jar.localUsage', 'Jar on this computer')
            : t('liteHome.local', 'Orca on this computer')}
        </h2>
        <dl className="grid grid-cols-3 divide-x rounded-xl border bg-card py-4">
          {stats.map(([name, value, Icon]) => (
            <div key={name} className="space-y-1 px-4">
              <dt className="flex items-center gap-2 text-xs text-muted-foreground">
                <Icon className="size-3.5" />
                {name}
              </dt>
              <dd className="text-base font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}

export default function LiteHome(): JSX.Element {
  const t = useTranslate()
  return (
    <div className="h-full min-h-0 flex-1 overflow-y-auto scrollbar-sleek bg-background text-foreground">
      <div className="mx-auto max-w-4xl px-6 py-10">
        <Tabs defaultValue="overview">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-semibold">{t('liteHome.title', 'Home')}</h1>
            <TabsList>
              <TabsTrigger value="overview">{t('liteHome.overview', 'Overview')}</TabsTrigger>
              <TabsTrigger value="usage">{t('liteHome.usage', 'Usage')}</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="overview">
            <AgentOverview />
          </TabsContent>
          <TabsContent value="usage">
            <StatsPane />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
