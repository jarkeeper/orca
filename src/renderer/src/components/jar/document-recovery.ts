export const gitKey = 'Git status'
type Pending = { text: string; token: string }
export type Doc = {
  path: string
  text: string
  original: string
  revision: string
  pending?: Pending
  conflict?: boolean
  failed?: boolean
}
export const dirty = (doc: Doc): boolean => !!doc.pending || doc.text !== doc.original
export function reconcileDocument(
  doc: Doc | undefined,
  path: string,
  text: string,
  revision: string
): Doc {
  const remote = { path, text, revision, original: text }
  if (!doc || !dirty(doc) || doc.text === text) {
    return remote
  }
  // A save may have reached disk just before the response was lost.
  const conflict = doc.pending?.text !== text && doc.original !== text
  return { ...remote, text: doc.text, conflict: doc.conflict || conflict }
}
