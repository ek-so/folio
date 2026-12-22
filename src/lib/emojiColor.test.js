import { describe, it, expect } from 'vitest'
import { dominantTag, oklchHue } from './emojiColor.js'

const HUES = [27, 55, 85, 125, 155, 190, 235, 265, 305, 350]
// RGBA pixels: [r, g, b, a, count]
const pixels = (...runs) => new Uint8ClampedArray(runs.flatMap(([r, g, b, a, n]) => Array.from({ length: n }, () => [r, g, b, a]).flat()))

describe('emojiColor', () => {
  it('picks the tag of the most colorful hue, not the average', () => {
    // red and green in equal parts average to brown; the more saturated red wins
    expect(dominantTag(pixels([230, 30, 30, 255, 10], [100, 140, 90, 255, 10]), HUES)).toBe(0)
    // dark outlines don't pull a blue emoji towards grey
    expect(dominantTag(pixels([40, 120, 230, 255, 10], [20, 20, 20, 255, 30]), HUES)).toBe(7)
  })

  it('has no color for grey or empty emojis', () => {
    expect(dominantTag(pixels([30, 30, 30, 255, 20], [200, 200, 200, 255, 20]), HUES)).toBeNull()
    expect(dominantTag(pixels([0, 0, 0, 0, 20]), HUES)).toBeNull()
  })
  it('reads a tag hue as written and as the build minifies it', () => {
    expect(oklchHue(' oklch(0.65 0.15 27)')).toBe(27)
    expect(oklchHue('oklch(65% .15 27)')).toBe(27)
    expect(oklchHue('')).toBeNull()
  })
})
