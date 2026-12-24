import { createContext, useContext, type ReactNode } from 'react'

export const JarContext = createContext<{
  showWorkers: (open: boolean) => void
  username: string
  openAccount: () => void
  workersActive: boolean
  recentWorker?: string
  empty: boolean
} | null>(null)
export const WorkerListContext = createContext<ReactNode>(null)
export const ProjectActionContext = createContext<ReactNode>(null)
export const WorkerTerminalContext = createContext<ReactNode>(null)
export const ComputerStatusContext = createContext<ReactNode>(null)

export function useJarShell() {
  return useContext(JarContext)
}

type FilesRef = (target: HTMLDivElement | null) => void
export const WorkerFilesContext = createContext<FilesRef | null>(null)

export function JarSlots({
  computers,
  addProject,
  sidebar,
  terminal,
  filesRef,
  children
}: {
  computers: ReactNode
  addProject: ReactNode
  sidebar: ReactNode
  terminal: ReactNode
  filesRef: FilesRef
  children: ReactNode
}): React.JSX.Element {
  return (
    <ComputerStatusContext.Provider value={computers}>
      <ProjectActionContext.Provider value={addProject}>
        <WorkerListContext.Provider value={sidebar}>
          <WorkerTerminalContext.Provider value={terminal}>
            <WorkerFilesContext.Provider value={terminal ? filesRef : null}>
              {children}
            </WorkerFilesContext.Provider>
          </WorkerTerminalContext.Provider>
        </WorkerListContext.Provider>
      </ProjectActionContext.Provider>
    </ComputerStatusContext.Provider>
  )
}
