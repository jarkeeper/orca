import type { Terminal } from '@xterm/xterm'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { bridge, isTerminalDisconnect } from './bridge'

export function connectTerminal(
  term: Terminal,
  worker: string,
  tab: string,
  onConnection: (tab: string, pending: boolean) => void
) {
  let attachment = ''
  let connected = false
  let disposed = false
  let failures = 0
  let seq = 0
  let timer: ReturnType<typeof setTimeout>
  function retry(): void {
    if (disposed || !attachment) {
      return
    }
    clearTimeout(timer)
    connected = false
    term.options.disableStdin = true
    attachment = ''
    onConnection(tab, true)
    timer = setTimeout(attach, Math.min(8000, 350 * 2 ** failures++))
  }
  function write(op: string, bytes?: Uint8Array): void {
    const token = attachment
    const size = op === 'attach' || op === 'resize' ? { cols: term.cols, rows: term.rows } : {}
    void bridge.call({ op, worker, tab, attachment: token, ...size }, bytes).catch(() => {
      if (token === attachment) {
        retry()
      }
    })
  }
  function attach(): void {
    onConnection(tab, true)
    attachment = createNonSecureContextUuid()
    seq = 0
    timer = setTimeout(retry, 10000)
    write('attach')
  }
  const off = bridge.listen((m, data) => {
    if (!attachment || (m.worker !== worker && m.attachment !== attachment)) {
      return
    }
    if (isTerminalDisconnect(m) && (!m.attachment || m.attachment === attachment)) {
      retry()
      return
    }
    if (m.attachment !== attachment) {
      return
    }
    if (m.op === 'attached') {
      clearTimeout(timer)
      term.reset()
      if (data.length) {
        term.write(data)
      }
      term.options.disableStdin = false
      connected = true
      failures = 0
      onConnection(tab, false)
      if (
        !document.querySelector('[role="dialog"]') &&
        (document.activeElement === document.body ||
          document.activeElement?.closest('[data-current]'))
      ) {
        term.focus()
      }
      if (m.cols !== term.cols || m.rows !== term.rows) {
        write('resize')
      }
    }
    if (m.op === 'output' && connected && m.seq > seq) {
      if (m.seq !== seq + 1) {
        retry()
        return
      }
      seq = m.seq
      term.write(data)
    }
    if (m.op === 'ended') {
      // Only the host can distinguish a lost tmux client from an exited shell.
      void bridge.call({ op: 'open', worker }).catch(() => {})
      retry()
    }
  })
  const resize = term.onResize(() => {
    if (connected) {
      write('resize')
    }
  })
  const input = term.onData((data) => {
    if (connected) {
      write('input', new TextEncoder().encode(data))
    }
  })
  attach()
  return () => {
    disposed = true
    if (document.body.contains(term.element ?? null)) {
      term.options.disableStdin = true
    }
    clearTimeout(timer)
    resize.dispose()
    input.dispose()
    off()
    onConnection(tab, false)
    if (attachment) {
      void bridge.call({ op: 'detach', worker, tab, attachment }).catch(() => {})
    }
  }
}
