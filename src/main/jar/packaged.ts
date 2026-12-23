import { app } from 'electron'

export function isPackagedJar(): boolean {
  return (
    process.platform === 'darwin' &&
    app.isPackaged &&
    process.execPath.endsWith('/Contents/MacOS/Jar')
  )
}
