import { describe, expect, it } from 'vitest'
import { reconcileDocument, dirty } from './document-recovery'

describe('reopening a remote file after losing a save response', () => {
  const draft = {
    path: '/notes.md',
    revision: '1',
    original: 'old',
    pending: { text: 'sent', token: 'request' },
    text: 'still typing'
  }
  it('continues from the acknowledged contents without losing later typing', () => {
    const doc = reconcileDocument(draft, '/notes.md', 'sent', '2')
    expect(doc).toEqual({
      path: '/notes.md',
      revision: '2',
      text: 'still typing',
      original: 'sent',
      conflict: false
    })
    expect(dirty(doc)).toBe(true)
  })
  it('preserves both versions and blocks autosave even if the timestamp is unchanged', () => {
    const doc = reconcileDocument(draft, '/notes.md', 'someone else', '1')
    expect(doc).toMatchObject({ text: 'still typing', original: 'someone else', conflict: true })
    expect(reconcileDocument(doc, '/notes.md', 'someone else', '2').conflict).toBe(true)
  })
  it('clears pending edits only when the latest draft is already on disk', () => {
    expect(dirty(reconcileDocument(draft, '/notes.md', 'still typing', '3'))).toBe(false)
  })
})
