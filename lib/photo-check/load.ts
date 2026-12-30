// Opens astronomy photos in the browser. FITS and XISF are read by fitsjs-ng (MIT), PNG by fast-png (MIT),
// so that 16-bit files keep all their steps. JPG goes through the browser's own reader.
import { decode as decodePng } from 'fast-png'
import { unzlibSync } from 'fflate'
import { FITS, XISF, type Header as FitsHeader, type XISFImage, type XISFResourceResolver } from 'fitsjs-ng'
import { decompress as unzstd } from 'fzstd'
import { decompressBlock } from 'lz4js'
import { patternOf, type Header, type Photo, type Samples } from './photo'

/** A problem the visitor can do something about. The message is shown as it is. */
export class PhotoError extends Error {}

const MAX_PIXELS = 160_000_000
const RAW_CAMERA = /\.(cr2|cr3|nef|nrw|arw|raf|orf|rw2|dng|pef|srw)$/i

const tooLarge = (w: number, h: number) => {
  if (w * h > MAX_PIXELS) throw new PhotoError('This photo is larger than 160 megapixels, which is more than a browser can handle. Crop it or save it at half size.')
  if (w < 32 || h < 32) throw new PhotoError('This file holds no picture large enough to check.')
}

/** Counts go into the smallest array that holds them exactly, because a night has many large photos. */
function pack(src: ArrayLike<number>, white: number): Samples {
  if (white === 255) return src instanceof Uint8Array ? src : Uint8Array.from(src)
  if (white === 65535) return src instanceof Uint16Array ? src : Uint16Array.from(src)
  const out = Float32Array.from(src)
  for (let i = 0; i < out.length; i++) if (!Number.isFinite(out[i])) out[i] = 0
  return out
}
function peak(planes: ArrayLike<number>[]): number {
  let m = 0
  for (const p of planes) for (let i = 0; i < p.length; i++) if (p[i] > m) m = p[i]
  return m
}

const TRUTH: Record<string, boolean> = { T: true, F: false }
function headerOf(h: FitsHeader): Header {
  const out: Header = {}
  for (const c of h.getCards()) if (c.value !== null && !(typeof c.value === 'number' && Number.isNaN(c.value))) out[c.key] = typeof c.value === 'string' && c.value in TRUTH ? TRUTH[c.value] : c.value
  return out
}

async function readFits(name: string, buffer: ArrayBuffer): Promise<Photo> {
  const fits = FITS.fromArrayBuffer(buffer, { onWarning: () => {}, maxHeaderLines: 20000 })
  for (const hdu of fits.hdus) {
    const kind = hdu.header.getDataType()
    if (kind !== 'Image' && kind !== 'CompressedImage') continue
    const d = hdu.data as unknown as { width: number; height: number; getFrame(i?: number): Promise<ArrayLike<number>> }
    const packed = kind === 'CompressedImage'
    // The main header often holds the camera's notes when the picture sits in a later part.
    const header = { ...headerOf(fits.hdus[0].header), ...headerOf(hdu.header) }
    const depth = Number(header[packed ? 'ZNAXIS3' : 'NAXIS3'] ?? 1)
    if (!(d.width > 1 && d.height > 1)) continue
    tooLarge(d.width, d.height)
    const count = depth === 3 ? 3 : 1
    const raw: ArrayLike<number>[] = []
    if (packed && count === 3) {
      const all = await d.getFrame(0)
      if (all.length < 3 * d.width * d.height) throw new PhotoError('This compressed color file is stored in a way this tool cannot open. Save it without compression and try again.')
      for (let i = 0; i < 3; i++) raw.push(Array.prototype.slice.call(all, i * d.width * d.height, (i + 1) * d.width * d.height))
    } else for (let i = 0; i < count; i++) raw.push(await d.getFrame(i))
    if (raw.some((r) => r.length < d.width * d.height)) throw new PhotoError('This file is cut off. Part of the picture is missing, so copy it from the camera or computer again.')
    const bits = Number(header[packed ? 'ZBITPIX' : 'BITPIX'])
    const top = bits < 0 || bits > 16 ? peak(raw) : 0
    const zero = Number(header.BZERO ?? 0)
    const white = bits === 8 ? 255 : bits === 16 ? 32767 + zero : top <= 1.0001 ? 1 : top <= 65536 ? 65535 : top
    // Signed 16-bit files can hold values under zero, which only fractions keep.
    const exact = bits === 8 || (bits === 16 && zero === 32768)
    const planes = raw.map((r) => pack(r, exact ? white : -1))
    return { name, width: d.width, height: d.height, planes, white, header, bayer: count === 1 ? patternOf(header) : null, format: 'FITS', bottomUp: /BOTTOM/i.test(String(header.ROWORDER ?? '')) }
  }
  throw new PhotoError('This FITS file holds no picture. It may be a table or a list of stars.')
}

/**
 * Large XISF pictures are compressed in several pieces. The byte shuffling covers the whole picture, so it is
 * undone after the pieces are joined. fitsjs-ng 1.0.2 undoes it piece by piece, which scrambles the numbers.
 */
function joinPieces(img: XISFImage, buffer: ArrayBuffer): Uint8Array | null {
  const { compression: c, location: at } = img.dataBlock
  if (!c?.subblocks?.length || at.type !== 'attachment') return null
  const open = (piece: Uint8Array, size: number): Uint8Array => {
    if (c.codec.startsWith('zlib')) return unzlibSync(piece)
    if (c.codec.startsWith('zstd')) return unzstd(piece)
    const out = new Uint8Array(size)
    decompressBlock(piece, out, 0, piece.length, 0)
    return out
  }
  const all = new Uint8Array(c.uncompressedSize)
  let from = at.position, to = 0
  for (const s of c.subblocks) {
    all.set(open(new Uint8Array(buffer, from, s.compressedSize), s.uncompressedSize), to)
    from += s.compressedSize
    to += s.uncompressedSize
  }
  const size = c.codec.endsWith('+sh') ? (c.itemSize ?? 1) : 1
  if (size <= 1) return all
  const out = new Uint8Array(all.length), n = Math.floor(all.length / size)
  for (let b = 0; b < size; b++) for (let i = 0; i < n; i++) out[i * size + b] = all[b * n + i]
  return out
}

/** An XISF file may say that its picture is at some web address. Asking for it would tell a stranger who opened the file. */
const refuse = async (): Promise<never> => {
  throw new PhotoError('This XISF file keeps its picture somewhere else, on a web address or in another file. Photos are only read from your device here, so save it as one complete file and try again.')
}
const OWN_FILE_ONLY: XISFResourceResolver = { resolveURL: refuse, resolvePath: refuse }

async function readXisf(name: string, buffer: ArrayBuffer): Promise<Photo> {
  const options = { verifySignatures: false, signaturePolicy: 'ignore', strictValidation: false, resourceResolver: OWN_FILE_ONLY, onWarning: () => {} } as const
  let img: XISFImage | undefined = (await XISF.fromArrayBuffer(buffer, { ...options, decodeImageData: false })).unit.images[0]
  const joined = img && joinPieces(img, buffer)
  if (img && !joined) img = (await XISF.fromArrayBuffer(buffer, options)).unit.images[0]
  const bytes = joined ?? img?.data
  if (!img || !bytes) throw new PhotoError('This XISF file holds no picture.')
  const [w, h] = img.geometry
  tooLarge(w, h)
  const header: Header = {}
  for (const k of img.fitsKeywords ?? []) {
    const v = k.value.trim()
    if (!/^(COMMENT|HISTORY|)$/.test(k.name)) header[k.name.toUpperCase()] = v === 'T' ? true : v === 'F' ? false : v.replace(/^'|'$/g, '').trim()
  }
  if (!header.BAYERPAT && img.colorFilterArray?.width === 2 && img.colorFilterArray.height === 2) header.BAYERPAT = img.colorFilterArray.pattern
  const n = w * h, channels = Math.min(img.channelCount, 3) === 3 ? 3 : 1
  const own = bytes.byteOffset % 8 === 0 ? bytes : bytes.slice()
  const at = [own.buffer as ArrayBuffer, own.byteOffset] as const
  const total = n * img.channelCount
  const all: ArrayLike<number> | null =
    img.sampleFormat === 'UInt8' ? own
      : img.sampleFormat === 'UInt16' ? new Uint16Array(...at, total)
        : img.sampleFormat === 'UInt32' ? new Uint32Array(...at, total)
          : img.sampleFormat === 'Float32' ? new Float32Array(...at, total)
            : img.sampleFormat === 'Float64' ? new Float64Array(...at, total) : null
  if (!all) throw new PhotoError(`This XISF file stores its numbers as ${img.sampleFormat}, which this tool cannot open. Save it as 16-bit or 32-bit.`)
  const white = img.sampleFormat === 'UInt8' ? 255 : img.sampleFormat === 'UInt16' ? 65535 : img.sampleFormat === 'UInt32' ? 4294967295 : (img.bounds?.[1] ?? 1)
  const mixed = img.pixelStorage === 'Normal' && img.channelCount > 1
  const planes = Array.from({ length: channels }, (_, c) => {
    if (!mixed) return pack((all as Uint16Array).subarray(c * n, (c + 1) * n), white)
    const out = white === 255 ? new Uint8Array(n) : white === 65535 ? new Uint16Array(n) : new Float32Array(n)
    for (let i = 0; i < n; i++) out[i] = all[i * img.channelCount + c]
    return out
  })
  return { name, width: w, height: h, planes, white, header, bayer: channels === 1 ? patternOf(header) : null, format: 'XISF', bottomUp: false }
}

function split(name: string, format: 'PNG' | 'JPG', w: number, h: number, channels: number, data: ArrayLike<number>, white: number): Photo {
  tooLarge(w, h)
  const n = w * h
  const plane = (c: number) => {
    const out = white === 255 ? new Uint8Array(n) : new Uint16Array(n)
    for (let i = 0; i < n; i++) out[i] = data[i * channels + c]
    return out
  }
  let planes = channels >= 3 ? [plane(0), plane(1), plane(2)] : [plane(0)]
  if (planes.length === 3 && planes[0].every((v, i) => v === planes[1][i] && v === planes[2][i])) planes = [planes[1]]
  return { name, width: w, height: h, planes, white, header: {}, bayer: null, format, bottomUp: false }
}

function readPng(name: string, buffer: ArrayBuffer): Photo {
  const png = decodePng(buffer)
  if (png.palette) {
    const entry = png.palette, n = png.width * png.height
    const rgb = new Uint8Array(n * 3)
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = entry[png.data[i]]?.[c] ?? 0
    return split(name, 'PNG', png.width, png.height, 3, rgb, 255)
  }
  const white = png.depth === 16 ? 65535 : png.depth === 8 ? 255 : 2 ** png.depth - 1
  if (white < 255) throw new PhotoError('This PNG has too few brightness steps to measure. Save it as 8-bit or 16-bit.')
  return split(name, 'PNG', png.width, png.height, png.channels, png.data, white)
}

async function readJpg(name: string, buffer: ArrayBuffer): Promise<Photo> {
  if (typeof OffscreenCanvas === 'undefined') throw new PhotoError('This browser is too old to open JPG photos here. Update it, or save the photo as PNG or FITS.')
  const bmp = await createImageBitmap(new Blob([buffer], { type: 'image/jpeg' }))
  tooLarge(bmp.width, bmp.height)
  const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new PhotoError('This photo is too large for this browser. Save it at half size and try again.')
  ctx.drawImage(bmp, 0, 0)
  return split(name, 'JPG', bmp.width, bmp.height, 4, ctx.getImageData(0, 0, bmp.width, bmp.height).data, 255)
}

/** Goes by what the file starts with, not by its name. */
/** Turns a photo that was stored from the bottom row up, so "top left" means the same as on screen. */
export function upright(p: Photo): Photo {
  if (!p.bottomUp) return p
  const { width: w, height: h } = p
  for (const d of p.planes) {
    const row = d.slice(0, w)
    for (let y = 0; y < h >> 1; y++) {
      const top = y * w, end = (h - 1 - y) * w
      row.set(d.subarray(top, top + w))
      d.copyWithin(top, end, end + w)
      d.set(row, end)
    }
  }
  // With an even number of rows, the color pattern now starts on its second row.
  return { ...p, bottomUp: false, bayer: p.bayer && h % 2 === 0 ? p.bayer.slice(2) + p.bayer.slice(0, 2) : p.bayer }
}

export async function loadPhoto(name: string, buffer: ArrayBuffer): Promise<Photo> {
  const head = String.fromCharCode(...new Uint8Array(buffer, 0, Math.min(16, buffer.byteLength)))
  try {
    if (head.startsWith('SIMPLE')) return upright(await readFits(name, buffer))
    if (head.startsWith('XISF')) return await readXisf(name, buffer)
    if (head.startsWith('\x89PNG')) return readPng(name, buffer)
    if (head.startsWith('\xff\xd8\xff')) return await readJpg(name, buffer)
  } catch (e) {
    if (e instanceof PhotoError) throw e
    if (e instanceof RangeError && /alloc|memory|array length/i.test(e.message)) throw new PhotoError('This photo needs more memory than the browser has free. Close other tabs, or save it at half size.')
    throw new PhotoError(`This file could not be read. It may be cut off or use a rare kind of compression. (${e instanceof Error ? e.message : 'unknown problem'})`)
  }
  if (RAW_CAMERA.test(name)) throw new PhotoError('Camera raw files cannot be opened yet. Save the photo as FITS, XISF or 16-bit PNG in your camera or stacking program first.')
  throw new PhotoError('This is not a FITS, XISF, PNG or JPG photo.')
}
