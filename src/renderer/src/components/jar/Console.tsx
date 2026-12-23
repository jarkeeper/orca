import { useTranslate } from '@/i18n/use-translate'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { bridge, send, type Tab, type Worker } from './bridge'
import { Button } from '@/components/ui/button'

export function Console({
  worker,
  tab,
  online
}: {
  worker: Worker
  tab: Tab
  online: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const el = useRef<HTMLDivElement>(null)
  const [ended, end] = useState(!tab.running)
  const [epoch, bump] = useState(0)
  useEffect(() => {
    const node = el.current
    if (!node || !online || !tab.running) {
      return
    }
    const meta = { worker: worker.id, tab: tab.id, attachment: createNonSecureContextUuid() }
    const style = getComputedStyle(document.documentElement)
    const color = (name: string) => style.getPropertyValue(`--${name}`).trim()
    const term = new Terminal({
      cursorBlink: true,
      scrollback: 10000,
      fontSize: 14,
      fontFamily: style.getPropertyValue('--font-mono').trim() || 'monospace',
      allowProposedApi: false,
      theme: {
        background: color('background'),
        foreground: color('foreground'),
        cursor: color('foreground')
      }
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(node)
    fit.fit()
    let attached = false,
      seq = 0
    const sub = bridge.listen((m, data) => {
      if (m.attachment !== meta.attachment) {
        return
      }
      if (m.op === 'attached') {
        term.reset()
        if (data.length) {
          term.write(data)
        }
        attached = true
        end(false)
        term.focus()
      }
      if (m.op === 'output' && m.seq > seq) {
        if (m.seq !== seq + 1) {
          bump((n) => n + 1)
          return
        }
        seq = m.seq
        term.write(data)
      }
      if (m.op === 'ended') {
        attached = false
        end(true)
        send({ op: 'open', worker: worker.id })
      }
    })
    const ro = new ResizeObserver(() => {
      if (node.clientWidth && node.clientHeight) {
        fit.fit()
      }
    })
    ro.observe(node)
    term.onResize(({ cols, rows }) => {
      if (attached) {
        send({ ...meta, op: 'resize', cols, rows })
      }
    })
    term.onData((data) => {
      if (attached) {
        send({ ...meta, op: 'input' }, new TextEncoder().encode(data))
      }
    })
    send({ ...meta, op: 'attach', rows: term.rows, cols: term.cols })
    return () => {
      attached = false
      ro.disconnect()
      sub()
      send({ ...meta, op: 'detach' })
      term.dispose()
    }
  }, [worker.id, tab.id, tab.running, online, epoch])
  return (
    <div className="relative flex-1 min-w-0 overflow-hidden p-3">
      <div ref={el} className="size-full" />
      {(!online || ended || !tab.running) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/90 text-muted-foreground">
          {online
            ? t('jar.terminalEnded', 'Terminal ended')
            : t('jar.reconnectingToComputer', 'Reconnecting to computer…')}
          {online && (
            <Button
              size="sm"
              onClick={() => {
                end(false)
                bump((n) => n + 1)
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
