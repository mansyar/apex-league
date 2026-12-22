import { readFileSync } from "node:fs"
import { inflateSync } from "node:zlib"

/** Minimal 8-bit PNG decoder for Chromium screenshots (color types 2/6). */
export interface DecodedPng {
  readonly width: number
  readonly height: number
  /** RGB bytes, three per pixel, rows top to bottom. */
  readonly rgb: Uint8Array
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  return pb <= pc ? b : c
}

export function decodePng(path: string): DecodedPng {
  const buffer = readFileSync(path)
  if (buffer.length < 8 || buffer.readUInt32BE(0) !== 0x89504e47) {
    throw new Error(`${path}: not a PNG`)
  }
  let width = 0
  let height = 0
  let bitDepth = 0
  let colorType = 0
  let interlace = 0
  const idat: Buffer[] = []
  let offset = 8
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset)
    const type = buffer.toString("ascii", offset + 4, offset + 8)
    const data = buffer.subarray(offset + 8, offset + 8 + length)
    offset += 12 + length
    if (type === "IHDR") {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      bitDepth = data[8] ?? 0
      colorType = data[9] ?? 0
      interlace = data[12] ?? 0
    } else if (type === "IDAT") {
      idat.push(data)
    } else if (type === "IEND") {
      break
    }
  }
  if (
    bitDepth !== 8 ||
    (colorType !== 2 && colorType !== 6) ||
    interlace !== 0
  ) {
    throw new Error(
      `${path}: unsupported PNG (depth ${bitDepth}, type ${colorType}, interlace ${interlace})`,
    )
  }
  const bpp = colorType === 6 ? 4 : 3
  const stride = width * bpp
  const inflated = inflateSync(Buffer.concat(idat))
  const expected = height * (stride + 1)
  if (inflated.length < expected) {
    throw new Error(`${path}: truncated PNG data`)
  }
  const raw = new Uint8Array(height * stride)
  for (let y = 0; y < height; y += 1) {
    const filter = inflated[y * (stride + 1)] ?? 0
    const inRow = y * (stride + 1) + 1
    const outRow = y * stride
    for (let x = 0; x < stride; x += 1) {
      const value = inflated[inRow + x] ?? 0
      const left = x >= bpp ? (raw[outRow + x - bpp] ?? 0) : 0
      const up = y > 0 ? (raw[outRow - stride + x] ?? 0) : 0
      const upLeft =
        y > 0 && x >= bpp ? (raw[outRow - stride + x - bpp] ?? 0) : 0
      let decoded = value
      if (filter === 1) decoded = value + left
      else if (filter === 2) decoded = value + up
      else if (filter === 3) decoded = value + ((left + up) >> 1)
      else if (filter === 4) decoded = value + paeth(left, up, upLeft)
      else if (filter !== 0) {
        throw new Error(`${path}: unsupported PNG filter ${filter}`)
      }
      raw[outRow + x] = decoded & 0xff
    }
  }
  const rgb = new Uint8Array(width * height * 3)
  for (let i = 0; i < width * height; i += 1) {
    rgb[i * 3] = raw[i * bpp] ?? 0
    rgb[i * 3 + 1] = raw[i * bpp + 1] ?? 0
    rgb[i * 3 + 2] = raw[i * bpp + 2] ?? 0
  }
  return { width, height, rgb }
}

export interface PixelMaskRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface PngDiff {
  readonly width: number
  readonly height: number
  readonly totalPixels: number
  readonly changedPixels: number
  readonly changedRatio: number
  readonly meanDelta: number
  readonly maxDelta: number
}

/** Compare two PNG screenshots pixel by pixel (RGB average delta 0-255).
 * An optional pixel mask excludes a rectangle (e.g. the Settings sheet) so
 * only the live arena behind the modal contributes to the difference. */
export function diffPngFiles(
  aPath: string,
  bPath: string,
  mask?: PixelMaskRect,
): PngDiff {
  const a = decodePng(aPath)
  const b = decodePng(bPath)
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(
      `screenshot size mismatch: ${a.width}x${a.height} vs ${b.width}x${b.height}`,
    )
  }
  const maskLeft = mask ? Math.max(0, Math.floor(mask.x)) : 0
  const maskTop = mask ? Math.max(0, Math.floor(mask.y)) : 0
  const maskRight = mask ? Math.min(a.width, Math.ceil(mask.x + mask.width)) : 0
  const maskBottom = mask
    ? Math.min(a.height, Math.ceil(mask.y + mask.height))
    : 0
  let total = 0
  let changed = 0
  let sum = 0
  let max = 0
  for (let y = 0; y < a.height; y += 1) {
    for (let x = 0; x < a.width; x += 1) {
      if (
        mask &&
        x >= maskLeft &&
        x < maskRight &&
        y >= maskTop &&
        y < maskBottom
      ) {
        continue
      }
      const i = y * a.width + x
      total += 1
      const dr = Math.abs((a.rgb[i * 3] ?? 0) - (b.rgb[i * 3] ?? 0))
      const dg = Math.abs((a.rgb[i * 3 + 1] ?? 0) - (b.rgb[i * 3 + 1] ?? 0))
      const db = Math.abs((a.rgb[i * 3 + 2] ?? 0) - (b.rgb[i * 3 + 2] ?? 0))
      const delta = (dr + dg + db) / 3
      sum += delta
      if (delta > max) max = delta
      if (delta > 3) changed += 1
    }
  }
  return {
    width: a.width,
    height: a.height,
    totalPixels: total,
    changedPixels: changed,
    changedRatio: total > 0 ? changed / total : 0,
    meanDelta: total > 0 ? sum / total : 0,
    maxDelta: max,
  }
}
