import type { BrowserSlice, BrowserSliceGet, BrowserSliceSet } from '../browser-slice-contract'

export function createBrowserTabActions(
  _set: BrowserSliceSet,
  _get: BrowserSliceGet
): Pick<
  BrowserSlice,
  | 'createBrowserTab'
  | 'openNewBrowserTabInActiveWorkspace'
  | 'openBrowserProfileTabInActiveWorkspace'
> {
  return {
    createBrowserTab: () => {
      throw new Error('Embedded browsing is unavailable in Orca Lite.')
    },
    openNewBrowserTabInActiveWorkspace: async () => {},
    openBrowserProfileTabInActiveWorkspace: async () => false
  }
}
