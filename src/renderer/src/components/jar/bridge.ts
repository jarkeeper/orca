export type Metrics = {
  cpu: number
  ram: number
  ramTotal: number
  disk: number
  diskTotal: number
  uptime: number
  workers: number
  terminals: number
}
export type Host = {
  id: string
  name: string
  last: number
  online: boolean
  metrics: Partial<Metrics>
}
export type Project = { id: string; name: string }
export type Worker = Project & { host: string; project: string; folder: string }
export type State = { projects: Project[]; hosts: Host[]; workers: Worker[] }
export type Tab = Project & { running: boolean }
export type Point = [number, number, number, number]
export type Packet = State & {
  user: string
  listId?: string
  readId?: string
  saveId?: string
  restore?: boolean
  op: string
  host: string
  worker: string
  tab: string
  cols?: number
  rows?: number
  seq: number
  attachment: string
  tabs: Tab[]
  home: string
  path: string
  revision: string
  points: Point[]
  items: { name: string; dir: boolean }[]
  error: string
  label: string
  progress: number
}
export type JarBridge = {
  call: (meta: Record<string, unknown>, bytes?: Uint8Array) => Promise<string | undefined>
  listen: (callback: (m: Packet, bytes: Uint8Array) => void) => () => void
}
export const bridge = window.jar!
export function report(error: unknown): void {
  window.dispatchEvent(
    new CustomEvent('jar-error', {
      detail: String(error).replace(/^Error: Error invoking remote method .*?Error: /, '')
    })
  )
}
export function send(m: Record<string, unknown>, bytes?: Uint8Array): void {
  void bridge.call(m, bytes).catch(report)
}
export function remember(key: string, value: string): void {
  localStorage.setItem(`jar.v1.${key}`, value)
}
export function recalled(key: string): string {
  return localStorage.getItem(`jar.v1.${key}`) || ''
}

export function isTerminalDisconnect(m: Packet): boolean {
  return m.op === 'error' && (m.error === 'Terminal disconnected' || m.error === 'Stale attachment')
}
