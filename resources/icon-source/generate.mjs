import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  buildWindowsIcoFromPng,
  cropImage,
  decodePng,
  encodePng,
  findOpaqueBounds,
  resizeImage
} from '../../config/scripts/desktop-distribution/windows/trim-windows-icon-source.mjs'
import {
  composeMacAppIconBitmap,
  getMacAppIconTileGeometry
} from '../../src/main/window/desktop-integration/mac-app-icon-template.ts'

const resources = resolve(import.meta.dirname, '..')
const source = decodePng(readFileSync(join(resources, 'icon-source/jar.png')))
const lidGapY = 619
const geometry = getMacAppIconTileGeometry(1024)
const tile = resizeImage(source, geometry.tileSide, geometry.tileSide)
const icon = {
  width: geometry.side,
  height: geometry.side,
  data: Buffer.from(composeMacAppIconBitmap(tile.data, geometry))
}

const png = encodePng(icon)
writeFileSync(join(resources, 'build/icon.png'), png)
writeFileSync(join(resources, 'build/icon.ico'), buildWindowsIcoFromPng(png))
writeFileSync(join(resources, 'icon.png'), encodePng(resizeImage(icon, 256, 256)))

// Snap the subpixel gap below the lid to one row on small Finder and menu bar icons.
function separateLid(image, gapCenter, transparent) {
  const row = Math.floor(image.height * gapCenter)
  const start = row * image.width * 4
  for (let i = start; i < start + image.width * 4; i += 4) {
    if (image.width === 16) {
      // At 16px the lid spans two fractional rows. Keep its coverage above the gap.
      const above = i - image.width * 4
      const value = Math.min(255, image.data[above] + image.data[i])
      image.data.fill(value, above, above + 3)
    }
    image.data.fill(0, i, i + (transparent ? 4 : 3))
  }
}

const temp = mkdtempSync(join(tmpdir(), 'jar-icons-'))
try {
  const iconset = join(temp, 'icon.iconset')
  mkdirSync(iconset)
  for (const size of [16, 32, 128, 256, 512]) {
    // Finder list icons need the full frame to keep the lid legible.
    const frame =
      size <= 32
        ? cropImage(icon, {
            minX: geometry.tileOffset,
            minY: geometry.tileOffset,
            width: geometry.tileSide,
            height: geometry.tileSide
          })
        : icon
    for (const scale of [1, 2]) {
      const name = `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`
      const slot = resizeImage(frame, size * scale, size * scale)
      if (size <= 32) {
        separateLid(slot, lidGapY / source.height, false)
      }
      writeFileSync(join(iconset, name), encodePng(slot))
    }
  }
  execFileSync('iconutil', ['-c', 'icns', iconset, '-o', join(resources, 'build/icon.icns')])
} finally {
  rmSync(temp, { recursive: true, force: true })
}

// The white-on-black Jar artwork doubles as the alpha mask for monochrome UI assets.
for (let i = 0; i < source.data.length; i += 4) {
  source.data[i + 3] = source.data[i]
  source.data.fill(255, i, i + 3)
}
const bounds = findOpaqueBounds(source)
const mark = cropImage(source, bounds)
writeFileSync(join(resources, 'logo.png'), encodePng(resizeImage(mark, 160, 192)))
for (let i = 0; i < mark.data.length; i += 4) {
  mark.data.fill(0, i, i + 3)
}
for (const scale of [1, 2]) {
  const name = `orca-menu-barTemplate${scale === 2 ? '@2x' : ''}.png`
  const tray = resizeImage(mark, 15 * scale, 18 * scale)
  separateLid(tray, (lidGapY - bounds.minY) / bounds.height, true)
  writeFileSync(join(resources, 'tray', name), encodePng(tray))
}
