// Crops the MAXON wordmark from docs/brand assets/MAX.png (transparent, dark ink) and writes a
// white-ink version for dark surfaces. Re-run if the source logo changes.
import sharp from 'sharp'
const src = 'docs/brand assets/MAX.png'
const { data, info } = await sharp(src).raw().toBuffer({ resolveWithObject: true })
let minx = Infinity, miny = Infinity, maxx = 0, maxy = 0
for (let y = 0; y < info.height; y++)
  for (let x = 0; x < info.width; x++) {
    if (data[(y * info.width + x) * 4 + 3] > 8) {
      minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y)
    }
  }
const w = maxx - minx + 1, h = maxy - miny + 1
const out = Buffer.alloc(w * h * 4)
for (let y = 0; y < h; y++)
  for (let x = 0; x < w; x++) {
    const i = ((y + miny) * info.width + (x + minx)) * 4
    const o = (y * w + x) * 4
    out[o] = out[o + 1] = out[o + 2] = 255
    out[o + 3] = data[i + 3]
  }
await sharp(out, { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 9 }).toFile('public/brand/maxon-wordmark-white.png')
console.log('wordmark', w, 'x', h)
