// The color an emoji looks like, as one of the main tag colors (--tag-N of index.css, the first MAIN_COLORS): "var(--tag-N)", or null when it
// can't be worked out (no canvas) or the emoji has no clear hue (grey, black, white). Worked out once per emoji.
// Averaging every pixel gave muddy colors (outlines, shading and a second hue pull it to brown or grey), so each
// colorful pixel votes for the tag hue nearest its own, weighted by how colorful and opaque it is, and the most voted wins.
import { MAIN_COLORS } from './frontmatter.js'

const cache = new Map()
const SIZE = 32

export function emojiColor(emoji) {
  if (cache.has(emoji)) return cache.get(emoji)
  let color = null
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIZE
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.font = `${SIZE - 6}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(emoji, SIZE / 2, SIZE / 2 + 1)
    const tag = dominantTag(ctx.getImageData(0, 0, SIZE, SIZE).data, tagHues())
    if (tag !== null) color = `var(--tag-${tag})`
  } catch { /* no canvas: the type's tint stays */ }
  cache.set(emoji, color)
  return color
}

// The hue of each main --tag-N, read from index.css, so the colors stay defined in one place
function tagHues() {
  const style = getComputedStyle(document.documentElement)
  const hues = []
  for (let i = 0; i < MAIN_COLORS; i++) {
    const hue = oklchHue(style.getPropertyValue(`--tag-${i}`))
    if (hue === null) break
    hues.push(hue)
  }
  return hues
}

// The hue of an oklch() color as written or as the build minifies it ("oklch(0.65 0.15 27)", "oklch(65% .15 27)"), or null
export function oklchHue(value) {
  const match = value.match(/oklch\(\s*\S+\s+\S+\s+([\d.]+)/)
  return match ? Number(match[1]) : null
}

const MIN_CHROMA = 0.05 // below it a pixel is grey (or near it) and doesn't vote
const MIN_COLOR = 0.02 // the chroma the shown pixels need on average for the emoji to have a hue at all

// Index of the hue in `hues` (degrees, OKLCH) that the colorful pixels of RGBA `data` vote for, or null
export function dominantTag(data, hues) {
  if (!hues.length) return null
  const votes = new Array(hues.length).fill(0)
  let colorful = 0, shown = 0
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] / 255
    if (!alpha) continue
    shown += alpha
    const { chroma, hue } = oklch(data[i], data[i + 1], data[i + 2])
    if (chroma < MIN_CHROMA) continue
    const weight = alpha * chroma
    votes[nearestHue(hue, hues)] += weight
    colorful += weight
  }
  if (!shown || colorful / shown < MIN_COLOR) return null
  return votes.indexOf(Math.max(...votes))
}

const hueDistance = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d) }
const nearestHue = (hue, hues) => hues.reduce((best, h, i) => hueDistance(hue, h) < hueDistance(hue, hues[best]) ? i : best, 0)

// sRGB (0–255) to OKLCH chroma and hue (degrees)
export function oklch(r, g, b) {
  const [lr, lg, lb] = [r, g, b].map(c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
  return { chroma: Math.hypot(a, bb), hue: (Math.atan2(bb, a) * 180 / Math.PI + 360) % 360 }
}
