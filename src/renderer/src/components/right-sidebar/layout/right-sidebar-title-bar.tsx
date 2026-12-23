import type { ReactNode } from 'react'
import { TooltipProvider } from '@/components/ui/tooltip'

export function RightSidebarTitleBar({
  title,
  closeButton
}: {
  title: ReactNode
  closeButton: ReactNode
}): React.JSX.Element {
  return (
    /* The 40px activity bar absorbs part of the 138px window-control overlay; inset the header by the remaining 98px. */
    <div className="flex h-(--app-header-height) min-h-(--app-header-height) items-center justify-between border-b border-sidebar-border px-3 right-sidebar-header-side-inset right-sidebar-header-drag">
      <span className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-wider text-foreground">
        {title}
      </span>
      <TooltipProvider>
        <div className="flex items-center">{closeButton}</div>
      </TooltipProvider>
    </div>
  )
}
