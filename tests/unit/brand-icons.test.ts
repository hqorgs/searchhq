/**
 * The web icons are the native app icon (resources/assets/images/app-icon.png,
 * config/desktop.ts): the white S on the navy plate. The S in favicon.svg is
 * traced from that PNG, and favicon.ico and apple-touch-icon.png are rendered
 * from the SVG, so a browser tab, a home screen and the Dock show one mark.
 */
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { inflateSync } from 'node:zlib'

const ROOT = join(import.meta.dir, '../..')
const read = (path: string): Buffer => readFileSync(join(ROOT, path))

interface Png { width: number, height: number, channels: number, pixels: Buffer }

/** An 8-bit, non-interlaced RGB or RGBA PNG, unfiltered into raw rows. */
function decodePng(file: Buffer): Png {
  let offset = 8
  let width = 0
  let height = 0
  let channels = 0
  const data: Buffer[] = []
  while (offset < file.length) {
    const length = file.readUInt32BE(offset)
    const type = file.toString('ascii', offset + 4, offset + 8)
    const body = file.subarray(offset + 8, offset + 8 + length)
    if (type === 'IHDR') {
      width = body.readUInt32BE(0)
      height = body.readUInt32BE(4)
      channels = ({ 2: 3, 6: 4 } as Record<number, number>)[body[9]!] ?? 0
    }
    if (type === 'IDAT')
      data.push(body)
    offset += length + 12
  }
  const raw = inflateSync(Buffer.concat(data))
  const stride = width * channels
  const pixels = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!
    for (let x = 0; x < stride; x++) {
      const value = raw[y * (stride + 1) + 1 + x]!
      const left = x >= channels ? pixels[y * stride + x - channels]! : 0
      const up = y > 0 ? pixels[(y - 1) * stride + x]! : 0
      const upLeft = x >= channels && y > 0 ? pixels[(y - 1) * stride + x - channels]! : 0
      const paeth = (): number => {
        const p = left + up - upLeft
        const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - upLeft)]
        return pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft
      }
      const predicted = [0, left, up, (left + up) >> 1, filter === 4 ? paeth() : 0][filter]!
      pixels[y * stride + x] = (value + predicted) & 0xFF
    }
  }
  return { width, height, channels, pixels }
}

function hexAt(png: Png, x: number, y: number): string {
  const at = (y * png.width + x) * png.channels
  return `#${[...png.pixels.subarray(at, at + 3)].map(value => value.toString(16).padStart(2, '0')).join('')}`
}

const appIcon = decodePng(read('resources/assets/images/app-icon.png'))
const plate = hexAt(appIcon, 250, 512)
const mark = hexAt(appIcon, 520, 340)

describe('the web icons match the native app icon (#2)', () => {
  test('the app icon is the navy plate with the light S', () => {
    expect({ plate, mark }).toEqual({ plate: '#002a66', mark: '#f4f5f7' })
  })

  test('favicon.svg draws the S on the app icon plate, in its colours and corners', () => {
    const svg = read('public/favicon.svg').toString()
    expect(svg).toContain(`<rect x="100" y="100" width="824" height="824" rx="184" fill="${plate}"/>`)
    expect(svg).toMatch(new RegExp(`<path d="M[^"]+Z" fill="${mark}"/>`))
    expect(svg).not.toContain('prefers-color-scheme')
  })

  test('the home screen icon is the full-bleed plate, for iOS to round', () => {
    const touch = decodePng(read('public/apple-touch-icon.png'))
    expect({ width: touch.width, height: touch.height }).toEqual({ width: 180, height: 180 })
    expect(hexAt(touch, 0, 0)).toBe(plate)
    expect(hexAt(touch, 179, 179)).toBe(plate)
  })

  test('favicon.ico carries 16, 32 and 48 pixel frames', () => {
    const ico = read('public/favicon.ico')
    const frames = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico[6 + i * 16] || 256)
    expect(frames.sort((a, b) => a - b)).toEqual([16, 32, 48])
  })
})
