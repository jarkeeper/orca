import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { dirty, gitKey, type Doc, type useWorkerDocuments } from './worker-documents'

export function WorkerEditor({
  doc,
  online,
  confirm,
  model
}: {
  doc: Doc
  online: boolean
  confirm: (text: string, action: () => void) => void
  model: ReturnType<typeof useWorkerDocuments>
}): React.JSX.Element {
  const t = useTranslate()
  const { save, edit, resolveConflict } = model
  const [showRemote, preview] = useState(false)
  const remote = !!doc.conflict && showRemote
  return (
    <div
      className="flex min-h-0 flex-col flex-1"
      onKeyDown={(e) => {
        if ((navigator.userAgent.includes('Mac') ? e.metaKey : e.ctrlKey) && e.key === 's') {
          e.preventDefault()
          save(doc.path, true)
        }
      }}
    >
      <div className="flex items-center border-b px-3 py-1 text-xs">
        <span className="flex-1 truncate">{doc.path}</span>
        {doc.path !== gitKey && !doc.conflict && (
          <div className="flex items-center gap-2" role="status">
            {!dirty(doc) ? (
              t('jar.saved', 'Saved')
            ) : !online ? (
              t('jar.offlineUnsaved', 'Offline · Unsaved')
            ) : doc.failed ? (
              <>
                {t('jar.saveFailed', 'Save failed')}
                <Button variant="outline" size="xs" onClick={() => save(doc.path, true)}>
                  {t('jar.retrySave', 'Retry')}
                </Button>
              </>
            ) : (
              t('jar.saving', 'Saving…')
            )}
          </div>
        )}
      </div>
      {doc.conflict && (
        <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2 text-xs">
          <span role="status" className="flex-1">
            {t('jar.conflictPaused', 'Changed on computer. Autosave paused.')}
          </span>
          <Button size="xs" variant="ghost" onClick={() => preview(!remote)}>
            {remote ? t('jar.showLocal', 'View my edits') : t('jar.showRemote', 'View remote file')}
          </Button>
          <Button
            size="xs"
            variant="outline"
            disabled={!online}
            onClick={() =>
              confirm(
                t('jar.useRemote', 'Discard your edits and use the version on the computer?'),
                () => resolveConflict(doc, false)
              )
            }
          >
            {t('jar.takeRemote', 'Use remote')}
          </Button>
          <Button
            size="xs"
            disabled={!online}
            onClick={() =>
              confirm(
                t('jar.useLocal', 'Replace the version on the computer with your edits?'),
                () => resolveConflict(doc, true)
              )
            }
          >
            {t('jar.keepEdits', 'Keep my edits')}
          </Button>
        </div>
      )}
      <textarea
        aria-label={t('jar.fileEditor', 'File editor')}
        className="resize-none flex-1 p-4 font-mono text-sm bg-transparent outline-none"
        spellCheck={false}
        value={remote ? doc.original : doc.text}
        readOnly={remote || doc.path === gitKey}
        onChange={(e) => edit(doc.path, e.target.value)}
        onBlur={() => save(doc.path)}
      />
    </div>
  )
}
