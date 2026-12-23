import { installPreviewTerminalAppMenuClipboard } from '@/components/standalone-terminal/input/preview-terminal-app-menu-clipboard'
import { useTranslate } from '@/i18n/use-translate'
import { connectTerminal } from './terminal-link'
import type { useWorkerTheme } from './worker-theme'
import { useEffect, useRef } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { send, type Tab, type Worker } from './bridge'
import { Button } from '@/components/ui/button'

export function Console({
  worker,
  tab,
  appearance,
  onConnection,
  online
}: {
  appearance: ReturnType<typeof useWorkerTheme>
  onConnection: (tab: string, waiting: boolean) => void
  worker: Worker
  tab: Tab
  online: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const el = useRef<HTMLDivElement>(null)
  const terminal = useRef<Terminal | null>(null)
  useEffect(() => {
    const node = el.current
    if (!node) {
      return
    }
    const style = getComputedStyle(document.documentElement)
    const term = new Terminal({
      cursorBlink: true,
      disableStdin: true,
      scrollback: 10000,
      fontSize: 14,
      fontFamily: style.getPropertyValue('--font-mono').trim() || 'monospace',
      allowProposedApi: false
    })
    terminal.current = term
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(node)
    fit.fit()
    const releaseClipboard = installPreviewTerminalAppMenuClipboard({
      container: node,
      getTerminal: () => term,
      pasteClipboardText: (active) => {
        void window.api.ui
          .readClipboardText()
          .then((value) => {
            if (
              terminal.current === term &&
              document.activeElement === active &&
              node.isConnected
            ) {
              term.paste(value)
            }
          })
          .catch(() => undefined)
      }
    })
    const ro = new ResizeObserver(() => {
      if (node.clientWidth && node.clientHeight) {
        fit.fit()
      }
    })
    ro.observe(node)
    return () => {
      terminal.current = null
      releaseClipboard()
      ro.disconnect()
      term.dispose()
    }
  }, [])
  useEffect(() => {
    if (terminal.current && appearance) {
      terminal.current.options = appearance
    }
  }, [appearance])
  useEffect(() => {
    if (!online || !tab.running || !terminal.current) {
      return
    }
    return connectTerminal(terminal.current, worker.id, tab.id, onConnection)
  }, [worker.id, tab.id, online, tab.running, onConnection])
  return (
    <div className="relative flex-1 min-w-0 overflow-hidden p-3">
      <div ref={el} className="size-full" />
      {online && !tab.running && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/90 text-muted-foreground">
          {t('jar.terminalEnded', 'Terminal ended')}
          {online && (
            <Button
              size="sm"
              onClick={() => {
                send({
                  op: 'new',
                  worker: worker.id,
                  tab: tab.id,
                  name: tab.name,
                  folder: worker.folder
                })
              }}
            >
              {t('jar.restartShell', 'Restart shell')}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
